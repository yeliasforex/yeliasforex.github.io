// GTE Auto Journal - rules and analytics. Pure functions: same code in the browser and in the tests.
// Times are UTC epoch seconds. A rule only uses information that existed at the moment it judges.
export const RULE_VERSION = 2;
export const DEFAULT_RULES = { version: 1, revengeMin: 10, revengeLot: 1.5, overtradeMult: 2, overtradeMin: 5, tiltLosses: 3, noStopSec: 60,
  maxTrades: null, maxDailyLossPct: null, maxLot: null, maxRiskPct: null, maxDrawdownPct: null, lock: false };

export const RULE_INFO = {
  revenge:        { name: 'Revenge trade',      level: 'warning', day: false, tip: 'After a loss, wait before the next entry and keep your usual size.' },
  overtrading:    { name: 'Overtrading',        level: 'warning', tip: 'Decide the number of trades before the session and stop when you reach it.' },
  tilt:           { name: 'Tilt',               level: 'urgent',  tip: 'After losses in a row, close the platform for a while. Never raise size to win it back.' },
  stop_widened:   { name: 'Stop widened',       level: 'warning', tip: 'Move a stop only to reduce risk. Decide the stop before the entry.' },
  no_stop:        { name: 'No stop loss',       level: 'urgent',  tip: 'Attach the stop to the order itself.' },
  fomo:           { name: 'Chase entry',        level: 'notice',  tip: 'If the move already happened, wait for a pull-back.' },
  averaging_down: { name: 'Averaging down',     level: 'warning', tip: 'Do not add to a losing position unless it was planned with a total risk.' },
  early_exit:     { name: 'Early exit',         level: 'notice', outcome: true, tip: 'Let the target or the stop close the trade when the reason is still valid.' },
  news:           { name: 'News entry',         level: 'notice',  tip: 'Spreads and slippage jump around major releases. Decide in advance whether you trade them.' },
  held_loser:     { name: 'Loser held long',    level: 'notice', outcome: true, tip: 'Give a losing trade a time limit as well as a price limit.' },
  max_trades:     { name: 'Trade limit passed', level: 'urgent',  limit: true, tip: 'Your own limit was passed. Stop for today.' },
  max_loss:       { name: 'Daily loss limit',   level: 'urgent',  limit: true, tip: 'Your own loss limit was reached. Stop for today.' },
  max_lot:        { name: 'Lot limit passed',   level: 'urgent',  limit: true, tip: 'Size is above your own limit.' },
  max_risk:       { name: 'Risk limit passed',  level: 'urgent',  limit: true, tip: 'This trade risks more than your own limit.' },
};
const ENTRY_RULES = ['news', 'revenge', 'overtrading', 'tilt', 'fomo', 'averaging_down', 'max_trades', 'max_loss', 'max_lot'];

// ---------- small helpers ----------
export const median = a => { if (!a.length) return null; const s = [...a].sort((x, y) => x - y), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
export const sum = a => a.reduce((x, y) => x + y, 0);
export const mean = a => a.length ? sum(a) / a.length : null;
const num = v => (v === null || v === undefined || v === '' || !Number.isFinite(+v)) ? null : +v;
export const net = t => (num(t.profit) === null ? null : num(t.profit) + (num(t.commission) || 0) + (num(t.swap) || 0));
export const rOf = t => { if (t.close_time == null) return null; const n = net(t), k = num(t.risk_money); if (n !== null && k > 0) return n / k; return num(t.r); };
const isLoss = t => { const n = net(t); if (n !== null) return n < 0; return t.r != null && t.r < 0; };
export const dayKey = (ts, offsetMin = 0) => new Date((ts + offsetMin * 60) * 1000).toISOString().slice(0, 10);
export const hourOf = (ts, offsetMin = 0) => new Date((ts + offsetMin * 60) * 1000).getUTCHours();
const dur = s => s < 90 ? `${Math.round(s)} s` : s < 5400 ? `${Math.round(s / 60)} min` : s < 129600 ? `${(s / 3600).toFixed(1)} h` : `${Math.round(s / 86400)} days`;
const isEA = t => t.source === 'ea';

export function sessionOf(ts) {
  const h = hourOf(ts);                       // UTC hours
  return h < 7 ? 'Asia' : h < 12 ? 'London' : h < 16 ? 'Overlap' : h < 21 ? 'New York' : 'Late';
}
export const styleOf = t => t.close_time == null ? 'Open' : (t.close_time - t.open_time) < 900 ? 'Scalp' : (t.close_time - t.open_time) < 86400 ? 'Intraday' : 'Swing';

// bars: [[time, open, high, low, close], ...] sorted by time
export function setupFromBars(t, bars) {
  if (!bars?.length) return {};
  const prior = bars.filter(b => b[0] + 60 <= t.open_time).slice(-60);
  if (prior.length < 30) return {};
  const hi = Math.max(...prior.map(b => b[2])), lo = Math.min(...prior.map(b => b[3])), range = hi - lo;
  if (!(range > 0)) return {};
  const move = (prior.at(-1)[4] - prior[0][1]) * t.dir;
  const broke = t.dir > 0 ? t.open_price >= hi : t.open_price <= lo;
  const setup = broke ? 'Breakout' : move > range * 0.35 ? 'Trend' : move < -range * 0.35 ? 'Counter-trend' : 'Range';
  const recent = mean(prior.slice(-15).map(b => b[2] - b[3])), base = mean(prior.map(b => b[2] - b[3]));
  const conditions = recent > base * 1.5 ? 'Volatile' : recent < base * 0.6 ? 'Quiet' : 'Normal';
  return { setup, conditions };
}

// ---------- detectors ----------
export function detect(trades, opts = {}) {
  const R = { ...DEFAULT_RULES, ...(opts.rules || {}) }, tz = opts.tzOffsetMin || 0, bars = opts.bars || {}, events = opts.events || [];
  const evBy = new Map(); for (const e of events) { if (!evBy.has(e.position_id)) evBy.set(e.position_id, []); evBy.get(e.position_id).push(e); }
  const list = [...trades].sort((a, b) => a.open_time - b.open_time || a.position_id - b.position_id);
  const byClose = list.filter(t => t.close_time != null).sort((a, b) => a.close_time - b.close_time);
  const flags = [], lossDays = new Set();
  // the balance as it stood at a past moment: today's balance minus everything closed after that moment
  const after = new Array(byClose.length + 1).fill(0);
  for (let i = byClose.length - 1; i >= 0; i--) after[i] = after[i + 1] + (net(byClose[i]) || 0);
  const add = (t, rule, evidence, extra = {}) => flags.push({ position_id: t.position_id, rule, level: extra.level || RULE_INFO[rule].level,
    confidence: extra.confidence || 'high', evidence, at: extra.at ?? t.open_time, found_late: !!t.found_late, rule_version: RULE_VERSION });
  const manualBefore = [], perDay = new Map(), dayList = [];          // dayList: days in order, each with its count
  let closedPtr = 0, lastClosed = null; const closedByDay = new Map(); let openSet = [];

  for (const t of list) {
    while (closedPtr < byClose.length && byClose[closedPtr].close_time <= t.open_time) {
      const c = byClose[closedPtr++]; if (isEA(c)) continue; lastClosed = c;
      const d = dayKey(c.close_time, tz); if (!closedByDay.has(d)) closedByDay.set(d, []); closedByDay.get(d).push(c);
    }
    openSet = openSet.filter(x => x.close_time == null || x.close_time > t.open_time);
    const today = dayKey(t.open_time, tz), human = !isEA(t);
    const di = dayList.length && dayList[dayList.length - 1] === today ? dayList.length - 1 : dayList.length;
    const prevDays = dayList.slice(Math.max(0, di - 30), di).map(d => [d, perDay.get(d)]).filter(([, n]) => n > 0);
    const history = manualBefore.slice(-200).filter(x => x.open_time >= t.open_time - 60 * 86400);
    const enough = history.length >= 30;
    const usualLot = history.length >= 5 ? median(history.map(x => x.lots).filter(v => v > 0)) : null;
    const usualPerDay = enough && prevDays.length ? median(prevDays.map(([, n]) => n)) : null;
    const todayCount = (perDay.get(today) || 0) + 1;
    const todayClosed = closedByDay.get(today) || [];

    if (human) {
      if (lastClosed && isLoss(lastClosed) && t.open_time - lastClosed.close_time <= R.revengeMin * 60) {
        const base = usualLot ?? lastClosed.lots, ratio = base > 0 && t.lots > 0 ? t.lots / base : null;
        if (ratio !== null && ratio >= R.revengeLot - 1e-9)
          add(t, 'revenge', `Opened ${dur(t.open_time - lastClosed.close_time)} after a loss with ${ratio.toFixed(1)}x ${usualLot ? 'your usual' : 'the previous'} lot`,
            { confidence: ratio >= 2 && t.open_time - lastClosed.close_time <= 300 ? 'high' : 'medium' });
      }
      const cap = Math.max(R.overtradeMin, usualPerDay ? Math.ceil(R.overtradeMult * usualPerDay) : R.overtradeMin * R.overtradeMult);
      if (todayCount === Math.floor(cap) + 1 || (todayCount > cap && todayCount % 5 === 0))
        add(t, 'overtrading', `Trade ${todayCount} today; ${usualPerDay ? `your usual is ${usualPerDay}` : 'default limit (not enough history yet)'}`,
          { confidence: usualPerDay ? 'high' : 'medium' });
      const run = todayClosed.slice(-R.tiltLosses);
      if (run.length === R.tiltLosses && run.every(isLoss) && t.lots > 0 && t.lots > run[0].lots * 1.001 && t.lots >= run.at(-1).lots)
        add(t, 'tilt', `${R.tiltLosses} losses in a row, lot raised from ${run[0].lots} to ${t.lots}`);
      const losing = openSet.find(x => x.symbol === t.symbol && x.dir === t.dir && x.open_time < t.open_time - 5 &&
        (t.open_price - x.open_price) * x.dir < 0 &&
        Math.abs(t.open_price - x.open_price) > 0.25 * (x.sl_open ? Math.abs(x.open_price - x.sl_open) : x.open_price * 0.001));
      if (losing) add(t, 'averaging_down', `Added to a ${t.symbol} ${t.dir > 0 ? 'buy' : 'sell'} that was losing`);
      const b = bars[t.position_id];
      if (b?.length) {
        const prior = b.filter(x => x[0] + 60 <= t.open_time);
        if (prior.length >= 60) {
          const chunks = []; for (let i = prior.length - 15; i >= 15; i -= 15) { const c = prior.slice(i - 15, i); chunks.push(Math.max(...c.map(x => x[2])) - Math.min(...c.map(x => x[3]))); }
          const normal = median(chunks), last = prior.slice(-15), move = (last.at(-1)[4] - last[0][1]) * t.dir;
          if (normal > 0 && move > 2 * normal) add(t, 'fomo', `Entered after a ${(move / normal).toFixed(1)}x normal 15-minute move`, { confidence: move > 3 * normal ? 'high' : 'medium' });
        }
      }
      if (t.news_event) add(t, 'news', `Entered within 5 minutes of major news: ${t.news_event}`);
      if (R.maxTrades && todayCount === R.maxTrades + 1) add(t, 'max_trades', `Trade ${todayCount} today; your limit is ${R.maxTrades}`);
      if (R.maxLot && t.lots > R.maxLot + 1e-9) add(t, 'max_lot', `Lot ${t.lots}; your limit is ${R.maxLot}`);
      const balNow = opts.balance > 0 ? opts.balance - after[closedPtr] : null;
      if (R.maxDailyLossPct && balNow > 0) {
        const lost = -sum(todayClosed.map(x => net(x) || 0)), pct = 100 * lost / (balNow + Math.max(lost, 0));
        if (pct >= R.maxDailyLossPct && !lossDays.has(today)) { lossDays.add(today);
          add(t, 'max_loss', `Opened after losing ${pct.toFixed(1)}% today; your limit is ${R.maxDailyLossPct}%`); }
      }
    }

    // stop rules and risk (stops are judged for hand-made trades; an EA manages its own)
    if (human) {
      const ev = (evBy.get(t.position_id) || []).filter(e => e.kind === 'sl').sort((a, b) => a.at - b.at);
      let stop = num(t.sl_open) || 0, widened = null;
      for (const e of ev) {
        const v = num(e.value) || 0;
        if (stop && (!v || (v - stop) * t.dir < -1e-9)) { widened = { from: stop, to: v, at: e.at }; break; }
        if (v) stop = v;
      }
      if (!widened && !ev.length && t.sl_open && t.sl_last && (t.sl_last - t.sl_open) * t.dir < -1e-9) widened = { from: t.sl_open, to: t.sl_last, at: t.close_time ?? t.open_time };
      if (widened) add(t, 'stop_widened', widened.to ? `Stop moved from ${widened.from} to ${widened.to}, further from entry` : 'Stop loss removed', { at: widened.at });
      if (!num(t.sl_open)) {
        const first = ev.find(e => num(e.value));
        const end = t.close_time ?? opts.now ?? Math.floor(Date.now() / 1000);
        if (t.found_late || t.estimated) { if (!num(t.sl_last) && !first) add(t, 'no_stop', 'No stop at entry or at exit', { level: 'notice', confidence: 'medium' }); }
        else if (!first && !num(t.sl_last) && end - t.open_time >= R.noStopSec) add(t, 'no_stop', t.close_time ? 'No stop loss was ever set' : `No stop ${dur(end - t.open_time)} after entry`);
        else if (first && first.at - t.open_time > R.noStopSec) add(t, 'no_stop', `Stop added only after ${dur(first.at - t.open_time)}`, { at: t.open_time + R.noStopSec });
      }
      const bal = opts.balance > 0 ? opts.balance - after[closedPtr] : null;
      if (R.maxRiskPct && bal > 0 && t.risk_money > 0 && 100 * t.risk_money / bal > R.maxRiskPct * 1.02)
        add(t, 'max_risk', `Risk ${(100 * t.risk_money / bal).toFixed(1)}%; your limit is ${R.maxRiskPct}%`);
    }
    if (dayList[dayList.length - 1] !== today) dayList.push(today);
    perDay.set(today, todayCount - (human ? 0 : 1));
    if (human) { manualBefore.push(t); openSet.push(t); }
  }

  // rules judged at the exit
  const winnersSoFar = [];
  for (const t of byClose) {
    if (isEA(t)) continue;
    const held = t.close_time - t.open_time;
    if (isLoss(t) && winnersSoFar.length >= 10) {
      const usual = median(winnersSoFar.slice(-50));
      if (usual > 0 && held > 2 * usual && held > 300) add(t, 'held_loser', `Held ${dur(held)}; your winners usually last ${dur(usual)}`, { at: t.close_time });
    }
    if ((net(t) ?? t.r ?? 0) > 0) winnersSoFar.push(held);
    const b = bars[t.position_id];
    if (b?.length && t.tp && t.close_reason !== 'tp' && t.close_reason !== 'sl' && t.manual_close) {
      const hit = b.find(x => x[0] >= t.close_time && (t.dir > 0 ? x[2] >= t.tp : x[3] <= t.tp));
      const stopHit = b.find(x => x[0] >= t.close_time && t.sl_last && (t.dir > 0 ? x[3] <= t.sl_last : x[2] >= t.sl_last));
      if (hit && (!stopHit || hit[0] < stopHit[0])) add(t, 'early_exit', `Closed before the target; price reached it ${dur(hit[0] - t.close_time)} later`, { at: t.close_time });
    }
  }
  return flags.sort((a, b) => a.at - b.at);
}

// flags the user rejected stay visible but do not count
export const counts = f => f.answer !== 'planned' && f.answer !== 'wrong';
// Some rules can only fire on a losing (or a cut-short) trade, so their money total would be true by definition.
// They are reported and graded, but left out of cost figures and the clean-versus-flagged comparison.
export const priced = f => counts(f) && !RULE_INFO[f.rule]?.outcome;
export function mergeFlags(computed, stored = []) {
  const key = f => f.position_id + ':' + f.rule, m = new Map(computed.map(f => [key(f), { ...f }]));
  for (const s of stored) { const k = key(s); if (m.has(k)) Object.assign(m.get(k), { id: s.id, answer: s.answer }); else if (RULE_INFO[s.rule] && s.evidence !== null) m.set(k, { confidence: 'high', ...s }); }
  return [...m.values()].sort((a, b) => a.at - b.at);
}

// ---------- grades and score ----------
export const CAP = { urgent: 54, warning: 69, notice: 84 };
export const letter = g => g == null ? '-' : g >= 85 ? 'A' : g >= 70 ? 'B' : g >= 55 ? 'C' : g >= 40 ? 'D' : 'F';
export function gradeTrade(t, flags, ctx) {
  if (t.close_time == null) return { grade: null, parts: [], cap: null };
  const mine = flags.filter(counts), has = r => mine.some(f => f.rule === r), parts = [];
  const part = (name, max, got, known = true, why = '') => parts.push({ name, max, got: known ? got : null, why });
  const unknownStop = !num(t.sl_open) && (t.found_late || t.estimated) && num(t.sl_last);
  part('Stop set and not widened', 30, (num(t.sl_open) || num(t.sl_last)) && !has('stop_widened') && !has('no_stop') ? 30 : 0, !unknownStop, unknownStop ? 'Stop timing unknown' : '');
  const limitPct = ctx.rules?.maxRiskPct, risk = num(t.risk_money);
  if (!num(t.sl_open) && !unknownStop) part('Risk', 25, 0, true, 'No stop, so the risk was open');
  else if (limitPct && ctx.balance > 0 && risk > 0) part('Risk within your limit', 25, has('max_risk') || has('max_lot') ? 0 : 25);
  else if (risk > 0 && ctx.usualRisk > 0) part('Risk close to your usual', 25, risk <= ctx.usualRisk * 1.5 && !has('max_lot') ? 25 : 0);
  else part('Risk', 25, 0, has('max_lot'), 'Risk unknown');
  part('No behaviour flag at entry', 25, mine.some(f => ENTRY_RULES.includes(f.rule)) ? 0 : 25);
  const r = rOf(t), beyond = r !== null && r < -1.15;
  part('Exit within the plan', 20, has('early_exit') || has('held_loser') || beyond ? 0 : 20, true, beyond ? 'Loss larger than the planned risk' : '');
  const known = parts.filter(p => p.got !== null);
  const raw = Math.round(100 * sum(known.map(p => p.got)) / sum(known.map(p => p.max)));
  // A habit caps the grade, however tidy the rest was: urgent -> D at best, warning -> C, a note at entry -> B.
  // Rules that only describe how a trade ended (early exit, long-held loser) already cost the exit points.
  let cap = null;
  for (const f of mine) { if (RULE_INFO[f.rule]?.outcome) continue; const max = CAP[f.level] ?? 100; if (max < raw && (!cap || max < cap.max)) cap = { max, rule: f.rule }; }
  return { grade: cap ? cap.max : raw, parts, cap };
}

export function disciplineScore(enriched, flags, tz = 0) {
  const last = enriched.filter(t => t.grade != null && !isEA(t)).slice(-20);
  if (!last.length) return null;
  const ids = new Set(last.map(t => t.position_id));
  const broken = new Set(flags.filter(f => counts(f) && RULE_INFO[f.rule]?.limit && ids.has(f.position_id)).map(f => f.rule + dayKey(f.at, tz)));
  return Math.max(0, Math.min(100, Math.round(mean(last.map(t => t.grade)) - 5 * broken.size)));
}

// ---------- analytics ----------
export function stats(trades) {
  const c = trades.filter(t => t.close_time != null).sort((a, b) => a.close_time - b.close_time);
  const money = c.length > 0 && c.every(t => net(t) !== null);
  const val = t => money ? net(t) : (rOf(t) ?? 0);
  const wins = c.filter(t => val(t) > 0), losses = c.filter(t => val(t) < 0);
  const gw = sum(wins.map(val)), gl = -sum(losses.map(val));
  let eq = 0, peak = 0, dd = 0, ws = 0, ls = 0, maxW = 0, maxL = 0; const curve = [];
  for (const t of c) { eq += val(t); peak = Math.max(peak, eq); dd = Math.max(dd, peak - eq); curve.push([t.close_time, eq]);
    if (val(t) > 0) { ws++; ls = 0; } else if (val(t) < 0) { ls++; ws = 0; } maxW = Math.max(maxW, ws); maxL = Math.max(maxL, ls); }
  const rs = c.map(rOf).filter(v => v !== null);
  return { n: c.length, money, net: sum(c.map(val)), wins: wins.length, losses: losses.length, winRate: c.length ? wins.length / c.length : null,
    avgWin: mean(wins.map(val)), avgLoss: mean(losses.map(val)), profitFactor: gl > 0 ? gw / gl : (gw > 0 ? Infinity : null),
    expectancyR: mean(rs), totalR: rs.length ? sum(rs) : null, rKnown: rs.length, maxDrawdown: dd, maxWinStreak: maxW, maxLossStreak: maxL, curve };
}

export function mistakeCost(enriched, flags) {
  const byId = new Map(enriched.map(t => [t.position_id, t])), rules = new Map(), all = new Set();
  for (const f of flags) {
    if (!priced(f)) continue; const t = byId.get(f.position_id); if (!t || t.close_time == null) continue;
    if (!rules.has(f.rule)) rules.set(f.rule, new Set()); rules.get(f.rule).add(t.position_id); all.add(t.position_id);
  }
  const agg = ids => { const ts = [...ids].map(i => byId.get(i)); const money = ts.every(t => net(t) !== null);
    return { n: ts.length, net: money ? sum(ts.map(net)) : null, r: sum(ts.map(t => rOf(t) ?? 0)), wins: ts.filter(t => (net(t) ?? rOf(t) ?? 0) > 0).length, ids: [...ids] }; };
  return { total: agg(all), rules: [...rules].map(([rule, ids]) => ({ rule, name: RULE_INFO[rule].name, ...agg(ids) })).sort((a, b) => (a.net ?? a.r) - (b.net ?? b.r)) };
}

export function twoCurves(enriched, flags) {
  const bad = new Set(flags.filter(priced).map(f => f.position_id));
  const c = enriched.filter(t => t.close_time != null && !isEA(t)).sort((a, b) => a.close_time - b.close_time);
  const money = c.every(t => net(t) !== null); let a = 0, b = 0, na = 0, nb = 0; const clean = [], flagged = [];
  for (const t of c) { const v = money ? net(t) : (rOf(t) ?? 0); if (bad.has(t.position_id)) { b += v; nb++; } else { a += v; na++; } clean.push([t.close_time, a]); flagged.push([t.close_time, b]); }
  return { money, clean, flagged, cleanTotal: a, flaggedTotal: b, cleanN: na, flaggedN: nb };
}

export function groupBy(enriched, keyFn, minSample = 10) {
  const m = new Map();
  for (const t of enriched) { if (t.close_time == null) continue; const k = keyFn(t); if (k == null) continue; if (!m.has(k)) m.set(k, []); m.get(k).push(t); }
  return [...m].map(([key, ts]) => { const s = stats(ts); return { key, n: s.n, net: s.net, winRate: s.winRate, expectancyR: s.expectancyR, enough: s.n >= minSample, ids: ts.map(t => t.position_id) }; });
}

export function calendar(enriched, flags, tz = 0) {
  const days = new Map();
  for (const t of enriched) { if (t.close_time == null) continue; const d = dayKey(t.close_time, tz); if (!days.has(d)) days.set(d, []); days.get(d).push(t); }
  const perTrade = new Map(); for (const f of flags) if (counts(f)) perTrade.set(f.position_id, (perTrade.get(f.position_id) || 0) + 1);
  return new Map([...days].sort().map(([d, ts]) => { const ids = new Set(ts.map(t => t.position_id));
    return [d, { day: d, n: ts.length, net: stats(ts).net, flags: sum(ts.map(t => perTrade.get(t.position_id) || 0)), grade: mean(ts.map(t => t.grade).filter(g => g != null)), ids: [...ids] }]; }));
}

export function focus(enriched, flags, now, tz = 0) {
  const since = now - 30 * 86400, recent = enriched.filter(t => t.open_time >= since);
  const cost = mistakeCost(recent, flags).rules.filter(r => (r.net ?? r.r) < 0);
  if (!cost.length) return null;
  const top = cost[0], mine = flags.filter(f => counts(f) && f.rule === top.rule);
  const lastBad = mine.length ? Math.max(...mine.map(f => f.at)) : null;
  const days = new Set(enriched.filter(t => lastBad === null || t.open_time > lastBad).map(t => dayKey(t.open_time, tz)));
  if (lastBad !== null) days.delete(dayKey(lastBad, tz));
  return { rule: top.rule, name: top.name, n: top.n, net: top.net, r: top.r, tip: RULE_INFO[top.rule].tip, cleanDays: Math.min(days.size, 10), goalDays: 10 };
}

export function weeklyReport(enriched, flags, now, tz = 0) {
  const from = now - 7 * 86400, wk = enriched.filter(t => t.close_time != null && t.close_time > from && t.close_time <= now);
  if (!wk.length) return null;
  const s = stats(wk), ids = new Set(wk.map(t => t.position_id)), wf = flags.filter(f => ids.has(f.position_id));
  const cost = mistakeCost(wk, wf).rules, grade = mean(wk.map(t => t.grade).filter(g => g != null));
  const parts = new Map(); for (const t of wk) for (const p of t.parts || []) if (p.got !== null) { const x = parts.get(p.name) || [0, 0]; parts.set(p.name, [x[0] + p.got, x[1] + p.max]); }
  const best = [...parts].map(([name, [g, m]]) => ({ name, pct: Math.round(100 * g / m) })).sort((a, b) => b.pct - a.pct)[0];
  const worst = cost[0] || null;
  return { from, to: now, stats: s, grade: grade === null ? null : Math.round(grade),
    strength: best && best.pct >= 60 ? `${best.name}: ${best.pct}% of the points` : 'No clear strength this week yet',
    mistake: worst ? `${worst.name}: ${worst.n} trade${worst.n > 1 ? 's' : ''}` : 'No behaviour flags this week',
    mistakeRule: worst?.rule || null, mistakeNet: worst ? worst.net : null,
    action: worst ? RULE_INFO[worst.rule].tip : 'Keep the same routine next week.' };
}

// what happened when a person closed or changed an EA trade: replay the original stop and target on the bars after the close
export function interference(enriched, bars) {
  const out = [];
  for (const t of enriched) {
    if (!(isEA(t) || t.magic > 0) || !t.manual_close || t.close_time == null || !t.sl_last || !t.tp) continue;
    const b = (bars[t.position_id] || []).filter(x => x[0] >= t.close_time), risk = Math.abs(t.open_price - (t.sl_open || t.sl_last));
    let planned = null;
    for (const x of b) { const s = t.dir > 0 ? x[3] <= t.sl_last : x[2] >= t.sl_last, g = t.dir > 0 ? x[2] >= t.tp : x[3] <= t.tp;
      if (s) { planned = (t.sl_last - t.open_price) * t.dir / risk; break; } if (g) { planned = (t.tp - t.open_price) * t.dir / risk; break; } }
    out.push({ position_id: t.position_id, actualR: rOf(t), plannedR: risk > 0 ? planned : null });
  }
  const done = out.filter(o => o.plannedR !== null && o.actualR !== null);
  return { trades: out, resolved: done.length, differenceR: done.length ? sum(done.map(o => o.actualR - o.plannedR)) : null };
}

export function executionCosts(enriched) {
  return groupBy(enriched, t => t.symbol, 1).map(g => { const ids = new Set(g.ids), ts = enriched.filter(t => ids.has(t.position_id));
    return { symbol: g.key, n: g.n, spread: mean(ts.map(t => num(t.spread_points)).filter(v => v !== null)), slip: mean(ts.map(t => num(t.slip_points)).filter(v => v !== null)),
      commission: sum(ts.map(t => num(t.commission) || 0)), swap: sum(ts.map(t => num(t.swap) || 0)) }; });
}

// replay recorded bars with another target (and optional break-even). If a bar touches both, the stop is assumed first.
export function exitLab(enriched, bars, { targetR = 2, breakEvenR = null } = {}) {
  const rows = [];
  for (const t of enriched) {
    const b = (bars[t.position_id] || []).filter(x => x[0] + 59 >= t.open_time), sl = num(t.sl_open);
    if (!b.length || !sl || t.close_time == null || rOf(t) === null) continue;
    const risk = Math.abs(t.open_price - sl); if (!(risk > 0)) continue;
    let stop = sl, res = null;
    for (const x of b) {
      const adverse = t.dir > 0 ? x[3] : x[2], favour = t.dir > 0 ? x[2] : x[3];
      if ((adverse - stop) * t.dir <= 0) { res = (stop - t.open_price) * t.dir / risk; break; }
      if ((favour - t.open_price) * t.dir / risk >= targetR) { res = targetR; break; }
      if (breakEvenR !== null && (favour - t.open_price) * t.dir / risk >= breakEvenR) stop = t.open_price;
    }
    if (res !== null) rows.push({ position_id: t.position_id, actual: rOf(t), test: res });
  }
  return { n: rows.length, actualR: sum(rows.map(r => r.actual)), testR: sum(rows.map(r => r.test)), enough: rows.length >= 30,
    skipped: enriched.filter(t => t.close_time != null).length - rows.length, rows };
}

export function seeded(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
export function riskOfRuin(rs, { riskPct = 1, trades = 200, runs = 2000, ddLimitPct = 20, seed = 7 } = {}) {
  if (rs.length < 10) return null;
  const rnd = seeded(seed), ends = [], dds = []; let hit = 0; const sample = [];
  for (let i = 0; i < runs; i++) {
    let eq = 1, peak = 1, dd = 0; const path = i < 30 ? [1] : null;
    for (let k = 0; k < trades; k++) { eq = Math.max(0, eq * (1 + (riskPct / 100) * rs[Math.floor(rnd() * rs.length)])); peak = Math.max(peak, eq); dd = Math.max(dd, 1 - eq / peak); if (path) path.push(eq); }
    ends.push(eq); dds.push(dd); if (dd * 100 >= ddLimitPct) hit++; if (path) sample.push(path);
  }
  const pct = (a, p) => [...a].sort((x, y) => x - y)[Math.min(a.length - 1, Math.floor(p * a.length))];
  return { chance: hit / runs, medianEnd: pct(ends, 0.5), lowEnd: pct(ends, 0.05), highEnd: pct(ends, 0.95), typicalDD: pct(dds, 0.5), badDD: pct(dds, 0.95), sample, n: rs.length };
}

export function setupHealth(enriched) {
  return groupBy(enriched, t => t.labels?.setup || null, 1).map(g => {
    const ids = new Set(g.ids), rs = enriched.filter(t => ids.has(t.position_id)).sort((a, b) => a.close_time - b.close_time).map(rOf).filter(v => v !== null);
    if (rs.length < 40) return { setup: g.key, n: rs.length, status: 'Too few trades' };
    const early = mean(rs.slice(0, -20)), late = mean(rs.slice(-20));
    return { setup: g.key, n: rs.length, early, late, status: early >= 0.1 && late < 0 ? 'Weakening' : late > early + 0.15 ? 'Improving' : 'Steady' };
  });
}

// how far the balance now sits below its highest point (closed trades only; deposits and withdrawals are not known)
export function drawdownNow(trades, balance) {
  if (!(balance > 0)) return null;
  const done = trades.filter(t => t.close_time != null && net(t) !== null).sort((a, b) => a.close_time - b.close_time);
  let bal = balance - sum(done.map(net)), peak = bal;
  for (const t of done) { bal += net(t); peak = Math.max(peak, bal); }
  return peak > 0 ? Math.max(0, 100 * (peak - balance) / peak) : null;
}

// today's live level for the home screen and the panel
export function riskMeter(enriched, flags, now, opts = {}) {
  const tz = opts.tzOffsetMin || 0, R = { ...DEFAULT_RULES, ...(opts.rules || {}) }, d = dayKey(now, tz);
  const today = enriched.filter(t => dayKey(t.open_time, tz) === d && !isEA(t)), done = today.filter(t => t.close_time != null);
  const lost = Math.max(0, -sum(done.map(t => net(t) || 0))), lossPct = opts.balance > 0 ? 100 * lost / (opts.balance + lost) : null;
  const ids = new Set(today.map(t => t.position_id)), mine = flags.filter(f => counts(f) && ids.has(f.position_id));
  const reasons = []; let level = 0; const raise = (l, why) => { level = Math.max(level, l); reasons.push(why); };
  if (R.maxDailyLossPct && lossPct !== null) { if (lossPct >= R.maxDailyLossPct) raise(2, 'Daily loss limit reached'); else if (lossPct >= 0.6 * R.maxDailyLossPct) raise(1, 'Daily loss limit more than 60% used'); }
  if (R.maxTrades) { if (today.length >= R.maxTrades) raise(today.length > R.maxTrades ? 2 : 1, 'Trade limit reached'); }
  if (mine.some(f => f.level === 'urgent')) raise(2, 'An urgent flag today'); else if (mine.some(f => f.level === 'warning')) raise(1, 'A warning today');
  const ddPct = drawdownNow(enriched, opts.balance);
  if (R.maxDrawdownPct && ddPct !== null) { if (ddPct >= R.maxDrawdownPct) raise(2, 'Total drawdown limit reached'); else if (ddPct >= 0.6 * R.maxDrawdownPct) raise(1, 'Total drawdown limit more than 60% used'); }
  let streak = 0; for (const t of [...done].reverse()) { if (isLoss(t)) streak++; else break; } if (streak >= 2) raise(1, `${streak} losses in a row`);
  return { level: ['green', 'amber', 'red'][level], reasons, trades: today.length, lossPct, flags: mine.length, maxTrades: R.maxTrades, maxDailyLossPct: R.maxDailyLossPct, ddPct, maxDrawdownPct: R.maxDrawdownPct };
}

// lot for a chosen risk, plus what rule the entry would break. moneyPerPoint = value of a 1.0 price move for 1.00 lot.
export function preTrade({ balance, riskPct, entry, stop, moneyPerPoint, lotStep = 0.01, rules = {}, enriched = [], now, tzOffsetMin = 0 }) {
  const dist = Math.abs(entry - stop);
  if (!(balance > 0 && riskPct > 0 && dist > 0 && moneyPerPoint > 0)) return { ok: false, warnings: ['Fill balance, risk, entry and stop'] };
  const raw = balance * riskPct / 100 / (dist * moneyPerPoint), lot = Math.max(0, Math.floor(raw / lotStep + 1e-9) * lotStep), warnings = [];
  const R = { ...DEFAULT_RULES, ...rules };
  if (lot < lotStep) warnings.push('The smallest lot would risk more than you chose');
  if (R.maxRiskPct && riskPct > R.maxRiskPct) warnings.push(`Above your risk limit of ${R.maxRiskPct}%`);
  if (R.maxLot && lot > R.maxLot) warnings.push(`Above your lot limit of ${R.maxLot}`);
  if (now) {
    const probe = { position_id: -1, symbol: '?', dir: entry > stop ? 1 : -1, lots: +lot.toFixed(2), open_time: now, close_time: null, open_price: entry, sl_open: stop, sl_last: stop, source: 'desktop' };
    for (const f of detect([...enriched, probe], { rules: R, now, tzOffsetMin, balance })) if (f.position_id === -1) warnings.push(`${RULE_INFO[f.rule].name}: ${f.evidence}`);
  }
  return { ok: true, lot: +lot.toFixed(2), riskMoney: +(lot * dist * moneyPerPoint).toFixed(2), warnings };
}

// ---------- one call for the whole journal ----------
export function analyze(data, opts = {}) {
  const rules = { ...DEFAULT_RULES, ...(data.rules || {}), ...(opts.rules || {}) }, tz = opts.tzOffsetMin || 0, bars = data.bars || {};
  const now = opts.now ?? Math.floor(Date.now() / 1000), balance = num(data.account?.balance);
  const trades = [...(data.trades || [])].sort((a, b) => a.open_time - b.open_time);
  const flags = mergeFlags(detect(trades, { rules, tzOffsetMin: tz, bars, events: data.events || [], now, balance }), data.flags || []);
  const byId = new Map(); for (const f of flags) { if (!byId.has(f.position_id)) byId.set(f.position_id, []); byId.get(f.position_id).push(f); }
  const risks = [];
  const enriched = trades.map(t => {
    const mine = byId.get(t.position_id) || [], usualRisk = median(risks.slice(-50));
    const g = gradeTrade(t, mine, { rules, balance, usualRisk }); if (t.risk_money > 0) risks.push(+t.risk_money);
    const auto = { source: t.source, style: styleOf(t), session: sessionOf(t.open_time), ...setupFromBars(t, bars[t.position_id]),
      quality: mine.filter(counts).some(f => RULE_INFO[f.rule].limit) ? 'Rule-breaking' : mine.some(counts) ? 'Flagged' : 'Clean' };
    return { ...t, net: net(t), r: rOf(t), flags: mine, grade: g.grade, parts: g.parts, cap: g.cap, labels: { ...auto, ...(t.labels || {}) } };
  });
  return { rules, now, tz, balance, trades: enriched, flags,
    score: disciplineScore(enriched, flags, tz), stats: stats(enriched), cost: mistakeCost(enriched, flags), curves: twoCurves(enriched, flags),
    calendar: calendar(enriched, flags, tz), focus: focus(enriched, flags, now, tz), week: weeklyReport(enriched, flags, now, tz),
    meter: riskMeter(enriched, flags, now, { rules, tzOffsetMin: tz, balance }), interference: interference(enriched, bars), costs: executionCosts(enriched), health: setupHealth(enriched) };
}
