// Closest-match strategy scoring, and learning from the trader's answers.
// Every strategy gets a score 0..1 for how closely the bars before the entry fit it. Mirrored by ea/GTEJ_Strategy.mqh.
// Prices arrive mirrored, so "up" always means "the way you traded".
const hi = (p, a, b) => { let v = -Infinity; for (let i = a; i < b; i++) v = Math.max(v, p[i].h); return v; };
const lo = (p, a, b) => { let v = Infinity; for (let i = a; i < b; i++) v = Math.min(v, p[i].l); return v; };
// 0 at "from", 1 at "to" (either may be the larger)
const ramp = (x, from, to) => Math.max(0, Math.min(1, (x - from) / (to - from)));
const gmean = (...v) => v.some(x => x <= 0) ? 0 : Math.pow(v.reduce((a, b) => a * b, 1), 1 / v.length);
const clamp1 = v => Math.max(-1, Math.min(1, v));

export const NAMES = ['Liquidity sweep reversal', 'Momentum chase', 'Flag breakout', 'Squeeze breakout', 'Break and retest', 'Breakout', 'Trend pullback', 'Order block retest', 'Support or resistance bounce',
  'Counter-trend reversal', 'Trend continuation', 'Range edge bounce', 'Range edge breakout attempt',
  'Engulfing candle', 'Pin bar rejection', 'Inside bar breakout', 'Fair value gap retest', 'Double bottom or top', 'Moving average pullback', 'Round number bounce',
  'Moving average cross', 'RSI reversal', 'Bollinger band return'];
export const MIN_SCORE = 0.55;

const emaOf = (p, len) => { const out = []; for (let i = 0; i < p.length; i++) out.push(i ? out[i - 1] + (p[i].c - out[i - 1]) * (2 / (len + 1)) : p[0].c); return out; };
const rsiAt = (p, i) => { let up = 0, down = 0; for (let k = i - 13; k <= i; k++) { const d = p[k].c - p[k - 1].c; if (d > 0) up += d; else down -= d; } return up + down > 0 ? 100 * up / (up + down) : 50; };
const zAt = (p, i) => { let m = 0; for (let k = i - 19; k <= i; k++) m += p[k].c; m /= 20; let s = 0; for (let k = i - 19; k <= i; k++) s += (p[k].c - m) * (p[k].c - m); s = Math.sqrt(s / 20); return s > 0 ? (p[i].c - m) / s : 0; };

// p: prior bars (30..90), entry: mirrored entry price, atr: median bar size, signals: names found by the signal rules
export function scoreAll(p, entry, atr, signals) {
  const n = p.length, nb = n - 10, last = p[n - 1], top = hi(p, 0, n), bottom = lo(p, 0, n), range = top - bottom;
  const move = last.c - p[0].o; let path = 0; for (let i = 0; i < n; i++) path += Math.abs(p[i].c - (i ? p[i - 1].c : p[i].o));
  const eff = path > 0 ? Math.abs(move) / path : 0, mv = move / atr, place = (entry - bottom) / range;
  const trendUp = Math.min(ramp(mv, 2, 4), ramp(eff, 0.12, 0.25)), trendDown = Math.min(ramp(-mv, 2, 4), ramp(eff, 0.12, 0.25)), flat = 1 - Math.max(trendUp, trendDown);
  const baseHi = hi(p, 0, nb), baseLo = lo(p, 0, nb), recentHi = hi(p, nb, n), recentLo = lo(p, nb, n), beforeHi = hi(p, 0, n - 3);
  const dip = (baseLo - recentLo) / atr, basePos = baseHi > baseLo ? (entry - baseLo) / (baseHi - baseLo) : 0.5, burst = (last.c - p[n - 6].c) / atr;
  let level = 0; for (let i = 0; i < nb; i++) if (p[i].h >= p[level].h) level = i;
  let peak = 0; for (let i = 0; i < n; i++) if (p[i].h >= p[peak].h) peak = i;
  const start = lo(p, 0, peak + 1), leg = (p[peak].h - start) / atr, back = p[peak].h > start ? (p[peak].h - entry) / (p[peak].h - start) : 0;
  let origin = 0; for (let i = 0; i < n; i++) if (p[i].l === start) { origin = i; break; }
  const newHigh = (p[peak].h - hi(p, 0, origin + 1)) / atr;
  const s = {};
  s['Liquidity sweep reversal'] = gmean(ramp(dip, 0.05, 0.3), ramp((last.c - baseLo) / atr, -0.2, 0.05), ramp((entry - baseLo) / atr, -0.2, 0.05), ramp(basePos, 0.75, 0.5));
  s['Momentum chase'] = gmean(ramp(burst, 3, 4.5), ramp((top - entry) / atr, 2, 1));
  // a flag: a strong push, a tight pause, then out of the pause
  const push = (p[n - 12].c - p[n - 30].c) / atr, pause = (hi(p, n - 12, n - 2) - lo(p, n - 12, n - 2)) / atr, pauseHi = hi(p, n - 12, n - 2);
  s['Flag breakout'] = 0.97 * gmean(ramp(push, 4, 6), ramp(pause, 6, 4), ramp((entry - pauseHi) / atr, -1, -0.2));
  const tight = (hi(p, n - 25, n - 3) - lo(p, n - 25, n - 3)) / atr, tightHi = hi(p, n - 25, n - 3);
  s['Squeeze breakout'] = 0.95 * gmean(ramp(tight, 5, 3.2), ramp((entry - tightHi) / atr, -0.4, 0.2));
  s['Break and retest'] = gmean(level <= nb - 6 ? 1 : 0, ramp((recentHi - baseHi) / atr, 0.1, 0.5), ramp(Math.abs(entry - baseHi) / atr, 2, 1), ramp((recentHi - entry) / atr, 0.4, 1));
  s.Breakout = ramp((entry - beforeHi) / atr, -1, -0.2);
  s['Trend pullback'] = gmean(peak >= n - 45 && peak <= n - 4 ? 1 : 0, ramp(leg, 4, 6), ramp(back, 0.1, 0.25), ramp(back, 0.9, 0.75), move > 0 ? 1 : 0, ramp(newHigh, 0, 1));
  // the last candle against the move before a fast push, and price back at it
  let block = -1; for (let i = Math.max(0, n - 40); i <= n - 7; i++) if (p[i].c < p[i].o && (p[i + 3].c - p[i].c) / atr >= 4) block = i;
  s['Order block retest'] = block < 0 ? 0 : 0.9 * gmean(ramp((recentLo - p[block].h) / atr, 1.2, 0.3), ramp((entry - p[block].l) / atr, -0.8, -0.2), ramp((entry - p[block].h) / atr, 2.5, 1), ramp((hi(p, block, n) - entry) / atr, 1.5, 3));
  // a floor price has turned at before, touched again
  let touches = 0, previous = -9;
  for (let i = 3; i < nb - 3; i++) if (p[i].l <= lo(p, i - 3, i + 4) && Math.abs(p[i].l - recentLo) <= 0.6 * atr) { if (i - previous >= 6) touches++; previous = i; }
  s['Support or resistance bounce'] = 0.9 * gmean(ramp(touches, 0.5, 2), ramp((entry - recentLo) / atr, 4, 2.5), ramp((last.c - recentLo) / atr, 0.2, 1));
  s['Counter-trend reversal'] = 0.85 * trendDown;
  s['Trend continuation'] = 0.85 * trendUp;
  s['Range edge bounce'] = 0.85 * gmean(flat, ramp(place, 0.45, 0.3));
  s['Range edge breakout attempt'] = 0.7 * gmean(flat, ramp(place, 0.55, 0.7));
  for (const name of NAMES.slice(13, 20)) s[name] = signals.includes(name) ? (name === 'Round number bounce' ? 0.45 : 0.78) : 0;
  const fast = emaOf(p, 9), slow = emaOf(p, 21); let cross = -1; for (let i = n - 8; i < n; i++) if (fast[i - 1] <= slow[i - 1] && fast[i] > slow[i]) cross = i;
  s['Moving average cross'] = cross < 0 ? 0 : 0.75 * gmean(ramp(cross, n - 12, n - 6), ramp((fast[n - 1] - slow[n - 1]) / atr, 0, 0.3));
  let low = 100; for (let i = n - 10; i < n; i++) low = Math.min(low, rsiAt(p, i)); const rsi = rsiAt(p, n - 1);
  s['RSI reversal'] = 0.8 * gmean(ramp(low, 38, 28), ramp(rsi - low, 3, 15));
  let deep = 0; for (let i = n - 8; i < n; i++) deep = Math.min(deep, zAt(p, i)); const z = zAt(p, n - 1);
  s['Bollinger band return'] = 0.8 * gmean(ramp(-deep, 1.6, 2.2), ramp(z - deep, 0.4, 1.4));
  // the fingerprint used to compare trades with each other
  const vector = [clamp1(mv / 12), clamp1(eff * 2 - 0.5), clamp1(place * 2 - 1), clamp1((entry - beforeHi) / atr / 5), clamp1(dip / 3), clamp1(burst / 6), clamp1(back * 2 - 1), clamp1((recentHi - baseHi) / atr / 5),
    clamp1((entry - baseHi) / atr / 8), clamp1(leg / 15 - 0.5), clamp1((rsi - 50) / 40), clamp1(z / 2.5), clamp1(tight / 10 - 0.8), clamp1((fast[n - 1] - slow[n - 1]) / atr / 3)].map(v => Math.round(v * 1000) / 1000);
  return { ranked: rank(s), vector };
}
// highest first; equal scores keep the order of NAMES, which puts the more specific idea first
export const rank = s => NAMES.map((name, i) => ({ name, score: s[name] || 0, i })).filter(x => x.score > 0).sort((a, b) => b.score - a.score || a.i - b.i).map(({ name, score }) => ({ name, score }));

// ---------- learning from answers ----------
export const LEARN = { need: 3, sure: 0.72, spread: 0.55 };
export const similarity = (a, b) => { if (!a || !b || a.length !== b.length) return 0; let d = 0; for (let i = 0; i < a.length; i++) d += (a[i] - b[i]) * (a[i] - b[i]); return Math.max(0, 1 - Math.sqrt(d / a.length) / LEARN.spread); };
export const validVector = v => Array.isArray(v) && v.length === 14 && v.every(x => typeof x === 'number' && x >= -1 && x <= 1);
// examples: [{id, name, vector}] - the trader's own answers
export function learned(examples, vector, skip = null) {
  const by = new Map();
  for (const e of examples) { if (e.id === skip || !validVector(e.vector)) continue; if (!by.has(e.name)) by.set(e.name, []); by.get(e.name).push(similarity(vector, e.vector)); }
  return [...by].filter(([, v]) => v.length >= LEARN.need).map(([name, v]) => { const best = v.sort((a, b) => b - a).slice(0, LEARN.need); return { name, score: best.reduce((a, b) => a + b, 0) / best.length, n: v.length }; }).sort((a, b) => b.score - a.score);
}
// how often the rules, and the learning, agree with the answers (each answer is judged without itself)
export function accuracy(examples) {
  const judged = examples.filter(e => validVector(e.vector));
  let rules = 0, learnable = 0, right = 0;
  for (const e of judged) {
    if (e.suggested === e.name) rules++;
    const best = learned(examples, e.vector, e.id)[0]; if (best && best.score >= LEARN.sure) { learnable++; if (best.name === e.name) right++; }
  }
  return { answers: examples.length, compared: judged.filter(e => e.suggested !== undefined).length, rulesRight: rules, learnable, learnedRight: right };
}
