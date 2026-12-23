// Small SVG chart kit for the journal. Colours come from CSS variables, so day and night need no redraw.
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const f = n => +n.toFixed(2);
// phones get a narrower drawing, so labels stay readable instead of shrinking
const narrow = () => typeof innerWidth === 'number' && innerWidth < 760;
export const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

export function ring(score, grade, label = 'Discipline score') {
  const R = 64, C = 2 * Math.PI * R, p = score == null ? 0 : score / 100, tone = score == null ? 'mute' : score >= 70 ? 'good' : score >= 55 ? 'warn' : 'bad';
  return `<svg class="ring tone-${tone}" viewBox="0 0 160 160" role="img" aria-label="${esc(label)}: ${score ?? 'no data'}">
    <circle class="ring-ticks" cx="80" cy="80" r="76"/><circle class="ring-bg" cx="80" cy="80" r="${R}"/>
    <circle class="ring-fg" cx="80" cy="80" r="${R}" stroke-dasharray="${f(C)}" style="--from:${f(C)};--to:${f(C * (1 - p))}" transform="rotate(-90 80 80)"/>
    <text class="ring-num" x="80" y="84" data-count="${score ?? ''}">${score ?? '-'}</text><text class="ring-sub" x="80" y="108">${score == null ? 'no trades' : 'out of 100'}</text></svg>`;
}

function scale(values, h, pad) {
  let lo = Math.min(...values), hi = Math.max(...values); if (hi === lo) { hi += 1; lo -= 1; }
  const m = (hi - lo) * 0.08; lo -= m; hi += m;
  return { lo, hi, y: v => pad + (h - 2 * pad) * (1 - (v - lo) / (hi - lo)) };
}

// series: [{name, cls, pts:[[time, value]]}] drawn on one time axis. Points are held for hover.
export function lines(series, { height = 220, fmt = v => v.toFixed(0), area = true, id = 'c' } = {}) {
  const all = series.flatMap(s => s.pts); if (all.length < 2) return '<div class="empty">Not enough closed trades for a line yet.</div>';
  const W = narrow() ? 370 : 700, H = height, t0 = Math.min(...all.map(p => p[0])), t1 = Math.max(...all.map(p => p[0])) || t0 + 1;
  const s = scale([0, ...all.map(p => p[1])], H, 14), x = t => 8 + (W - 74) * (t - t0) / Math.max(1, t1 - t0);
  const path = pts => pts.map((p, i) => (i ? 'L' : 'M') + f(x(p[0])) + ' ' + f(s.y(p[1]))).join('');
  const ticks = [0, s.hi - (s.hi - s.lo) * 0.08, s.lo + (s.hi - s.lo) * 0.08].filter((v, i, a) => a.findIndex(w => Math.abs(s.y(w) - s.y(v)) < 16) === i);
  const data = esc(JSON.stringify(series.map(q => ({ n: q.name, c: q.cls, p: q.pts.map(p => [p[0], f(x(p[0])), f(s.y(p[1])), fmt(p[1])]) }))));
  return `<div class="chart hover-lines" data-series="${data}"><svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid meet" role="img" aria-label="${esc(series.map(q => q.name).join(' and '))} over time">
    ${ticks.map(v => `<line class="${v === 0 ? 'axis' : 'gridline'}" x1="8" x2="${W - 66}" y1="${f(s.y(v))}" y2="${f(s.y(v))}"/><text class="tick" x="${W - 60}" y="${f(s.y(v) + 4)}">${esc(fmt(v))}</text>`).join('')}
    ${series.map(q => `${area ? `<path class="area ${q.cls}" d="${path(q.pts)}L${f(x(q.pts.at(-1)[0]))} ${f(s.y(0))}L${f(x(q.pts[0][0]))} ${f(s.y(0))}Z"/>` : ''}<path class="line ${q.cls} draw" pathLength="1" d="${path(q.pts)}"/>`).join('')}
    <line class="cursor" x1="0" x2="0" y1="8" y2="${H - 8}"/></svg><div class="tip" hidden></div></div>`;
}

// rows: [{label, value, text, sub, key}] horizontal bars from a shared zero; negative to the left of it when mixed
export function bars(rows, { act = '' } = {}) {
  if (!rows.length) return '<div class="empty">Nothing here yet.</div>';
  const max = Math.max(...rows.map(r => Math.abs(r.value)), 1e-9);
  return `<div class="bars">${rows.map((r, i) => `<button class="bar-row" ${act ? `data-act="${act}" data-key="${esc(r.key)}"` : 'disabled'} style="--i:${i}">
    <span class="bar-label">${esc(r.label)}${r.sub ? `<small>${esc(r.sub)}</small>` : ''}</span>
    <span class="bar-track"><span class="bar-fill ${r.tone || (r.value < 0 ? 'neg' : 'pos')}" style="--w:${f(100 * Math.abs(r.value) / max)}%"></span></span>
    <span class="bar-val ${r.tone || (r.value < 0 ? 'neg' : 'pos')}">${esc(r.text)}</span></button>`).join('')}</div>`;
}

export function meter(label, used, limit, text) {
  const p = limit ? Math.min(1, used / limit) : 0, tone = !limit ? 'mute' : used > limit || (text.includes('%') && used >= limit) ? 'bad' : p >= 0.6 ? 'warn' : 'good';
  return `<div class="meter"><div class="meter-head"><span>${esc(label)}</span><b>${esc(text)}</b></div><div class="meter-track"><span class="meter-fill tone-${tone}" style="--w:${f(100 * p)}%"></span></div></div>`;
}

// Draws bars up to "upto" (time). Entry, exit, target and the stop as it moved.
export function replaySvg(trade, bars, events, upto, marks = [], label = '') {
  const W = narrow() ? 390 : 760, H = narrow() ? 320 : 380, shown = bars.filter(b => b[0] <= upto);
  const prices = [trade.open_price, trade.close_price, trade.tp, trade.sl_open, trade.sl_last].filter(v => v > 0);
  const s = scale([...bars.map(b => b[2]), ...bars.map(b => b[3]), ...prices], H, 16), t0 = bars[0][0], t1 = bars.at(-1)[0] + (bars[1]?.[0] - bars[0][0] || 60);
  const x = t => 6 + (W - 86) * (t - t0) / (t1 - t0), w = Math.max(narrow() ? 0.6 : 1, (W - 86) / bars.length * 0.62);
  const digits = trade.open_price < 20 ? 5 : 2;
  const candles = shown.map(b => { const up = b[4] >= b[1], cx = f(x(b[0]) + w / 2);
    return `<line class="wick ${up ? 'up' : 'down'}" x1="${cx}" x2="${cx}" y1="${f(s.y(b[2]))}" y2="${f(s.y(b[3]))}"/><rect class="body ${up ? 'up' : 'down'}" x="${f(x(b[0]))}" y="${f(s.y(Math.max(b[1], b[4])))}" width="${f(w)}" height="${f(Math.max(1, Math.abs(s.y(b[1]) - s.y(b[4]))))}"/>`; }).join('');
  const level = (v, cls, label, from, to) => { if (!(v > 0) || upto < from) return ''; const x2 = x(Math.min(to, upto));
    return `<line class="level ${cls}" x1="${f(x(from))}" x2="${f(Math.max(x(from) + 2, x2))}" y1="${f(s.y(v))}" y2="${f(s.y(v))}"/><text class="level-tag ${cls}" x="${W - 76}" y="${f(s.y(v) + 4)}">${label} ${v.toFixed(digits)}</text>`; };
  const end = trade.close_time ?? t1, stops = events.filter(e => e.kind === 'sl').sort((a, b) => a.at - b.at);
  let segs = [], cur = trade.sl_open, from = trade.open_time;
  for (const e of stops) { if (e.at <= from + 5) { cur = e.value || cur; continue; } segs.push([cur, from, e.at]); cur = e.value; from = e.at; }
  if (!stops.length && trade.sl_last && trade.sl_last !== trade.sl_open) { cur = trade.sl_last; }
  segs.push([cur, from, end]);
  const lastStop = [...segs].reverse().find(g => g[0] > 0 && upto >= g[1]);
  const stopLines = segs.map(g => g[0] > 0 && upto >= g[1] ? `<line class="level stop" x1="${f(x(g[1]))}" x2="${f(x(Math.min(g[2], upto)))}" y1="${f(s.y(g[0]))}" y2="${f(s.y(g[0]))}"/>` : '').join('') +
    (lastStop ? `<text class="level-tag stop" x="${W - 76}" y="${f(s.y(lastStop[0]) + 4)}">Stop ${lastStop[0].toFixed(digits)}</text>` : '');
  const dot = (t, p, cls, label) => upto >= t && p > 0 ? `<g class="pin ${cls}" transform="translate(${f(x(t))} ${f(s.y(p))})"><circle r="9" class="halo"/><circle r="4.5"/><text y="-13">${label}</text></g>` : '';
  // numbered notes: only those already reached by the replay, and only prices that fit on this chart
  const fits = v => v >= s.lo && v <= s.hi, span = v => f(x(Math.max(t0, Math.min(t1, v))));
  const badge = (m, bx, by) => `<g class="mk-badge" data-act="mark" data-key="${m.n}" tabindex="0" role="button" aria-label="${esc(m.label)}"><circle cx="${f(bx)}" cy="${f(by)}" r="8.5"/><text x="${f(bx)}" y="${f(by + 3.6)}">${m.n}</text></g>`;
  const used = [];
  const free = (bx, by) => { let y = by; while (used.some(u => Math.abs(u[0] - bx) < 17 && Math.abs(u[1] - y) < 17)) y -= 18; used.push([bx, y]); return y; };
  const under = [], over = [];
  // times along the bottom, so the span of the chart is clear
  const far = t1 - t0 > 129600, stamp = v => { const d = new Date(v * 1000); return (far ? d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) + ' ' : '') + d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }); };
  const ticks = [0.04, 0.35, 0.66, 0.97].map((k, i) => { const v = t0 + (t1 - t0) * k; return `<text class="tick" x="${f(x(v))}" y="${H - 3}" text-anchor="${i === 0 ? 'start' : i === 3 ? 'end' : 'middle'}">${stamp(v)}</text>`; });
  for (const m of marks) {
    if (m.at > upto && m.layer !== 'higher') continue;
    if (!fits(m.price) && !(m.kind === 'zone' && fits(m.price2))) continue;
    if (m.kind === 'zone') { under.push(`<rect class="mk-zone ly-${m.layer}" x="${span(m.from)}" y="${f(s.y(Math.min(m.price, s.hi)))}" width="${f(Math.max(4, span(Math.min(m.to, upto)) - span(m.from)))}" height="${f(Math.max(3, s.y(Math.max(m.price2, s.lo)) - s.y(Math.min(m.price, s.hi))))}"/>`); over.push(badge(m, +span(m.from) + 9, free(+span(m.from) + 9, s.y(Math.min(m.price, s.hi)) - 10))); }
    else if (m.kind === 'level') { const x1 = +span(m.from), x2 = Math.max(x1 + 6, +span(m.layer === 'higher' ? t1 : Math.min(m.to, upto))); under.push(`<line class="mk-line ly-${m.layer}" x1="${x1}" x2="${x2}" y1="${f(s.y(m.price))}" y2="${f(s.y(m.price))}"/>`); const bx = m.layer === 'higher' ? 16 : x1 + 9; over.push(badge(m, bx, free(bx, s.y(m.price)))); }
    else { const px = +span(m.at), py = s.y(m.price), by = free(px, m.flag ? py + 26 : py - 18); over.push(`<line class="mk-stem ly-${m.layer}" x1="${px}" x2="${px}" y1="${f(py)}" y2="${f(by)}"/><circle class="mk-dot ly-${m.layer} ${m.flag ? 'flag' : ''}" cx="${px}" cy="${f(py)}" r="3.4"/>`, badge(m, px, by)); }
  }
  return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Price replay of the trade">
    ${upto >= trade.open_time ? `<rect class="hold" x="${f(x(trade.open_time))}" y="6" width="${f(Math.max(0, x(Math.min(end, upto)) - x(trade.open_time)))}" height="${H - 12}"/>` : ''}
    ${under.join('')}${candles}${level(trade.tp, 'target', 'Target', trade.open_time, end)}${stopLines}${level(trade.open_price, 'entry', 'Entry', trade.open_time, end)}
    ${dot(trade.open_time, trade.open_price, 'entry', trade.dir > 0 ? 'Buy' : 'Sell')}${trade.close_time ? dot(trade.close_time, trade.close_price, (trade.net ?? trade.r ?? 0) >= 0 ? 'win' : 'loss', 'Exit') : ''}${over.join('')}${ticks.join('')}${label ? `<g class="tf-badge"><rect x="8" y="8" width="${label.length * 7.4 + 18}" height="22" rx="7"/><text x="17" y="23">${esc(label)}</text></g>` : ''}</svg>`;
}

// each day is a row; trades are dots placed by time of day; an arc ties a loss to the flagged trade that followed it
export function behaviourMap(trades, flags, tz) {
  const day = t => new Date((t + tz * 60) * 1000).toISOString().slice(0, 10), flagged = new Map();
  for (const x of flags) { if (x.answer === 'planned' || x.answer === 'wrong') continue; if (!flagged.has(x.position_id)) flagged.set(x.position_id, []); flagged.get(x.position_id).push(x.rule); }
  const days = [...new Set(trades.map(t => day(t.open_time)))].slice(-14); if (!days.length) return '<div class="empty">No trades yet.</div>';
  const W = narrow() ? 340 : 700, rowH = 34, H = days.length * rowH + 28, left = narrow() ? 46 : 78;
  // the time axis covers only the hours that were traded
  const hourAt = t => { const d = new Date((t + tz * 60) * 1000); return d.getUTCHours() + d.getUTCMinutes() / 60; };
  const hrs = trades.filter(t => days.includes(day(t.open_time))).map(t => hourAt(t.open_time));
  const h0 = Math.max(0, Math.floor(Math.min(...hrs) - 0.5)), h1 = Math.min(24, Math.max(h0 + 4, Math.ceil(Math.max(...hrs) + 0.5)));
  const x = t => left + (W - left - 16) * (hourAt(t) - h0) / (h1 - h0);
  let out = '';
  days.forEach((d, i) => {
    const y = 18 + i * rowH, list = trades.filter(t => day(t.open_time) === d).sort((a, b) => a.open_time - b.open_time);
    out += `<line class="gridline" x1="${left}" x2="${W - 16}" y1="${y}" y2="${y}"/><text class="tick" x="6" y="${y + 4}">${d.slice(5)}</text>`;
    list.forEach((t, k) => {
      const prev = [...list.slice(0, k)].reverse().find(p => p.close_time && p.close_time <= t.open_time);
      if (prev && (prev.net ?? prev.r) < 0 && flagged.get(t.position_id)?.some(r => r === 'revenge' || r === 'tilt'))
        out += `<path class="arc draw" pathLength="1" d="M${f(x(prev.open_time))} ${y - 5}Q${f((x(prev.open_time) + x(t.open_time)) / 2)} ${y - 24} ${f(x(t.open_time))} ${y - 7}"/>`;
    });
    list.forEach((t, k) => { const fl = flagged.get(t.position_id), v = t.net ?? t.r ?? 0;
      out += `<circle class="dot ${v >= 0 ? 'win' : 'loss'} ${fl ? 'flag' : ''}" cx="${f(x(t.open_time))}" cy="${y}" r="${fl ? 6.5 : 4.5}" style="--i:${i * 3 + k}" data-act="trade" data-key="${t.position_id}" tabindex="0" role="button" aria-label="${esc(t.symbol)} ${d}"/>`; });
  });
  for (let k = 0; k <= 4; k++) { const h = Math.round(h0 + (h1 - h0) * k / 4); out += `<text class="tick" x="${f(left + (W - left - 16) * (h - h0) / (h1 - h0))}" y="${H - 2}" text-anchor="${k === 4 ? 'end' : 'middle'}">${String(h).padStart(2, '0')}:00</text>`; }
  return `<div><svg class="bmap" viewBox="0 0 ${W} ${H}" role="img" aria-label="Trades by day and time, with flagged trades ringed">${out}</svg></div>`;
}

export function fan(sim) {
  const W = 700, H = 220, all = sim.sample.flat(), s = scale([1, ...all], H, 12), n = sim.sample[0].length - 1;
  return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Thirty simulated equity paths">${sim.sample.map((p, i) => `<path class="path" style="--i:${i}" d="${p.map((v, k) => (k ? 'L' : 'M') + f(8 + (W - 70) * k / n) + ' ' + f(s.y(v))).join('')}"/>`).join('')}
    <line class="axis" x1="8" x2="${W - 62}" y1="${f(s.y(1))}" y2="${f(s.y(1))}"/><text class="tick" x="${W - 56}" y="${f(s.y(1) + 4)}">today</text></svg>`;
}

// ---------- pattern charts ----------
const signed = v => (v > 0 ? '+' : '') + v.toFixed(2);
const press = (act, key, label) => `data-act="${act}" data-key="${esc(key)}" tabindex="0" role="button" aria-label="${esc(label)}"`;

// six-sided behaviour shape; the dashed outline is the period before
export function radar(now, prev) {
  const W = 380, H = 310, cx = 190, cy = 152, R = 104, n = now.length;
  const at = (i, v) => { const a = -Math.PI / 2 + i * 2 * Math.PI / n; return [f(cx + Math.cos(a) * R * v / 100), f(cy + Math.sin(a) * R * v / 100)]; };
  const poly = vs => vs.map((v, i) => at(i, v).join(',')).join(' ');
  return `<svg class="radar" viewBox="0 0 ${W} ${H}" aria-label="Behaviour profile">
    ${[25, 50, 75, 100].map(v => `<polygon class="web" points="${poly(now.map(() => v))}"/>`).join('')}${now.map((d, i) => `<line class="web" x1="${cx}" y1="${cy}" x2="${at(i, 100)[0]}" y2="${at(i, 100)[1]}"/>`).join('')}
    ${prev ? `<polygon class="before" points="${poly(prev.map(d => d.score))}"/>` : ''}<g class="shape"><polygon class="now" points="${poly(now.map(d => d.score))}"/>${now.map((d, i) => `<circle cx="${at(i, d.score)[0]}" cy="${at(i, d.score)[1]}" r="4"/>`).join('')}</g>
    ${now.map((d, i) => { const [x, y] = at(i, 124), anchor = Math.abs(x - cx) < 20 ? 'middle' : x > cx ? 'start' : 'end'; return `<g class="axis-label" ${press('side', d.name, d.name + ' ' + d.score)}><text x="${x}" y="${f(y - 2)}" text-anchor="${anchor}">${esc(d.name)}</text><text class="num" x="${x}" y="${f(y + 14)}" text-anchor="${anchor}">${d.score}</text></g>`; }).join('')}</svg>`;
}

// upright bars around zero. items: [{label, value, n, key, text}]
export function columns(items, { act = '', height = 210, minN = 10 } = {}) {
  const have = items.filter(i => i.value != null); if (!have.length) return '<div class="empty">Not enough trades yet.</div>';
  const W = narrow() ? 340 : 480, H = height, top = 22, bottom = 52, lo = Math.min(0, ...have.map(i => i.value)), hi = Math.max(0, ...have.map(i => i.value)), span = hi - lo || 1;
  const y = v => top + (H - top - bottom) * (hi - v) / span, step = W / items.length, w = Math.min(46, step * 0.62);
  return `<svg class="cols" viewBox="0 0 ${W} ${H}" aria-label="Bar chart"><line class="axis" x1="0" x2="${W}" y1="${f(y(0))}" y2="${f(y(0))}"/>
    ${items.map((i, k) => { const x = f(step * k + (step - w) / 2), mid = f(step * k + step / 2), v = i.value;
      const bar = v == null ? '' : `<rect class="col ${v < 0 ? 'neg' : 'pos'} ${i.n < minN ? 'thin' : ''}" x="${x}" y="${f(Math.min(y(v), y(0)))}" width="${f(w)}" height="${f(Math.max(2, Math.abs(y(v) - y(0))))}" rx="5" style="--i:${k}"/><text class="val" x="${mid}" y="${f(v < 0 ? y(v) + 13 : y(v) - 6)}">${esc(i.text)}</text>`;
      return `<g ${act && i.n ? press(act, i.key ?? i.label, `${i.label}: ${i.text || 'none'}, ${i.n} trades`) : ''}><rect class="hit" x="${f(step * k)}" y="0" width="${f(step)}" height="${H}"/>${bar}<text class="tick" x="${mid}" y="${H - 17}" text-anchor="middle">${esc(i.label)}</text><text class="count" x="${mid}" y="${H - 3}" text-anchor="middle">${i.n}</text></g>`; }).join('')}</svg>`;
}

export function heatGrid(h, { act = 'heat' } = {}) {
  const names = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'], two = x => String(x).padStart(2, '0');
  const max = Math.max(...Object.values(h.cell).map(c => Math.abs(c.avgR ?? 0)), 0.5);
  let i = 0;
  return `<div class="scroll-x"><div class="heatgrid" style="--cols:${h.hours.length}"><span></span>${h.hours.map(x => `<span class="dow">${two(x)}</span>`).join('')}
    ${h.days.map(d => `<span class="dow">${names[d]}</span>${h.hours.map(x => { const c = h.cell[d + ':' + x]; i++;
      if (!c) return '<span class="hc blank"></span>';
      const v = c.avgR, tone = v == null ? 'mute' : v >= 0 ? 'pos' : 'neg', label = `${names[d]} ${two(x)}:00, ${c.n} trades, average ${v == null ? 'unknown' : signed(v) + 'R'}`;
      return `<button class="hc ${tone} ${c.n < 3 ? 'thin' : ''}" style="--s:${f(0.16 + 0.7 * Math.min(1, Math.abs(v ?? 0) / max))};--i:${i}" data-act="${act}" data-key="${d}:${x}" aria-label="${label}" title="${label}">${c.n}</button>`; }).join('')}`).join('')}</div></div>`;
}

// each dot is a trade: across = best point reached, up = how it ended
export function scatter(points, { act = 'trade' } = {}) {
  const W = narrow() ? 340 : 480, H = 260, left = 34, bottom = 28, mx = Math.min(4, Math.max(2, ...points.map(p => p.mfe))), lo = -2.5, hi = Math.max(2, Math.min(4, Math.max(...points.map(p => p.r))));
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), x = v => f(left + (W - left - 10) * clamp(v, 0, mx) / mx), y = v => f(8 + (H - bottom - 8) * (hi - clamp(v, lo, hi)) / (hi - lo));
  const ys = [-2, -1, 0, 1, 2, 3].filter(v => v <= hi), xs = [0, 1, 2, 3, 4].filter(v => v <= mx);
  return `<svg class="scatter" viewBox="0 0 ${W} ${H}" aria-label="Best point reached against final result, one dot per trade">
    ${ys.map(v => `<line class="${v === 0 ? 'axis' : 'gridline'}" x1="${left}" x2="${W - 10}" y1="${y(v)}" y2="${y(v)}"/><text class="tick" x="4" y="${f(y(v) + 4)}">${v}R</text>`).join('')}
    ${xs.map(v => `<text class="tick" x="${x(v)}" y="${H - 14}" text-anchor="middle">${v}R</text>`).join('')}<text class="tick" x="${f((W + left) / 2)}" y="${H - 1}" text-anchor="middle">best point reached</text>
    <line class="ideal" x1="${x(0)}" y1="${y(0)}" x2="${x(Math.min(mx, hi))}" y2="${y(Math.min(mx, hi))}"/>
    ${points.slice(-250).map((p, i) => `<circle class="dot ${p.r >= 0 ? 'win' : 'loss'}" cx="${x(p.mfe)}" cy="${y(p.r)}" r="4.2" style="--i:${i % 40}" data-act="${act}" data-key="${p.id}"/>`).join('')}</svg>`;
}
