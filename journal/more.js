// Screens for the coach, trade stories, screenshots, day replay, challenge tracker and printable report.
import * as E from './engine.js';
import * as I from './insights.js';
import * as C from './coach.js';
import { esc, lines, radar, ring, reduced } from './charts.js';

export function more(k) {
  const { S, $, card, money, rr, amount, tone, pct, plural, when, dayName, tz, ruleName, tradeRow, toast, render } = k;
  const now = () => S.mode === 'demo' || S.mode === 'upload' ? S.a.now : Math.floor(Date.now() / 1000);
  const LIGHT = { '-1': 'mute', 0: 'good', 1: 'warn', 2: 'bad' };

  // ---------- coach ----------
  const factorRows = c => c.factors.map((f, i) => `<button class="factor v-${f.verdict}" style="--i:${i}" ${f.n ? `data-act="ids" data-key="${f.ids.join(',')}"` : 'disabled'}><i></i><span><b>${esc(f.label)}</b><small>${f.verdict === 'few' ? `only ${plural(f.n, 'trade')} - 10 needed` : `${plural(f.n, 'trade')} · ${pct(f.winRate)} winners`}</small></span><em class="${f.verdict === 'few' ? '' : tone(f.avg)}">${f.n ? rr(f.avg) : '-'}</em></button>`).join('');
  function coachCard(at = now(), title = 'Your coach: the next trade') {
    const c = C.coach(S.a.trades, at, tz()); if (!S.a.stats.n) return '';
    return card(title, `<div class="coach light-${LIGHT[c.level]}"><div class="beacon" aria-hidden="true"><i></i><i></i><i></i></div><p><b>${esc(C.coachHeadline(c))}</b>${c.level >= 0 ? `<small>Your average is ${rr(c.base)} a trade over ${c.history}. Each line is your record in a situation like this one.</small>` : `<small>${plural(c.history, 'trade')} so far.</small>`}</p></div>
      ${c.level >= 0 ? `<div class="factors">${factorRows(c)}</div><p class="note keep">This describes your past. It does not say where the price will go.</p>` : ''}`, { cls: 'wide' });
  }
  function momentCard(t) {
    if (t.source === 'ea') return '';
    const c = C.coach(S.a.trades, t.open_time, tz()); if (c.level < 0) return '';
    return card('When you clicked', `<div class="coach light-${LIGHT[c.level]} small"><div class="beacon" aria-hidden="true"><i></i><i></i><i></i></div><p><b>${c.level === 2 ? 'Your record was clearly against it' : c.level === 1 ? 'One part of your record was against it' : 'Your record did not argue against it'}</b><small>Judged only on the ${c.history} trades closed before this one.</small></p></div><div class="factors">${factorRows(c)}</div>`);
  }
  const storyCard = t => card('What happened', `<ol class="story-lines">${C.story(S.a.trades, t, S.a.flags, tz(), v => money(v, false)).filter(s => !Object.values(E.RULE_INFO).some(r => s.text.startsWith(r.name + ':'))).map((s, i) => `<li class="${s.tone}" style="--i:${i}">${esc(s.text)}</li>`).join('')}</ol>`, { cls: 'wide' });

  // ---------- screenshots (kept only in this browser) ----------
  const db = () => new Promise((ok, no) => { const r = indexedDB.open('gtej_shots', 1); r.onupgradeneeded = () => r.result.createObjectStore('s'); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
  const tx = async (mode, fn) => { const d = await db(); return new Promise((ok, no) => { const t = d.transaction('s', mode), out = fn(t.objectStore('s')); t.oncomplete = () => ok(out?.result); t.onerror = () => no(t.error); }); };
  const owner = () => S.mode === 'live' ? String(S.accountId) : S.mode;
  const shotCard = () => card('Screenshots <small class="muted">stay on this device</small>', `<div id="shots" class="shots"></div><label class="btn ghost small">Add pictures<input type="file" hidden multiple accept="image/png,image/jpeg" data-more="shots"></label><p class="note">MT5 saves them in File &gt; Open Data Folder &gt; MQL5 &gt; Files &gt; GTE_Journal. Choose any number at once: each finds its trade by its file name.</p>`);
  const urls = [];
  async function mountShots(id) {
    const box = $('#shots'); if (!box) return;
    urls.splice(0).forEach(u => URL.revokeObjectURL(u));
    const found = [];
    for (const kind of ['open', 'close', 'other']) { const b = await tx('readonly', s => s.get(`${owner()}/${id}/${kind}`)).catch(() => null); if (b) found.push([kind, b]); }
    box.innerHTML = found.length ? found.map(([kind, b]) => { const u = URL.createObjectURL(b); urls.push(u); return `<figure><button data-act="zoom" data-key="${u}" aria-label="Open the ${kind} picture"><img src="${u}" alt="Chart at ${kind}"></button><figcaption>${kind === 'open' ? 'At entry' : kind === 'close' ? 'At exit' : 'Picture'}</figcaption></figure>`; }).join('') : '<div class="empty">No picture for this trade yet.</div>';
  }
  async function addShots(files, id) {
    let saved = 0, unknown = 0;
    for (const f of [...files].slice(0, 400)) {
      if (!/^image\/(png|jpeg)$/.test(f.type) || f.size > 6e6) { unknown++; continue; }
      const m = /^(\d+)_(open|close)\./i.exec(f.name), key = m ? `${owner()}/${m[1]}/${m[2].toLowerCase()}` : files.length === 1 && id ? `${owner()}/${id}/other` : null;
      if (!key) { unknown++; continue; }
      await tx('readwrite', s => s.put(f, key)); saved++;
    }
    toast(`${plural(saved, 'picture')} saved in this browser${unknown ? `, ${unknown} not matched to a trade` : ''}.`); mountShots(id);
  }

  // ---------- day replay ----------
  let day = null;
  function dayPage() {
    const key = S.arg && S.a.calendar.has(S.arg) ? S.arg : [...S.a.calendar.keys()].at(-1);
    if (!key) return card('Day replay', '<div class="empty">No closed trades yet.</div>');
    const d = C.daySteps(S.a.trades, S.a.flags, key, tz()), keys = [...S.a.calendar.keys()], i = keys.indexOf(key);
    day = { d, key, at: reduced() ? d.steps.length : 0, playing: !reduced() };
    const gave = d.peak - d.total;
    return `<div class="trade-top reveal"><button class="btn ghost small" data-act="go" data-key="calendar">Calendar</button><h1>${dayName(key)} <span class="${tone(d.total)}">${d.money ? money(d.total) : rr(d.total)}</span></h1>
      <div class="pager"><button class="icon-btn" ${i > 0 ? `data-act="go" data-key="day/${keys[i - 1]}"` : 'disabled'} aria-label="Earlier day">&#8249;</button><button class="icon-btn" ${i < keys.length - 1 ? `data-act="go" data-key="day/${keys[i + 1]}"` : 'disabled'} aria-label="Later day">&#8250;</button></div></div>
      <div class="grid">${card('The day, step by step', `<div id="day-chart" class="day-chart"></div><div class="replay-bar"><button class="btn small" data-act="day-play">Pause</button><input type="range" min="0" max="${d.steps.length}" value="0" step="1" data-more="day-scrub" aria-label="Step through the day"><button class="btn ghost small" data-act="day-end">End</button><span class="replay-time" id="day-time"></span></div>`, { cls: 'wide' })}
      ${card('Narration', '<ol id="day-log" class="day-log" aria-live="off"></ol>', { cls: 'wide' })}
      ${card('The day in figures', `<div class="compare"><div><small>Trades</small><b>${d.trades}</b></div><div><small>With a flag</small><b class="${d.flagged ? 'warn' : 'pos'}">${d.flagged}</b></div><div><small>Highest point</small><b>${d.money ? money(d.peak) : rr(d.peak)}</b></div><div><small>Given back from it</small><b class="${gave > 0 ? 'neg' : ''}">${d.money ? money(gave, false) : rr(gave)}</b></div></div>`, { cls: 'wide' })}</div>`;
  }
  function drawDay() {
    if (!day || !$('#day-chart')) return;
    const { d, at } = day, shown = d.steps.slice(0, at), W = innerWidth < 760 ? 360 : 900, H = 260, t0 = d.steps[0].at - 600, t1 = d.steps.at(-1).at + 600;
    const vals = [0, ...d.steps.map(s => s.total)], lo = Math.min(...vals), hi = Math.max(...vals), pad = (hi - lo || 1) * 0.15;
    const x = t => 10 + (W - 20) * (t - t0) / (t1 - t0), y = v => 14 + (H - 40) * (hi + pad - v) / (hi - lo + 2 * pad);
    let path = `M${x(t0)} ${y(0)}`, prev = 0; for (const s of shown) if (s.kind === 'close') { path += `L${x(s.at)} ${y(prev)}L${x(s.at)} ${y(s.total)}`; prev = s.total; }
    const last = shown.at(-1); if (last) path += `L${x(last.at)} ${y(prev)}`;
    const marks = shown.filter(s => s.kind === 'open').map(s => { const done = shown.some(q => q.kind === 'close' && q.t === s.t), bad = s.flags.length; return `<g class="mark ${bad ? 'bad' : ''} ${s === last ? 'fresh' : ''}" transform="translate(${x(s.at)} ${H - 22})" data-act="trade" data-key="${s.t.position_id}" tabindex="0" role="button" aria-label="Trade at ${when(s.at)}"><circle r="${bad ? 7 : 5}" class="${done ? ((s.t.net ?? s.t.r) >= 0 ? 'win' : 'loss') : 'live'}"/></g>`; }).join('');
    $('#day-chart').innerHTML = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Running result through the day"><line class="axis" x1="10" x2="${W - 10}" y1="${y(0)}" y2="${y(0)}"/><line class="gridline" x1="10" x2="${W - 10}" y1="${H - 22}" y2="${H - 22}"/><path class="day-line ${prev >= 0 ? 'up' : 'down'}" d="${path}"/>${last ? `<circle class="head" cx="${x(last.at)}" cy="${y(prev)}" r="5"/>` : ''}${marks}</svg>`;
    $('#day-log').innerHTML = shown.slice().reverse().slice(0, 14).map((s, i) => {
      const t = s.t, text = s.kind === 'open' ? `${t.dir > 0 ? 'Bought' : 'Sold'} ${esc(t.symbol)}${S.money ? ' ' + t.lots : ''}${t.sl_open ? '' : ', no stop'}` : `${esc(t.symbol)} closed ${amount(t.net, t.r)} · running ${d.money ? money(s.total) : rr(s.total)}`;
      return `<li class="${s.flags.length ? 'bad' : s.kind === 'close' ? ((t.net ?? t.r) >= 0 ? 'good' : 'loss') : ''} ${i === 0 ? 'fresh' : ''}"><time>${when(s.at).slice(-5)}</time><span>${text}${s.flags.map(f => `<i class="chip lv-${f.level}">${esc(ruleName(f.rule))}</i>`).join('')}</span></li>`; }).join('');
    $('#day-time').textContent = last ? when(last.at) : 'Before the first trade'; $('[data-more="day-scrub"]').value = at; $('[data-act="day-play"]').textContent = day.playing ? 'Pause' : at >= d.steps.length ? 'Replay' : 'Play';
  }
  function runDay() {
    drawDay(); const mine = day; if (!mine) return; clearInterval(runDay.h);
    runDay.h = setInterval(() => { if (day !== mine || !$('#day-chart')) return clearInterval(runDay.h); if (!mine.playing) return; if (mine.at >= mine.d.steps.length) { mine.playing = false; drawDay(); return; } mine.at++; drawDay(); }, 750);
  }

  // ---------- challenge ----------
  const key = () => 'gtej_challenge_' + owner();
  const load = () => { try { return JSON.parse(localStorage.getItem(key()) || '{}'); } catch (e) { return {}; } };
  const defaults = () => ({ ...C.CHALLENGE, start: E.dayKey(now() - 30 * 86400, tz()), ...load() });
  function challengePage() {
    const c = defaults(), field = (id, label, val, step = 1, type = 'number') => `<label>${label}<input id="ch-${id}" type="${type}" ${type === 'number' ? `min="0" step="${step}"` : ''} value="${val ?? ''}" ${id === 'balance' ? 'placeholder="from your account"' : ''} data-more="ch"></label>`;
    const form = card('Your challenge rules', `<div class="form">${field('start', 'Start date', c.start, 1, 'date')}${field('balance', 'Starting balance', c.balance)}${field('target', 'Profit target %', c.target, 0.5)}${field('daily', 'Daily loss limit %', c.daily, 0.5)}${field('total', 'Total loss limit %', c.total, 0.5)}${field('minDays', 'Fewest trading days', c.minDays)}</div><label class="check"><input type="checkbox" id="ch-trailing" ${c.trailing ? 'checked' : ''} data-more="ch"> The total limit trails your highest balance</label><p class="note">Works for a funded-account challenge or your own goal. Saved in this browser. Check your firm's exact wording.</p>`, { cls: 'wide' });
    return `<div class="grid">${card('Challenge tracker', '<div id="ch-out"></div>', { cls: 'wide' })}${card('Odds of passing', '<div id="ch-odds"></div>', { cls: 'wide' })}${form}</div>`;
  }
  function runChallenge() {
    const out = $('#ch-out'); if (!out) return;
    const started = Object.keys(load()).length > 0;
    if (!started) {
      out.innerHTML = '<div class="start-box"><p><b>Set your rules, then start.</b></p><p class="muted">Check the rules below. Tracking begins on the date you choose.</p><div class="row"><button class="btn" data-act="ch-restart">Start from today</button><button class="btn ghost" data-act="ch-past">Test my last 30 days</button></div></div>';
      $('#ch-odds').innerHTML = '<div class="empty">Odds appear when a challenge is running.</div>'; return;
    }
    const s = C.challenge(S.a.trades, defaults(), S.a.balance, now(), tz()), m = v => S.money ? money(v, false) : pct(v / s.start);
    const dial = (label, part, text, bad) => `<div class="dial">${ringArc(Math.max(0, Math.min(1, part)), bad)}<b>${text}</b><small>${label}</small></div>`;
    out.innerHTML = `<div class="verdict ${s.status}"><b>${s.status === 'passed' ? 'Target reached' : s.status === 'failed' ? 'A limit was broken' : 'In progress'}</b><span>${s.status === 'passed' ? `on ${dayName(s.reached)}` : s.status === 'failed' ? `${s.breach.rule} on ${dayName(s.breach.day)}` : `${plural(s.trades, 'closed trade')} since the start date`}</span></div>
      <div class="dials">${dial('of the profit target', s.profit / s.goal, S.money ? money(s.profit) : pct(s.profit / s.start))}${s.cfg.daily ? dial('worst day, of the daily limit', s.worstDay / s.dayMax, pct(s.worstDay / s.dayMax), s.worstDay / s.dayMax >= 0.6) : ''}${s.cfg.total ? dial('worst fall, of the total limit', s.worstFall / s.allMax, pct(s.worstFall / s.allMax), s.worstFall / s.allMax >= 0.6) : ''}${dial(`trading days (${s.cfg.minDays} needed)`, s.cfg.minDays ? s.days / s.cfg.minDays : 1, String(s.days))}</div>
      ${s.status === 'running' ? `<div class="compare"><div><small>You can still lose today</small><b>${m(s.dayRoom)}</b></div><div><small>Room left in total</small><b>${m(s.totalRoom)}</b></div><div><small>Still to make</small><b>${m(Math.max(0, s.goal - s.profit))}</b></div></div>` : `<div class="row">${s.breach ? `<button class="link" data-act="trade" data-key="${s.breach.id}">See the trade that broke it</button>` : ''}<button class="btn small" data-act="ch-restart">Start a new attempt today</button></div>`}
      ${s.curve.length > 1 ? lines([{ name: 'Profit since start', cls: 's1', pts: s.curve.map(p => [p[0], p[1] - s.start]) }], { area: false, fmt: v => S.money ? Math.round(v).toLocaleString('en-US') : pct(v / s.start) }) : ''}<p class="note keep">Counts closed trades only. Firms usually count open losses too, so you may have less room than shown. Past floating results are not known.</p>`;
    const box = $('#ch-odds'), odds = [0.25, 0.5, 1, 2].map(risk => C.passOdds(S.a.trades, s, { risk })).filter(Boolean);
    box.innerHTML = odds.length ? `<div class="odds">${odds.map((o, i) => `<div style="--i:${i}"><b>${o.risk}% a trade</b><div class="odds-bar" role="img" aria-label="${pct(o.pass)} passed, ${pct(o.fail)} broke a limit"><i class="p" style="width:${(100 * o.pass).toFixed(1)}%"></i><i class="o" style="width:${(100 * o.open).toFixed(1)}%"></i><i class="f" style="width:${(100 * o.fail).toFixed(1)}%"></i></div><small><span class="pos">${pct(o.pass)} passed</span> · <span class="neg">${pct(o.fail)} broke a limit</span>${o.open > 0.005 ? ` · ${pct(o.open)} unfinished` : ''}${o.days ? ` · usually ${plural(Math.round(o.days), 'day')}` : ''}</small></div>`).join('')}</div><p class="note keep">1,500 random replays of your own ${odds[0].n} results at each risk size. It assumes you keep trading as you did; it is not a promise.</p>`
      : `<div class="empty">${s.status !== 'running' ? 'Odds are shown while a challenge is running.' : 'Needs 30 closed trades with a known risk.'}</div>`;
  }
  const ringArc = (p, bad) => { const L = 2 * Math.PI * 34; return `<svg class="arc-ring ${bad ? 'bad' : ''}" viewBox="0 0 80 80" aria-hidden="true"><circle cx="40" cy="40" r="34"/><circle class="fg" cx="40" cy="40" r="34" stroke-dasharray="${L}" style="--from:${L};--to:${L * (1 - p)}" transform="rotate(-90 40 40)"/></svg>`; };

  // ---------- printable report ----------
  function reportPage() {
    const months = [...new Set([...S.a.calendar.keys()].map(d => d.slice(0, 7)))]; if (!months.length) return card('Report', '<div class="empty">No closed trades yet.</div>');
    const m = months.includes(S.arg) ? S.arg : months.at(-1), list = S.a.trades.filter(t => t.close_time && E.dayKey(t.close_time, tz()).startsWith(m)), ids = new Set(list.map(t => t.position_id)), flags = S.a.flags.filter(f => ids.has(f.position_id));
    const st = E.stats(list), rep = I.habitReport(list, flags), prof = I.profile(list, flags, tz()), name = new Date(m + '-01T00:00:00Z').toLocaleDateString('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' });
    const grade = E.mean(list.map(t => t.grade).filter(g => g != null)), worst = rep.rows.find(r => (r.net ?? r.totalR) < 0), i = months.indexOf(m);
    return `<div class="trade-top reveal no-print"><button class="btn ghost small" data-act="go" data-key="reports">Reports</button><div class="pager"><button class="icon-btn" ${i > 0 ? `data-act="go" data-key="report/${months[i - 1]}"` : 'disabled'} aria-label="Earlier month">&#8249;</button><button class="icon-btn" ${i < months.length - 1 ? `data-act="go" data-key="report/${months[i + 1]}"` : 'disabled'} aria-label="Later month">&#8250;</button></div><button class="btn small" data-act="print">Print or save as PDF</button></div>
      <article class="sheet-doc"><header><small>GoldTriEngine Auto Journal · ${S.mode === 'demo' ? 'SAMPLE DATA' : S.data.account.demo ? 'Demo account' : 'Trading report'}</small><h1>${esc(name)}</h1></header>
      <div class="grid">${card('Result', `<div class="compare"><div><small>Net</small><b class="${tone(st.net)}">${st.money ? money(st.net) : rr(st.net)}</b></div><div><small>Trades</small><b>${st.n}</b></div><div><small>Winners</small><b>${pct(st.winRate)}</b></div><div><small>Per trade</small><b>${rr(st.expectancyR)}</b></div><div><small>Habit grade</small><b>${E.letter(grade == null ? null : Math.round(grade))}</b></div><div><small>Largest fall</small><b>${st.money ? money(st.maxDrawdown, false) : rr(st.maxDrawdown)}</b></div></div>`, { cls: 'wide' })}
      ${prof ? card('Behaviour', radar(prof, null)) : ''}${card('Habits', rep.rows.length ? `<table><thead><tr><th>Habit</th><th>Trades</th><th>Result</th></tr></thead><tbody>${rep.rows.map(r => `<tr><td>${esc(r.name)}</td><td>${r.n}</td><td class="${tone(r.net ?? r.totalR)}">${amount(r.net, r.totalR)}</td></tr>`).join('')}</tbody></table><p class="note">Clean trades: ${rep.clean.n}, ${rr(rep.clean.avgR)} each.</p>` : '<div class="ok-note">No flagged habit this month.</div>')}
      ${card('One thing for next month', `<p class="mid">${worst ? esc(E.RULE_INFO[worst.rule].tip) : 'Keep the same routine.'}</p>`, { cls: 'wide' })}</div><p class="note">Figures describe past trades. This is not trading advice.</p></article>`;
  }

  // ---------- events ----------
  const acts = {
    'day-play': () => { if (!day) return; if (day.at >= day.d.steps.length) day.at = 0; day.playing = !day.playing || day.at === 0; drawDay(); },
    'day-end': () => { if (!day) return; day.at = day.d.steps.length; day.playing = false; drawDay(); },
    playday: d => { k.closeSheet(); location.hash = '#day/' + d; },
    'ch-past': () => { try { localStorage.setItem(key(), JSON.stringify(defaults())); } catch (err) { toast('This browser would not save the rules.', true); } render(); },
    'ch-restart': () => { const c = { ...defaults(), start: E.dayKey(now(), tz()), balance: null }; try { localStorage.setItem(key(), JSON.stringify(c)); } catch (err) { toast('This browser would not save the rules.', true); } render(); },
    zoom: u => k.openSheet('Chart picture', `<img class="zoomed" src="${esc(u)}" alt="Chart picture of the trade">`),
    print: () => window.print(),
  };
  document.addEventListener('input', e => {
    const a = e.target.dataset.more;
    if (a === 'day-scrub' && day) { day.playing = false; day.at = +e.target.value; drawDay(); }
  });
  document.addEventListener('change', e => {
    const a = e.target.dataset.more;
    if (a === 'shots') addShots(e.target.files, +S.arg).catch(() => toast('Could not save the pictures in this browser.', true));
    if (a === 'ch') {
      const v = id => $('#ch-' + id).value, n = (id, d) => v(id) === '' ? d : Math.max(0, +v(id));
      const cfg = { start: v('start') || null, balance: n('balance', null), target: n('target', 10), daily: n('daily', 5), total: n('total', 10), minDays: Math.round(n('minDays', 0)), trailing: $('#ch-trailing').checked };
      try { localStorage.setItem(key(), JSON.stringify(cfg)); } catch (err) { toast('This browser would not save the rules.', true); }
      runChallenge();
    }
  });
  return { coachCard, momentCard, storyCard, shotCard, mountShots, dayPage, runDay, challengePage, runChallenge, reportPage, acts };
}
