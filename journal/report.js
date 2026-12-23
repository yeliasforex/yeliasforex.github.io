// Reads an MT5 "History" report saved as HTML (Positions table) or a CSV with the same columns. Runs entirely in the browser.
export function decodeFile(buf) {
  const u = new Uint8Array(buf);
  if (u[0] === 0xff && u[1] === 0xfe) return new TextDecoder('utf-16le').decode(u);
  if (u[0] === 0xfe && u[1] === 0xff) return new TextDecoder('utf-16be').decode(u);
  if (u.length > 3 && u[1] === 0 && u[3] === 0) return new TextDecoder('utf-16le').decode(u);
  return new TextDecoder('utf-8').decode(u);
}
const unescapeHtml = s => s.replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&');
const cellsOf = row => [...row.matchAll(/<t[dh]\b([^>]*)>([\s\S]*?)<\/t[dh]>/gi)]
  .filter(m => !/class\s*=\s*["']?hidden/i.test(m[1]))
  .map(m => unescapeHtml(m[2].replace(/<[^>]*>/g, '')).trim());
export const parseNum = s => { if (s == null) return null; let x = String(s).replace(/[\s  ]/g, ''); if (x === '' || x === '-') return null;
  if (x.includes(',') && !x.includes('.')) x = x.replace(',', '.'); else x = x.replace(/,/g, ''); const v = Number(x); return Number.isFinite(v) ? v : null; };
export const parseTime = (s, offsetSec = 0) => { const m = String(s).match(/^(\d{4})[.\-\/](\d\d)[.\-\/](\d\d)[ T](\d\d):(\d\d)(?::(\d\d))?/);
  return m ? Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +(m[6] || 0)) / 1000 - offsetSec : null; };

// columns: Time, Position, Symbol, Type, Volume, Price, S/L, T/P, Time, Price, Commission, Swap, Profit
function toTrade(c, offsetSec) {
  if (c.length < 13) return null;
  const open = parseTime(c[0], offsetSec), close = parseTime(c[8], offsetSec), id = parseNum(c[1]), type = c[3].toLowerCase();
  const lots = parseNum(c[4].split('/')[0]), op = parseNum(c[5]), cp = parseNum(c[9]);
  if (!open || !close || !Number.isInteger(id) || !c[2] || !/^(buy|sell)$/.test(type) || !(lots > 0) || !(op > 0) || !(cp > 0)) return null;
  const sl = parseNum(c[6]) || null;
  return { position_id: id, symbol: c[2], dir: type === 'buy' ? 1 : -1, lots, open_time: open, close_time: close, open_price: op, close_price: cp,
    sl_open: null, sl_last: sl, tp: parseNum(c[7]) || null, commission: parseNum(c[10]) || 0, swap: parseNum(c[11]) || 0, profit: parseNum(c[12]) ?? 0, source: 'upload', estimated: true };
}

// The report holds only the final stop. Money per price unit is learnt from each symbol's own results, which gives the risk to that stop.
export function estimateRisk(trades) {
  const k = new Map();
  for (const t of trades) { const move = (t.close_price - t.open_price) * t.dir; if (Math.abs(move) < t.open_price * 0.0002 || !t.profit) continue;
    const v = t.profit / (move * t.lots); if (v > 0) { if (!k.has(t.symbol)) k.set(t.symbol, []); k.get(t.symbol).push(v); } }
  const med = a => { const s = [...a].sort((x, y) => x - y); return s[s.length >> 1]; };
  for (const t of trades) { const a = k.get(t.symbol);
    if (a && t.sl_last && (t.open_price - t.sl_last) * t.dir > 0) t.risk_money = +(Math.abs(t.open_price - t.sl_last) * med(a) * t.lots).toFixed(2);
    // a stop on the losing side of entry is taken as the starting stop; a stop at break-even or better hides the first risk
    if (t.sl_last && (t.open_price - t.sl_last) * t.dir > 0) t.sl_open = t.sl_last;
  }
  return trades;
}

export function parseReport(text, { offsetHours = 0 } = {}) {
  const off = Math.round(offsetHours * 3600), trades = []; let skipped = 0;
  if (/<tr[\s>]/i.test(text)) {
    let inPositions = false;
    for (const m of text.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)) {
      const c = cellsOf(m[1]);
      if (c.length === 1) { const h = c[0].toLowerCase(); if (h === 'positions') inPositions = true; else if (/^(orders|deals|open positions|results|working orders|summary)$/.test(h)) inPositions = false; continue; }
      if (!inPositions || !/^\d{4}[.\-]/.test(c[0] || '')) continue;
      const t = toTrade(c, off); if (t) trades.push(t); else skipped++;
    }
  } else {
    const lines = text.split(/\r?\n/).filter(l => l.trim()), sep = (lines[0]?.match(/\t/g)?.length) ? '\t' : (lines[0]?.split(';').length > 5 ? ';' : ',');
    for (const l of lines) { const c = l.split(sep).map(x => x.trim().replace(/^"|"$/g, '')); if (!/^\d{4}[.\-]/.test(c[0])) continue; const t = toTrade(c, off); if (t) trades.push(t); else skipped++; }
  }
  const seen = new Map(); for (const t of trades) { if (seen.has(t.position_id)) { skipped++; continue; } seen.set(t.position_id, t); }
  return { trades: estimateRisk([...seen.values()].sort((a, b) => a.open_time - b.open_time)), skipped };
}
