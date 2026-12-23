// What is worth seeing on a trade replay: the level or shape the entry used, the bigger-picture levels and the moments
// that decided it. Pure figures; charts.js draws them.
import { counts, RULE_INFO } from './engine.js';

export const LAYERS = [['setup', 'Entry idea'], ['higher', 'Bigger picture'], ['moment', 'Key moments']];
const top = a => a.reduce((x, b) => b[2] > x[2] ? b : x), bottom = a => a.reduce((x, b) => b[3] < x[3] ? b : x);

export function replayMarks({ trade: t, bars, events = [], flags = [], setup }) {
  if (!bars?.length) return [];
  const out = [], size = bars.length > 1 ? Math.max(60, bars[1][0] - bars[0][0]) : 60, buy = t.dir > 0;
  const prior = bars.filter(b => b[0] + size <= t.open_time).slice(-90), during = bars.filter(b => b[0] + size > t.open_time && b[0] <= (t.close_time ?? Infinity)), after = t.close_time ? bars.filter(b => b[0] >= t.close_time) : [];
  const ahead = a => buy ? top(a) : bottom(a), behind = a => buy ? bottom(a) : top(a), far = b => buy ? b[2] : b[3], near = b => buy ? b[3] : b[2];
  const level = (layer, price, label, note, from, to, at = from) => { if (Number.isFinite(price)) out.push({ layer, kind: 'level', price, from, to, at, label, note }); };
  const zone = (layer, a, b, label, note, from, to) => out.push({ layer, kind: 'zone', price: Math.max(a, b), price2: Math.min(a, b), from, to, at: from, label, note });
  const point = (layer, at, price, label, note) => { if (Number.isFinite(price)) out.push({ layer, kind: 'point', at, price, label, note }); };
  const entryBar = prior.at(-1);
  if (prior.length >= 30) {
    const n = prior.length, name = setup?.setup, base = prior.slice(0, -10), recent = prior.slice(-10), start = prior[0][0], until = t.open_time;
    const beyond = (from, to, label, note) => { const b = ahead(prior.slice(from, to)); level('setup', far(b), label, note, b[0], until); };
    if (name === 'Breakout' || name === 'Momentum chase') beyond(0, n - 3, 'Level broken', 'The furthest price had reached before; your entry came as it was passed.');
    else if (name === 'Flag breakout') { beyond(n - 12, n - 2, 'Edge of the pause', 'Price paused here after a strong push, then left.'); point('setup', prior[Math.max(0, n - 30)][0], prior[Math.max(0, n - 30)][4], 'Push begins', 'The strong move that came before the pause.'); }
    else if (name === 'Squeeze breakout') { const s = prior.slice(n - 25, n - 3); zone('setup', top(s)[2], bottom(s)[3], 'Quiet stretch', 'Price was unusually quiet here before it broke out.', s[0][0], s.at(-1)[0] + size); }
    else if (name === 'Liquidity sweep reversal') { const e = behind(base), x = behind(recent); level('setup', near(e), 'Earlier extreme', 'Price had turned here before.', e[0], until); point('setup', x[0], near(x), 'Swept', 'Price pushed past the earlier level and came back.'); }
    else if (name === 'Break and retest') { const b = ahead(base); level('setup', far(b), 'Broken level, retested', 'Price broke this level, then came back to it before your entry.', b[0], until); }
    else if (name === 'Trend pullback') { const p = ahead(prior), s = behind(prior.slice(0, prior.indexOf(p) + 1)); point('setup', s[0], near(s), 'Move starts', 'Where the move your way began.'); point('setup', p[0], far(p), 'Move peaks', 'The furthest point before price pulled back to your entry.'); }
    else if (name === 'Order block retest') { let k = -1; for (let i = Math.max(0, n - 40); i <= n - 7; i++) { const b = prior[i]; if ((b[4] - b[1]) * t.dir < 0 && (prior[i + 3][4] - b[4]) * t.dir > 0) k = i; } if (k >= 0) zone('setup', prior[k][2], prior[k][3], 'Order block', 'The last opposite candle before a fast move; price came back to it.', prior[k][0], until); }
    else if (name === 'Support or resistance bounce') { const b = behind(recent); level('setup', near(b), buy ? 'Level that held' : 'Level that capped', 'Price touched this level and turned, as it had before.', start, until, b[0]); }
    else if (name === 'Range edge bounce' || name === 'Range edge breakout attempt') { level('setup', top(prior)[2], 'Range top', 'The top of the sideways range.', start, until); level('setup', bottom(prior)[3], 'Range bottom', 'The bottom of the sideways range.', start, until); }
    else if (name && entryBar && name !== 'No clear setup') point('setup', entryBar[0], near(entryBar), 'Signal', `The bar where “${name}” showed.`);
    for (const s of (setup?.signals || []).filter(s => s !== name && s !== 'Round number bounce').slice(0, 1)) if (entryBar) point('setup', entryBar[0], far(entryBar), s, 'Also seen on the last bar before entry.');
  }
  const c = t.context;
  if (c) {
    const first = bars[0][0], last = bars.at(-1)[0] + size;
    for (const [price, label, note] of [[c.ph, 'Yesterday high', 'The highest price of the day before.'], [c.pl, 'Yesterday low', 'The lowest price of the day before.'], [c.ah, 'Asian high', 'Top of the Asian session range.'], [c.al, 'Asian low', 'Bottom of the Asian session range.'], [c.fl, '1h floor', `A 1-hour low area touched ${c.ft} time${c.ft === 1 ? '' : 's'}.`], [c.ce, '1h ceiling', `A 1-hour high area touched ${c.ct} time${c.ct === 1 ? '' : 's'}.`]]) if (price !== null && price !== undefined) level('higher', price, label, note, first, last);
  }
  const risk = t.sl_open ? Math.abs(t.open_price - t.sl_open) : null, inR = p => risk ? ` (${((p - t.open_price) * t.dir / risk).toFixed(1)}R)` : '';
  if (during.length > 1) { const best = ahead(during), worst = behind(during); if ((far(best) - t.open_price) * t.dir > 0) point('moment', best[0], far(best), 'Best point', `The furthest it went your way${inR(far(best))}.`); if ((near(worst) - t.open_price) * t.dir < 0) point('moment', worst[0], near(worst), 'Worst point', `The furthest it went against you${inR(near(worst))}.`); }
  let stop = t.sl_open;
  for (const e of events.filter(e => e.kind === 'sl').sort((a, b) => a.at - b.at)) { const v = +e.value || 0; if (e.at > t.open_time + 5 && stop) { if (!v || (v - stop) * t.dir < 0) point('moment', e.at, v || stop, v ? 'Stop moved away' : 'Stop removed', 'The possible loss grew here.'); else if ((v - stop) * t.dir > 0) point('moment', e.at, v, 'Stop tightened', 'The possible loss shrank here.'); } if (v) stop = v; }
  if (after.length && t.close_price) { const x = ahead(after); if (risk && (far(x) - t.close_price) * t.dir > risk) point('moment', x[0], far(x), 'Went on without you', `After your exit price moved a further ${((far(x) - t.close_price) * t.dir / risk).toFixed(1)}R your way.`); }
  const seen = new Set();
  for (const f of flags.filter(f => f.position_id === t.position_id && counts(f))) { if (['stop_widened', 'held_loser', 'early_exit'].includes(f.rule)) continue; const at = Math.max(f.at, t.open_time); if (seen.has(at)) { const m = out.find(o => o.flag && o.at === at); if (m) { m.note += ` ${RULE_INFO[f.rule].name}.`; continue; } } seen.add(at); out.push({ layer: 'moment', kind: 'point', flag: true, at, price: t.open_price, label: RULE_INFO[f.rule].name, note: f.evidence || RULE_INFO[f.rule].tip }); }
  return out.sort((a, b) => a.at - b.at).map((m, i) => ({ ...m, n: i + 1 }));
}
