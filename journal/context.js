// The bigger picture at the moment of entry: 1-hour, 4-hour and daily trend, yesterday's range, the Asian range and
// the nearest 1-hour levels. Mirrored by ea/GTEJ_Context.mqh. Only bars completed before the entry are used.
// Bars are [time, open, high, low, close] with server time; offset is the server's difference from UTC in seconds.
const ramp = (x, from, to) => Math.max(0, Math.min(1, (x - from) / (to - from)));
const round = (v, d = 5) => v == null ? null : Math.round(v * 10 ** d) / 10 ** d;
const middle = a => { if (!a.length) return 0; const s = [...a].sort((x, y) => x - y), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const done = (bars, period, at, most) => bars.filter(b => b[0] + period <= at).slice(-most);

// +1 up, -1 down, 0 sideways: the 20-bar average clearly apart from the 50-bar one and still moving that way
export function trendOf(b) {
  if (b.length < 50) return 0;
  const ema = len => { const out = []; for (let i = 0; i < b.length; i++) out.push(i ? out[i - 1] + (b[i][4] - out[i - 1]) * (2 / (len + 1)) : b[0][4]); return out; };
  const f = ema(20), s = ema(50), n = b.length, size = middle(b.slice(-50).map(x => x[2] - x[3])), gap = f[n - 1] - s[n - 1], slope = f[n - 1] - f[n - 6];
  return gap > 0.25 * size && slope > 0 ? 1 : gap < -0.25 * size && slope < 0 ? -1 : 0;
}

export function computeContext({ h1, h4, d1, at, price, offset = 0 }) {
  const H = done(h1, 3600, at, 120), F = done(h4, 14400, at, 120), D = done(d1, 86400, at, 120);
  if (H.length < 50 || !D.length) return null;
  const n = H.length, atr = middle(H.slice(-50).map(x => x[2] - x[3])); if (!(atr > 0)) return null;
  const today = Math.floor(at / 86400), prev = D.filter(x => Math.floor(x[0] / 86400) < today).at(-1);
  const now = H.filter(x => Math.floor(x[0] / 86400) === today);
  const utcHour = t => Math.floor((((t - offset) % 86400) + 86400) % 86400 / 3600);
  const asia = utcHour(at) >= 7 ? now.filter(x => utcHour(x[0]) < 7) : [];
  // swing points of the 1-hour chart: the nearest floor under the price and ceiling over it, with how often each was touched
  const lows = [], highs = [];
  for (let i = 3; i < n - 3; i++) {
    let isLow = true, isHigh = true; for (let k = i - 3; k <= i + 3; k++) { if (H[k][3] < H[i][3]) isLow = false; if (H[k][2] > H[i][2]) isHigh = false; }
    if (isLow) lows.push(H[i][3]); if (isHigh) highs.push(H[i][2]);
  }
  let floor = null; for (const v of lows) if (v <= price + 0.3 * atr && (floor === null || v > floor)) floor = v;
  let ceil = null; for (const v of highs) if (v >= price - 0.3 * atr && (ceil === null || v < ceil)) ceil = v;
  const touches = (list, level) => level === null ? 0 : list.filter(v => Math.abs(v - level) <= 0.5 * atr).length;
  let up = 0, down = 0; for (let i = n - 14; i < n; i++) { const d = H[i][4] - H[i - 1][4]; if (d > 0) up += d; else down -= d; }
  const days = D.slice(-14), adr = days.reduce((a, x) => a + x[2] - x[3], 0) / days.length;
  const th = now.length ? Math.max(...now.map(x => x[2])) : null, tl = now.length ? Math.min(...now.map(x => x[3])) : null;
  return {
    v: 1, atr: round(atr), h1: trendOf(H), h4: trendOf(F), d1: trendOf(D),
    ph: prev ? round(prev[2]) : null, pl: prev ? round(prev[3]) : null, th: round(th), tl: round(tl),
    ah: asia.length ? round(Math.max(...asia.map(x => x[2]))) : null, al: asia.length ? round(Math.min(...asia.map(x => x[3]))) : null,
    fl: round(floor), ft: touches(lows, floor), ce: round(ceil), ct: touches(highs, ceil),
    pull: round((H[n - 1][4] - H[n - 4][4]) / atr, 2), rsi: round(up + down > 0 ? 100 * up / (up + down) : 50, 1), adr: th !== null && adr > 0 ? round((th - tl) / adr, 2) : null,
  };
}

// everything seen "the way you traded": for a sell, the low is the level broken and the ceiling is the support
export function sided(c, dir) {
  const buy = dir > 0, m = v => v === null || v === undefined ? null : v * dir;
  return { atr: c.atr, h1: c.h1 * dir, h4: c.h4 * dir, d1: c.d1 * dir, ph: m(buy ? c.ph : c.pl), pl: m(buy ? c.pl : c.ph), tl: m(buy ? c.tl : c.th), ah: m(buy ? c.ah : c.al),
    level: m(buy ? c.fl : c.ce), touches: buy ? c.ft : c.ct, pull: c.pull * dir, rsi: buy ? c.rsi : 100 - c.rsi, adr: c.adr };
}

export const CONTEXT_NAMES = ['Previous day breakout', 'Previous day level rejection', 'Asian range breakout', 'Higher timeframe pullback', 'Higher timeframe level bounce'];
export function contextScores(c, dir, price) {
  if (!c || !(c.atr > 0)) return [];
  const s = sided(c, dir), e = price * dir, a = s.atr, g = (...v) => v.some(x => x <= 0) ? 0 : Math.pow(v.reduce((x, y) => x * y, 1), 1 / v.length);
  const scores = [
    s.ph === null ? 0 : 0.96 * g(ramp((e - s.ph) / a, -0.3, 0.05), ramp((e - s.ph) / a, 2, 0.8)),
    s.pl === null || s.tl === null ? 0 : 0.96 * g(ramp((s.pl - s.tl) / a, 0, 0.15), ramp((e - s.pl) / a, -0.1, 0.1), ramp((e - s.pl) / a, 2.5, 1)),
    s.ah === null ? 0 : 0.94 * g(ramp((e - s.ah) / a, -0.3, 0.05), ramp((e - s.ah) / a, 1.5, 0.6)),
    0.9 * g(s.h4 === 1 ? 1 : 0, s.d1 === -1 ? 0 : 1, ramp(-s.pull, 0.3, 1.2)),
    s.level === null ? 0 : 0.9 * g(ramp(s.touches, 1, 2), ramp((e - s.level) / a, 1.5, 0.6), ramp((e - s.level) / a, -0.5, -0.2)),
  ];
  return CONTEXT_NAMES.map((name, i) => ({ name, score: scores[i], i })).filter(x => x.score > 0).sort((x, y) => y.score - x.score || x.i - y.i).map(({ name, score }) => ({ name, score }));
}

const WORD = { 1: 'with you', 0: 'sideways', '-1': 'against you' };
export function contextFacts(c, dir) {
  if (!c) return [];
  const s = sided(c, dir), out = [];
  for (const [k, label] of [['h1', '1-hour trend'], ['h4', '4-hour trend'], ['d1', 'Daily trend']]) out.push({ label, value: WORD[s[k]], tone: s[k] > 0 ? 'good' : s[k] < 0 ? 'bad' : 'mute' });
  if (s.adr !== null) out.push({ label: 'Today’s range used', value: Math.round(s.adr * 100) + '%', tone: s.adr >= 1 ? 'bad' : 'mute' });
  out.push({ label: '1-hour momentum (RSI)', value: String(Math.round(s.rsi)), tone: s.rsi >= 75 ? 'bad' : 'mute' });
  return out;
}
