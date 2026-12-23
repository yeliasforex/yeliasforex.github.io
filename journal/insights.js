// GTE Auto Journal - deeper patterns. Pure functions over the enriched trades from engine.js.
// Averages are in R (result divided by the risk taken), so trades of different size can be compared.
// A suggestion is only made when there are enough trades and the gap is larger than ordinary chance would often produce.
import { counts, priced, dayKey, hourOf, mean, sum, median, RULE_INFO } from './engine.js';

const DAY = 86400;
const hand = ts => ts.filter(t => t.source !== 'ea').sort((a, b) => a.open_time - b.open_time || a.position_id - b.position_id);
const done = ts => hand(ts).filter(t => t.close_time != null);
const rs = ts => ts.map(t => t.r).filter(v => v != null && Number.isFinite(v));
const result = t => t.net ?? t.r ?? 0;
const group = ts => { const r = rs(ts); return { n: ts.length, rN: r.length, avgR: mean(r), totalR: r.length ? sum(r) : null, winRate: ts.length ? ts.filter(t => result(t) > 0).length / ts.length : null, ids: ts.map(t => t.position_id) }; };

// How sure can we be that two groups really differ? gap divided by its standard error.
export function evidence(a, b) {
  if (a.length < 2 || b.length < 2) return { z: 0, word: 'too few trades' };
  const v = x => { const m = mean(x); return sum(x.map(y => (y - m) ** 2)) / (x.length - 1); };
  const se = Math.sqrt(v(a) / a.length + v(b) / b.length), z = se > 0 ? Math.abs(mean(a) - mean(b)) / se : 0;
  return { z, word: z >= 2.8 ? 'strong pattern' : z >= 2 ? 'likely pattern' : 'could be chance' };
}

// trades opened in the last `days` days, and the same length of time before that. days = 0 means everything.
export function period(trades, flags, now, days) {
  const pick = (from, to) => { const t = trades.filter(x => x.open_time > from && x.open_time <= to), ids = new Set(t.map(x => x.position_id)); return { trades: t, flags: flags.filter(f => ids.has(f.position_id)) }; };
  if (!days) return { now: { trades, flags }, prev: null };
  return { now: pick(now - days * DAY, Infinity), prev: pick(now - 2 * days * DAY, now - days * DAY) };
}

// each habit beside the trades with no flag at all
export function habitReport(trades, flags) {
  const closed = done(trades), byId = new Map(closed.map(t => [t.position_id, t])), bad = new Set(flags.filter(priced).map(f => f.position_id));
  const clean = group(closed.filter(t => !bad.has(t.position_id))), rules = new Map();
  for (const f of flags) { if (!priced(f) || !byId.has(f.position_id)) continue; if (!rules.has(f.rule)) rules.set(f.rule, new Set()); rules.get(f.rule).add(f.position_id); }
  const rows = [...rules].map(([rule, ids]) => {
    const ts = [...ids].map(i => byId.get(i)), g = group(ts), r = rs(ts), money = ts.every(t => t.net != null);
    const gapR = g.avgR != null && clean.avgR != null ? (g.avgR - clean.avgR) * g.rN : null;
    return { rule, name: RULE_INFO[rule].name, ...g, net: money ? sum(ts.map(t => t.net)) : null, worstR: r.length ? Math.min(...r) : null, gapR, evidence: evidence(r, rs(closed.filter(t => !bad.has(t.position_id)))).word };
  }).sort((a, b) => (a.net ?? a.totalR ?? 0) - (b.net ?? b.totalR ?? 0));
  const flagged = group(closed.filter(t => bad.has(t.position_id)));
  return { clean, flagged, rows };
}

// six sides of behaviour, each 0..100 (share of trades or days that were handled well)
const SIDES = [
  ['Stops', 'trade', ['no_stop', 'stop_widened'], 'Trades with a stop that was never widened'],
  ['Sizing', 'trade', ['max_lot', 'max_risk', 'averaging_down'], 'Trades sized inside your limits, without adding to losers'],
  ['Patience', 'trade', ['revenge', 'tilt', 'fomo'], 'Entries that were not revenge, tilt or chasing'],
  ['Pace', 'day', ['overtrading', 'max_trades'], 'Days without overtrading'],
  ['Exits', 'trade', ['early_exit', 'held_loser'], 'Trades not cut early or held too long'],
  ['Limits', 'day', ['max_loss', 'max_trades', 'max_lot', 'max_risk'], 'Days without breaking your own limits'],
];
export function profile(trades, flags, tz = 0) {
  const closed = done(trades); if (closed.length < 5) return null;
  const by = new Map(); for (const f of flags) if (counts(f)) { if (!by.has(f.position_id)) by.set(f.position_id, new Set()); by.get(f.position_id).add(f.rule); }
  const days = new Map(); for (const t of closed) { const d = dayKey(t.open_time, tz); if (!days.has(d)) days.set(d, []); days.get(d).push(t); }
  return SIDES.map(([name, unit, rules, meaning]) => {
    const hit = t => rules.some(r => by.get(t.position_id)?.has(r));
    const total = unit === 'trade' ? closed.length : days.size;
    const badOnes = unit === 'trade' ? closed.filter(hit) : [...days.values()].filter(ts => ts.some(hit));
    return { name, meaning, unit, score: Math.round(100 * (1 - badOnes.length / total)), bad: badOnes.length, total, ids: (unit === 'trade' ? badOnes : badOnes.flat().filter(hit)).map(t => t.position_id) };
  });
}

// for every hand-made trade: the last result already known when it was opened
function withPrevious(trades) {
  const list = hand(trades), closes = list.filter(t => t.close_time != null).sort((a, b) => a.close_time - b.close_time);
  let i = 0, prev = null;
  return list.map(t => { while (i < closes.length && closes[i].close_time <= t.open_time) prev = closes[i++]; return [t, prev]; });
}

export function afterLoss(trades, tz = 0) {
  const buckets = [['Under 5 min', 0, 300], ['5 to 15 min', 300, 900], ['15 to 60 min', 900, 3600], ['Over an hour', 3600, Infinity]].map(([label, lo, hi]) => ({ label, lo, hi, ts: [] }));
  const win = [];
  for (const [t, p] of withPrevious(trades)) {
    if (t.close_time == null || !p || dayKey(p.close_time, tz) !== dayKey(t.open_time, tz)) continue;
    if (result(p) < 0) { const wait = t.open_time - p.close_time; buckets.find(b => wait >= b.lo && wait < b.hi)?.ts.push(t); } else if (result(p) > 0) win.push(t);
  }
  return { buckets: buckets.map(b => ({ label: b.label, ...group(b.ts) })), afterWin: group(win) };
}

function numbered(trades, tz) {
  const n = new Map();
  return done(trades).map(t => { const d = dayKey(t.open_time, tz), k = (n.get(d) || 0) + 1; n.set(d, k); return [t, k]; });
}
export function byTradeNumber(trades, tz = 0, top = 7) {
  const list = numbered(trades, tz);
  return Array.from({ length: top }, (_, i) => { const k = i + 1, ts = list.filter(([, n]) => k === top ? n >= top : n === k).map(([t]) => t); return { label: k === top ? `${top}th+` : ['1st', '2nd', '3rd'][i] || `${k}th`, ...group(ts) }; });
}

export function heat(trades, tz = 0) {
  const cells = new Map(), hours = new Set(), days = new Set();
  for (const t of done(trades)) {
    const d = new Date((t.open_time + tz * 60) * 1000), wd = (d.getUTCDay() + 6) % 7, h = hourOf(t.open_time, tz), k = wd + ':' + h;
    if (!cells.has(k)) cells.set(k, []); cells.get(k).push(t); hours.add(h); days.add(wd);
  }
  if (!cells.size) return null;
  return { hours: [...hours].sort((a, b) => a - b), days: [...days].sort((a, b) => a - b), cell: Object.fromEntries([...cells].map(([k, ts]) => [k, group(ts)])) };
}

// how far trades went in your favour and against you before they ended
export function excursion(trades) {
  const pts = done(trades).filter(t => t.r != null && t.risk_money > 0 && t.mfe_money != null && t.mae_money != null)
    .map(t => ({ id: t.position_id, r: t.r, mfe: Math.max(0, t.mfe_money / t.risk_money), mae: Math.min(0, t.mae_money / t.risk_money) }));
  if (pts.length < 10) return { n: pts.length, points: pts };
  const winners = pts.filter(p => p.r > 0), losers = pts.filter(p => p.r < 0), gave = losers.filter(p => p.mfe >= 1);
  return { n: pts.length, points: pts, captured: mean(winners.filter(p => p.mfe > 0).map(p => Math.min(1, p.r / p.mfe))), winnerHeat: median(winners.map(p => p.mae)),
    gaveBack: gave.length, losers: losers.length, gaveBackIds: gave.map(p => p.id) };
}

export function histogram(trades) {
  const edges = [-2, -1.5, -1, -0.5, 0, 0.5, 1, 1.5, 2], closed = done(trades).filter(t => t.r != null);
  const bins = Array.from({ length: edges.length + 1 }, (_, i) => ({ lo: i ? edges[i - 1] : -Infinity, hi: edges[i] ?? Infinity, ids: [] }));
  for (const t of closed) bins.find(b => t.r >= b.lo && t.r < b.hi).ids.push(t.position_id);
  return { n: closed.length, bins: bins.map(b => ({ ...b, n: b.ids.length, label: b.lo === -Infinity ? `below ${b.hi}R` : b.hi === Infinity ? `${b.lo}R and up` : `${b.lo} to ${b.hi}R` })) };
}

// a loss followed straight away by flagged trades
const CHAIN = ['revenge', 'tilt', 'overtrading', 'averaging_down', 'max_trades', 'max_loss'];
export function spirals(trades, flags, tz = 0) {
  const list = done(trades), by = new Map();
  for (const f of flags) if (counts(f) && CHAIN.includes(f.rule)) { if (!by.has(f.position_id)) by.set(f.position_id, []); by.get(f.position_id).push(f.rule); }
  const out = []; let chain = null, before = null;
  const close = () => { if (chain && chain.steps.length > 1) { const after = chain.steps.slice(1); chain.n = after.length; chain.r = sum(rs(after.map(s => s.t))); chain.net = after.every(s => s.t.net != null) ? sum(after.map(s => s.t.net)) : null; out.push(chain); } chain = null; };
  for (const t of list) {
    const day = dayKey(t.open_time, tz);
    if (chain && (chain.day !== day || !by.has(t.position_id))) close();
    if (by.has(t.position_id)) {
      if (!chain && before && dayKey(before.open_time, tz) === day && result(before) < 0) chain = { day, steps: [{ t: before, rules: [] }] };
      if (chain) chain.steps.push({ t, rules: by.get(t.position_id) });
    }
    before = t;
  }
  close();
  return out.sort((a, b) => (a.net ?? a.r) - (b.net ?? b.r));
}

export function streaks(trades, flags, tz = 0) {
  const closed = done(trades), bad = new Set(flags.filter(priced).map(f => f.position_id)), stopBad = new Set(flags.filter(f => counts(f) && (f.rule === 'no_stop' || f.rule === 'stop_widened')).map(f => f.position_id));
  const days = new Map(); for (const t of closed) { const d = dayKey(t.open_time, tz); days.set(d, (days.get(d) ?? true) && !bad.has(t.position_id)); }
  const run = list => { let cur = 0, best = 0; for (const ok of list) { cur = ok ? cur + 1 : 0; best = Math.max(best, cur); } return { cur, best }; };
  const ordered = [...days].sort((a, b) => a[0].localeCompare(b[0])).map(d => d[1]);
  return { days: { ...run(ordered), clean: ordered.filter(Boolean).length, total: ordered.length, last: ordered.slice(-20) }, stops: run(closed.map(t => !stopBad.has(t.position_id))) };
}

// The more cut-off points are tried, the higher the bar, so that luck alone rarely produces advice.
const BAR = { trades: 2.2, wait: 2.1, hour: 2.7 };
// What the history itself suggests. Several cut-off points are tried, so treat each as an idea to test, not a proof.
export function suggestions(trades, flags, tz = 0) {
  const out = [], closed = done(trades);
  const list = numbered(trades, tz);
  let best = null;
  for (let k = 2; k <= 8; k++) {
    const early = rs(list.filter(([, n]) => n <= k).map(([t]) => t)), lateT = list.filter(([, n]) => n > k).map(([t]) => t), late = rs(lateT);
    if (late.length < 15 || early.length < 15 || mean(late) >= 0 || mean(late) >= mean(early)) continue;
    const ev = evidence(early, late), weight = (mean(early) - mean(late)) * late.length;
    if (ev.z >= BAR.trades && (!best || weight > best.weight)) best = { k, weight, ev, early: mean(early), late: mean(late), n: late.length, ids: lateT.map(t => t.position_id) };
  }
  if (best) out.push({ key: 'maxTrades', value: best.k, title: `Stop after ${best.k} trades a day`, why: `Trades after the ${best.k}${best.k === 2 ? 'nd' : best.k === 3 ? 'rd' : 'th'} averaged ${best.late.toFixed(2)}R. Earlier ones averaged ${best.early >= 0 ? '+' : ''}${best.early.toFixed(2)}R.`, n: best.n, strength: best.ev.word, ids: best.ids });
  const al = withPrevious(trades).filter(([t, p]) => t.close_time != null && p && result(p) < 0 && dayKey(p.close_time, tz) === dayKey(t.open_time, tz));
  let wait = null;
  for (const m of [5, 10, 15, 30]) {
    const q = al.filter(([t, p]) => t.open_time - p.close_time < m * 60).map(([t]) => t), s = al.filter(([t, p]) => t.open_time - p.close_time >= m * 60).map(([t]) => t), a = rs(q), b = rs(s);
    if (a.length < 12 || b.length < 12 || mean(a) >= mean(b)) continue;
    const ev = evidence(a, b); if (ev.z >= BAR.wait && (!wait || ev.z > wait.ev.z)) wait = { m, ev, a: mean(a), b: mean(b), n: a.length, ids: q.map(t => t.position_id) };
  }
  if (wait) out.push({ key: 'revengeMin', value: wait.m, title: `Wait ${wait.m} minutes after a loss`, why: `Quicker entries averaged ${wait.a.toFixed(2)}R, patient ones ${wait.b >= 0 ? '+' : ''}${wait.b.toFixed(2)}R.`, n: wait.n, strength: wait.ev.word, ids: wait.ids });
  const hours = new Map(); for (const t of closed) { const h = hourOf(t.open_time, tz); if (!hours.has(h)) hours.set(h, []); hours.get(h).push(t); }
  let bad = null;
  for (const [h, ts] of hours) { const a = rs(ts), b = rs(closed.filter(t => hourOf(t.open_time, tz) !== h)); if (a.length < 15 || mean(a) > -0.15) continue; const ev = evidence(a, b); if (ev.z >= BAR.hour && (!bad || mean(a) < bad.a)) bad = { h, ev, a: mean(a), n: a.length, ids: ts.map(t => t.position_id) }; }
  if (bad) out.push({ key: null, title: `Be careful around ${String(bad.h).padStart(2, '0')}:00`, why: `Trades opened in that hour averaged ${bad.a.toFixed(2)}R.`, n: bad.n, strength: bad.ev.word, ids: bad.ids });
  const recent = closed.slice(-50), noStop = recent.filter(t => flags.some(f => f.position_id === t.position_id && f.rule === 'no_stop' && counts(f)));
  if (recent.length >= 10 && noStop.length) out.push({ key: null, title: 'Attach the stop to every order', why: `${noStop.length} of your last ${recent.length} trades had no stop. Their risk had no limit.`, n: noStop.length, strength: 'rule', ids: noStop.map(t => t.position_id) });
  return out;
}

// a short note for the session ahead, built only from the trader's own record
export function briefing(trades, flags, now, tz = 0) {
  const closed = done(trades); if (closed.length < 20) return null;
  const wd = new Date((now + tz * 60) * 1000).getUTCDay(), name = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][wd];
  const today = group(closed.filter(t => new Date((t.open_time + tz * 60) * 1000).getUTCDay() === wd));
  const hours = new Map(); for (const t of closed) { const h = hourOf(t.open_time, tz); if (!hours.has(h)) hours.set(h, []); hours.get(h).push(t); }
  const ranked = [...hours].map(([h, ts]) => ({ h, ...group(ts) })).filter(g => g.rN >= 8).sort((a, b) => b.avgR - a.avgR);
  return { name, today: today.rN >= 10 ? today : null, bestHour: ranked[0]?.avgR > 0 ? ranked[0] : null, worstHour: ranked.at(-1)?.avgR < 0 ? ranked.at(-1) : null };
}

// remove the trades carrying the chosen habits and redraw the line. This is arithmetic on the past, not a promise.
export function whatIf(trades, flags, off) {
  const closed = done(trades).sort((a, b) => a.close_time - b.close_time), money = closed.every(t => t.net != null), v = t => money ? t.net : (t.r ?? 0);
  const drop = new Set(flags.filter(f => priced(f) && off.has(f.rule)).map(f => f.position_id));
  let a = 0, b = 0; const real = [], without = [];
  for (const t of closed) { a += v(t); if (!drop.has(t.position_id)) b += v(t); real.push([t.close_time, a]); without.push([t.close_time, b]); }
  return { money, real, without, realTotal: a, withoutTotal: b, removed: closed.filter(t => drop.has(t.position_id)).length, n: closed.length };
}
