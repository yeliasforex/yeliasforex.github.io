// GTE Auto Journal - screens. All figures come from engine.js; everything typed by anyone is escaped before it is shown.
import * as E from './engine.js';
import * as I from './insights.js';
import { more } from './more.js';
import * as RD from './reading.js';
import { safeData } from './safe.js';
import { plans } from './plan.js';
import { replayMarks, LAYERS } from './marks.js';
import { contextFacts } from './context.js';
import { frames } from './timeframe.js';
import * as UI from './ui.js';
import * as TIPS from './tips.js';
import { FIGURES } from './help.js';
import { demoData } from './demo.js';
import { parseReport, decodeFile } from './report.js';
import { esc, ring, lines, bars, meter, replaySvg, behaviourMap, fan, reduced, radar, columns, heatGrid, scatter } from './charts.js';
import { connect, SHARE, DEV } from './api.js';

const $ = (s, el = document) => el.querySelector(s), $$ = (s, el = document) => [...el.querySelectorAll(s)];
const view = $('#view');
const S = { api: null, mode: 'demo', data: null, a: null, accounts: [], accountId: null, tier: 'pro', route: 'home', arg: null,
  filter: { q: 'all', symbol: 'all', source: 'all' }, shown: 40, month: null, calMode: 'result', group: 'session', money: true, replay: null, lab: { targetR: 2, breakEven: 0, riskPct: 1, trades: 200 }, period: 30, off: null, prefill: null };

// ---------- formats ----------
const tz = () => -new Date().getTimezoneOffset();
const cur = () => S.data?.account?.currency || 'USD';
const money = (v, sign = true) => v == null ? '-' : !S.money ? '•••' : (v < 0 ? '-' : sign && v > 0 ? '+' : '') + Math.abs(v).toLocaleString('en-US', { maximumFractionDigits: Math.abs(v) < 100 ? 2 : 0 }) + (cur() === 'USD' ? ' $' : ' ' + cur());
const rr = v => v == null || !Number.isFinite(v) ? '-' : (v > 0 ? '+' : '') + v.toFixed(2) + 'R';
const amount = (net, r) => S.money && net != null ? money(net) : rr(r);
const val = t => t.net ?? t.r ?? 0;
const pct = v => v == null ? '-' : Math.round(v * 100) + '%';
const when = ts => new Date(ts * 1000).toLocaleString('en-GB', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
const dayName = d => new Date(d + 'T00:00:00Z').toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });
const tone = v => v > 0 ? 'pos' : v < 0 ? 'neg' : '';
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
const gradeBadge = g => `<span class="grade g-${E.letter(g)}" title="Habit grade ${E.letter(g)}: how the trade was handled, not profit">${E.letter(g)}</span>`;
const ruleName = r => E.RULE_INFO[r]?.name || r;
const trade = id => S.a.trades.find(t => t.position_id === +id);
const readOnly = () => S.mode === 'share' || !!S.api?.view;

function toast(msg, bad) { const t = $('#toast'); t.textContent = msg; t.className = 'toast on' + (bad ? ' bad' : ''); clearTimeout(toast.h); toast.h = setTimeout(() => t.className = 'toast', 3800); }
const guard = async fn => { try { await fn(); } catch (e) { toast(e.message || 'Something went wrong', true); } };

// ---------- data ----------
function recompute() {
  safeData(S.data);
  S.a = E.analyze(S.data, { tzOffsetMin: tz(), now: S.data.now ?? Math.floor(Date.now() / 1000) });
  // the chart reading names the setup, unless the trader chose one
  S.examples = RD.examplesFrom(S.data.trades);                                  // the trader's own answers
  S.reads = RD.readAll(S.a.trades, S.a.flags, S.data.bars || {}, S.examples);
  const chosen = new Map(S.data.trades.filter(t => t.labels?.setup).map(t => [t.position_id, t.labels.setup]));
  for (const t of S.a.trades) t.labels.setup = chosen.get(t.position_id) || S.reads.get(t.position_id).setup.setup || undefined;
  S.a.health = E.setupHealth(S.a.trades);
}
// live accounts fetch price bars only when a screen needs them
async function ensureBars(most = 150) {
  if (S.mode !== 'live' || S.barsFor === S.accountId) return false;
  S.barsFor = S.accountId; const owner = S.accountId;
  const need = [...S.a.trades].reverse().filter(t => t.close_time && !S.data.bars[t.position_id]).slice(0, most);
  let got = 0;
  for (let i = 0; i < need.length && S.accountId === owner; i += 20) {       // asked together, so moved charts travel in one request
    const part = await Promise.all(need.slice(i, i + 20).map(t => S.api.rpc('journal_bars_get', { p_acc: owner, p_position: t.position_id }).then(r => [t.position_id, r?.bars]).catch(() => [t.position_id, null])));
    for (const [id, bars] of part) if (bars) { S.data.bars[id] = bars; got++; }
  }
  if (got && S.accountId === owner) recompute();
  return got > 0;
}
function useDemo() { S.mode = 'demo'; S.data = demoData(); S.money = true; recompute(); }
async function loadAccount(id) {
  S.accountId = id; const d = await S.api.rpc('journal_data', { p_acc: id });
  // the higher-timeframe picture arrives separately; an older database simply has none
  const higher = await S.api.rpc('journal_contexts', { p_acc: id }).catch(() => ({}));
  for (const t of d.trades) t.context = higher?.[t.position_id] || null;
  d.bars = {}; S.data = d; S.mode = 'live'; S.tier = d.tier; S.barsFor = null; S.barsAsked = false; recompute();     // fresh data has no bars yet
  await PL.load();
}
async function barsFor(id) {
  if (S.data.bars?.[id]) return S.data.bars[id];
  if (S.mode !== 'live') return null;
  const r = await S.api.rpc('journal_bars_get', { p_acc: S.accountId, p_position: +id });
  if (r?.bars) { S.data.bars[id] = r.bars; recompute(); return r.bars; }
  return null;
}
async function refreshAccounts(pick) {
  const r = await S.api.rpc('journal_accounts_list'); S.accounts = r.accounts; S.tier = r.tier;
  const sel = $('#account'); sel.hidden = !S.accounts.length;
  sel.innerHTML = S.accounts.map(a => `<option value="${esc(a.id)}">${esc(a.name)}${a.demo ? ' (demo)' : ''}</option>`).join('') + '<option value="demo">Sample data</option>';
  const id = pick || (S.accounts.find(a => a.trades > 0) || S.accounts[0])?.id;
  if (id) { sel.value = id; await loadAccount(id); } else useDemo();
}

function banner() {
  const b = $('#banner'); let h = '';
  if (S.mode === 'demo') h = S.api?.signedIn ? `<b>Sample data.</b> These trades are made up. <a href="#setup"><b>Connect your MetaTrader 5</b></a> to see your own, in about two minutes.` : `<b>Sample data.</b> These trades are made up to show how the journal works. <a href="#setup"><b>Connect MetaTrader 5</b></a> or <a href="#checkup">check a report you already have</a>.`;
  else if (S.mode === 'upload') h = `<b>Your uploaded report.</b> It stays in this browser unless you save it. Stop moves are unknown in a report, so some checks are limited.`;
  else if (S.mode === 'share') h = `<b>Shared journal, view only.</b> ${S.data.show_money ? '' : 'Money amounts are hidden by its owner.'} ${S.data.account.demo ? 'This is a demo account.' : ''}`;
  else if (S.data.account.demo) h = '<b>Demo account.</b> Results are not from real money.';
  if (S.api?.view) { const w = S.api.who?.() || {}, lv = w.tier === 'basic' ? 'Basic' : w.plan?.src === 'trial' ? 'Pro, free year' : 'Pro'; h = `<b>Viewing ${esc(w.email || 'a customer')}'s journal</b>, exactly as they see it. Read only. Plan: <b>${lv}</b>${w.plan?.days_left != null ? `, ${w.plan.days_left} days left` : ''}. ` + h; }
  else if (S.mode === 'live') { const p = PL.banner(); if (p) h += (h ? ' ' : '') + p; }
  if (S.mode === 'live' && S.data.account.last_seen) { const mins = (Date.now() - new Date(S.data.account.last_seen)) / 60000; if (mins > 20) h += ` <b>MT5 last reported ${mins < 90 ? Math.round(mins) + ' minutes' : mins < 2880 ? Math.round(mins / 60) + ' hours' : Math.round(mins / 1440) + ' days'} ago.</b> Live protection is paused while it is closed.`; }
  b.hidden = !h; b.innerHTML = h;
}

// ---------- shared pieces ----------
const card = (title, body, { cls = '', aside = '', id = '' } = {}) => `<section class="card reveal ${cls}" ${id ? `id="${id}"` : ''}>${title ? `<header class="card-head"><h2>${title}</h2>${aside}</header>` : ''}${body}</section>`;
const tradeRow = t => `<button class="trade" data-act="trade" data-key="${t.position_id}">
  ${gradeBadge(t.grade)}<span class="trade-main"><b>${esc(t.symbol)} <i class="side ${t.dir > 0 ? 'buy' : 'sell'}">${t.dir > 0 ? 'Buy' : 'Sell'}</i></b><small>${when(t.open_time)}${t.labels.setup ? ` · <b class="tag">${esc(t.labels.setup)}</b>` : ''} · ${esc(t.labels.style)} · ${esc(t.labels.session)}${t.source === 'mobile' ? ' · phone' : t.source === 'ea' ? ' · EA' : ''}</small></span>
  <span class="chips">${t.flags.filter(E.counts).slice(0, 2).map(f => `<i class="chip lv-${f.level}">${esc(ruleName(f.rule))}</i>`).join('')}${t.flags.filter(E.counts).length > 2 ? `<i class="chip">+${t.flags.filter(E.counts).length - 2}</i>` : ''}</span>
  <span class="trade-val ${tone(val(t))}">${t.close_time ? amount(t.net, t.r) : 'open'}</span></button>`;
function openSheet(title, html) { $('#sheet-title').textContent = title; $('#sheet-body').innerHTML = html; const s = $('#sheet'); s.hidden = false; requestAnimationFrame(() => s.classList.add('on')); document.body.classList.add('lock'); $('.sheet-panel .icon-btn').focus(); }
function closeSheet() { const s = $('#sheet'); s.classList.remove('on'); document.body.classList.remove('lock'); setTimeout(() => { if (!s.classList.contains('on')) s.hidden = true; }, 220); }
const sheetTrades = (title, ids, lead = '') => { const set = new Set(ids.map(Number)); const list = S.a.trades.filter(t => set.has(t.position_id)).reverse(); openSheet(title, `${lead}<p class="muted">${plural(list.length, 'trade')}. Select one to replay it.</p><div class="list">${list.slice(0, 200).map(tradeRow).join('')}</div>`); };

// ---------- home ----------
// small pictures inside the figures
const habitWord = s => s >= 85 ? 'Strong' : s >= 70 ? 'Good' : s >= 55 ? 'Fair' : 'Weak';
// the score is about habits; this sets the money beside it so the two are never mistaken for each other
function scoreMeaning() {
  const last = S.a.trades.filter(t => t.grade != null && t.source !== 'ea').slice(-20);
  if (S.a.score == null || !last.length) return '<span class="hint">Habit score</span>';
  const total = E.sum(last.map(val)), won = total > 0, strong = S.a.score >= 70;
  const line = strong && won ? 'Careful trading, and it paid.' : strong ? 'Careful trading, yet a loss. Good habits do not guarantee profit.' : won ? 'A profit, but with weak habits. That is risky.' : 'Weak habits and a loss.';
  return `<span class="hint">Habit score · last ${last.length} trades</span><span class="pair"><i class="chip ${strong ? 'ok' : 'lv-warning'}">Habits: ${habitWord(S.a.score)}</i><i class="chip ${won ? 'ok' : total < 0 ? 'lv-urgent' : ''}">Money: ${won ? 'profit' : total < 0 ? 'loss' : 'even'}</i></span><span class="meaning">${line}</span>`;
}
function spark(curve) {
  if (!curve || curve.length < 2) return '';
  const ys = curve.map(p => p[1]), lo = Math.min(0, ...ys), hi = Math.max(0, ...ys), y = v => (26 - 24 * (v - lo) / (hi - lo || 1)).toFixed(1), x = i => (i * 120 / (curve.length - 1)).toFixed(1);
  const line = ys.map((v, i) => `${i ? 'L' : 'M'}${x(i)} ${y(v)}`).join('');
  return `<svg class="spark ${ys.at(-1) >= 0 ? 'up' : 'down'}" viewBox="0 0 120 28" preserveAspectRatio="none" aria-hidden="true"><path class="fill" d="${line}L120 ${y(0)}L0 ${y(0)}Z"/><path class="stroke" pathLength="1" d="${line}"/></svg>`;
}
const donut = p => p == null ? '' : `<svg class="donut" viewBox="0 0 36 36" aria-hidden="true"><circle cx="18" cy="18" r="15"/><circle class="on" cx="18" cy="18" r="15" pathLength="100" stroke-dasharray="${Math.round(p * 100)} 100" transform="rotate(-90 18 18)"/></svg>`;
const span = () => I.period(S.a.trades, S.a.flags, S.a.now, S.period);
const spanText = () => S.period ? `in the last ${S.period} days` : 'across all your trades';
const periodSeg = () => `<div class="seg period" role="group" aria-label="Period">${[[7, '7 days'], [30, '30 days'], [90, '90 days'], [0, 'All']].map(([v, l]) => `<button class="${S.period === v ? 'on' : ''}" aria-pressed="${S.period === v}" data-act="period" data-key="${v}">${l}</button>`).join('')}</div>`;
function outcomes(flags) {
  const rows = ['held_loser', 'early_exit'].map(r => ({ r, ids: [...new Set(flags.filter(f => f.rule === r && E.counts(f)).map(f => f.position_id))] })).filter(x => x.ids.length);
  return rows.length ? `<div class="chipset"><small>Also noticed, not priced because the result defines them:</small>${rows.map(x => `<button class="pill" data-act="outcome" data-key="${x.r}">${esc(ruleName(x.r))} · ${x.ids.length}</button>`).join('')}</div>` : '';
}

// ---------- home ----------
function headline(rep, st) {
  if (!S.a.stats.n) return 'Your journal fills itself as soon as trades arrive.';
  if (!st.n) return `No closed trades ${spanText()}.`;
  const f = rep.flagged; if (!f.n) return `No flagged trades ${spanText()}. Keep that routine.`;
  const worst = rep.rows.find(r => (r.net ?? r.totalR) < 0);
  if (worst) return `<em class="neg">${esc(worst.name)}</em> was your costliest habit ${spanText()}.`;
  return `Flagged trades paid ${spanText()}. <em class="warn">The risk was still real.</em>`;
}
function habitCard(view, rep) {
  const rows = rep.rows.map(r => { const v = r.net ?? r.totalR ?? 0; return { key: r.rule, label: r.name, value: v, tone: v > 0 ? 'risk' : null, text: amount(r.net, r.totalR),
    sub: `${plural(r.n, 'trade')}${r.avgR != null ? ` · ${rr(r.avgR)} each` : ''}${r.worstR != null ? ` · worst ${rr(r.worstR)}` : ''}${v > 0 ? ' · paid, still risky' : ''}` }; });
  const c = rep.clean;
  return card('What mistakes cost', `${c.avgR != null ? `<p class="baseline">Compare with your clean trades: <b class="${tone(c.avgR)}">${rr(c.avgR)}</b> each, from ${c.n}.</p>` : ''}` + bars(rows.slice(0, 5), { act: 'rule' }) + (rows.length > 5 ? `<details class="more-rows"><summary>Show ${rows.length - 5} more</summary>${bars(rows.slice(5), { act: 'rule' })}</details>` : '') + outcomes(view.flags) +
    '<p class="note">A trade with two flags appears in both rows. An amber total is what those trades earned; it does not show the habit helps. These are associations, not what would have happened otherwise.</p>',
    { aside: rep.flagged.n ? `<button class="link" data-act="allflagged">${plural(rep.flagged.n, 'flagged trade')}</button>` : '' });
}
function delta(now, before, fmt, better = 1) {
  if (now == null || before == null || !Number.isFinite(now - before)) return '';
  const d = now - before; if (Math.abs(d) < 0.005) return '<small class="delta">no change</small>';
  return `<small class="delta ${d * better > 0 ? 'pos' : 'neg'}">${d > 0 ? '&#9650;' : '&#9660;'} ${fmt(Math.abs(d))}</small>`;
}
const suggestionList = list => list.map(x => `<div class="idea"><div><b>${esc(x.title)}</b><p>${esc(x.why)}</p><small><i class="chip ${x.strength === 'strong pattern' ? 'ok' : ''}">${esc(x.strength === 'rule' ? 'your record' : x.strength)}</i> ${plural(x.n, 'trade')}</small></div>
  <div class="idea-act"><button class="btn ghost small" data-act="ids" data-key="${x.ids.join(',')}">Show them</button>${x.key && !readOnly() ? `<button class="btn small" data-act="use-idea" data-key="${x.key}|${x.value}">Use as my limit</button>` : ''}</div></div>`).join('');
function briefCard() {
  const a = S.a, b = I.briefing(a.trades, a.flags, a.now, tz()); if (!b || S.mode === 'upload') return '';
  const ideas = I.suggestions(a.trades, a.flags, tz()), st = I.streaks(a.trades, a.flags, tz()), two = h => String(h).padStart(2, '0') + ':00';
  const bits = [
    b.bestHour ? ['Your best hour', two(b.bestHour.h), `${rr(b.bestHour.avgR)} per trade · ${b.bestHour.n} trades`, 'pos'] : null,
    b.worstHour ? ['Your weakest hour', two(b.worstHour.h), `${rr(b.worstHour.avgR)} per trade · ${b.worstHour.n} trades`, 'neg'] : null,
    ['Clean days in a row', String(st.days.cur), `your best is ${st.days.best}`, st.days.cur ? 'pos' : ''],
  ].filter(Boolean);
  return card(readOnly() ? 'At a glance' : 'Before your session', `<div class="brief">${bits.map(([k, v, s, c], i) => `<div style="--i:${i}"><small>${esc(k)}</small><b class="${c}">${esc(v)}</b><small>${esc(s)}</small></div>`).join('')}</div>${ideas.length ? suggestionList(ideas.slice(0, 1)) : ''}`,
    { cls: 'wide', aside: ideas.length > 1 ? `<button class="link" data-act="go" data-key="insights">${plural(ideas.length, 'idea')} from your history</button>` : '' });
}
function home() {
  const a = S.a, m = a.meter, f = a.focus, R = a.rules, view = span(), v = view.now;
  const rep = I.habitReport(v.trades, v.flags), st = E.stats(v.trades), before = view.prev ? E.stats(view.prev.trades) : null, was = before && before.n >= 5 ? before : null;
  const hero = `<section class="hero reveal">
    <div class="hero-ring">${ring(a.score, E.letter(a.score), 'Habit score')}${scoreMeaning()}</div>
    <div class="hero-main"><div class="status lv-${m.level}"><i></i>${m.level === 'green' ? 'Calm today' : m.level === 'amber' ? 'Take care today' : 'Stop and review'}${m.reasons.length ? ` · ${esc(m.reasons[0])}` : ''}</div>
      <h1>${headline(rep, st)}</h1>
      <div class="meters">${meter('Trades today', m.trades, R.maxTrades, R.maxTrades ? `${m.trades} of ${R.maxTrades}` : `${m.trades}, no limit`)}
        ${meter('Daily loss limit', m.lossPct ?? 0, R.maxDailyLossPct, R.maxDailyLossPct ? `${Math.round(100 * (m.lossPct || 0) / R.maxDailyLossPct)}% used` : 'no limit set')}
        ${R.maxDrawdownPct && m.ddPct != null ? meter('Total drawdown limit', m.ddPct, R.maxDrawdownPct, `${Math.round(100 * m.ddPct / R.maxDrawdownPct)}% used`) : ''}</div>
      <div class="hero-actions"><button class="btn" data-act="go" data-key="insights">See my patterns</button><button class="btn ghost" data-act="go" data-key="lab">Check a trade first</button></div></div></section>`;
  const bar = `<div class="period-bar reveal"><span>${S.period ? `Headline and cards below: <b>last ${S.period} days</b>` : 'Headline and cards below: <b>all trades</b>'}</span>${periodSeg()}</div>`;
  const two = E.twoCurves(v.trades, v.flags), curve = card('Two versions of you', `<div class="legend"><button data-act="clean"><i class="k s1"></i>Clean trades <b class="${tone(two.cleanTotal)}">${two.money ? money(two.cleanTotal) : rr(two.cleanTotal)}</b> <small>${two.cleanN}</small></button><button data-act="allflagged"><i class="k s2"></i>Flagged trades <b class="${tone(two.flaggedTotal)}">${two.money ? money(two.flaggedTotal) : rr(two.flaggedTotal)}</b> <small>${two.flaggedN}</small></button></div>` +
    lines([{ name: 'Clean', cls: 's1', pts: two.clean }, { name: 'Flagged', cls: 's2', pts: two.flagged }], { fmt: x => two.money ? (S.money ? Math.round(x).toLocaleString('en-US') : '•••') : x.toFixed(1) + 'R' }), { cls: 'wide' });
  const foc = card('One focus <small class="muted">always last 30 days</small>', f ? `<h3 class="focus-name">${esc(f.name)}</h3><p>${esc(f.tip)}</p><div class="streak" aria-label="${f.cleanDays} of ${f.goalDays} clean trading days">${Array.from({ length: f.goalDays }, (_, i) => `<i class="${i < f.cleanDays ? 'on' : ''}" style="--i:${i}"></i>`).join('')}</div><p class="muted">${f.cleanDays} of ${f.goalDays} trading days without it.</p><button class="link" data-act="focusall" data-key="${f.rule}">See all ${f.n} from the last 30 days</button>`
    : '<div class="empty">No costly habit in the last 30 days.</div>', { cls: 'focus' });
  const cmp = (k, fmt, better) => was ? delta(st[k], was[k], fmt, better) : '';
  const tiles = card('Results', st.n ? `<div class="tiles">${[
    ['Net result', st.money ? money(st.net) : rr(st.net), tone(st.net), 'all', st.money && !S.money ? '' : cmp('net', x => st.money ? money(x, false) : rr(x))],
    ['Win rate', pct(st.winRate), '', 'wins', cmp('winRate', x => Math.round(x * 100) + ' pts')],
    ['Profit factor', st.profitFactor == null ? '-' : st.profitFactor === Infinity ? 'no losses' : st.profitFactor.toFixed(2), '', 'all', cmp('profitFactor', x => x.toFixed(2))],
    ['Average per trade', rr(st.expectancyR), tone(st.expectancyR), 'all', cmp('expectancyR', x => x.toFixed(2) + 'R')],
    ['Largest fall', st.money ? money(st.maxDrawdown, false) : rr(st.maxDrawdown), '', 'losses', ''],
    ['Longest losing run', st.maxLossStreak, '', 'losses', cmp('maxLossStreak', x => x, -1)]]
    .map(([k, text, cl, key, d]) => `<button class="tile" data-act="tiles" data-key="${key}"><small>${k}</small><b class="${cl}">${esc(text)}</b>${d}${k === 'Net result' ? spark(st.curve) : k === 'Win rate' ? donut(st.winRate) : ''}</button>`).join('')}</div>${was ? `<p class="note">Arrows compare with the ${S.period} days before.</p>` : ''}` : `<div class="empty">No closed trades ${spanText()}.</div>`, { cls: 'wide results' });
  const recent = card('Latest trades', a.trades.length ? `<div class="list">${[...a.trades].reverse().slice(0, 5).map(tradeRow).join('')}</div>` : '<div class="empty">No trades yet.</div>', { aside: '<button class="link" data-act="go" data-key="trades">All trades</button>', cls: 'wide' });
  const brief = S.mode === 'upload' || S.mode === 'share' ? '' : X.coachCard();
  const sect = (t, sub) => `<div class="sect reveal"><h2>${t}</h2>${sub ? `<span>${sub}</span>` : ''}</div>`;
  return `${hero}${bar}<div class="grid tight">${tiles}</div>
    <div class="grid duo">${recent.replace('card reveal wide', 'card reveal')}${foc}</div>
    ${brief ? `<div class="grid">${brief}</div>` : ''}
    ${sect('Go deeper', 'what your habits cost and how you really trade')}
    <div class="grid duo">${habitCard(v, rep)}${curve.replace('card reveal wide', 'card reveal')}</div>
    <div class="grid">${askCard()}</div>`;
}

// ---------- patterns ----------
function insights() {
  const a = S.a; if (a.stats.n < 5) return card('Patterns', '<div class="empty">Patterns appear after 5 closed trades.</div>');
  const view = span(), v = view.now, now = I.profile(v.trades, v.flags, tz()), prev = view.prev ? I.profile(view.prev.trades, view.prev.flags, tz()) : null;
  const R = x => x == null ? '' : (x > 0 ? '+' : '') + x.toFixed(2);
  const shape = card('Behaviour profile', now ? `<div class="profile-grid">${`<div>${radar(now, prev)}<div class="legend"><span><i class="k s-now"></i>${S.period ? `Last ${S.period} days` : 'All trades'}</span>${prev ? '<span><i class="k s-before"></i>The period before</span>' : ''}</div></div>`}<div class="sides">${now.map((d, i) => `<button data-act="side" data-key="${d.name}" style="--i:${i}"><span><b>${d.name}</b><small>${esc(d.meaning)}</small></span><span class="side-score ${d.score >= 90 ? 'pos' : d.score >= 70 ? 'warn' : 'neg'}">${d.score}${prev ? delta(d.score, prev[i].score, x => x) : ''}</span></button>`).join('')}</div></div><p class="note">Each score is the share of trades (days, for Pace and Limits) handled without that habit. Select one to see the trades that lowered it.</p>` : `<div class="empty">Needs 5 closed trades ${spanText()}.</div>`, { cls: 'wide' });
  const ideas = I.suggestions(a.trades, a.flags, tz());
  const idea = card('What your history suggests <small class="muted">all trades</small>', ideas.length ? `${suggestionList(ideas)}<p class="note">Several cut-off points are tried to find these, so treat them as ideas to test, not proof.</p>` : '<div class="empty">No pattern is strong enough yet. Advice appears only when the gap is unlikely to be luck.</div>', { cls: 'wide' });
  const al = I.afterLoss(v.trades, tz()), short = ['<5m', '5-15m', '15-60m', '1h+'];
  const loss = card('After a loss', `${columns([...al.buckets.map((b, i) => ({ label: short[i], key: b.label, value: b.avgR, n: b.n, text: R(b.avgR) })), { label: 'Win', key: 'After a win', value: al.afterWin.avgR, n: al.afterWin.n, text: R(al.afterWin.avgR) }], { act: 'afterloss' })}<p class="note">Average R of your next trade, by how long you waited that day. "Win" is the trade after a win, for comparison. Counts sit under each bar; faded bars have under 10 trades.</p>`);
  const order = card('Trade of the day', `${columns(I.byTradeNumber(v.trades, tz()).map(b => ({ label: b.label, value: b.avgR, n: b.n, text: R(b.avgR) })), { act: 'nth' })}<p class="note">Average R of your 1st, 2nd, 3rd trade of a day, and so on. Faded bars have under 10 trades.</p>`);
  const h = I.heat(v.trades, tz());
  const map = card('When you trade well', h ? `${heatGrid(h)}<p class="note">Weekday and hour of entry, your local time. Colour is average R, the number is trades; faded cells have under 3.</p>` : `<div class="empty">No closed trades ${spanText()}.</div>`, { cls: 'wide' });
  const hi = I.histogram(v.trades);
  const dist = card('How your trades end', hi.n ? `${columns(hi.bins.map((b, i) => ({ label: i === 0 ? '<-2' : i === hi.bins.length - 1 ? '2+' : String(b.lo), key: i, value: b.lo < 0 ? -b.n : b.n, n: b.n, text: b.n ? String(b.n) : '' })), { act: 'bin', minN: 0 })}<p class="note">Trades in each result range (R, starting value shown). Losses hang below the line. Anything under -1R lost more than planned.</p>` : '<div class="empty">Needs trades with a known risk.</div>');
  const x = I.excursion(v.trades);
  const far = card('How far they went', x.n >= 10 ? `${scatter(x.points)}<div class="compare"><div><small>Winners: part of best point kept</small><b>${pct(x.captured)}</b></div><div><small>Winners: usual dip on the way</small><b>${x.winnerHeat == null ? '-' : rr(x.winnerHeat)}</b></div><div><small>Losers that were up 1R</small><b class="${x.gaveBack ? 'neg' : ''}">${x.gaveBack} of ${x.losers}</b></div></div>${x.gaveBack ? `<button class="link" data-act="ids" data-key="${x.gaveBackIds.join(',')}">See those losers</button>` : ''}<p class="note">The best point is seen with hindsight: nobody exits at the top every time.</p>` : '<div class="empty">Needs 10 trades with price tracking from MT5.</div>');
  const st = I.streaks(a.trades, a.flags, tz());
  const run = card('Streaks <small class="muted">all trades</small>', `<div class="compare"><div><small>Clean days in a row</small><b class="${st.days.cur ? 'pos' : ''}">${st.days.cur}</b></div><div><small>Best clean run</small><b>${st.days.best}</b></div><div><small>Clean days</small><b>${st.days.clean} of ${st.days.total}</b></div><div><small>Latest trades with a safe stop, in a row</small><b>${st.stops.cur}</b></div></div><div class="dots" role="img" aria-label="Latest ${st.days.last.length} trading days, ${st.days.last.filter(Boolean).length} clean">${st.days.last.map((ok, i) => `<i class="${ok ? 'on' : 'off'}" style="--i:${i}"></i>`).join('')}</div><p class="note">A clean day has no flagged hand-made trade. Each dot is a trading day, newest on the right.</p>`, { cls: 'wide' });
  return `<div class="period-bar reveal"><span>${S.period ? `<b>Last ${S.period} days</b>` : '<b>All trades</b>'} · hand-made trades only</span>${periodSeg()}</div><div class="grid tight">${shape}${idea}${loss}${order}${map}${dist}${far}${run}</div>`;
}
function spiralCard() {
  const list = I.spirals(S.a.trades, S.a.flags, tz()).slice(0, 5);
  return card('Spirals', list.length ? `<p class="muted">A loss followed the same day by flagged trades with no clean trade between, worst first.</p>${list.map(c => `<div class="spiral"><header><button class="link" data-act="playday" data-key="${c.day}">${dayName(c.day)} · play</button><span class="${tone(c.net ?? c.r)}">${amount(c.net, c.r)} after the first loss</span></header><div class="chain">${c.steps.map((s, i) => `${i ? '<i class="link-line"></i>' : ''}<button class="node ${(s.t.net ?? s.t.r) >= 0 ? 'win' : 'loss'}" style="--i:${i}" data-act="trade" data-key="${s.t.position_id}"><b>${amount(s.t.net, s.t.r)}</b><small>${when(s.t.open_time).slice(-5)}</small><small>${esc(s.rules[0] ? ruleName(s.rules[0]) : 'first loss')}</small></button>`).join('')}</div></div>`).join('')}` : '<div class="ok-note">No spiral found: no loss was followed by flagged trades.</div>', { cls: 'wide' });
}
function simCard() {
  const present = [...new Set(S.a.flags.filter(E.priced).map(f => f.rule))];
  if (!present.length) return '';
  return card('Habit simulator', `<p class="muted">Choose habits to see your line without those trades.</p><div class="chipset">${present.map(r => `<button class="pill ${S.off?.has(r) ? 'on' : ''}" aria-pressed="${!!S.off?.has(r)}" data-act="sim" data-key="${r}">${esc(ruleName(r))}</button>`).join('')}</div><div id="sim-out"></div>`, { cls: 'wide' });
}
function runSim() {
  const out = $('#sim-out'); if (!out) return;
  const w = I.whatIf(S.a.trades, S.a.flags, S.off || new Set()), show = x => w.money ? money(x) : rr(x);
  out.innerHTML = `<div class="compare"><div><small>What happened</small><b class="${tone(w.realTotal)}">${show(w.realTotal)}</b></div><div><small>Without the chosen habits</small><b class="${tone(w.withoutTotal)}">${show(w.withoutTotal)}</b></div><div><small>Trades removed</small><b>${w.removed} of ${w.n}</b></div></div>${lines([{ name: 'Without', cls: 's1', pts: w.without }, { name: 'Actual', cls: 's3', pts: w.real }], { area: false, fmt: x => w.money ? (S.money ? Math.round(x).toLocaleString('en-US') : '•••') : x.toFixed(1) + 'R' })}<p class="note">Hand-made trades only. This removes trades from the past; in real life, not taking them would also have changed what came next.</p>`;
}

// answers are built from the computed figures only: nothing is guessed
const QUESTIONS = [['worst', 'What costs me the most?'], ['hours', 'When do I trade worst?'], ['day', 'Which weekday hurts?'], ['best', 'Where am I strongest?'], ['stops', 'Do I respect my stops?']];
function answer(k) {
  const a = S.a, groups = (fn, min = 10) => E.groupBy(a.trades, fn, min).filter(g => g.enough && g.expectancyR != null).sort((x, y) => x.expectancyR - y.expectancyR);
  const say = (g, word) => `${word} <b>${esc(g.key)}</b>: ${rr(g.expectancyR)} per trade, ${pct(g.winRate)} winners, from ${g.n} trades.`;
  if (k === 'worst') { const r = a.cost.rules.find(x => (x.net ?? x.r) < 0); return r ? { text: `<b>${esc(r.name)}</b>: ${amount(r.net, r.r)} across ${plural(r.n, 'trade')}.`, ids: r.ids } : { text: 'No behaviour flag has lost money so far.' }; }
  if (k === 'hours') { const g = groups(t => String(E.hourOf(t.open_time, tz())).padStart(2, '0') + ':00', 8)[0]; return g ? { text: say(g, 'Your weakest hour starts at'), ids: g.ids } : { text: 'Not enough trades in any single hour yet (8 needed).' }; }
  if (k === 'day') { const g = groups(t => ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][new Date((t.open_time + tz() * 60) * 1000).getUTCDay()])[0]; return g ? { text: say(g, 'Your weakest weekday is'), ids: g.ids } : { text: 'Not enough trades on any weekday yet (10 needed).' }; }
  if (k === 'best') { const g = groups(t => `${t.symbol}, ${t.labels.session}`).at(-1); return g ? { text: say(g, 'Your strongest group is'), ids: g.ids } : { text: 'No symbol and session group has 10 trades yet.' }; }
  const bad = a.flags.filter(f => E.counts(f) && (f.rule === 'no_stop' || f.rule === 'stop_widened')), ids = [...new Set(bad.map(f => f.position_id))], n = a.trades.filter(t => t.source !== 'ea').length;
  return { text: n ? `${ids.length} of ${n} hand-made trades had a missing or widened stop (${Math.round(100 * ids.length / n)}%).` : 'No trades yet.', ids };
}
const askCard = () => card('Ask your journal', `<div class="chipset">${QUESTIONS.map(([k, t]) => `<button class="pill" data-act="ask" data-key="${k}">${t}</button>`).join('')}</div><div id="answer" class="answer" aria-live="polite">Pick a question. Answers come straight from your figures.</div>`, { cls: 'wide' });

// ---------- trades ----------
function trades() {
  const F = S.filter, all = [...S.a.trades].reverse(), symbols = [...new Set(all.map(t => t.symbol))];
  const list = all.filter(t => (F.q === 'all' || (F.q === 'flagged' ? t.flags.some(E.counts) : F.q === 'clean' ? !t.flags.some(E.counts) : F.q === 'wins' ? val(t) > 0 : F.q === 'losses' ? val(t) < 0 : !t.close_time)) && (F.symbol === 'all' || t.symbol === F.symbol) && (F.source === 'all' || t.source === F.source));
  const opt = (v, l, c) => `<option value="${esc(v)}" ${v === c ? 'selected' : ''}>${esc(l)}</option>`;
  return card('Trades', `<div class="filters"><div class="seg" role="group" aria-label="Show">${['all', 'flagged', 'clean', 'wins', 'losses', 'open'].map(k => `<button class="${F.q === k ? 'on' : ''}" data-act="fq" data-key="${k}">${k[0].toUpperCase() + k.slice(1)}</button>`).join('')}</div>
    <select data-change="fsymbol" aria-label="Symbol">${opt('all', 'All symbols', F.symbol)}${symbols.map(s => opt(s, s, F.symbol)).join('')}</select>
    <select data-change="fsource" aria-label="Placed from">${[['all', 'Placed anywhere'], ['desktop', 'Computer'], ['mobile', 'Phone'], ['web', 'Web'], ['ea', 'EA'], ['upload', 'Report']].map(([v, l]) => opt(v, l, F.source)).join('')}</select></div>
    <p class="muted">${plural(list.length, 'trade')}${list.length ? ' · ' + amount(list.every(t => t.net != null) ? E.sum(list.map(t => t.net || 0)) : null, E.sum(list.map(t => t.r || 0))) : ''}</p>
    <div class="list">${list.slice(0, S.shown).map(tradeRow).join('') || '<div class="empty">No trade matches these filters.</div>'}</div>
    ${list.length > S.shown ? '<button class="btn ghost" data-act="more">Show more</button>' : ''}`);
}

// ---------- one trade ----------
function tradePage() {
  const t = trade(S.arg); if (!t) return card('Trade', '<div class="empty">That trade is not in this journal.</div>');
  const idx = S.a.trades.indexOf(t), prev = S.a.trades[idx - 1], next = S.a.trades[idx + 1], dg = t.open_price < 20 ? 5 : 2;
  const facts = [['Entry', t.open_price?.toFixed(dg)], ['Exit', t.close_price?.toFixed?.(dg) ?? 'open'], ['Lot', S.money ? t.lots : '•••'], ['Risk', S.money ? money(t.risk_money, false) : '•••'],
    ['Best point', t.mfe_money != null && t.risk_money ? rr(t.mfe_money / t.risk_money) : '-'], ['Worst point', t.mae_money != null && t.risk_money ? rr(t.mae_money / t.risk_money) : '-'],
    ['Held', t.close_time ? duration(t.close_time - t.open_time) : 'open'], ['Spread', t.spread_points != null ? t.spread_points + ' pts' : '-'], ['Slippage', t.slip_points != null ? t.slip_points + ' pts' : '-']];
  const labels = ['source', 'style', 'session', 'setup', 'conditions', 'quality'].filter(k => t.labels[k]).map(k => `<i class="chip"><small>${k}</small> ${esc(t.labels[k])}</i>`).join('');
  const flagCards = t.flags.map(f => `<div class="flag lv-${f.level} ${E.counts(f) ? '' : 'dismissed'}"><div><b>${esc(ruleName(f.rule))}</b>${f.found_late ? ' <i class="chip">found later</i>' : ''}<p>${esc(f.evidence || '')}</p><p class="muted">${esc(E.RULE_INFO[f.rule]?.tip || '')}</p></div>
    ${readOnly() ? '' : `<div class="seg small" role="group" aria-label="Your answer">${[['agree', 'Fair'], ['planned', 'Planned'], ['wrong', 'Wrong']].map(([v, l]) => `<button class="${f.answer === v ? 'on' : ''}" data-act="answer" data-key="${f.rule}|${v}">${l}</button>`).join('')}</div>`}</div>`).join('') || '<div class="ok-note">No behaviour flag on this trade.</div>';
  const parts = t.parts.length ? t.parts.map(p => `<div class="part ${p.got === null ? 'na' : p.got === p.max ? 'full' : 'none'}"><span>${esc(p.name)}${p.why ? `<small>${esc(p.why)}</small>` : ''}</span><b>${p.got === null ? 'not checked' : p.got + '/' + p.max}</b></div>`).join('') : '<div class="empty">The grade appears when the trade closes.</div>';
  const read = S.reads.get(t.position_id);
  S.tab = S.tab || 'why'; if (S.tab === 'coach' && t.source === 'ea') S.tab = 'why';
  return `<div class="trade-top reveal"><button class="btn ghost small" data-act="go" data-key="trades">All trades</button>
    <h1>${esc(t.symbol)} <i class="side ${t.dir > 0 ? 'buy' : 'sell'}">${t.dir > 0 ? 'Buy' : 'Sell'}</i> <span class="${tone(val(t))}">${t.close_time ? amount(t.net, t.r) : 'open'}</span> ${t.net != null && t.r != null && S.money ? `<small class="muted">${rr(t.r)}</small>` : ''}</h1>
    <div class="pager"><button class="icon-btn" ${prev ? `data-act="trade" data-key="${prev.position_id}"` : 'disabled'} aria-label="Previous trade">&#8249;</button><button class="icon-btn" ${next ? `data-act="trade" data-key="${next.position_id}"` : 'disabled'} aria-label="Next trade">&#8250;</button></div></div>
    <div class="grid">${card('Replay', `<div id="replay" class="replay"><div class="loading"><span></span><span></span><span></span></div></div>`, { cls: 'wide', aside: t.estimated ? '<i class="chip">estimated</i>' : `<small class="muted">${when(t.open_time)}</small>` })}
    </div>
    <div class="seg trade-tabs" role="tablist" aria-label="About this trade">${[['why', 'Why'], ['grade', `Warnings${t.flags.filter(E.counts).length ? ' · ' + t.flags.filter(E.counts).length : ''}`], ['story', 'Story'], ...(t.source === 'ea' ? [] : [['coach', 'Coach']]), ['details', 'Details']].map(([k, l]) => `<button role="tab" class="${S.tab === k ? 'on' : ''}" aria-selected="${S.tab === k}" data-act="ttab" data-key="${k}">${l}</button>`).join('')}</div>
    <div class="grid tab-panel" data-tab="why">${PL.basic() ? PL.lock('Strategy reading', 'Pro names the strategy behind each entry and explains why the trade won or lost.') : verdictCard(t, read)}</div>
    <div class="grid tab-panel" data-tab="story">${X.storyCard(t)}</div>
    <div class="grid tab-panel" data-tab="coach">${PL.basic() ? PL.lock('The coach') : X.momentCard(t) || card('When you clicked', '<div class="empty">The coach needs 20 earlier trades.</div>')}</div>
    <div class="grid tab-panel" data-tab="grade">${card('Behaviour', flagCards)}${card(`Grade ${gradeBadge(t.grade)}`, (t.cap ? `<div class="cap-note">Held at <b>${E.letter(t.cap.max)}</b> because of: ${esc(ruleName(t.cap.rule))}</div>` : '') + parts + '<p class="note">The grade judges the process. Profit never changes it. A habit limits the best grade: urgent D, warning C, note B. Mark it Planned or Wrong to lift the limit.</p>')}</div>
    <div class="grid tab-panel" data-tab="details">
    ${X.shotCard()}${card('Facts', `<dl class="facts">${facts.map(([k, v]) => `<div><dt>${k}</dt><dd>${esc(v ?? '-')}</dd></div>`).join('')}</dl><div class="chipset">${labels}</div>`)}
    ${readOnly() ? '' : card('Your note <small class="muted">optional</small>', `<textarea id="note" maxlength="1000" rows="3" placeholder="Nothing is required here.">${esc(t.note || '')}</textarea>
      <label class="field">Setup label<select id="lab-setup"><option value="">Automatic</option>${[...RD.SETUPS, ...myNames()].map(v => `<option ${t.labels.setup === v && S.data.trades.find(x => x.position_id === t.position_id)?.labels?.setup === v ? 'selected' : ''}>${esc(v)}</option>`).join('')}</select></label><button class="btn small" data-act="save-note">Save</button>`)}</div>`;
}
const duration = s => s < 90 ? s + ' s' : s < 5400 ? Math.round(s / 60) + ' min' : s < 129600 ? (s / 3600).toFixed(1) + ' h' : Math.round(s / 86400) + ' days';

async function mountReplay() {
  const t = trade(S.arg), box = $('#replay'); if (!t || !box) return;
  const had = !!S.data.bars?.[t.position_id], bars = await barsFor(t.position_id); const el = $('#replay'); if (!el || S.route !== 'trade' || +S.arg !== t.position_id) return;
  if (!had && bars) return render();          // the strategy and verdict above can now be read from the bars
  if ((!bars || bars.length < 2) && PL.basic()) { el.innerHTML = `<div class="empty">Replays of new trades are part of Journal Pro. <a href="#plan">See Journal Pro</a></div>`; return; }
  if (!bars || bars.length < 2) { el.innerHTML = `<div class="empty">${t.source === 'upload' || S.mode === 'upload' ? 'A report holds no price bars, so there is no replay.' : 'Price bars arrive from MT5 about an hour after a trade closes.'}</div>`; return; }
  const first = bars[0][0], last = bars.at(-1)[0], events = (S.data.events || []).filter(e => e.position_id === t.position_id);
  el.innerHTML = `<div class="seg layers" role="group" aria-label="What to show">${LAYERS.map(([k, l]) => `<button class="${S.hidden?.has(k) ? '' : 'on'}" aria-pressed="${!S.hidden?.has(k)}" data-act="layer" data-key="${k}"><i class="mk-key ly-${k}"></i>${l}</button>`).join('')}</div><div class="tf-row"><span class="muted">Time frame</span><div class="seg small tf" role="group" aria-label="Time frame"></div><span class="tf-note muted"></span></div><div class="replay-chart"></div><div class="replay-bar"><button class="btn small" data-act="play">Play</button><input type="range" min="${first}" max="${last}" step="60" value="${last}" aria-label="Replay position" data-input="scrub"><button class="btn ghost small" data-act="speed">1x</button><span class="replay-time"></span></div><ol class="mark-list"></ol>`;
  const read = S.reads.get(t.position_id), marks = replayMarks({ trade: t, bars, events, flags: S.a.flags, setup: { ...read.setup, setup: t.labels.setup || read.setup.setup } });
  // larger timeframes use the hourly bars, when MetaTrader has sent them
  const hourly = S.data.htf?.[t.position_id] || (S.mode === 'live' ? await S.api.rpc('journal_htf', { p_acc: S.accountId, p_position: t.position_id }).catch(() => null) : null);
  if (S.route !== 'trade' || +S.arg !== t.position_id) return;
  const sets = frames(bars, hourly, S.data.account?.offset || 0), pick = sets.find(x => x.key === S.tf) || sets[0];
  S.replay = { t, bars, events, marks, at: last, playing: false, speed: 1, first, last, focus: null, sets, frame: pick }; useFrame(pick?.key, true);
}
// switching the timeframe keeps the moment you were looking at
function useFrame(key, first_) {
  const r = S.replay; if (!r) return; const set = r.sets.find(x => x.key === key) || r.sets[0]; if (!set) return;
  const wasEnd = first_ || r.at >= r.last;
  r.frame = set; r.bars = set.bars; r.first = set.bars[0][0]; r.last = set.bars.at(-1)[0] + set.period - 60; r.at = wasEnd ? r.last : Math.max(r.first, Math.min(r.last, r.at));
  const scrub = $('[data-input="scrub"]'); scrub.min = r.first; scrub.max = r.last; scrub.step = Math.min(set.period, 3600) >= 300 ? 300 : 60; scrub.value = r.at;
  $('.seg.tf').innerHTML = r.sets.map(x => `<button class="${x.key === set.key ? 'on' : ''}" aria-pressed="${x.key === set.key}" data-act="tf" data-key="${x.key}">${x.key}</button>`).join('');
  $('.tf-note').textContent = `Each candle is ${set.name} · ${set.bars.length} candles`;
  drawReplay();
}
function drawReplay() {
  const r = S.replay, el = $('.replay-chart'); if (!r || !el) return;
  const shown = r.marks.filter(m => !S.hidden?.has(m.layer)), reached = m => m.layer === 'higher' || m.at <= r.at;
  el.innerHTML = replaySvg(r.t, r.bars, r.events, r.at, shown, r.frame ? `${r.frame.key} · ${r.frame.name}` : '');
  el.querySelectorAll('.mk-badge').forEach(g => g.classList.toggle('focus', +g.dataset.key === r.focus));
  $('.mark-list').innerHTML = shown.length ? shown.map(m => `<li><button class="mark-item ly-${m.layer} ${reached(m) ? '' : 'later'} ${m.n === r.focus ? 'focus' : ''}" data-act="mark" data-key="${m.n}"><i>${m.n}</i><span><b>${esc(m.label)}</b><small>${esc(m.note)}${m.kind === 'point' && m.layer !== 'higher' ? ' · ' + when(m.at).slice(-5) : ''}</small></span></button></li>`).join('') : '<li class="muted">Nothing marked. Switch a layer on above.</li>';
  $('.replay-time').textContent = when(r.at); $('[data-input="scrub"]').value = r.at; $('[data-act="play"]').textContent = r.playing ? 'Pause' : 'Play';
}
function playReplay() {
  const r = S.replay; if (!r) return; r.playing = !r.playing;
  if (r.playing && r.at >= r.last) r.at = Math.max(r.first, r.t.open_time - 1500);
  let prev = 0; const step = ts => { if (!r.playing || S.replay !== r || !$('.replay-chart')) return; if (ts - prev > 60) { prev = ts; const per = Math.max(60, (r.last - r.first) / 180); r.at = Math.min(r.last, r.at + per * r.speed); if (r.at >= r.last) r.playing = false; drawReplay(); } if (r.playing) requestAnimationFrame(step); };
  drawReplay(); requestAnimationFrame(step);
}

// ---------- strategy and reasons ----------
const rawTrade = id => S.data.trades.find(x => x.position_id === +id);
const myNames = () => [...new Set(S.data.trades.map(t => t.labels?.setup).filter(Boolean))].filter(n => !RD.SETUPS.includes(n)).sort();
// the strategy box: what the journal detected, and the trader's own name for it if they prefer one
function strategyBox(t, read) {
  const { setup } = read, chosen = rawTrade(t.position_id)?.labels?.setup, program = t.source === 'ea', yours = chosen || setup.confidence === 'learned';
  const name = chosen || setup.setup;
  const chip = chosen ? '<i class="chip ok">Confirmed</i>' : setup.confidence === 'learned' ? '<i class="chip ok">Recognised as yours</i>' : program && setup.confidence === 'exact' ? '<i class="chip ok">Exact</i>' : setup.score >= 0.7 ? `<i class="chip">${Math.round(100 * setup.score)}% match</i>` : '';
  const others = (setup.matches || []).filter(m => m.name !== name && m.score >= 0.6).slice(0, 2);
  const ask = readOnly() || program ? '' : `<div class="row ask-row">${chosen ? `<button class="btn ghost small" data-act="strat-change" data-key="${t.position_id}">Edit tag</button><button class="link" data-act="strat-clear" data-key="${t.position_id}">Use detected</button>`
    : name && name !== 'No clear setup' ? `<button class="btn small" data-act="strat-yes" data-key="${t.position_id}">Confirm</button><button class="btn ghost small" data-act="strat-change" data-key="${t.position_id}">Tag my way</button>` : `<button class="btn small" data-act="strat-change" data-key="${t.position_id}">Tag this trade</button>`}</div>`;
  const why = chosen ? (setup.rule && setup.rule !== chosen && setup.rule !== 'No clear setup' ? `Chart structure: ${setup.rule}.` : '') : setup.why;
  return `<div class="strategy"><small>${yours ? 'Your setup' : 'Detected strategy'}</small><b>${esc(name === 'No clear setup' ? 'No recognised setup' : name || (S.mode === 'upload' || t.source === 'upload' ? 'Not available from a report' : 'Waiting for price bars'))}</b>${chip}<p>${esc(why)}</p>${others.length && !program ? `<div class="chipset"><small>Also present:</small>${others.map(m => `<i class="chip">${esc(m.name)}</i>`).join('')}</div>` : ''}${ask}</div>`;
}
function strategySheet(id) {
  const t = trade(id), read = S.reads.get(+id); if (!t) return;
  const close = (read.setup.matches || []).filter(m => m.score >= 0.3), shown = new Set(close.map(m => m.name));
  const pick = (name, extra = '') => `<button class="pill" data-act="strat-pick" data-key="${t.position_id}|${esc(name)}">${esc(name)}${extra}</button>`;
  openSheet('Tag this trade', `${close.length ? `<h4>Detected on this chart</h4><div class="chipset">${close.map(m => pick(m.name, ` <small>${Math.round(100 * m.score)}%</small>`)).join('')}</div>` : ''}
    ${myNames().length ? `<h4>Your strategies</h4><div class="chipset">${myNames().map(n => pick(n)).join('')}</div>` : ''}
    <h4>All strategies</h4><div class="chipset">${RD.SETUPS.filter(n => !shown.has(n) && !n.startsWith('GoldTriEngine')).map(n => pick(n)).join('')}</div>
    <h4>Create your own tag</h4><div class="row"><input id="own-name" maxlength="40" placeholder="For example: London sweep"><button class="btn small" data-act="strat-own" data-key="${t.position_id}">Save</button></div>
    <p class="muted">Your tags build your personal playbook. After a few trades with one tag, the journal recognises similar setups under that name.</p>`);
}
// one answer: kept with a fingerprint of the chart, so learning still works after the chart itself is gone
async function saveStrategy(id, name, note) {
  const raw = rawTrade(id), read = S.reads.get(+id); if (!raw) return;
  const v = read?.setup.vector || raw.labels?.v || null, sys = read?.setup.rule ?? raw.labels?.sys;
  const labels = name ? { setup: name, ...(v ? { v, sys } : {}) } : null, text = note === undefined ? raw.note || '' : note;
  if (S.mode === 'live') await S.api.rpc('journal_trade_edit', { p_acc: S.accountId, p_position: +id, p_note: text, p_labels: labels });
  raw.labels = labels; raw.note = text; recompute();
}
async function answerStrategy(id, name) { await saveStrategy(id, name); closeSheet(); const y = window.scrollY; render(); window.scrollTo(0, y); toast(S.mode === 'live' ? (name ? 'Saved to your playbook.' : 'Back to the detected strategy.') : 'Kept for this visit only (sample data).'); }
// the trader's own tags, tracked beside what the journal detects
function playbookCard() {
  if (readOnly()) return '';
  const tags = new Map(); for (const e of S.data.trades) if (e.labels?.setup) tags.set(e.labels.setup, (tags.get(e.labels.setup) || 0) + 1);
  const confirmed = [...tags.values()].reduce((a, b) => a + b, 0), recognised = [...S.reads.values()].filter(r => r.setup.confidence === 'learned').length;
  const recent = [...S.a.trades].reverse().filter(t => t.source !== 'ea' && !rawTrade(t.position_id)?.labels?.setup && S.reads.get(t.position_id)?.setup.vector).slice(0, 4);
  return card('My playbook', `<div class="compare"><div><small>Confirmed trades</small><b>${confirmed}</b></div><div><small>My tags</small><b>${tags.size}</b></div><div><small>Recognised for me</small><b>${recognised}</b></div></div>
    ${tags.size ? `<div class="chipset">${[...tags].sort((a, b) => b[1] - a[1]).slice(0, 12).map(([n, c]) => `<i class="chip ok">${esc(n)} · ${c}</i>`).join('')}</div>` : '<p class="muted">Every trade is detected for you. Confirm or tag one to make this playbook your own.</p>'}
    ${recent.length ? `<h4>Recent trades</h4><div class="list">${recent.map(tradeRow).join('')}</div>` : ''}`, { cls: 'wide' });
}
function verdictCard(t, read) {
  if (!read) return '';
  const { outcome: o } = read;
  const kind = !o ? '' : o.quality === 'Earned win' ? 'good' : o.quality === 'Normal loss' || o.quality === 'Flat' ? 'mute' : o.quality === 'Lucky win' ? 'warn' : 'bad';
  const strategy = strategyBox(t, read);
  if (!o) return card('Strategy and verdict', strategy + '<p class="muted">The verdict appears when the trade closes.</p>', { cls: 'wide' });
  const rows = o.factors.map((f, i) => `<li class="s-${f.side}" style="--i:${i}"><i aria-hidden="true">${f.side === 'hurt' ? '&#8722;' : f.side === 'helped' ? '+' : '!'}</i><span><b>${esc(f.title)}</b><small>${esc(f.evidence)}</small></span></li>`).join('');
  return card('Strategy and verdict', `<div class="verdict-grid">${strategy}<div class="why k-${kind}"><small>${o.result === 'win' ? 'Why it won' : o.result === 'loss' ? 'Why it lost' : 'Result'}</small><b>${esc(o.summary)}</b><i class="chip">${o.quality}</i></div></div>${rows ? `<ul class="reasons">${rows}</ul>` : ''}<p class="note">Likely reasons, judged afterwards from the price bars and your actions${o.seen ? '' : ' (no price bars here, so only your actions were judged)'}. They are not proof of cause.</p>`, { cls: 'wide' });
}
function playbook() {
  const v = span().now, b = RD.scoreboard(v.trades, S.reads), head = `<div class="period-bar reveal"><span>${S.period ? `<b>Last ${S.period} days</b>` : '<b>All trades</b>'} · strategy known for ${b.read} of ${b.all} trades</span>${periodSeg()}</div>`;
  if (!b.all) return head + playbookCard() + card('Strategies', `<div class="empty">No closed trades ${spanText()}.</div>`);
  const score = card('Strategy scoreboard', b.setups.length ? `<div class="setups">${b.setups.map((s, i) => `<button class="setup ${s.avgR == null ? '' : s.avgR >= 0 ? 'pos-edge' : 'neg-edge'} ${s.enough ? '' : 'thin'}" style="--i:${i};--w:${Math.round(100 * s.winRate)}%" data-act="ids" data-key="${s.ids.join(',')}"><span class="name"><b>${esc(s.name)}</b><small>${plural(s.n, 'trade')}${s.enough ? '' : ' · too few to judge'}${s.topLoss ? ` · usually loses by: ${esc(s.topLoss.toLowerCase())}` : ''}</small></span><span class="rate" aria-label="${pct(s.winRate)} winners"><i></i><small>${pct(s.winRate)} won</small></span><span class="edge ${tone(s.avgR)}"><b>${rr(s.avgR)}</b><small>${amount(s.net, s.totalR)}</small></span></button>`).join('')}</div><p class="note">Our EA's engines are named exactly. Other strategies are read from what price did before each entry, unless you chose one on the trade. The cards below cover hand-made trades. 15 trades are needed before a strategy can be judged.</p>` : '<div class="empty">Strategies appear once price bars have arrived.</div>', { cls: 'wide' });
  const Q = [['Earned win', 'Good process, won', 'good'], ['Lucky win', 'Poor process, won', 'warn'], ['Normal loss', 'Good process, lost', 'mute'], ['Self-inflicted loss', 'Poor process, lost', 'bad']];
  const quad = card('Skill or luck', `<div class="quad">${Q.map(([k, sub, c], i) => { const q = b.quality[k]; return `<button class="quad-cell k-${c}" style="--i:${i}" ${q ? `data-act="ids" data-key="${q.ids.join(',')}"` : 'disabled'}><b>${q ? q.n : 0}</b><span>${k}</span><small>${sub}${q ? ` · ${amount(q.net, q.totalR)}` : ''}</small></button>`; }).join('')}</div><p class="note">Process means your habits and risk handling, not whether the market agreed.</p>`, { cls: 'wide' });
  const list = (title, rows, cls) => card(title, rows.length ? bars(rows.slice(0, 8).map(r => ({ key: r.ids.join(','), label: r.title, sub: r.avgR == null ? '' : `${rr(r.avgR)} each`, value: cls === 'neg' ? -r.n : r.n, text: plural(r.n, 'trade') })), { act: 'ids' }) : '<div class="empty">Nothing here.</div>');
  return `${head}<div class="grid tight">${score}${quad}${playbookCard()}${list('Why you lose', b.losses, 'neg')}${list('Why you win', b.wins, 'pos')}</div>`;
}

// ---------- calendar ----------
function calendarPage() {
  const cal = S.a.calendar, keys = [...cal.keys()]; if (!keys.length) return card('Calendar', '<div class="empty">No closed trades yet.</div>');
  S.month = S.month || keys.at(-1).slice(0, 7);
  const [y, m] = S.month.split('-').map(Number), start = new Date(Date.UTC(y, m - 1, 1)), lead = (start.getUTCDay() + 6) % 7, n = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const days = keys.filter(k => k.startsWith(S.month)).map(k => cal.get(k)), max = Math.max(...days.map(d => Math.abs(d.net)), 1e-9), isMoney = S.a.stats.money;
  const cells = Array.from({ length: lead }, () => '<span class="cell blank"></span>').concat(Array.from({ length: n }, (_, i) => {
    const k = `${S.month}-${String(i + 1).padStart(2, '0')}`, d = cal.get(k);
    if (!d) return `<span class="cell empty-day" style="--i:${i}"><em>${i + 1}</em></span>`;
    const cls = S.calMode === 'result' ? (d.net >= 0 ? 'pos' : 'neg') : (d.grade >= 70 ? 'pos' : d.grade >= 55 ? 'warn' : 'neg'), strength = S.calMode === 'result' ? 0.14 + 0.56 * Math.abs(d.net) / max : 0.14 + 0.5 * Math.abs((d.grade || 0) - 55) / 45;
    return `<button class="cell heat ${cls}" style="--s:${strength.toFixed(2)};--i:${i}" data-act="day" data-key="${k}" aria-label="${dayName(k)}"><em>${i + 1}</em><b>${S.calMode === 'result' ? (isMoney ? money(d.net).replace(/ \$$/, '') : rr(d.net)) : E.letter(d.grade == null ? null : Math.round(d.grade))}</b><small>${d.n}${d.flags ? ` · ${d.flags} ⚑` : ''}</small></button>`; }));
  const months = [...new Set(keys.map(k => k.slice(0, 7)))], i = months.indexOf(S.month);
  return card(new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' }),
    `<div class="filters"><div class="seg" role="group" aria-label="Colour by"><button class="${S.calMode === 'result' ? 'on' : ''}" data-act="calmode" data-key="result">Result</button><button class="${S.calMode === 'discipline' ? 'on' : ''}" data-act="calmode" data-key="discipline">Discipline</button></div>
    <div class="pager"><button class="icon-btn" ${i > 0 ? `data-act="month" data-key="${months[i - 1]}"` : 'disabled'} aria-label="Earlier month">&#8249;</button><button class="icon-btn" ${i < months.length - 1 ? `data-act="month" data-key="${months[i + 1]}"` : 'disabled'} aria-label="Later month">&#8250;</button></div></div>
    <div class="cal"><span class="dow">Mon</span><span class="dow">Tue</span><span class="dow">Wed</span><span class="dow">Thu</span><span class="dow">Fri</span><span class="dow">Sat</span><span class="dow">Sun</span>${cells.join('')}</div>`);
}

// ---------- behaviour ----------
const GROUPS = { session: ['Session', t => t.labels.session], weekday: ['Weekday', t => ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][new Date((t.open_time + tz() * 60) * 1000).getUTCDay()]], hour: ['Hour', t => String(E.hourOf(t.open_time, tz())).padStart(2, '0') + ':00'],
  symbol: ['Symbol', t => t.symbol], style: ['Style', t => t.labels.style], setup: ['Setup', t => t.labels.setup || null], source: ['Placed from', t => t.source] };
function behaviour() {
  const a = S.a, g = E.groupBy(a.trades, GROUPS[S.group][1]).filter(x => x.expectancyR != null);
  if (S.group === 'hour') g.sort((x, y) => x.key.localeCompare(y.key)); else g.sort((x, y) => x.expectancyR - y.expectancyR);
  const map = card('Behaviour map', `<div class="legend"><span><i class="k win"></i>Winner</span><span><i class="k loss"></i>Loser</span><span><i class="k ringed"></i>Flagged</span><span><i class="k arc"></i>Loss followed by revenge or tilt</span></div>${behaviourMap(a.trades, a.flags, tz())}<p class="note">Last 14 trading days, by your local time. Select a dot to replay it.</p>`, { cls: 'wide' });
  const cond = card('Best and worst conditions', `<div class="seg wrap" role="group" aria-label="Group by">${Object.entries(GROUPS).map(([k, [l]]) => `<button class="${S.group === k ? 'on' : ''}" data-act="group" data-key="${k}">${l}</button>`).join('')}</div>` +
    bars(g.map(x => ({ key: x.key, label: x.key, sub: `${plural(x.n, 'trade')}${x.enough ? '' : ' · small sample'}`, value: x.expectancyR, text: rr(x.expectancyR) })), { act: 'cond' }) + '<p class="note">Average result per trade in R. Under 10 trades is too few to rely on.</p>', { cls: 'wide' });
  const inter = a.interference, ea = card('EA interference', inter.trades.length ? `<p class="big ${tone(inter.differenceR)}">${inter.differenceR == null ? '-' : rr(inter.differenceR)}</p><p>${inter.resolved ? `Closing ${plural(inter.resolved, 'EA trade')} by hand ${inter.differenceR >= 0 ? 'did better than' : 'did worse than'} leaving the original stop and target.` : 'No manual close could be compared yet.'}</p><button class="link" data-act="inter">See the ${plural(inter.trades.length, 'trade')}</button><p class="note">Replayed on recorded bars after the close.</p>` : '<div class="empty">You have not closed an EA trade by hand.</div>');
  const costs = card('Execution costs', a.costs.length ? `<div class="scroll-x"><table><thead><tr><th>Symbol</th><th>Spread</th><th>Slippage</th><th>Commission</th><th>Swap</th></tr></thead><tbody>${a.costs.map(c => `<tr data-act="symbol" data-key="${esc(c.symbol)}" tabindex="0"><td>${esc(c.symbol)}</td><td>${c.spread == null ? '-' : c.spread.toFixed(1)}</td><td>${c.slip == null ? '-' : c.slip.toFixed(1)}</td><td class="${tone(c.commission)}">${money(c.commission)}</td><td class="${tone(c.swap)}">${money(c.swap)}</td></tr>`).join('')}</tbody></table></div><p class="note">Spread and slippage are average points.</p>` : '<div class="empty">No data yet.</div>');
  const compare = S.mode === 'share' || S.mode === 'upload' ? '' : card('Compared with other traders', '<div id="compare"><button class="btn small" data-act="compare">Show comparison</button></div><p class="note">Only people who opt in are compared, in totals. Nobody can see anybody else\'s journal.</p>', { cls: 'wide' });
  return `<div class="grid">${map}${spiralCard()}${cond}${ea}${costs}${compare}</div>`;
}

// ---------- reports ----------
function reports() {
  const w = S.a.week;
  const stories = w ? [
    ['This week', `<p class="big ${tone(w.stats.net)}">${w.stats.money ? money(w.stats.net) : rr(w.stats.net)}</p><p>${plural(w.stats.n, 'trade')} · ${pct(w.stats.winRate)} winners · habit grade ${E.letter(w.grade)}</p>`, 'all'],
    ['One strength', `<p class="mid">${esc(w.strength)}</p><p class="muted">Share of grade points earned.</p>`, 'good'],
    ['One mistake', `<p class="mid">${esc(w.mistake)}</p>${w.mistakeNet != null ? `<p class="${tone(w.mistakeNet)}">${money(w.mistakeNet)} on those trades</p>` : ''}`, 'bad'],
    ['One action', `<p class="mid">${esc(w.action)}</p>`, 'act']] : [];
  const story = card('Weekly report', w ? `<div class="stories" tabindex="0">${stories.map(([t, b, k], i) => `<article class="story k-${k}" style="--i:${i}"><small>${t}</small>${b}</article>`).join('')}</div><div class="pager"><button class="icon-btn" data-act="story" data-key="-1" aria-label="Previous card">&#8249;</button><button class="icon-btn" data-act="story" data-key="1" aria-label="Next card">&#8250;</button></div>` : '<div class="empty">No closed trades in the last 7 days.</div>', { cls: 'wide' });
  const replayList = [...S.a.trades].filter(t => t.close_time > S.a.now - 7 * 86400 && t.flags.some(E.counts) && val(t) < 0).sort((x, y) => val(x) - val(y)).slice(0, 5);
  const mistakes = card('Mistake replay', replayList.length ? `<p class="muted">The week's costliest flagged trades, worst first.</p><div class="list">${replayList.map(tradeRow).join('')}</div>` : '<div class="empty">No costly flagged trade this week.</div>');
  const share = card('Share card', `<canvas id="sharecard" width="1080" height="1080" aria-label="Share card preview"></canvas>${w && w.stats.money && w.stats.totalR != null && w.stats.net * w.stats.totalR < 0 ? '<p class="note keep center">This week your money and your R point opposite ways, because your trade sizes differed. The card shows R, so no money is revealed.</p>' : ''}<p class="note">Percent, R and grade only. No money, account number or broker. R measures each trade against its own risk, so it can differ from the money result when trade sizes differ.</p><div class="share-actions"><button class="btn small" data-act="download-card">Download image</button></div>`);
  const exp = card('Export', `<p>Your trades and flags as a file you own. The JSON file can also be given to your own AI assistant.</p><div class="row"><button class="btn small" data-act="export" data-key="csv">CSV</button><button class="btn ghost small" data-act="export" data-key="json">JSON</button></div>`);
  const monthly = card('Monthly report', '<p>One clean page for you, a mentor or a funded-account review.</p><button class="btn small" data-act="go" data-key="report">Open the report</button>', { cls: 'wide' });
  return `<div class="grid">${story}${mistakes}${share}${exp}${monthly}</div>`;
}
// the picture follows the look you are using, so the download matches what you see
function drawShareCard() {
  const c = $('#sharecard'); if (!c) return; const x = c.getContext('2d'), a = S.a, w = a.week, night = document.documentElement.dataset.theme === 'dark';
  const P = night ? { from: '#0d1424', to: '#16233f', edge: 'rgba(120,170,255,.35)', brand: '#8fb4ff', ink: '#ffffff', soft: '#9fb0d0', track: 'rgba(255,255,255,.1)', good: '#35b585', warn: '#dfa23a', bad: '#dd5a5a', flag: '#f2c15a', foot: '#7d8db0' }
    : { from: '#ffffff', to: '#e8eefb', edge: 'rgba(47,107,216,.28)', brand: '#2f6bd8', ink: '#141b2c', soft: '#59657f', track: 'rgba(20,30,60,.09)', good: '#17865c', warn: '#a86c06', bad: '#c23d45', flag: '#a86c06', foot: '#59657f' };
  const g = x.createLinearGradient(0, 0, 1080, 1080); g.addColorStop(0, P.from); g.addColorStop(1, P.to); x.fillStyle = g; x.fillRect(0, 0, 1080, 1080);
  x.strokeStyle = P.edge; x.lineWidth = 3; x.strokeRect(40, 40, 1000, 1000);
  const text = (s, px, py, size, col = P.ink, weight = 600) => { x.fillStyle = col; x.font = `${weight} ${size}px system-ui, Segoe UI, sans-serif`; x.textAlign = 'center'; x.fillText(s, px, py); };
  text('GoldTriEngine Auto Journal', 540, 140, 40, P.brand);
  x.lineCap = 'round'; x.lineWidth = 36; x.strokeStyle = P.track; x.beginPath(); x.arc(540, 450, 220, 0, 7); x.stroke();
  const sc = a.score ?? 0; x.strokeStyle = sc >= 70 ? P.good : sc >= 55 ? P.warn : P.bad; x.beginPath(); x.arc(540, 450, 220, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * sc / 100); x.stroke();
  text('HOW CAREFULLY I TRADED', 540, 192, 28, P.soft, 700);
  text(a.score ?? '-', 540, 490, 150, P.ink, 700); text('out of 100', 540, 552, 34, P.soft, 500);
  const week = w ? w.stats.totalR : null;
  text(a.score == null ? 'No trades yet' : `${habitWord(a.score)} habits${week == null ? '' : week > 0 ? ' · winning week' : week < 0 ? ' · losing week' : ' · even week'}`, 540, 725, 40, P.ink, 700);
  const cells = [[w && w.stats.rKnown < w.stats.n ? `Week result (${w.stats.rKnown} of ${w.stats.n})` : 'Week result', w ? rr(w.stats.totalR) : '-'], ['Winning trades', w ? pct(w.stats.winRate) : '-'], ['Week habit grade', w ? E.letter(w.grade) : '-']];
  cells.forEach(([k, v], i) => { text(v, 240 + i * 300, 830, 72, i === 0 && week ? (week > 0 ? P.good : P.bad) : P.ink, 700); text(k, 240 + i * 300, 882, 29, P.soft, 500); });
  text('Score and grade measure habits, not profit. R = result compared with risk.', 540, 940, 27, P.soft, 500);
  const demo = S.mode === 'demo' || S.data.account.demo;
  text(S.mode === 'demo' ? 'SAMPLE DATA - not real results' : S.data.account.demo ? 'Demo account' : 'Process matters more than one week of profit', 540, 990, 30, demo ? P.flag : P.foot, demo ? 600 : 500);
}
function download(name, text, type) { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); }
function exportData(kind) {
  const rows = S.a.trades.map(t => ({ id: t.position_id, symbol: t.symbol, side: t.dir > 0 ? 'buy' : 'sell', lots: t.lots, open_utc: new Date(t.open_time * 1000).toISOString(), close_utc: t.close_time ? new Date(t.close_time * 1000).toISOString() : '', open_price: t.open_price, close_price: t.close_price, stop_first: t.sl_open, stop_last: t.sl_last, target: t.tp, net: t.net, r: t.r == null ? '' : +t.r.toFixed(3), grade: E.letter(t.grade), flags: t.flags.filter(E.counts).map(f => f.rule).join(' '), note: t.note || '' }));
  if (kind === 'json') return download('journal.json', JSON.stringify({ exported: new Date().toISOString(), trades: rows, flags: S.a.flags, rules: S.a.rules }, null, 1), 'application/json');
  const cell = v => { let s = String(v ?? ''); if (/^[=+@\t\r]/.test(s) || (s.startsWith('-') && !/^-[\d.]+$/.test(s))) s = "'" + s; return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };   // no spreadsheet formulas
  const keys = Object.keys(rows[0] || { id: '' }); download('journal.csv', [keys.join(','), ...rows.map(r => keys.map(k => cell(r[k])).join(','))].join('\n'), 'text/csv');
}

// ---------- lab ----------
function lab() {
  const L = S.lab, bal = S.a.balance || 10000;
  const pre = card('Before you click', `<div class="form"><label>Balance<input id="pt-bal" type="number" value="${Math.round(bal)}" data-input="pt"></label><label>Risk %<input id="pt-risk" type="number" step="0.1" value="1" data-input="pt"></label>
    <label>Entry price<input id="pt-entry" type="number" step="any" value="" placeholder="4100.00" data-input="pt"></label><label>Stop price<input id="pt-stop" type="number" step="any" value="" placeholder="4092.00" data-input="pt"></label>
    <label>Money per 1.00 price move, 1 lot<input id="pt-mpp" type="number" step="any" value="100" data-input="pt"></label></div><div id="pt-out" class="answer">Enter an entry and a stop.</div><p class="note">100 is usual for gold (XAUUSD), 100000 for most currency pairs. Check your broker's contract size.</p>`);
  const exit = card('Exit lab', `<div class="form"><label>Target <b id="lab-t">${L.targetR}R</b><input type="range" min="0.5" max="5" step="0.25" value="${L.targetR}" data-input="lab-target"></label><label>Move stop to break-even at <b id="lab-b">${L.breakEven ? L.breakEven + 'R' : 'never'}</b><input type="range" min="0" max="3" step="0.25" value="${L.breakEven}" data-input="lab-be"></label></div><div id="exit-out"></div>`);
  const risk = card('Risk of a deep fall', `<div class="form"><label>Risk per trade <b id="lab-r">${L.riskPct}%</b><input type="range" min="0.25" max="10" step="0.25" value="${L.riskPct}" data-input="lab-risk"></label><label>Trades ahead <b id="lab-n">${L.trades}</b><input type="range" min="50" max="500" step="50" value="${L.trades}" data-input="lab-trades"></label></div><div id="risk-out"></div>`, { cls: 'wide' });
  const health = card('Setup health', S.a.health.length ? `<div class="list">${S.a.health.map(h => `<div class="health"><b>${esc(h.setup)}</b><span class="muted">${plural(h.n, 'trade')}</span><i class="chip ${h.status === 'Weakening' ? 'lv-urgent' : h.status === 'Improving' ? 'ok' : ''}">${h.status}</i></div>`).join('')}</div><p class="note">Compares the last 20 trades of a setup with the ones before. 40 trades needed.</p>` : '<div class="empty">Setups are labelled once price bars have arrived.</div>');
  return `<div class="grid">${X.coachCard()}${briefCard()}${simCard()}${pre}${exit}${risk}${health}</div>`;
}
async function runLab() {
  const out = $('#exit-out'); if (!out) return;
  if (S.mode === 'live') {                                         // replay needs bars: fetch the newest 60 once
    const need = [...S.a.trades].reverse().filter(t => t.close_time && !S.data.bars[t.position_id]).slice(0, 60);
    if (need.length && !S.barsAsked) { S.barsAsked = true; out.innerHTML = '<div class="loading"><span></span><span></span><span></span></div>'; for (let i = 0; i < need.length; i += 20) await Promise.all(need.slice(i, i + 20).map(async t => { const r = await S.api.rpc('journal_bars_get', { p_acc: S.accountId, p_position: t.position_id }).catch(() => null); if (r?.bars) S.data.bars[t.position_id] = r.bars; })); recompute(); if (S.route !== 'lab') return; }
  }
  const L = S.lab, x = E.exitLab(S.a.trades, S.data.bars || {}, { targetR: L.targetR, breakEvenR: L.breakEven || null });
  $('#exit-out').innerHTML = x.n ? `<div class="compare"><div><small>What you did</small><b class="${tone(x.actualR)}">${rr(x.actualR)}</b></div><div><small>With this exit</small><b class="${tone(x.testR)}">${rr(x.testR)}</b></div></div><p class="note">${plural(x.n, 'trade')} with price bars and a stop${x.enough ? '' : ' - too few to rely on'}. Trying many exits on past trades overfits them. When one bar touches stop and target, the stop is counted.</p>` : '<div class="empty">No trade with both price bars and a stop could be replayed.</div>';
  const sim = E.riskOfRuin(S.a.trades.map(t => t.r).filter(v => v != null), { riskPct: L.riskPct, trades: L.trades });
  $('#risk-out').innerHTML = sim ? `<div class="compare"><div><small>Chance of a 20% fall</small><b class="${sim.chance > 0.25 ? 'neg' : ''}">${pct(sim.chance)}</b></div><div><small>Typical deepest fall</small><b>${pct(sim.typicalDD)}</b></div><div><small>Bad case (1 in 20)</small><b>${pct(sim.badDD)}</b></div></div>${fan(sim)}<p class="note">2,000 reshuffles of your own ${sim.n} results. It assumes the future resembles them, which it may not.</p>` : '<div class="empty">Needs 10 closed trades with a known risk.</div>';
}
function runPre() {
  const v = id => parseFloat($(id).value), r = E.preTrade({ balance: v('#pt-bal'), riskPct: v('#pt-risk'), entry: v('#pt-entry'), stop: v('#pt-stop'), moneyPerPoint: v('#pt-mpp'), rules: S.a.rules, enriched: S.a.trades, now: S.a.now, tzOffsetMin: tz() });
  $('#pt-out').innerHTML = !r.ok ? esc(r.warnings[0]) : `<p class="big">${r.lot} lot</p><p>Risks ${money(r.riskMoney, false)} if the stop is hit.</p>${r.warnings.length ? r.warnings.map(w => `<div class="flag lv-warning"><p>${esc(w)}</p></div>`).join('') : '<div class="ok-note">No rule of yours would be broken.</div>'}`;
}

// ---------- check-up ----------
function checkup() {
  return card('Free check-up', `<p class="lead">Drop your MT5 history report and see your habits in seconds. Nothing is installed and the file stays in your browser.</p>
    <label class="drop" id="drop"><input type="file" accept=".html,.htm,.csv,.txt,.tsv" data-change="file"><b>Choose or drop a report</b><span>MT5: History tab, right-click, Report, HTML</span></label>
    <label class="field">Your broker's server time is UTC<select id="offset">${Array.from({ length: 27 }, (_, i) => i - 12).map(h => `<option value="${h}" ${h === 2 ? 'selected' : ''}>${h >= 0 ? '+' : ''}${h} hours</option>`).join('')}</select></label>
    <ol class="steps"><li>In MT5 open the <b>History</b> tab and choose the period.</li><li>Right-click, then <b>Report</b>, then <b>HTML</b>.</li><li>Choose that file here.</li></ol>`, { cls: 'narrow' });
}
async function readFile(file) {
  if (!file) return;
  if (file.size > 8e6) return toast('That file is larger than 8 MB. Choose a shorter period.', true);
  const r = parseReport(decodeFile(await file.arrayBuffer()), { offsetHours: +($('#offset')?.value || 0) });
  if (!r.trades.length) return toast('No closed positions found. Use the HTML history report from MT5.', true);
  S.mode = 'upload'; S.data = { trades: r.trades, account: { currency: 'USD', name: file.name }, events: [], flags: [], bars: {}, now: r.trades.at(-1).close_time + 3600 }; S.money = true; recompute();
  toast(`${plural(r.trades.length, 'trade')} read${r.skipped ? `, ${r.skipped} rows skipped` : ''}.`); location.hash = '#home'; if (S.route === 'home') render();
}

// ---------- setup ----------
// ---------- connect MetaTrader 5: one guided path, nothing else competes with it ----------
const API_HOST = 'https://ekljeyquxvlfbeadgszx.supabase.co';
let watch = null;
function connectCard() {
  const fresh = S.newToken && S.accounts.find(a => a.id === S.newToken.id);
  const top = fresh ? card(`New connection: ${esc(fresh.name)}`, `<p class="lead">Paste this code into the GTE_Journal program of <b>this MT5 account only</b>. Every MT5 account needs its own code.</p>
    <div class="cx-code"><code>${esc(S.newToken.token)}</code><button class="btn small" data-act="copy" data-key="${esc(S.newToken.token)}">Copy code</button></div>
    <p class="note">Copy it now: for your safety it is shown only once. If you lose it, create a new connection.</p>
    <ol class="cx-mini"><li>Install the program in that MT5 (the same file for every account) and restart MT5: <a href="download/GTE_Journal.ex5" download>download</a>.</li><li>In that MT5 open <b>Tools &gt; Options &gt; Expert Advisors</b>, tick <b>Allow WebRequest for listed URL</b> and add <code>${API_HOST}</code>.</li><li>Drag <b>GTE_Journal</b> onto any chart, open <b>Inputs</b> and paste the code into <b>Token</b>. A <b>Connected</b> pop-up appears in MT5.</li></ol>`, { cls: 'wide cx-new' }) : '';
  return top + connectBase(!!fresh);
}
function connectBase(hideCode) {
  const acc = S.accounts[0], has = !!acc, live = S.accounts.some(a => a.last_seen && Date.now() - new Date(a.last_seen) < 12e5);
  const code = !hideCode && S.newToken && acc && S.newToken.id === acc.id ? S.newToken.token : null;
  if (live) {
    return card('MetaTrader 5 is connected', `<div class="cx-done"><span class="cx-check" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg></span><div><p class="lead">Your trades are being recorded automatically.</p>
      <div class="list">${S.accounts.map(a => `<div class="account"><div><b>${esc(a.name)}</b><small class="muted">${a.login ? `${esc(a.broker || '')} · ${a.demo ? 'demo' : 'real'} · ${plural(a.trades, 'trade')}` : 'Waiting for the first trade'}</small></div>${a.ea_licensed ? '<i class="chip" title="This is the MT5 account your GoldTriEngine EA licence is bound to">EA licence account</i>' : ''}<i class="chip ${a.last_seen && Date.now() - new Date(a.last_seen) < 12e5 ? 'ok' : ''}">${a.last_seen && Date.now() - new Date(a.last_seen) < 12e5 ? 'connected' : 'offline'}</i><div class="row"><button class="link" data-act="rotate" data-key="${esc(a.id)}">New code</button><button class="link danger" data-act="del-account" data-key="${esc(a.id)}">Delete</button></div></div>`).join('')}</div>
      <details class="cx-add"><summary>Connect another MT5 account</summary><div class="row"><input id="acc-name" maxlength="60" placeholder="Name, for example Prop account"><button class="btn small" data-act="add-account">Create connection</button></div><div id="token-out"></div></details></div></div>`, { cls: 'wide cx-ok' });
  }
  const step = (n, state, title, body) => `<li class="cx-step ${state}"><b class="cx-n">${n}</b><div><h3>${title}</h3>${body}</div></li>`;
  const s1 = has ? step(1, 'done', 'Your connection is ready', `<p class="muted">Name: <b>${esc(acc.name)}</b></p>`)
    : step(1, 'on', 'Create your connection', `<div class="row"><input id="acc-name" maxlength="60" value="My MT5" aria-label="A name for you, for example My MT5"><button class="btn" data-act="add-account">Create connection</button></div><p class="muted">It gives you a private code that links MetaTrader 5 to your journal. The name is only for you.</p>`);
  const s2 = step(2, has ? 'on' : '', 'Get the program', `<p><a class="btn ${has ? '' : 'ghost'}" href="download/GTE_Journal.ex5" download>Download GTE_Journal</a></p><p class="muted">In MetaTrader 5 choose <b>File &gt; Open Data Folder</b>, open <b>MQL5</b> then <b>Experts</b>, and put the file there. Then restart MetaTrader 5. The program only reads your trades; it cannot place or change any.</p>`);
  const s3 = step(3, has ? 'on' : '', 'Allow it to connect', `<p>In MetaTrader 5 choose <b>Tools &gt; Options &gt; Expert Advisors</b>, tick <b>Allow WebRequest for listed URL</b> and add this address:</p><p class="cx-copy"><code>${API_HOST}</code><button class="btn ghost small" data-act="copy" data-key="${API_HOST}">Copy</button></p>`);
  const s4 = step(4, has ? 'on' : '', 'Start it and paste your code', `<p>Drag <b>GTE_Journal</b> from the Navigator list onto any chart. In the window that opens, open <b>Inputs</b> and paste your connection code into <b>Token</b>.</p>${code ? `<div class="cx-code"><code>${esc(code)}</code><button class="btn small" data-act="copy" data-key="${esc(code)}">Copy code</button></div><p class="note">Copy it now: for your safety it is shown only once. Lost it later? Press New code.</p>` : has ? `<p class="muted">Your code was shown when you created the connection. Lost it? <button class="link" data-act="rotate" data-key="${esc(acc.id)}">Get a new code</button></p>` : '<p class="muted">Your code appears here after step 1.</p>'}<div id="token-out"></div>`);
  const wait = has ? `<div class="cx-wait" role="status"><span class="cx-pulse" aria-hidden="true"></span><span><b>Waiting for MetaTrader 5.</b> When the panel on your chart says Synced, this page turns green by itself.</span></div>` : '';
  setTimeout(startWatch, 0);
  return card('Connect MetaTrader 5', `<p class="lead">Four short steps, about two minutes. Your trades then record themselves.</p><ol class="cx">${s1}${s2}${s3}${s4}</ol>${wait}`, { cls: 'wide cx-card' });
}
function startWatch() {
  clearInterval(watch); watch = null;
  if (S.route !== 'setup' || S.mode === 'share' || !S.api?.signedIn || !S.accounts.length) return;
  if (S.accounts.some(a => a.last_seen && Date.now() - new Date(a.last_seen) < 12e5)) return;
  watch = setInterval(async () => {
    if (S.route !== 'setup') { clearInterval(watch); return; }
    try { const r = await S.api.rpc('journal_accounts_list'); if (r.accounts.some(a => a.last_seen && Date.now() - new Date(a.last_seen) < 12e5)) { clearInterval(watch); await refreshAccounts(S.accountId); toast('MetaTrader 5 is connected.'); render(); } } catch (e) { /* try again next time */ }
  }, 5000);
}
function setup() {
  if (!S.api.signedIn) return card('Connect MetaTrader 5', `<p class="lead">Sign in with your GoldTriEngine account, then connect MetaTrader 5 in four short steps. The journal is free for your first year.</p>${S.api.signIn ? '<button class="btn" data-act="signin">Sign in</button>' : '<p class="muted">Sign-in works on the website. Here you can explore with sample data or your report.</p>'}`, { cls: 'narrow' });
  setTimeout(loadSetup, 0);
  const R = S.mode === 'live' ? S.data.rules : null;
  const hero = connectCard();
  if (!R) return `<div class="grid">${hero}</div>`;
  const num = (k, l, step = 1, ph = 'no limit') => `<label>${l}<input type="number" step="${step}" min="0" id="r-${k}" value="${R[k] ?? ''}" placeholder="${ph}"></label>`;
  const hint = suggestLimits();
  const rules = card('Your limits', `<div class="form">${num('maxTrades', 'Trades per day')}${num('maxDailyLossPct', 'Daily loss %', 0.1)}${num('maxDrawdownPct', 'Total drawdown %', 0.1)}${num('maxLot', 'Largest lot', 0.01)}${num('maxRiskPct', 'Risk per trade %', 0.1)}</div>${hint ? `<p class="muted">From your history: about ${hint.trades} trades a day is your usual. <button class="link" data-act="use-hint" data-key="${hint.trades}">Use ${hint.trades + 2} as the limit</button></p>` : ''}
    <details><summary>Detection settings</summary><div class="form">${num('revengeMin', 'Revenge window, minutes', 1, '')}${num('revengeLot', 'Revenge lot multiple', 0.1, '')}${num('tiltLosses', 'Losses that start tilt', 1, '')}${num('noStopSec', 'Seconds allowed without a stop', 10, '')}</div></details>
    <label class="check"><input type="checkbox" id="r-lock" ${R.lock ? 'checked' : ''}> Self-contract: loosening a limit takes effect after 24 hours</label>
    ${S.data.pending_from ? `<p class="muted">A looser limit takes effect ${new Date(S.data.pending_from).toLocaleString('en-GB')}.</p>` : ''}<button class="btn small" data-act="save-rules">Save limits</button><p class="note">MT5 receives them at its next sync.</p>`);
  const more = `${rules}${card('Alerts to your phone', '<div id="prefs"><div class="loading"><span></span><span></span><span></span></div></div>')}${card('Share or mentor link', '<div id="shares"><div class="loading"><span></span><span></span><span></span></div></div>')}
    ${card('Save an uploaded report', '<p>Add trades from an MT5 report to this account. Synced trades are never overwritten.</p><label class="btn ghost small">Choose report<input type="file" hidden accept=".html,.htm,.csv,.txt,.tsv" data-change="import"></label>')}
    ${card('Your data', `<div class="row"><button class="btn ghost small" data-act="export" data-key="csv">Export CSV</button><button class="btn ghost small" data-act="export" data-key="json">Export JSON</button></div><div class="row"><label>Delete trades before <input type="date" id="del-before"></label><button class="btn ghost small" data-act="del-range">Delete them</button></div><button class="btn danger small" data-act="del-all">Delete my whole journal</button>`)}</div>`;
  const connected = S.accounts.some(a => a.last_seen && Date.now() - new Date(a.last_seen) < 12e5);
  return `<div class="grid">${hero}${S.accounts.length ? `<details class="more wide" ${connected ? '' : ''}><summary>Limits, phone alerts, sharing and your data</summary><div class="grid">${more}</div></details>` : ''}</div>`;
}
// an idea chosen on another screen is filled in, never saved without the trader pressing Save
function applyPrefill() {
  const p = S.prefill; let first = null;
  for (const [k, v] of Object.entries(p)) { const el = $('#r-' + k); if (!el) continue; el.value = v; el.closest('details')?.setAttribute('open', ''); el.classList.add('filled'); first = first || el; }
  if (first) { S.prefill = null; setTimeout(() => first.scrollIntoView({ block: 'center', behavior: reduced() ? 'auto' : 'smooth' }), 60); toast('Filled in. Press Save limits to use it.'); }
}
function suggestLimits() { const c = [...S.a.calendar.values()].map(d => d.n); return c.length >= 10 ? { trades: Math.round(E.median(c)) } : null; }
async function loadSetup() {
  if (S.mode !== 'live') return;
  await guard(async () => {
    const p = await S.api.rpc('journal_prefs_get'); const el = $('#prefs'); if (!el) return;
    const hours = sel => `<option value="">off</option>` + Array.from({ length: 24 }, (_, h) => `<option value="${h}" ${p[sel] === h ? 'selected' : ''}>${String(h).padStart(2, '0')}:00</option>`).join('');
    el.innerHTML = `${S.tier !== 'pro' ? '<p class="muted">Phone and Telegram alerts need Pro. Alerts inside MT5 keep working.</p>' : ''}<label class="check"><input type="checkbox" id="p-remote" ${p.remote_alerts ? 'checked' : ''}> Alerts by web push and Telegram</label><label class="check"><input type="checkbox" id="p-offline" ${p.offline_alerts ? 'checked' : ''}> Tell me if MT5 goes quiet with a trade open</label><label class="check"><input type="checkbox" id="p-weekly" ${p.weekly_report ? 'checked' : ''}> Weekly summary every Saturday</label>
      <div class="form"><label>Quiet from<select id="p-from">${hours('quiet_from')}</select></label><label>Quiet until<select id="p-to">${hours('quiet_to')}</select></label><label>Most per day<input type="number" id="p-cap" min="0" max="50" value="${p.daily_cap}"></label></div>
      <label class="check"><input type="checkbox" id="p-mkt" ${p.marketing ? 'checked' : ''}> Send me product news and offers (optional)</label><button class="btn small" data-act="save-prefs">Save</button><p class="note">Uses the push and Telegram connection from your account page.</p>`;
    const s = await S.api.rpc('journal_share_list', { p_acc: S.accountId }); const sh = $('#shares'); if (!sh) return;
    sh.innerHTML = `<label class="check"><input type="checkbox" id="s-money"> Show money amounts</label><div class="row"><select id="s-days" aria-label="Valid for"><option value="7">7 days</option><option value="30">30 days</option><option value="90">90 days</option></select><button class="btn small" data-act="new-share">Create link</button></div><div id="share-out"></div>
      <div class="list">${s.map(x => { const live = !x.revoked && new Date(x.expires) > Date.now(); return `<div class="health"><span>${x.show_money ? 'With money' : 'R and grades only'}</span><span class="muted">${x.revoked ? 'closed' : 'until ' + new Date(x.expires).toLocaleDateString('en-GB')}</span>${live ? `<button class="link danger" data-act="revoke" data-key="${x.id}">Close</button>` : '<span></span>'}</div>`; }).join('')}</div><p class="note">View only. Anyone with the link can open it until you close it.</p>`;
  });
}
const showToken = (el, token) => { el.innerHTML = `<div class="token"><p><b>Copy your connection code now.</b> It is shown only once.</p><code>${esc(token)}</code><button class="btn small" data-act="copy" data-key="${esc(token)}">Copy</button></div>`; };

// ---------- what a figure opens ----------
const todays = () => S.a.trades.filter(t => E.dayKey(t.open_time, tz()) === E.dayKey(S.a.now, tz()) && t.source !== 'ea');
const closedIn = () => span().now.trades.filter(t => t.close_time);
function scoreSheet() {
  const last = S.a.trades.filter(t => t.grade != null && t.source !== 'ea').slice(-20); if (!last.length) return openSheet('Habit score', '<p>No closed hand-made trade yet.</p>');
  const avg = E.mean(last.map(t => t.grade)), penalty = Math.max(0, Math.round(avg) - (S.a.score ?? 0));
  const count = ['A', 'B', 'C', 'D', 'F'].map(g => [g, last.filter(t => E.letter(t.grade) === g).length]);
  openSheet('Habit score', `<p>How carefully you traded, not how much you made. Grades: A 85 or more, B 70, C 55, D 40, F below 40.</p><div class="compare"><div><small>Average grade of ${plural(last.length, 'trade')}</small><b>${Math.round(avg)}</b></div><div><small>Broken daily limits</small><b class="${penalty ? 'neg' : ''}">${penalty ? '-' + penalty : '0'}</b></div><div><small>Score</small><b>${S.a.score}</b></div></div>
    <div class="grade-bar" role="img" aria-label="${count.map(([g, n]) => n + ' grade ' + g).join(', ')}">${count.filter(x => x[1]).map(([g, n]) => `<i class="g-${g}" style="flex:${n}">${g} · ${n}</i>`).join('')}</div>
    <p class="muted">Lowest grades first.</p><div class="list">${[...last].sort((a, b) => a.grade - b.grade).map(tradeRow).join('')}</div>`);
}
function figureSheet(label) {
  const key = label.replace(/\?$/, '').trim(), k = key.toLowerCase(), text = FIGURES[k] || '';
  const c = closedIn(), by = f => c.filter(f).map(t => t.position_id), dayTrades = S.route === 'day' ? S.a.trades.filter(t => E.dayKey(t.open_time, tz()) === (S.arg || [...S.a.calendar.keys()].at(-1))) : null;
  let ids = null;
  if (k === 'trades today' || k === 'daily loss limit') ids = todays().map(t => t.position_id);
  else if (dayTrades) ids = k === 'with a flag' ? dayTrades.filter(t => t.flags.some(E.counts)).map(t => t.position_id) : dayTrades.map(t => t.position_id);
  else if (k === 'clean days in a row' || k === 'latest trades with a safe stop, in a row') {           // exactly the trades in the current run
    const hand = S.a.trades.filter(t => t.close_time && t.source !== 'ea').reverse(), days = k === 'clean days in a row';
    const bad = new Set(S.a.flags.filter(f => days ? E.priced(f) : E.counts(f) && (f.rule === 'no_stop' || f.rule === 'stop_widened')).map(f => f.position_id));
    const badDays = new Set(hand.filter(t => bad.has(t.position_id)).map(t => E.dayKey(t.open_time, tz())));
    ids = []; for (const t of hand) { if (days ? badDays.has(E.dayKey(t.open_time, tz())) : bad.has(t.position_id)) break; ids.push(t.position_id); }
  }
  else if (S.route === 'insights' && k === 'clean days') { const bad = new Set(S.a.flags.filter(E.priced).map(f => f.position_id)), hand = S.a.trades.filter(t => t.close_time && t.source !== 'ea'), badDays = new Set(hand.filter(t => bad.has(t.position_id)).map(t => E.dayKey(t.open_time, tz()))); ids = hand.filter(t => !badDays.has(E.dayKey(t.open_time, tz()))).map(t => t.position_id); }
  else if (k === 'losers that were up 1r') ids = I.excursion(span().now.trades).gaveBackIds || [];
  else if (S.a.health.some(h => h.setup === key)) ids = S.a.trades.filter(t => t.close_time && t.labels.setup === key).map(t => t.position_id);
  else if (k.startsWith('winners')) ids = by(t => val(t) > 0 && t.source !== 'ea');
  else if (k.includes('hour')) { const h = $$('.brief > div').find(d => d.querySelector('small')?.textContent.startsWith(key))?.querySelector('b')?.textContent.slice(0, 2); if (h) ids = S.a.trades.filter(t => t.close_time && t.source !== 'ea' && String(E.hourOf(t.open_time, tz())).padStart(2, '0') === h).map(t => t.position_id); }
  const box = $$('#view [data-act="figure"]').find(e => e.dataset.key === label), value = box?.querySelector(':scope > b, dd, .meter-head b')?.textContent || '';
  const lead = `${value ? `<p class="big">${esc(value)}</p>` : ''}${text ? `<p>${esc(text)}</p>` : box ? `<p>${esc(box.innerText.replace(/\s*\?\s*/g, ' '))}</p>` : ''}`;
  if (ids?.length) sheetTrades(key, ids, lead); else openSheet(key, lead + (ids ? '<div class="empty">No trade behind this figure yet.</div>' : ''));
}

// ---------- routing and events ----------
const X = more({ S, $, card, money, rr, amount, tone, pct, plural, when, dayName, tz, ruleName, tradeRow, toast, openSheet, closeSheet, render: () => render() });
const PL = plans({ S, card, money, toast, render: () => render(), openSheet, closeSheet, guard: fn => guard(fn) });
const PRO_LOCK = { playbook: 'Strategy reading', lab: 'The coach and lab', challenge: 'The funded-account guard' };
const ROUTES = { plan: ['Plan', () => PL.page()], home: ['Home', home], trades: ['Trades', trades], calendar: ['Calendar', calendarPage], behaviour: ['Behaviour', behaviour], playbook: ['Strategies', playbook], insights: ['Patterns', insights], challenge: ['Challenge', () => X.challengePage()], guide: [null, () => TIPS.guide(card)], day: [null, () => X.dayPage()], report: [null, () => X.reportPage()], reports: ['Reports', reports], lab: ['Lab', lab], checkup: ['Check-up', checkup], setup: ['Setup', setup], trade: [null, tradePage] };
const showTab = () => $$('.tab-panel').forEach(p => { p.hidden = p.dataset.tab !== S.tab; p.querySelectorAll('.card.below').forEach(c => c.classList.remove('below')); });
function render() {
  clearInterval(watch); watch = null;
  const nav = UI.navigation(S.route, readOnly() ? ['setup', 'plan', 'checkup'] : []), sub = $('#subnav');
  $('.nav').innerHTML = nav.main; sub.innerHTML = nav.sub; sub.hidden = !nav.sub;
  banner(); S.replay = null;
  try { view.innerHTML = PL.basic() && PRO_LOCK[S.route] ? PL.lock(PRO_LOCK[S.route]) : ROUTES[S.route][1](); }
  catch (e) { console.error(e); view.innerHTML = card('This screen could not be shown', '<p>The rest of your journal is safe. Open another page, or reload.</p><div class="row"><button class="btn small" data-act="go" data-key="home">Home</button><button class="btn ghost small" data-act="reload">Reload</button></div>', { cls: 'narrow' }); view.className = ''; return; }
  view.className = 'view-' + S.route;
  if (S.route === 'trade') { showTab(); guard(mountReplay); }
  if (S.route === 'reports') drawShareCard();
  if (S.route === 'day') X.runDay();
  if (S.route === 'challenge') X.runChallenge();
  if (S.route === 'playbook') guard(async () => { if (await ensureBars() && S.route === 'playbook') render(); });
  if (S.route === 'trade') guard(() => X.mountShots(+S.arg));
  if (S.route === 'lab') { runSim(); guard(runLab); }
  if (S.route === 'setup' && S.prefill) applyPrefill();
  countUp();
}
function countUp() {
  if (reduced()) return;
  for (const el of $$('.ring-num[data-count]')) { const to = +el.dataset.count; if (!el.dataset.count) continue; const t0 = performance.now(); const step = now => { const p = Math.min(1, (now - t0) / 550); el.textContent = Math.round(to * (1 - Math.pow(1 - p, 3))); if (p < 1) requestAnimationFrame(step); }; el.textContent = 0; requestAnimationFrame(step); setTimeout(() => el.textContent = to, 700); }
}
const place = {};
function route() {
  UI.hideHelp();
  if (S.route === 'trades') place.trades = window.scrollY;
  const from = S.route;
  const [r, arg] = location.hash.slice(1).split('/'); S.route = ROUTES[r] ? r : 'home'; S.arg = arg; closeSheet(); render(); window.scrollTo(0, S.route === 'trades' && from === 'trade' ? place.trades || 0 : 0);
}
const need = () => { if (S.mode !== 'live') { toast('Connect an account to save this.'); return false; } return true; };
const ACT = {
  ...PL.actions,
  go: k => location.hash = '#' + k, close: closeSheet, trade: k => { closeSheet(); location.hash = '#trade/' + k; },
  rule: k => { const v = span().now, r = I.habitReport(v.trades, v.flags).rows.find(x => x.rule === k); if (r) sheetTrades(r.name, r.ids, `<p>${esc(E.RULE_INFO[k].tip)}</p>`); },
  focusall: k => { const r = E.mistakeCost(S.a.trades.filter(t => t.open_time >= S.a.now - 30 * 86400), S.a.flags).rules.find(x => x.rule === k); if (r) sheetTrades(r.name, r.ids, `<p>${esc(E.RULE_INFO[k].tip)}</p>`); },
  allflagged: () => { const v = span().now; sheetTrades('Flagged trades', I.habitReport(v.trades, v.flags).flagged.ids); },
  clean: () => { const v = span().now; sheetTrades('Clean trades', I.habitReport(v.trades, v.flags).clean.ids); },
  outcome: k => sheetTrades(ruleName(k), span().now.flags.filter(f => f.rule === k && E.counts(f)).map(f => f.position_id), `<p>${esc(E.RULE_INFO[k].tip)}</p>`),
  period: k => { S.period = +k; const y = window.scrollY; render(); window.scrollTo(0, y); },
  side: k => { const v = span().now, d = I.profile(v.trades, v.flags, tz())?.find(x => x.name === k); if (d) sheetTrades(`${k}: trades that lowered it`, d.ids, `<p>${esc(d.meaning)}.</p>`); },
  afterloss: k => { const al = I.afterLoss(span().now.trades, tz()), b = k === 'After a win' ? al.afterWin : al.buckets.find(x => x.label === k); if (b) sheetTrades(k === 'After a win' ? 'Trades after a win' : `After a loss: ${k.toLowerCase()}`, b.ids); },
  nth: k => { const b = I.byTradeNumber(span().now.trades, tz()).find(x => x.label === k); if (b) sheetTrades(`${k} trade of the day`, b.ids); },
  heat: k => { const h = I.heat(span().now.trades, tz()), [d, hr] = k.split(':'); if (h?.cell[k]) sheetTrades(`${['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'][d]} ${hr.padStart(2, '0')}:00`, h.cell[k].ids); },
  bin: k => { const b = I.histogram(span().now.trades).bins[k]; if (b) sheetTrades(`Result ${b.label}`, b.ids); },
  sim: k => { S.off = S.off || new Set(); if (S.off.has(k)) S.off.delete(k); else S.off.add(k); const b = $(`[data-act="sim"][data-key="${k}"]`); b.classList.toggle('on', S.off.has(k)); b.setAttribute('aria-pressed', S.off.has(k)); runSim(); },
  'use-idea': k => { const [key, v] = k.split('|'); if (S.mode !== 'live') return toast('Connect an account to set limits. This idea comes from the data shown.'); S.prefill = { [key]: +v }; location.hash = '#setup'; },
  tiles: k => sheetTrades(k === 'wins' ? 'Winning trades' : k === 'losses' ? 'Losing trades' : 'Closed trades', span().now.trades.filter(t => t.close_time && (k === 'all' || (k === 'wins' ? val(t) > 0 : val(t) < 0))).map(t => t.position_id)),
  ask: k => { const r = answer(k); $('#answer').innerHTML = `<p>${r.text}</p>${r.ids?.length ? `<button class="link" data-act="ids" data-key="${r.ids.join(',')}">See the ${plural(r.ids.length, 'trade')}</button>` : ''}`; },
  ids: k => sheetTrades('Trades behind this', k.split(',')), day: k => { const d = S.a.calendar.get(k); sheetTrades(dayName(k), d.ids, `<p><button class="btn small" data-act="playday" data-key="${k}">Play this day</button></p><p><b class="${tone(d.net)}">${S.a.stats.money ? money(d.net) : rr(d.net)}</b> · average grade ${E.letter(d.grade == null ? null : Math.round(d.grade))}</p>`); },
  fq: k => { S.filter.q = k; S.shown = 40; render(); }, more: () => { S.shown += 80; render(); }, month: k => { S.month = k; render(); }, calmode: k => { S.calMode = k; render(); }, group: k => { S.group = k; render(); },
  cond: k => { const g = E.groupBy(S.a.trades, GROUPS[S.group][1]).find(x => x.key === k); if (g) sheetTrades(`${GROUPS[S.group][0]}: ${k}`, g.ids); },
  symbol: k => sheetTrades(k, S.a.trades.filter(t => t.symbol === k).map(t => t.position_id)), inter: () => sheetTrades('EA trades closed by hand', S.a.interference.trades.map(t => t.position_id)),
  compare: () => guard(async () => { const el = $('#compare');
    if (S.mode !== 'live') { el.innerHTML = '<div class="empty">Connect an account to compare your habits.</div>'; return; }
    const r = await S.api.rpc('journal_compare', { p_acc: S.accountId });
    if (r.error === 'opt_in') { el.innerHTML = '<p>Add your habit totals to the comparison to see where you stand.</p><button class="btn small" data-act="compare-join">Opt in and compare</button>'; return; }
    if (!r.ok) { el.innerHTML = `<div class="empty">${r.error === 'few_trades' ? 'Needs 20 hand-made trades in the last 90 days.' : `Needs ${r.needed} other traders who opted in. ${r.peers} so far.`}</div>`; return; }
    const names = { with_stop: 'Trades with a stop', kept_stop: 'Stops never widened', patient: 'No quick re-entry after a loss', per_day: 'Trades per trading day' };
    el.innerHTML = `<div class="tiles">${Object.entries(r.measures).map(([k, m]) => `<div class="tile"><small>${names[k]}</small><b>${m.you}${k === 'per_day' ? '' : '%'}</b><small>typical ${+(+m.typical).toFixed(1)}${k === 'per_day' ? '' : '%'} · ${k === 'per_day' ? 'calmer than' : 'better than'} ${m.better_than}%</small></div>`).join('')}</div><p class="note">${r.peers} other traders, last 90 days.</p>`; }),
  'compare-join': () => guard(async () => { await S.api.rpc('journal_prefs_set', { p: { compare_opt_in: true } }); ACT.compare(); }),
  ttab: k => { S.tab = k; $$('.trade-tabs button').forEach(b => { const on = b.dataset.key === k; b.classList.toggle('on', on); b.setAttribute('aria-selected', on); }); showTab(); },
  layer: k => { S.hidden = S.hidden || new Set(); if (S.hidden.has(k)) S.hidden.delete(k); else S.hidden.add(k); const b = $(`[data-act="layer"][data-key="${k}"]`); b.classList.toggle('on', !S.hidden.has(k)); b.setAttribute('aria-pressed', !S.hidden.has(k)); drawReplay(); },
  mark: k => { const r = S.replay; if (!r) return; const m = r.marks.find(x => x.n === +k); if (!m) return; r.playing = false; r.focus = m.n; if (m.layer !== 'higher' && m.at > r.at) r.at = Math.min(r.last, m.at + 120); drawReplay(); },
  tf: k => { S.tf = k; if (S.replay) { S.replay.playing = false; useFrame(k); } },
  reload: () => location.reload(),
  play: playReplay, speed: () => { const r = S.replay; if (!r) return; r.speed = r.speed >= 4 ? 1 : r.speed * 2; $('[data-act="speed"]').textContent = r.speed + 'x'; },
  story: k => { const s = $('.stories'); s.scrollBy({ left: +k * (s.firstElementChild.offsetWidth + 14), behavior: reduced() ? 'auto' : 'smooth' }); },
  'download-card': () => $('#sharecard').toBlob(b => { const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = 'journal-card.png'; a.click(); }),
  export: k => exportData(k), signin: () => S.api.signIn(),
  answer: k => guard(async () => { const [rule, v] = k.split('|'), t = trade(S.arg), f = t.flags.find(x => x.rule === rule), next = f.answer === v ? null : v;
    if (S.mode === 'live') await S.api.rpc('journal_answer', { p_acc: S.accountId, p_position: t.position_id, p_rule: rule, p_answer: next });
    const stored = S.data.flags.find(x => x.position_id === t.position_id && x.rule === rule); if (stored) stored.answer = next; else S.data.flags.push({ ...f, answer: next });
    recompute(); render(); }),
  'save-note': () => guard(async () => { const id = +S.arg, note = $('#note').value, name = $('#lab-setup').value; await saveStrategy(id, name || null, note); render(); toast(S.mode === 'live' ? 'Saved.' : 'Kept for this visit only.'); }),
  'strat-yes': k => guard(() => answerStrategy(k, S.reads.get(+k).setup.setup)), 'strat-change': k => strategySheet(k), 'strat-clear': k => guard(() => answerStrategy(k, null)),
  'strat-pick': k => guard(() => { const [id, ...name] = k.split('|'); return answerStrategy(id, name.join('|')); }),
  'strat-own': k => guard(() => { const name = $('#own-name').value.replace(/[|<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 40); if (!name) return toast('Type a name first.'); return answerStrategy(k, name); }),
  'add-account': () => guard(async () => { const r = await S.api.rpc('journal_account_create', { p_name: ($('#acc-name').value || 'My MT5').trim() || 'My MT5' }); S.newToken = { id: r.id, token: r.token }; await refreshAccounts(r.id); render(); setTimeout(() => $('.cx-new')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 60); }),
  rotate: k => confirmSheet('Create a new token?', 'The old token stops working at once. Paste the new one into MT5.', async () => { const r = await S.api.rpc('journal_token_rotate', { p_acc: k }); closeSheet(); showToken($('#token-out'), r.token); }),
  unbind: k => confirmSheet('Move to another MT5 account?', 'All trades stored for this journal account are deleted, then the next MT5 account that uses the token is linked.', async () => { await S.api.rpc('journal_account_unbind', { p_acc: k }); await refreshAccounts(k); closeSheet(); render(); }),
  'del-account': k => confirmSheet('Delete this account?', 'Its trades, flags, charts and share links are deleted for good.', async () => { await S.api.rpc('journal_account_delete', { p_acc: k }); await refreshAccounts(); closeSheet(); render(); toast('Account deleted.'); }),
  'del-all': () => confirmSheet('Delete your whole journal?', 'Every account, trade, flag, chart, setting and link is deleted for good. Your website account stays.', async () => { await S.api.rpc('journal_delete_all'); await refreshAccounts(); closeSheet(); render(); toast('Journal deleted.'); }),
  'del-range': () => { const d = $('#del-before').value; if (!d || !need()) return toast('Choose a date first.'); confirmSheet('Delete these trades?', `All trades opened before ${d} are deleted for good. MT5 history older than your import window will not come back.`, async () => { const n = await S.api.rpc('journal_trades_delete', { p_acc: S.accountId, p_from: 0, p_to: Math.floor(Date.parse(d + 'T00:00:00Z') / 1000) - 1 }); await refreshAccounts(S.accountId); closeSheet(); render(); toast(plural(n, 'trade') + ' deleted.'); }); },
  'use-hint': k => { $('#r-maxTrades').value = +k + 2; },
  'save-rules': () => guard(async () => { if (!need()) return; const p = { lock: $('#r-lock').checked }; for (const k of ['maxTrades', 'maxDailyLossPct', 'maxDrawdownPct', 'maxLot', 'maxRiskPct', 'revengeMin', 'revengeLot', 'tiltLosses', 'noStopSec']) { const el = $('#r-' + k); if (el.value === '') { if (k.startsWith('max')) p[k] = null; } else p[k] = +el.value; }
    const r = await S.api.rpc('journal_rules_set', { p_acc: S.accountId, p_rules: p }); await loadAccount(S.accountId); render(); toast(r.applied ? 'Limits saved.' : 'Saved. A looser limit starts in 24 hours.'); }),
  'save-prefs': () => guard(async () => { const h = v => v === '' ? null : +v; await S.api.rpc('journal_prefs_set', { p: { remote_alerts: $('#p-remote').checked, offline_alerts: $('#p-offline').checked, weekly_report: $('#p-weekly').checked, marketing: $('#p-mkt').checked, quiet_from: h($('#p-from').value), quiet_to: h($('#p-to').value), daily_cap: Math.max(0, Math.min(50, +$('#p-cap').value || 0)), tz_offset_min: tz() } }); toast('Alert settings saved.'); }),
  'new-share': () => guard(async () => { const r = await S.api.rpc('journal_share_create', { p_acc: S.accountId, p_show_money: $('#s-money').checked, p_days: +$('#s-days').value }); await loadSetup(); const url = `${location.origin}${location.pathname}?${DEV ? 'dev=1&' : ''}s=${r.token}`; const o = $('#share-out'); o.innerHTML = `<div class="token"><p><b>Copy this link now.</b> It is shown only once.</p><code>${esc(url)}</code><button class="btn small" data-act="copy" data-key="${esc(url)}">Copy</button></div>`; }),
  revoke: k => guard(async () => { await S.api.rpc('journal_share_revoke', { p_id: +k }); await loadSetup(); toast('Link closed.'); }),
  copy: k => guard(async () => { await navigator.clipboard.writeText(k); toast('Copied.'); }),
  confirm: () => guard(async () => { const fn = S.pending; S.pending = null; if (fn) await fn(); }),
};
function confirmSheet(title, text, fn) { S.pending = fn; openSheet(title, `<p>${esc(text)}</p><div class="row"><button class="btn danger" data-act="confirm">Yes, do it</button><button class="btn ghost" data-act="close">Cancel</button></div>`); }

Object.assign(ACT, X.acts, { score: scoreSheet, figure: figureSheet });
UI.start(view);
TIPS.start();
document.addEventListener('click', e => { const el = e.target.closest('[data-act]'); if (el && ACT[el.dataset.act]) { e.preventDefault(); ACT[el.dataset.act](el.dataset.key); } });
document.addEventListener('keydown', e => { if (e.key === 'Escape') closeSheet(); if ((e.key === 'Enter' || e.key === ' ') && e.target.matches?.('[data-act]:not(button):not(a)')) { e.preventDefault(); ACT[e.target.dataset.act]?.(e.target.dataset.key); } });
document.addEventListener('input', e => { const k = e.target.dataset.input; if (!k) return;
  if (k === 'scrub') { S.replay.playing = false; S.replay.at = +e.target.value; drawReplay(); return; }
  if (k === 'pt') return runPre();
  const v = +e.target.value, L = S.lab;
  if (k === 'lab-target') { L.targetR = v; $('#lab-t').textContent = v + 'R'; } if (k === 'lab-be') { L.breakEven = v; $('#lab-b').textContent = v ? v + 'R' : 'never'; }
  if (k === 'lab-risk') { L.riskPct = v; $('#lab-r').textContent = v + '%'; } if (k === 'lab-trades') { L.trades = v; $('#lab-n').textContent = v; }
  clearTimeout(runLab.h); runLab.h = setTimeout(() => guard(runLab), 120); });
document.addEventListener('change', e => { const k = e.target.dataset.change; if (!k) return;
  if (k === 'fsymbol') { S.filter.symbol = e.target.value; render(); } if (k === 'fsource') { S.filter.source = e.target.value; render(); }
  if (k === 'file') guard(() => readFile(e.target.files[0]));
  if (k === 'import') guard(async () => { const file = e.target.files[0]; if (!file || !need()) return; const r = parseReport(decodeFile(await file.arrayBuffer()), { offsetHours: (S.data.account.offset ?? 7200) / 3600 }); if (!r.trades.length) return toast('No closed positions found in that file.', true); const n = await S.api.rpc('journal_import', { p_acc: S.accountId, p_trades: r.trades }); await refreshAccounts(S.accountId); render(); toast(`${plural(n, 'trade')} added.`); }); });
for (const ev of ['dragover', 'drop']) document.addEventListener(ev, e => { const d = e.target.closest?.('#drop'); if (!d) return; e.preventDefault(); d.classList.toggle('over', ev === 'dragover'); if (ev === 'drop') guard(() => readFile(e.dataTransfer.files[0])); });
document.addEventListener('pointermove', e => { const c = e.target.closest?.('.hover-lines'); $$('.hover-lines .tip').forEach(t => { if (!c || !c.contains(t)) { t.hidden = true; t.parentElement.classList.remove('hot'); } }); if (!c) return;
  const svg = $('svg', c), box = svg.getBoundingClientRect(), vx = (e.clientX - box.left) / box.width * svg.viewBox.baseVal.width, series = JSON.parse(c.dataset.series);
  const near = series.map(s => s.p.reduce((a, b) => Math.abs(b[1] - vx) < Math.abs(a[1] - vx) ? b : a)); const x = near.reduce((a, b) => Math.abs(b[1] - vx) < Math.abs(a[1] - vx) ? b : a);
  $('.cursor', c).setAttribute('x1', x[1]); $('.cursor', c).setAttribute('x2', x[1]); c.classList.add('hot');
  const tip = $('.tip', c); tip.hidden = false; tip.innerHTML = `<small>${when(x[0])}</small>${series.map((s, i) => { const p = [...s.p].reverse().find(p => p[0] <= x[0]) || s.p[0]; return `<span><i class="k ${esc(s.c)}"></i>${esc(s.n)} <b>${esc(p[3])}</b></span>`; }).join('')}`;
  tip.style.left = Math.max(0, Math.min(box.width - tip.offsetWidth, x[1] / svg.viewBox.baseVal.width * box.width + 10)) + 'px'; });
// day and night: one calm cross-fade of the whole page, nothing moving separately
function setTheme(next) {
  const d = document.documentElement;
  const apply = () => { d.classList.add('theme-switch'); d.dataset.theme = next; $('meta[name="theme-color"]').content = next === 'dark' ? '#0a0f1c' : '#f4f6fb'; $('#theme').setAttribute('aria-label', next === 'dark' ? 'Switch to day' : 'Switch to night'); drawShareCard(); void d.offsetHeight; requestAnimationFrame(() => d.classList.remove('theme-switch')); };
  try { localStorage.setItem('gte_theme_v2', next === 'dark' ? 'dark' : 'light'); } catch (e) {}
  if (document.startViewTransition && !reduced()) document.startViewTransition(apply); else apply();
}
$('#theme').addEventListener('click', () => setTheme(document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark'));
$('#theme').setAttribute('aria-label', document.documentElement.dataset.theme === 'dark' ? 'Switch to day' : 'Switch to night');
$('#account').addEventListener('change', e => guard(async () => { if (e.target.value === 'demo') useDemo(); else await loadAccount(e.target.value); S.month = null; S.barsAsked = false; render(); }));
$('#signin').addEventListener('click', () => S.api.signIn?.());
window.addEventListener('hashchange', route);
matchMedia('(max-width: 759px)').addEventListener('change', () => { if (S.a) render(); });

(async () => {
  try {
    S.api = await connect();
    if (S.api.site && !SHARE) $('#home-link').hidden = false;
    if (SHARE) {
      const r = await S.api.anon('journal_shared', { p_token: SHARE });
      if (!r.ok) { useDemo(); route(); view.innerHTML = card('This link is closed', '<p>It has expired, or its owner closed it. Ask them for a new one.</p>', { cls: 'narrow' }); return; }
      S.mode = 'share'; S.money = !!r.show_money; S.data = { ...r, events: [], bars: {} }; recompute();
    } else if (S.api.signedIn) await refreshAccounts();
    else { useDemo(); $('#signin').hidden = !S.api.signIn; }
  } catch (e) { useDemo(); toast('Could not reach your journal. Showing sample data.', true); S.api = S.api || { signedIn: false }; }
  route();
})();
