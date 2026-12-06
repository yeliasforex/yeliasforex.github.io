// Larger timeframes built from the bars we have. Bars are [time, open, high, low, close] in UTC;
// offset (seconds) lines the groups up with the broker's own bars.
export const FRAMES = [[60, 'M1', '1 minute'], [300, 'M5', '5 minutes'], [900, 'M15', '15 minutes'], [3600, 'H1', '1 hour'], [14400, 'H4', '4 hours']];
export const periodOf = bars => { let s = Infinity; for (let i = 1; i < (bars?.length || 0) && i < 60; i++) s = Math.min(s, bars[i][0] - bars[i - 1][0]); return Number.isFinite(s) && s > 0 ? s : 60; };
export function group(bars, period, offset = 0) {
  const out = [];
  for (const b of bars) { const t = Math.floor((b[0] + offset) / period) * period - offset, g = out.at(-1);
    if (!g || g[0] !== t) out.push([t, b[1], b[2], b[3], b[4]]); else { g[2] = Math.max(g[2], b[2]); g[3] = Math.min(g[3], b[3]); g[4] = b[4]; } }
  return out;
}
// which timeframes can be shown, and the bars for each. Small ones come from the trade's own bars, large ones from the hourly set.
export function frames(bars, hourly, offset = 0, least = 8) {
  const own = periodOf(bars), out = [];
  for (const [period, key, name] of FRAMES) {
    let set = null;
    if (bars?.length && period >= own && period % own === 0) set = period === own ? bars : group(bars, period, offset);
    if ((!set || set.length < 30) && hourly?.length && period >= 3600) { const more = period === 3600 ? hourly : group(hourly, period, offset); if (more.length > (set?.length || 0)) set = more; }
    if (set && set.length >= least) out.push({ period, key, name, bars: set });
  }
  return out;
}
