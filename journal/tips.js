// A description for anything on the screen: hover (or keyboard focus) on a computer, press and hold on a phone,
// or switch on Explain mode and tap. Also builds the Guide page.
import { HABITS, STRATEGIES, PAGES, ACTIONS, FIELDS, IDEAS, gradeWords } from './words.js';
import { CARDS, FIGURES } from './help.js';
import { esc } from './charts.js';

const low = s => (s || '').replace(/\s+/g, ' ').trim().toLowerCase();
const w = (t, d, h = '', x = '') => ({ t, d, h, x });
const strategy = name => STRATEGIES[low(name)] ? w(name.trim(), STRATEGIES[low(name)], 'A strategy name: read from price before the entry, or chosen by you.') : null;
const habit = name => HABITS[low(name)] || null;
// a habit or strategy named inside the element gets its meaning added
function named(text) {
  const t = low(text);
  const h = Object.keys(HABITS).find(k => t.startsWith(k)); if (h) return HABITS[h];
  const s = Object.keys(STRATEGIES).sort((a, b) => b.length - a.length).find(k => t.startsWith(k)); return s ? w(s[0].toUpperCase() + s.slice(1), STRATEGIES[s], 'A strategy name.') : null;
}

export const TARGETS = '#guide-link, #home-link, [data-guide], [data-act], .nav a, .subnav a, select, input, textarea, .btn, .chip, .grade, .tag, a.brand, #theme, #explain, #signin, label.drop, label.btn, summary, .hc, [data-more], [data-change], [data-input], .facts > div, .compare > div';
export function describe(el) {
  const t = el.closest(TARGETS); if (!t || t.classList.contains('help-q')) return null;
  const nav = t.closest('.nav a'); if (nav) return PAGES[nav.dataset.section] || null;
  const sub = t.closest('.subnav a'); if (sub) { const k = sub.getAttribute('href').slice(1); return PAGES[k === 'insights' ? 'insights-page' : k] || w(sub.textContent, 'Opens this page.'); }
  if (t.matches('a.brand')) return PAGES.home;
  if (t.closest('#guide-link')) return FIELDS.guide;
  if (t.closest('#home-link')) return FIELDS.home;
  const field = t.matches('input, select, textarea, label.drop, label.btn, #theme, #explain, #signin') ? t : null;
  if (field) { const inner = field.matches('label') ? field.querySelector('input') : field; const key = [inner?.id, inner?.dataset.change, inner?.dataset.input === 'pt' ? inner.id : inner?.dataset.input, inner?.dataset.more === 'ch' ? inner.id : inner?.dataset.more].find(k => FIELDS[k]); if (key) return FIELDS[key]; }
  if (t.matches('.grade')) return gradeWords(t.textContent.trim());
  if (t.matches('.chip, .tag')) { const text = t.textContent.trim(); return habit(text) || strategy(text) || chipWords(text); }
  if (t.matches('[data-guide]')) return w(t.textContent, 'Jumps to this part of the guide.');
  if (t.matches('.hc.blank')) return w('No trade here', 'You have no trade at this weekday and hour in the chosen period.');
  if (t.matches('summary')) return w('More settings', 'Opens or closes the extra settings.');
  const act = t.dataset.act;
  if (act) {
    const key = t.dataset.key || '', exact = ACTIONS[`${act}:${key.includes('|') ? key.split('|')[1] : key}`];
    if (exact) return exact;
    if (act === 'figure') { const f = FIGURES[low(key)]; return f ? w(key, f, 'Select it to see the details.') : w(key, ACTIONS.figure.d); }
    if (act === 'tiles') { const label = t.querySelector('small')?.textContent || 'Figure'; return w(label, FIGURES[low(label)] || ACTIONS.tiles.d, 'Select it to see the trades behind it.'); }
    if (act === 'sim') { const h = habit(t.textContent); return h ? w(h.t, h.d, ACTIONS.sim.d) : ACTIONS.sim; }
    const base = ACTIONS[act]; if (!base) return null;
    const topic = named(t.querySelector('b')?.textContent || t.textContent);
    if (topic && ['rule', 'ids', 'cond', 'outcome', 'side'].includes(act)) return w(topic.t, topic.d, topic.h, base.d);
    if (act === 'trade') { const g = t.querySelector('.grade')?.textContent.trim(), s = t.querySelector('.tag')?.textContent; return w(base.t, base.d, [g ? `Habit grade ${g} (not profit).` : '', s && STRATEGIES[low(s)] ? `${s}: ${STRATEGIES[low(s)]}` : ''].filter(Boolean).join(' ')); }
    return base;
  }
  if (t.matches('.compare > div, .facts > div')) { const label = t.querySelector('small, dt')?.textContent.replace(/\?$/, '').trim(); return label ? w(label, FIGURES[low(label)] || 'A figure from your trades.') : null; }
  if (t.matches('.btn, a')) return w(t.textContent.trim() || 'Link', t.hasAttribute('download') ? 'Downloads this file to your device.' : 'Opens it.');
  return null;
}
function chipWords(text) {
  if (/^\+\d+$/.test(text)) return w('More warnings', `This trade carries ${text.slice(1)} more habit warnings. Open it to see them all.`);
  if (/^(Too few trades|Steady|Improving|Weakening)$/.test(text)) return w(text, { 'Too few trades': 'This strategy needs 40 trades before it can be judged.', Steady: 'The latest 20 trades are in line with the ones before.', Improving: 'The latest 20 trades did better than the ones before.', Weakening: 'It used to do well and the latest 20 trades lost on average.' }[text]);
  if (/^Habits:/.test(text)) return w(text, 'Your habit score in a word: Strong 85+, Good 70+, Fair 55+, Weak below.', 'It describes handling, not profit.');
  if (/^Money:/.test(text)) return w(text, 'Whether those same trades made or lost money in total.');
  if (/match$/.test(text)) return w('Match strength', 'How closely the chart fits the strategy. “Exact” means our own program placed the trade.');
  if (/pattern|chance|record/.test(text)) return w('Strength of evidence', '“Strong pattern” is unlikely to be luck; “likely pattern” is less certain; “your record” is a plain count.');
  if (/win|loss/i.test(text)) return w(text, { 'Earned win': 'Good handling and a profit.', 'Lucky win': 'A profit although a habit or risk rule was broken.', 'Normal loss': 'Good handling and a loss: a normal cost of trading.', 'Self-inflicted loss': 'A loss with a broken habit or risk rule.' }[text] || 'The result of this trade.');
  if (/^(source|style|session|setup|conditions|quality)/i.test(text)) return w('Automatic label', 'Added by the journal from the trade itself.', 'Source is the device; style depends on holding time; session on the hour; quality on warnings.');
  return w(text, 'A label added by the journal.');
}

// ---------- showing ----------
let tip, timer, press, explain = false, swallow = false;
function show(info, target, sticky) {
  if (!info) return;
  if (!tip) { tip = document.createElement('div'); tip.id = 'tip'; tip.setAttribute('role', 'tooltip'); document.body.appendChild(tip); }
  tip.innerHTML = `<b>${esc(info.t)}</b><p>${esc(info.d)}</p>${info.h ? `<p class="how">${esc(info.h)}</p>` : ''}${info.x ? `<p class="use">${esc(info.x)}</p>` : ''}${sticky ? '<small>Tap elsewhere to close</small>' : ''}`;
  tip.className = 'on' + (sticky ? ' sticky' : ''); tip.style.left = tip.style.top = '';
  if (innerWidth >= 700) { const r = target.getBoundingClientRect(), wdt = tip.offsetWidth, hgt = tip.offsetHeight; tip.style.left = Math.max(10, Math.min(innerWidth - wdt - 10, r.left + r.width / 2 - wdt / 2)) + 'px'; tip.style.top = Math.max(10, r.bottom + hgt + 14 < innerHeight ? r.bottom + 10 : r.top - hgt - 10) + 'px'; }
}
export function hideTip() { clearTimeout(timer); clearTimeout(press); if (tip) tip.className = ''; }
export function setExplain(on) {
  explain = on; document.body.classList.toggle('explaining', on); hideTip();
  const b = document.getElementById('explain'); if (b) b.setAttribute('aria-pressed', on);
  let bar = document.getElementById('explain-bar');
  if (on && !bar) { bar = document.createElement('div'); bar.id = 'explain-bar'; bar.setAttribute('role', 'status'); bar.innerHTML = '<span><b>Explain mode.</b> Tap anything to read what it does.</span><button type="button" class="btn small">Done</button>'; document.body.appendChild(bar); bar.querySelector('button').addEventListener('click', () => setExplain(false)); }
  if (!on && bar) bar.remove();
}
export function start() {
  const hover = matchMedia('(hover: hover)').matches;
  if (hover) {
    document.addEventListener('pointerover', e => { if (explain) return; const t = e.target.closest?.(TARGETS); if (!t || t.contains(e.relatedTarget)) return; clearTimeout(timer); if (e.target.closest('.help-q')) return hideTip(); timer = setTimeout(() => { if (t.isConnected) show(describe(t), t); }, 550); });
    document.addEventListener('pointerout', e => { const t = e.target.closest?.(TARGETS); if (t && !t.contains(e.relatedTarget) && !explain) hideTip(); });
  }
  document.addEventListener('focusin', e => { if (!explain && e.target.matches?.(':focus-visible') && !e.target.classList.contains('help-q')) { const d = describe(e.target); if (d) { clearTimeout(timer); timer = setTimeout(() => show(d, e.target), 350); } } });
  document.addEventListener('focusout', () => !explain && hideTip());
  // press and hold on a touch screen: read it without using it
  document.addEventListener('pointerdown', e => { if (e.pointerType === 'mouse') return hideTip(); const t = e.target.closest?.(TARGETS); hideTip(); if (!t || explain) return; press = setTimeout(() => { const d = describe(t); if (d) { swallow = true; show(d, t, true); } }, 520); });
  for (const ev of ['pointerup', 'pointercancel']) document.addEventListener(ev, () => { clearTimeout(press); if (swallow) setTimeout(() => swallow = false, 350); });
  document.addEventListener('pointermove', e => { if (e.pointerType !== 'mouse' && Math.abs(e.movementX) + Math.abs(e.movementY) > 6) clearTimeout(press); }, { passive: true });
  window.addEventListener('scroll', () => { clearTimeout(press); if (!explain) hideTip(); }, { passive: true });
  document.addEventListener('click', e => {
    if (e.target.closest('#explain')) { e.preventDefault(); e.stopPropagation(); return setExplain(!explain); }
    if (swallow) { e.preventDefault(); e.stopPropagation(); swallow = false; return; }
    if (!explain) return hideTip();
    if (e.target.closest('#explain-bar, .help-q, #help-pop')) return;
    e.preventDefault(); e.stopPropagation();
    const t = e.target.closest(TARGETS) || e.target.closest('.card'), info = t && (describe(t) || cardWords(t));
    if (info) show(info, t, true); else hideTip();
  }, true);
  for (const ev of ['change', 'submit']) document.addEventListener(ev, e => { if (explain) { e.preventDefault(); e.stopPropagation(); } }, true);
  document.addEventListener('keydown', e => { if (e.key === 'Escape') { hideTip(); if (explain) setExplain(false); } });
  window.addEventListener('hashchange', hideTip);
}
const cardWords = card => card?.ui ? w(card.ui.title, card.ui.what || '', card.ui.how || '', card.ui.use || '') : null;

// ---------- the guide ----------
export function guide(card) {
  const entry = (t, d, h = '', x = '') => `<article class="g-item" data-find="${esc(low([t, d, h, x].join(' ')))}"><b>${esc(t)}</b><p>${esc(d)}</p>${h ? `<p class="how">${esc(h)}</p>` : ''}${x ? `<p class="use">${esc(x)}</p>` : ''}</article>`;
  const title = k => k[0].toUpperCase() + k.slice(1);
  const groups = [
    ['Words to know', IDEAS.map(i => entry(i.t, i.d, i.h, i.x))],
    ['Pages', Object.values(PAGES).map(p => entry(p.t, p.d))],
    ['Cards', Object.entries(CARDS).map(([k, c]) => entry(title(k), c.what, c.how, c.use))],
    ['Habits', Object.values(HABITS).map(h => entry(h.t, h.d, h.h, h.x))],
    ['Strategies', Object.entries(STRATEGIES).map(([k, d]) => entry(title(k), d))],
    ['Habit grades', ['A', 'B', 'C', 'D', 'F'].map(g => { const x = gradeWords(g); return entry(x.t, x.d, x.h); })],
    ['Figures', Object.entries(FIGURES).map(([k, d]) => entry(title(k), d))],
  ];
  return card('Guide', `<p class="lead">Everything in the journal, explained. Search a word, or browse.</p><input id="g-find" type="search" placeholder="Search: revenge, R, grade, spread..." aria-label="Search the guide"><div class="g-jump">${groups.map(([n], i) => `<button type="button" class="pill" data-guide="${i}">${n}</button>`).join('')}</div>
    ${groups.map(([n, items], i) => `<section class="g-group" id="g-${i}"><h3>${n}</h3><div class="g-list">${items.join('')}</div></section>`).join('')}<div class="empty g-none" hidden>Nothing matches that word.</div>`, { cls: 'wide guide' });
}
document.addEventListener('input', e => {
  if (e.target.id !== 'g-find') return; const q = low(e.target.value); let any = 0;
  document.querySelectorAll('.g-group').forEach(g => { let n = 0; g.querySelectorAll('.g-item').forEach(i => { const ok = !q || i.dataset.find.includes(q); i.hidden = !ok; if (ok) n++; }); g.hidden = !n; any += n; });
  document.querySelector('.g-none').hidden = !!any;
});
document.addEventListener('click', e => { const b = e.target.closest('[data-guide]'); if (b) document.getElementById('g-' + b.dataset.guide)?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' }); });
