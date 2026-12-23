// GTE Auto Journal - reads the chart around a trade: which setup it looks like, and what decided the result.
// Honest limits: the setup is what the price was doing at entry, not what the trader had in mind, and the reasons are
// judged with hindsight. When nothing clear stands out the answer says so.
import { net, rOf, mean, sum, median, counts, RULE_INFO } from './engine.js';
import { contextScores, CONTEXT_NAMES } from './context.js';
import { scoreAll, learned, NAMES, MIN_SCORE, LEARN } from './match.js';

export const STRUCTURES = [...NAMES.slice(0, 13), ...NAMES.slice(20), 'No clear setup'];
const px = v => Math.abs(v) < 0.05 ? v.toFixed(5) : v.toFixed(2);

// Prices are mirrored for sells, so "up" always means "the way you traded".
const mirror = (bars, dir) => bars.map(b => dir > 0 ? { t: b[0], o: b[1], h: b[2], l: b[3], c: b[4] } : { t: b[0], o: -b[1], h: -b[3], l: -b[2], c: -b[4] });
const step = bars => { let s = Infinity; for (let i = 1; i < bars.length && i < 40; i++) s = Math.min(s, bars[i][0] - bars[i - 1][0]); return Number.isFinite(s) && s > 0 ? s : 60; };
const hi = a => Math.max(...a.map(b => b.h)), lo = a => Math.min(...a.map(b => b.l));

// our own EA marks each engine with its own order number, so those trades need no guessing
export const GTE_MAGIC = 261100;
export const ENGINES = { [GTE_MAGIC + 1]: 'GoldTriEngine Momentum', [GTE_MAGIC + 2]: 'GoldTriEngine Intraday', [GTE_MAGIC + 3]: 'GoldTriEngine DayFlow' };
export const programName = t => ENGINES[t.magic] || (t.source === 'ea' ? (t.magic ? `Other program ${t.magic}` : 'Other program') : null);
export const SIGNALS = ['Engulfing candle', 'Pin bar rejection', 'Inside bar breakout', 'Fair value gap retest', 'Double bottom or top', 'Moving average pullback', 'Round number bounce'];

// entry signals found in the last bars; prices are already mirrored so "up" is the traded direction
function signalsIn(p, entry, atr) {
  const n = p.length, last = p[n - 1], prev = p[n - 2], out = [];
  if (last.c > last.o && prev.c < prev.o && last.c >= prev.o && last.o <= prev.c && last.c - last.o >= 0.6 * atr) out.push(SIGNALS[0]);
  const floor = lo(p.slice(-10));
  for (const b of [last, prev]) { const body = Math.abs(b.c - b.o), range = b.h - b.l, wick = Math.min(b.o, b.c) - b.l; if (range >= atr && wick >= 2 * body && wick >= 0.6 * range && b.l <= floor) { out.push(SIGNALS[1]); break; } }
  const mother = p[n - 3], inside = p[n - 2];
  if (inside.h <= mother.h && inside.l >= mother.l && last.c > mother.h) out.push(SIGNALS[2]);
  for (let i = n - 15; i < n; i++) if (i >= 2 && p[i].l > p[i - 2].h + 0.2 * atr && i < n - 1 && entry >= p[i - 2].h && entry <= p[i].l) { out.push(SIGNALS[3]); break; }
  const swings = []; for (let i = 3; i < n - 3; i++) if (p[i].l <= lo(p.slice(i - 3, i + 4))) swings.push(i);
  double: for (let y = swings.length - 1; y >= 0; y--) { const b = swings[y]; if (b < n - 20) break;
    for (let x = y - 1; x >= 0; x--) { const a = swings[x]; if (b - a >= 10 && Math.abs(p[a].l - p[b].l) <= 0.6 * atr && hi(p.slice(a, b + 1)) - Math.max(p[a].l, p[b].l) >= 3 * atr && last.c >= p[b].l + atr && entry - p[b].l <= 2.5 * atr && p[b].l <= lo(p.slice(-40)) + atr) { out.push(SIGNALS[4]); break double; } } }
  const ema = []; for (let i = 0; i < n; i++) ema.push(i ? ema[i - 1] + (p[i].c - ema[i - 1]) * (2 / 21) : p[0].c);
  if (n >= 25 && ema[n - 1] - ema[n - 21] >= atr && p.slice(-5).some((b, k) => b.l <= ema[n - 5 + k]) && last.c > ema[n - 1]) out.push(SIGNALS[5]);
  const size = Math.abs(entry), unit = size >= 500 ? 10 : size >= 20 ? 1 : 0.005, round = Math.floor(floor / unit + 0.5) * unit;
  if (Math.abs(floor - round) <= 0.5 * atr && entry > round && entry - round <= 3 * atr) out.push(SIGNALS[6]);
  return out;
}

// the higher timeframe names the trade only when it fits better than anything on the small chart
export function withContext(chart, t) {
  const higher = contextScores(t.context, t.dir, t.open_price); if (!higher.length) return { ...chart, context: t.context || null };
  const matches = [...(chart.matches || []), ...higher].sort((a, b) => b.score - a.score).slice(0, 3), best = higher[0];
  if (best.score >= MIN_SCORE && best.score > (chart.score || 0)) return { ...chart, setup: best.name, score: best.score, confidence: best.score >= 0.9 ? 'high' : best.score >= 0.7 ? 'medium' : 'low', matches, context: t.context, why: HIGHER[best.name] };
  return { ...chart, matches, context: t.context };
}
const HIGHER = { 'Previous day breakout': 'You entered as price went beyond yesterday’s range.', 'Previous day level rejection': 'Price went past yesterday’s level, came back, and you traded the return.', 'Asian range breakout': 'You entered as price left the range of the Asian session.', 'Higher timeframe pullback': 'The 4-hour trend was your way, and you joined after a 1-hour pull-back.', 'Higher timeframe level bounce': 'You entered next to a 1-hour level price had turned at before.' };
export function readSetup(t, bars) {
  const chart = withContext(readChart(t, bars), t), engine = programName(t);
  if (!engine) return chart;
  return { ...chart, setup: engine, confidence: ENGINES[t.magic] ? 'exact' : 'from the order number', chart: chart.setup,
    why: (ENGINES[t.magic] ? `Placed by our EA's ${engine.split(' ')[1]} engine (order number ${t.magic}).` : 'Placed by another program.') + (chart.setup ? ` The chart at entry looked like: ${chart.setup}.` : '') };
}

export function readChart(t, bars) {
  const none = why => ({ setup: null, confidence: null, trend: null, signals: [], matches: [], vector: null, why });
  if (!bars?.length) return none('No price bars for this trade.');
  const size = step(bars), prior = mirror(bars.filter(b => b[0] + size <= t.open_time).slice(-90), t.dir);
  if (prior.length < 30) return none('Too few price bars before the entry.');
  const entry = t.open_price * t.dir, atr = median(prior.map(b => b.h - b.l)) || 1e-9, top = hi(prior), bottom = lo(prior);
  if (!(top - bottom > 0)) return none('The price did not move before the entry.');
  const move = prior.at(-1).c - prior[0].o, path = sum(prior.map((b, i) => Math.abs(b.c - (i ? prior[i - 1].c : b.o)))), eff = path ? Math.abs(move) / path : 0;
  const trend = eff >= 0.25 && Math.abs(move) >= 4 * atr ? (move > 0 ? 'with' : 'against') : 'flat';
  const found = signalsIn(prior, entry, atr), { ranked, vector } = scoreAll(prior, entry, atr, found), best = ranked[0];
  const named = best && best.score >= MIN_SCORE ? best : null, setup = named ? named.name : 'No clear setup';
  const confidence = !named ? 'low' : named.score >= 0.9 ? 'high' : named.score >= 0.7 ? 'medium' : 'low';
  return { setup, confidence, trend, signals: found, matches: ranked.slice(0, 3), score: named ? named.score : 0, vector, atr, size, why: named ? explain(setup, t.dir > 0) : 'This entry sits outside the recognised setups.' };
}
const explain = (name, buy) => ({
  'Liquidity sweep reversal': `Price pushed ${buy ? 'below' : 'above'} an earlier ${buy ? 'low' : 'high'}, came back, and you traded the return.`, 'Momentum chase': 'You entered after a very fast move, close to its end.',
  'Flag breakout': 'A strong move, a short tight pause, and you entered as price left the pause.', 'Squeeze breakout': 'Price had been unusually quiet and you entered as it broke out.',
  'Break and retest': 'Price broke an earlier level, came back to it, and you entered there.', Breakout: `You entered ${buy ? 'above the recent high' : 'below the recent low'}.`,
  'Trend pullback': 'After a move your way, price gave part of it back and you joined again.', 'Order block retest': 'Price returned to the last opposite candle before a fast move.',
  'Support or resistance bounce': 'Price touched a level it had turned at before, and you entered as it turned.', 'Counter-trend reversal': 'The market had been moving the other way and you traded against it.',
  'Trend continuation': 'The market had been moving your way and you went with it.', 'Range edge bounce': `In a sideways market you ${buy ? 'bought near the bottom' : 'sold near the top'}.`,
  'Range edge breakout attempt': `In a sideways market you ${buy ? 'bought near the top' : 'sold near the bottom'}.`, 'Moving average cross': 'The fast average crossed the slow one in your direction just before entry.',
  'RSI reversal': 'The momentum gauge (RSI) had reached an extreme and turned your way.', 'Bollinger band return': 'Price stretched far from its average and was coming back.',
}[name] || `The entry shows: ${name.toLowerCase()}.`);

// the trader's answers, as examples to learn from
export const examplesFrom = labels => labels.filter(x => x.labels?.setup && x.labels.v).map(x => ({ id: x.position_id, name: x.labels.setup, vector: x.labels.v, suggested: x.labels.sys }));
// what the trader's own answers say about this trade, if they say it clearly enough
export function fromAnswers(setup, examples, id) {
  if (!setup.vector) return null;
  const best = learned(examples, setup.vector, id)[0];
  return best && best.score >= LEARN.sure ? best : null;
}

// factor: side 'hurt' | 'helped' | 'note'; self = something the trader controls
export function readOutcome(t, flags, bars, setup = readSetup(t, bars)) {
  if (t.close_time == null) return null;
  const n = net(t), r = rOf(t), value = n ?? r ?? 0, result = value > 0 ? 'win' : value < 0 ? 'loss' : 'flat';
  const own = flags.filter(f => f.position_id === t.position_id && counts(f)), has = k => own.some(f => f.rule === k), factors = [];
  const add = (side, key, weight, title, evidence, self = false) => factors.push({ side, key, weight, title, evidence, self });
  const dist = t.sl_open ? Math.abs(t.open_price - t.sl_open) : null, size = bars?.length ? step(bars) : 60;
  const during = bars?.length ? mirror(bars.filter(b => b[0] + size > t.open_time && b[0] <= t.close_time), t.dir) : [];
  const after = bars?.length ? mirror(bars.filter(b => b[0] >= t.close_time), t.dir) : [];
  const entry = t.open_price * t.dir, exit = t.close_price != null ? t.close_price * t.dir : null;
  let best = t.risk_money > 0 && t.mfe_money != null ? Math.max(0, t.mfe_money / t.risk_money) : dist && during.length ? Math.max(0, (hi(during) - entry) / dist) : null;
  let worst = t.risk_money > 0 && t.mae_money != null ? Math.min(0, t.mae_money / t.risk_money) : dist && during.length ? Math.min(0, (lo(during) - entry) / dist) : null;
  const laterBest = dist && after.length ? (hi(after) - entry) / dist : null, further = dist && after.length && exit != null ? (hi(after) - exit) / dist : null, against = dist && after.length && exit != null ? (exit - lo(after)) / dist : null;
  const stopped = result === 'loss' && (t.close_reason === 'sl' || (r != null && r <= -0.8));
  // what the trader controls
  if (has('no_stop') || (!t.sl_open && !t.sl_last && !t.found_late)) add('hurt', 'no_stop', 85, 'No stop loss', 'The possible loss had no limit.', true);
  if (has('stop_widened')) add('hurt', 'stop_widened', 85, 'Stop moved further away', 'The planned loss was made larger while the trade was losing.', true);
  for (const [k, w] of [['revenge', 78], ['tilt', 78], ['averaging_down', 72], ['overtrading', 50], ['max_loss', 55], ['max_trades', 45], ['max_lot', 55], ['max_risk', 55], ['held_loser', 45]])
    if (has(k)) add('hurt', k, w, RULE_INFO[k].name, own.find(f => f.rule === k).evidence || RULE_INFO[k].tip, true);
  if (setup.setup === 'Momentum chase' || has('fomo')) add('hurt', 'chase', 66, 'Chased the move', setup.setup === 'Momentum chase' ? setup.why : 'The entry came after the move had already happened.', true);
  if (r != null && r < -1.15) add('hurt', 'over_risk', 60, 'Lost more than planned', `The loss was ${Math.abs(r).toFixed(2)} times the planned risk.`, true);
  if (t.risk_money > 0 && -((+t.commission || 0) + (+t.swap || 0)) / t.risk_money >= 0.12) add('hurt', 'costs', 40, 'Heavy trading costs', `Commission and swap took ${Math.round(-100 * ((+t.commission || 0) + (+t.swap || 0)) / t.risk_money)}% of the risked amount.`, true);
  // what the chart shows
  if (t.news_event || has('news')) add('hurt', 'news', 55, 'Entry at major news', t.news_event ? `Near: ${t.news_event}.` : 'Spreads and slippage jump around releases.', true);
  if (stopped && laterBest != null && laterBest >= 1) add('hurt', 'tight_stop', 92, 'Right direction, stop too close', `Stopped out, then price went ${laterBest.toFixed(1)}R your way within the next bars.`, true);
  else if (stopped && dist && setup.atr && dist < 1.8 * setup.atr) add('hurt', 'noise_stop', 70, 'Stop inside normal noise', `The stop was ${px(dist)} away; one ordinary bar covered ${px(setup.atr)}.`, true);
  if (result === 'loss' && best != null && best >= 1) add('hurt', 'gave_back', 80, 'A winner turned into a loser', `It was ${best.toFixed(1)}R ahead before it ended as a loss.`, true);
  if (result === 'loss' && best != null && best < 0.2) add('hurt', 'wrong_entry', 62, 'Price never went your way', `The best point was only ${best.toFixed(1)}R ahead: the timing or the direction was wrong.`);
  if (t.context && t.context.h4 * t.dir === -1) add('hurt', 'against_higher', 58, 'Against the 4-hour trend', 'The bigger picture was moving the other way.', true);
  if (t.context && t.context.h4 * t.dir === 1) add('helped', 'with_higher', 62, 'With the 4-hour trend', 'The bigger picture was moving your way.', true);
  if (setup.trend === 'against') add('hurt', 'against_trend', 56, 'Against the trend', 'The market had been moving the other way.', true);
  if (setup.setup === 'Range edge breakout attempt') add('hurt', 'range_edge', 52, 'Entered at the wrong edge of a range', setup.why, true);
  if (setup.trend === 'with') add('helped', 'with_trend', 60, 'With the trend', 'The market was already moving your way.', true);
  if (result === 'win' && worst != null && worst > -0.3) add('helped', 'timing', 72, 'Well-timed entry', `It moved only ${Math.abs(worst).toFixed(1)}R against you.`, true);
  if (result === 'win' && t.close_reason === 'tp') add('helped', 'target', 50, 'Let it reach the target', 'The planned target closed the trade.', true);
  if (result === 'win' && against != null && against >= 0.7 && (further == null || further < 0.4)) add('helped', 'exit', 66, 'Well-timed exit', `Price turned ${against.toFixed(1)}R against the position after you left.`, true);
  if (result === 'win' && ['Liquidity sweep reversal', 'Trend pullback', 'Break and retest', 'Order block retest', 'Support or resistance bounce'].includes(setup.setup)) add('helped', 'level', 48, 'Entered at a level, not in the middle', setup.why, true);
  if (result === 'win' && further != null && further >= 1) add('note', 'left_early', 60, 'Left profit behind', `Price went another ${further.toFixed(1)}R your way after the exit.`);
  if (result === 'win' && worst != null && worst <= -0.8) add('note', 'close_call', 70, 'Close call', `It was ${Math.abs(worst).toFixed(1)}R against you first: the stop nearly closed it.`);
  factors.sort((a, b) => b.weight - a.weight);
  // habits and risk handling decide whether the process was sound; market-side findings alone do not
  const POOR = ['no_stop', 'stop_widened', 'revenge', 'tilt', 'averaging_down', 'overtrading', 'max_loss', 'max_trades', 'max_lot', 'max_risk', 'chase', 'over_risk'];
  const sound = !factors.some(f => POOR.includes(f.key));
  const quality = result === 'flat' ? 'Flat' : result === 'win' ? (sound ? 'Earned win' : 'Lucky win') : (sound ? 'Normal loss' : 'Self-inflicted loss');
  const side = result === 'win' ? 'helped' : 'hurt', main = result === 'flat' ? null : factors.find(f => f.side === side) || null;
  const summary = main ? main.title : result === 'loss' ? 'Nothing clearly went wrong: the market simply went the other way' : result === 'win' ? 'The market went your way; no single reason stands out' : 'No gain and no loss';
  return { result, quality, sound, main, summary, factors, seen: during.length > 0 };
}

export function readAll(trades, flags, barsById = {}, examples = []) {
  const by = new Map(); for (const f of flags) { if (!by.has(f.position_id)) by.set(f.position_id, []); by.get(f.position_id).push(f); }
  return new Map(trades.map(t => { let setup = readSetup(t, barsById[t.position_id]);
    const mine = programName(t) ? null : fromAnswers(setup, examples, t.position_id), rule = setup.setup;
    setup = { ...setup, rule };
    if (mine) setup = { ...setup, setup: mine.name, confidence: 'learned', score: mine.score, learnedFrom: mine.n, why: `This chart matches your “${mine.name}” setup.` };
    return [t.position_id, { setup, outcome: readOutcome(t, by.get(t.position_id) || [], barsById[t.position_id], setup) }]; }));
}

// how each kind of entry has done, and what most often decided wins and losses
export function scoreboard(trades, reads) {
  const every = trades.filter(t => t.close_time != null && reads.get(t.position_id)?.outcome), closed = every.filter(t => t.source !== 'ea');
  const groups = new Map(), why = { win: new Map(), loss: new Map() }, quality = new Map();
  for (const t of every) { const name = t.labels?.setup || reads.get(t.position_id).setup.setup; if (name) { if (!groups.has(name)) groups.set(name, []); groups.get(name).push(t); } }
  for (const t of closed) {
    const { outcome } = reads.get(t.position_id);
    if (!quality.has(outcome.quality)) quality.set(outcome.quality, []); quality.get(outcome.quality).push(t);
    if (outcome.result !== 'flat') { const key = outcome.main?.title || (outcome.result === 'loss' ? 'Normal market loss' : 'No single reason'); const m = why[outcome.result]; if (!m.has(key)) m.set(key, []); m.get(key).push(t); }
  }
  const stat = ts => { const rs = ts.map(rOf).filter(v => v !== null), money = ts.every(t => net(t) !== null); return { n: ts.length, avgR: mean(rs), totalR: rs.length ? sum(rs) : null, net: money ? sum(ts.map(net)) : null, winRate: ts.filter(t => (net(t) ?? rOf(t) ?? 0) > 0).length / ts.length, ids: ts.map(t => t.position_id) }; };
  const setups = [...groups].map(([name, ts]) => {
    const losses = new Map(); for (const t of ts) { const o = reads.get(t.position_id).outcome; if (o.result === 'loss' && o.main) losses.set(o.main.title, (losses.get(o.main.title) || 0) + 1); }
    return { name, ...stat(ts), enough: ts.length >= 15, topLoss: [...losses].sort((a, b) => b[1] - a[1])[0]?.[0] || null };
  }).sort((a, b) => (b.avgR ?? -99) - (a.avgR ?? -99));
  const list = m => [...m].map(([title, ts]) => ({ title, ...stat(ts) })).sort((a, b) => b.n - a.n);
  return { read: sum(setups.map(s => s.n)), all: every.length, total: closed.length, setups, losses: list(why.loss), wins: list(why.win), quality: Object.fromEntries([...quality].map(([k, ts]) => [k, stat(ts)])) };
}

export const SETUPS = [...Object.values(ENGINES), ...CONTEXT_NAMES, ...NAMES, 'No clear setup'];
