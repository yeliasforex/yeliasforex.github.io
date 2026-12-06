// The shared interface layer: sections and tabs, icons, "?" help, figures that open their details, and motion.
// It works on whatever a screen has drawn, so every screen gets the same behaviour.
import { CARDS, FIGURES, TERMS } from './help.js';
import { esc, reduced } from './charts.js';

const P = {
  home: 'M3 11l9-8 9 8M5 10v10h5v-6h4v6h5V10', list: 'M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01', calendar: 'M4 6h16v15H4zM4 10h16M8 3v5M16 3v5',
  insight: 'M3 20h18M6 16V9M11 16V4M16 16v-5M21 16V7', up: 'M4 17l6-6 4 4 6-8M14 7h6v6', down: 'M4 7l6 6 4-4 6 8M14 17h6v-6', report: 'M6 3h9l4 4v14H6zM14 3v5h5M9 13h7M9 17h5', gear: 'M12 15.5a3.5 3.5 0 100-7 3.5 3.5 0 000 7zM12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2',
  gauge: 'M4 18a9 9 0 1116 0M12 14l4-5', alert: 'M12 3l10 18H2zM12 10v5M12 18h.01', target: 'M12 21a9 9 0 100-18 9 9 0 000 18zM12 16a4 4 0 100-8 4 4 0 000 8zM12 12h.01', split: 'M4 5h5l6 14h5M4 19h5l2-5M15 5h5',
  chart: 'M3 3v18h18M7 15l4-5 3 3 5-7', chat: 'M4 5h16v11H9l-5 4z', coach: 'M12 3l8 3v6c0 5-4 8-8 9-4-1-8-4-8-9V6zM9 12l2 2 4-4', sun: 'M12 16a4 4 0 100-8 4 4 0 000 8zM12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.5 1.5M17.5 17.5L19 19M19 5l-1.5 1.5M6.500 17.500L5 19',
  play: 'M7 4l13 8-13 8z', compass: 'M12 21a9 9 0 100-18 9 9 0 000 18zM15.500 8.500l-2 5-5 2 2-5z', story: 'M4 4h7v16H4zM13 4h7v16h-7z', medal: 'M12 14a5 5 0 100-10 5 5 0 000 10zM8 13l-2 8 6-3 6 3-2-8', info: 'M12 21a9 9 0 100-18 9 9 0 000 18zM12 11v6M12 7h.01',
  camera: 'M4 8h4l2-3h4l2 3h4v11H4zM12 17a3.500 3.500 0 100-7 3.500 3.500 0 000 7z', pen: 'M4 20l4-1L20 7l-3-3L5 16zM14 6l3 3', map: 'M3 6l6-3 6 3 6-3v15l-6 3-6-3-6 3zM9 3v15M15 6v15', spiral: 'M12 12a2 2 0 112 2 4 4 0 11-4-4 6 6 0 116 6 8 8 0 01-8-8',
  sliders: 'M4 7h10M18 7h2M4 17h4M12 17h8M16 4v6M10 14v6', hand: 'M8 13V6a1.500 1.500 0 013 0v5-7a1.500 1.500 0 013 0v7-5a1.500 1.500 0 013 0v9c0 4-3 6-6 6s-5-2-7-6l-1-3 3-1z', coins: 'M9 13a5 5 0 100-10 5 5 0 000 10zM15 21a5 5 0 100-10 5 5 0 000 10z', people: 'M9 11a4 4 0 100-8 4 4 0 000 8zM2 21c0-4 3-7 7-7s7 3 7 7M17 4a4 4 0 010 7M18 14c3 1 4 4 4 7',
  trophy: 'M8 4h8v6a4 4 0 01-8 0zM8 6H4c0 3 2 5 4 5M16 6h4c0 3-2 5-4 5M12 14v4M8 21h8', dice: 'M4 4h16v16H4zM8 8h.01M16 16h.01M12 12h.01M16 8h.01M8 16h.01', radar: 'M12 2l9 5v10l-9 5-9-5V7zM12 7l4 2v5l-4 3-4-3V9z', bulb: 'M9 18h6M10 21h4M12 3a6 6 0 00-4 10c1 1 1 2 1 3h6c0-1 0-2 1-3a6 6 0 00-4-10z',
  clock: 'M12 21a9 9 0 100-18 9 9 0 000 18zM12 7v5l4 2', hash: 'M9 3L7 21M17 3l-2 18M4 9h17M3 15h17', grid: 'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z', bars: 'M5 20V10M12 20V4M19 20v-7', scatter: 'M3 3v18h18M8 15h.01M11 10h.01M14 13h.01M17 7h.01M19 11h.01',
  flame: 'M12 3c1 4 6 6 6 11a6 6 0 01-12 0c0-3 2-4 3-6 1 2 2 2 2 2s-1-4 1-7z', flag: 'M5 21V4h13l-3 4 3 4H5', share: 'M18 8a3 3 0 100-6 3 3 0 000 6zM6 15a3 3 0 100-6 3 3 0 000 6zM18 22a3 3 0 100-6 3 3 0 000 6zM9 11l6-4M9 14l6 4', download: 'M12 3v12M7 10l5 5 5-5M5 21h14', upload: 'M12 16V4M7 9l5-5 5 5M5 21h14',
  calculator: 'M5 3h14v18H5zM8 7h8M8 12h.01M12 12h.01M16 12h.01M8 16h.01M12 16h.01M16 16h.01', toggle: 'M8 7h8a5 5 0 010 10H8A5 5 0 018 7zM16 14a2 2 0 100-4 2 2 0 000 4z', flask: 'M9 3h6M10 3v6l-5 10c-1 1 0 2 1 2h12c1 0 2-1 1-2L14 9V3M7 15h10', pulse: 'M3 12h4l3-8 4 16 3-8h4',
  user: 'M12 12a4 4 0 100-8 4 4 0 000 8zM4 21c0-4 4-6 8-6s8 2 8 6', shield: 'M12 3l8 3v6c0 5-4 8-8 9-4-1-8-4-8-9V6z', bell: 'M6 17V11a6 6 0 0112 0v6l2 2H4zM10 21h4', database: 'M4 6c0-4 16-4 16 0s-16 4-16 0zM4 6v12c0 4 16 4 16 0V6M4 12c0 4 16 4 16 0',
};
export const icon = (name, cls = 'ico') => `<svg class="${cls}" viewBox="0 0 24 24" aria-hidden="true"><path d="${P[name] || P.info}"/></svg>`;

// ---------- sections: six places instead of a long row of screens ----------
export const SECTIONS = [
  ['home', 'Home', 'home', [['home', 'Overview']]],
  ['journal', 'Trades', 'list', [['trades', 'All trades'], ['calendar', 'Calendar']]],
  ['insights', 'Insights', 'insight', [['playbook', 'Strategies'], ['insights', 'Patterns'], ['behaviour', 'Habits']]],
  ['improve', 'Improve', 'target', [['lab', 'Coach & lab'], ['challenge', 'Challenge']]],
  ['reports', 'Reports', 'report', [['reports', 'Reports']]],
  ['setup', 'Setup', 'gear', [['setup', 'Connect & limits'], ['plan', 'Plan'], ['checkup', 'Report check-up']]],
];
const PARENT = { trade: 'trades', day: 'calendar', report: 'reports', guide: 'home' };
export function navigation(route, hidden = []) {
  const here = PARENT[route] || route, section = SECTIONS.find(s => s[3].some(t => t[0] === here)) || SECTIONS[0];
  const main = SECTIONS.map(([key, label, ic, tabs]) => { const open = tabs.filter(t => !hidden.includes(t[0])); if (!open.length) return ''; const on = key === section[0];
    return `<a href="#${open[0][0]}" class="${on ? 'on' : ''}" data-section="${key}" ${on ? 'aria-current="page"' : ''}>${icon(ic)}<span>${label}</span></a>`; }).join('');
  const tabs = section[3].filter(t => !hidden.includes(t[0]));
  const sub = tabs.length > 1 ? tabs.map(([k, label]) => `<a href="#${k}" class="${k === here ? 'on' : ''}" ${k === here ? 'aria-current="page"' : ''}>${label}</a>`).join('') : '';
  return { main, sub };
}

// ---------- help ----------
const clean = s => s.replace(/\s+/g, ' ').trim().toLowerCase();
function keyFor(text) {
  const t = clean(text);
  if (CARDS[t]) return t;
  if (/^grade /.test(t)) return 'grade';
  if (/^your coach/.test(t)) return 'your coach';
  if (/^[a-z]+ 20\d\d$/.test(t)) return 'calendar';
  return Object.keys(CARDS).filter(k => t.startsWith(k)).sort((a, b) => b.length - a.length)[0] || null;
}
const helpStore = new Map(); let seq = 0;
function helpButton(entry, label) {
  const id = 'h' + (++seq); helpStore.set(id, entry);
  const b = document.createElement('button'); b.type = 'button'; b.className = 'help-q'; b.dataset.help = id; b.setAttribute('aria-label', `What is ${label}?`); b.setAttribute('aria-expanded', 'false'); b.textContent = '?'; return b;
}
const helpHtml = e => `<b>${esc(e.title)}</b>${e.what ? `<p>${esc(e.what)}</p>` : ''}${e.how ? `<h4>How it is worked out</h4><p>${esc(e.how)}</p>` : ''}${e.use ? `<h4>What to do</h4><p>${esc(e.use)}</p>` : ''}${e.notes?.size ? `<h4>Good to know</h4>${[...e.notes.values()].map(n => `<p>${n}</p>`).join('')}` : ''}${/\bR\b|R\./.test((e.how || '') + (e.what || '') + [...(e.notes?.values() || [])].join(' ')) ? `<p class="term">${TERMS}</p>` : ''}`;

let pop, pinned = null, hideTimer;
function showHelp(btn, pin) {
  const e = helpStore.get(btn.dataset.help); if (!e) return;
  clearTimeout(hideTimer);
  if (!pop) { pop = document.createElement('div'); pop.id = 'help-pop'; pop.setAttribute('role', 'dialog'); document.body.appendChild(pop);
    pop.addEventListener('pointerenter', () => clearTimeout(hideTimer)); pop.addEventListener('pointerleave', () => !pinned && hideHelp()); }
  pop.innerHTML = `<button type="button" class="pop-close" aria-label="Close help">&times;</button>${helpHtml(e)}`; pop.setAttribute('aria-label', e.title);
  pop.className = 'on'; pop.style.left = pop.style.top = '';
  if (innerWidth >= 700) {                                    // beside the button, kept inside the window
    const r = btn.getBoundingClientRect(), w = pop.offsetWidth, h = pop.offsetHeight;
    pop.style.left = Math.max(10, Math.min(innerWidth - w - 10, r.left - 20)) + 'px';
    pop.style.top = Math.max(10, r.bottom + h + 14 < innerHeight ? r.bottom + 8 : r.top - h - 8) + 'px';
  }
  document.querySelectorAll('.help-q[aria-expanded="true"]').forEach(x => x.setAttribute('aria-expanded', 'false')); btn.setAttribute('aria-expanded', 'true');
  pinned = pin ? btn : null;
}
export function hideHelp() { pinned = null; if (pop) pop.className = ''; document.querySelectorAll('.help-q[aria-expanded="true"]').forEach(x => x.setAttribute('aria-expanded', 'false')); }

// ---------- one pass over a freshly drawn screen ----------
const FIGURE_BOXES = '.compare > div, .facts > div, .brief > div, .meter, .part, .dial, .health, .odds > div';
const first = (el, list) => list.map(s => el.querySelector(s)).find(Boolean);                        // by priority, not page order
const labelOf = el => (first(el, [':scope > small', 'dt', '.meter-head span', ':scope > span', ':scope > b'])?.textContent || '').trim();
const valueOf = el => (el.querySelector(':scope > b, dd, .meter-head b')?.textContent || '').trim();

// a card left alone in its row takes the whole row, so there are no half-empty lines
export function fillRows(view) {
  view.querySelectorAll('.grid').forEach(grid => {
    const cards = [...grid.children].filter(c => c.classList.contains('card'));
    let open = null;
    for (const c of cards) {
      if (c.dataset.auto) { c.classList.remove('wide'); delete c.dataset.auto; }
      if (c.classList.contains('wide')) { if (open) { open.classList.add('wide'); open.dataset.auto = '1'; open = null; } continue; }
      open = open ? null : c;
    }
    if (open) { open.classList.add('wide'); open.dataset.auto = '1'; }
  });
}

export function enhance(view) {
  fillRows(view);
  // cards: icon, "?" and long notes tucked into the help
  view.querySelectorAll('.card').forEach(card => {
    const title = card.querySelector(':scope > .card-head h2'); if (!title) return;
    if (!card.ui) {
      const text = [...title.childNodes].filter(n => n.nodeType === 3).map(n => n.textContent).join(' ').trim() || title.textContent.trim(), key = keyFor(text), base = CARDS[key] || { icon: 'info' };
      card.ui = { title: text, what: base.what, how: base.how, use: base.use, notes: new Map() };
      title.insertAdjacentHTML('afterbegin', `<span class="badge">${icon(base.icon)}</span>`);
      title.appendChild(helpButton(card.ui, text));
      if (!key) card.dataset.nohelp = '1';
    }
    if (card.closest('.sheet-doc')) return;                   // the printable report keeps its wording
    card.querySelectorAll('p.note:not(.keep)').forEach(p => { card.ui.notes.set(p.parentElement.id || p.textContent.slice(0, 24), p.innerHTML); p.remove(); });
  });
  const ring = view.querySelector('.hero-ring');
  if (ring && !ring.ui) { ring.ui = true; ring.dataset.act = 'score'; ring.setAttribute('role', 'button'); ring.tabIndex = 0; ring.setAttribute('aria-label', 'See what makes up the score');
    const hint = ring.querySelector('.hint'); if (hint) hint.appendChild(helpButton({ title: 'Habit score', ...CARDS.score, notes: new Map() }, 'the habit score')); }
  // single figures: a "?" where we can explain it, and every box opens its details
  view.querySelectorAll('.tile').forEach(el => { if (el.ui) return; el.ui = true; const label = labelOf(el); const text = FIGURES[clean(label)]; if (text) el.setAttribute('title', text); el.classList.add('glow'); });
  view.querySelectorAll('.dial > small').forEach(s => { s.dataset.label = s.dataset.label || s.textContent.replace(/\s*\(.*\)/, '').trim(); });
  view.querySelectorAll(FIGURE_BOXES).forEach(el => {
    if (el.ui || el.closest('.sheet-doc')) return; el.ui = true;
    const label = labelOf(el); if (!label) return;
    const text = FIGURES[clean(label)];
    if (!el.dataset.act && !el.querySelector('button, a, input, select')) { el.dataset.act = 'figure'; el.dataset.key = label; el.setAttribute('role', 'button'); el.tabIndex = 0; el.setAttribute('aria-label', `${label}: ${valueOf(el)}. Open details`); }
    el.classList.add('glow');
    const head = el.querySelector(':scope > small, dt, .meter-head span');
    if (text && head) head.appendChild(helpButton({ title: label, what: text, notes: new Map() }, label));
  });
  view.querySelectorAll('.setup, .factor, .q-box, .trade, .pill, .side-btn, .sides button, .quad button, .story, .node, .idea').forEach(el => el.classList.add('glow'));
  if (!reduced()) { countUp(view); revealOnScroll(view); }
}

// numbers run up to their value; the final text is always exactly what the screen computed
function countUp(view) {
  view.querySelectorAll('.tile > b, .compare b, .big, .brief b, .q-count').forEach(el => {
    if (el.counted || el.children.length) return; el.counted = true;
    const text = el.textContent, m = /^([+\-]?)([\d,]+(?:\.\d+)?)(.*)$/.exec(text.trim()); if (!m || /:/.test(text)) return;
    const to = parseFloat(m[2].replace(/,/g, '')), places = (m[2].split('.')[1] || '').length; if (!to) return;
    const t0 = performance.now();
    const step = now => { const p = Math.min(1, (now - t0) / 600), v = to * (1 - Math.pow(1 - p, 3)); el.textContent = p < 1 ? m[1] + v.toLocaleString('en-US', { minimumFractionDigits: places, maximumFractionDigits: places }) + m[3] : text; if (p < 1) requestAnimationFrame(step); };
    requestAnimationFrame(step); setTimeout(() => { el.textContent = text; }, 900);
  });
}
let watcher;
function revealOnScroll(view) {
  if (typeof IntersectionObserver === 'undefined') return;
  watcher = watcher || new IntersectionObserver(list => list.forEach(x => { if (x.isIntersecting) { x.target.classList.remove('below'); watcher.unobserve(x.target); } }), { rootMargin: '0px 0px -4% 0px' });
  view.querySelectorAll('.card').forEach(c => { if (c.seen) return; c.seen = true; if (c.getBoundingClientRect().top > innerHeight) { c.classList.add('below'); watcher.observe(c); setTimeout(() => c.classList.remove('below'), 4000); } });
}

export function start(view) {
  let queued = false;
  const run = () => { queued = false; enhance(view); };
  new MutationObserver(() => { if (!queued) { queued = true; queueMicrotask(run); } }).observe(view, { childList: true, subtree: true });
  document.addEventListener('click', e => {
    const q = e.target.closest('.help-q');
    if (q) { e.preventDefault(); e.stopPropagation(); return pinned === q ? hideHelp() : showHelp(q, true); }
    if (e.target.closest('.pop-close') || (pop && !e.target.closest('#help-pop'))) hideHelp();
  }, true);
  if (matchMedia('(hover: hover)').matches) {
    document.addEventListener('pointerover', e => { const q = e.target.closest?.('.help-q'); if (q && !pinned) showHelp(q, false); });
    document.addEventListener('pointerout', e => { if (e.target.closest?.('.help-q') && !pinned) { clearTimeout(hideTimer); hideTimer = setTimeout(() => !pinned && hideHelp(), 220); } });
  }
  document.addEventListener('focusin', e => { if (e.target.matches?.('.help-q:focus-visible') && !pinned) showHelp(e.target, false); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape') hideHelp(); });
  window.addEventListener('scroll', () => { if (pinned && innerWidth >= 700) hideHelp(); }, { passive: true });
  window.addEventListener('hashchange', hideHelp);
  document.addEventListener('pointermove', e => { const g = e.target.closest?.('.glow'); if (!g) return; const r = g.getBoundingClientRect(); g.style.setProperty('--mx', (e.clientX - r.left) + 'px'); g.style.setProperty('--my', (e.clientY - r.top) + 'px'); }, { passive: true });
  run();
}
