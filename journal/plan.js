// Journal plans: the Plan page, Pro locks and the reminder banner. The journal is its own product: an EA licence plays no part here.
// What is Pro and what Basic keeps is decided in the database (_jr_tier); this file only shows it and places orders.
import * as E from './engine.js';
import { esc } from './charts.js';

// screens that are Journal Pro; Basic keeps recording, the trade list, calendar, habits, patterns and reports
export const PRO_ROUTES = { playbook: 'Strategy reading', lab: 'Coach & lab', challenge: 'Funded-account guard' };
const FEATURES = [
  ['Every trade recorded, with full history', true, true],
  ['Calendar, habits, patterns and reports', true, true],
  ['Live guard in MT5: revenge, oversizing, overtrading, no stop', true, 'count only'],
  ['Coach card before you trade', true, false],
  ['Funded-account guard: daily loss and drawdown', true, false],
  ['Strategy detected and why each trade won or lost', true, false],
  ['Replays with marked levels and timeframes', true, 'older trades only'],
  ['Phone and Telegram alerts, weekly review', true, false],
  ['Share and mentor links', true, false],
  ['MT5 accounts', 'up to 3', '1'],
];

export function plans(ctx) {
  const { S, card, money, toast, render } = ctx;
  const live = () => S.mode === 'live' && S.api?.signedIn;
  const basic = () => live() && S.tier === 'basic';
  const date = s => s ? new Date(s * 1000).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '';

  // what Pro did for this trader, from their own trades: never invented
  function yourYear() {
    if (!S.a) return null;
    const since = S.a.now - 365 * 86400, ts = S.a.trades.filter(t => t.open_time >= since), fl = S.a.flags.filter(f => ts.some(t => t.position_id === f.position_id));
    const warned = fl.filter(f => f.level === 'warning' || f.level === 'urgent');
    const cost = E.mistakeCost(ts, fl).total;
    const recent = S.a.flags.filter(f => (f.level === 'warning' || f.level === 'urgent') && S.a.trades.find(t => t.position_id === f.position_id)?.open_time >= S.a.now - 7 * 86400).length;
    return { warned: warned.length, cost, trades: ts.length, recent };
  }

  async function load() {
    if (!live()) { S.plan = null; return; }
    try { S.plan = await S.api.rpc('journal_plan_me'); S.tier = S.plan.tier; } catch (e) { S.plan = null; }   // older database: no plans yet
  }

  function banner() {
    const p = S.plan; if (!live() || !p) return '';
    if (p.paused) return '<b>Your journal is paused.</b> Contact support to turn syncing back on.';
    if (p.tier === 'basic') { const y = yourYear(); return `<b>Journal Basic.</b> Trades are still recorded.${y?.recent ? ` ${y.recent} risky trade${y.recent === 1 ? ' was' : 's were'} not warned this week.` : ''} <a href="#plan">Turn the guard back on</a>`; }
    if (p.days_left != null && p.days_left <= 30) return `<b>Journal Pro ends in ${p.days_left} day${p.days_left === 1 ? '' : 's'}.</b> <a href="#plan">Keep the live guard</a>`;
    return '';
  }

  function lock(what, why = '') {
    const y = yourYear();
    const proof = y && y.warned ? `<div class="pl-proof"><div><b>${y.warned}</b><small>warnings in your last year</small></div><div><b class="neg">${y.cost.net != null ? money(y.cost.net) : y.cost.r.toFixed(1) + 'R'}</b><small>what those trades cost</small></div></div>` : '';
    return card('', `<div class="pl-lock"><span class="pl-ico" aria-hidden="true"><svg viewBox="0 0 24 24"><rect x="5" y="10" width="14" height="10" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/></svg></span>
      <h2>${esc(what)} is part of Journal Pro</h2><p>${why || 'Your journal keeps recording on Basic. Pro adds the live guard, the coach, strategy reading and replays.'}</p>${proof}
      <a class="btn" href="#plan">See Journal Pro</a></div>`, { cls: 'narrow pl-card' });
  }

  function page() {
    if (!live()) return card('Journal plans', `<p class="lead">Every new journal gets <b>one year of Journal Pro free</b>, counted from the first trade MT5 sends. After that it stays free as Basic, or you keep Pro from ${'$'}79 a year.</p>${table()}<p class="note">Sign in and connect MT5 to start your free year.</p>`, { cls: 'wide' });
    const p = S.plan; if (!p) return card('Journal plans', '<p>Plans are not available yet. Your journal works as usual.</p>', { cls: 'narrow' });
    const y = yourYear();
    const status = p.paused ? ['Paused', 'Syncing is paused. Contact support.', 'neg']
      : p.tier === 'basic' ? ['Journal Basic', 'Recording only. The live guard, coach, strategy reading and replays are off.', 'warn']
      : p.src === 'trial' ? ['Journal Pro, free year', p.ends ? `Free until <b>${date(p.ends)}</b> (${p.days_left} days left).` : 'Your free year starts when MT5 sends its first trade.', 'pos']
      : p.src === 'gift' ? ['Journal Pro, gift', `Until <b>${date(p.ends)}</b>.`, 'pos'] : ['Journal Pro', `Paid until <b>${date(p.ends)}</b>.`, 'pos'];
    const hero = card('', `<div class="pl-hero"><span class="pl-badge ${status[2]}">${status[0]}</span><p>${status[1]}</p>
      ${y && y.trades ? `<div class="pl-proof"><div><b>${y.trades}</b><small>trades in the last year</small></div><div><b>${y.warned}</b><small>live warnings</small></div><div><b class="${(y.cost.net ?? y.cost.r) < 0 ? 'neg' : ''}">${y.cost.net != null ? money(y.cost.net) : y.cost.r.toFixed(1) + 'R'}</b><small>result of the warned trades</small></div></div>` : ''}</div>`, { cls: 'wide' });
    const open = (p.orders || []).filter(o => o.status === 'pending' || o.status === 'paid_claimed');
    const orders = open.length ? card('Your order', open.map(o => `<div class="pl-order"><div><b>${esc(o.plan)}</b><small class="muted">Order ${esc(o.ref)} · $${esc(o.amount)}</small></div>
      ${o.status === 'paid_claimed' ? '<i class="chip ok">Payment being checked</i>' : `<div class="row"><button class="btn small" data-act="plan-pay" data-key="${esc(o.id)}">How to pay</button><button class="link danger" data-act="plan-cancel" data-key="${esc(o.id)}">Cancel</button></div>`}</div>`).join(''), { cls: 'wide' }) : '';
    const offers = p.paused ? '' : card('Choose Journal Pro', `<div class="pl-offers">${(p.plans || []).map(x => `<div class="pl-offer ${x.early ? 'best' : x.months === 12 ? 'pop' : ''}">
        ${x.early ? '<i class="chip ok">Free-year price</i>' : x.months === 12 ? '<i class="chip">Best value</i>' : ''}<h3>${x.months} months</h3><p class="pl-price">$${+x.price}</p><small class="muted">about $${(x.price / x.months).toFixed(2)} a month${x.early ? ', starts when your free year ends' : ''}</small>
        <button class="btn ${x.early || (!p.plans.some(z => z.early) && x.months === 12) ? '' : 'ghost'} small" data-act="plan-order" data-key="${esc(x.id)}">Choose</button></div>`).join('')}</div>
      <details class="pl-code"><summary>Have a code?</summary><div class="row"><input id="pl-code" maxlength="24" placeholder="Code" autocomplete="off"><span class="muted" id="pl-code-out"></span></div><p class="note">Partner and discount codes work on the 3 and 12 month plans. Applied when you choose.</p></details>
      <p class="note">Paid time is added after the time you already have, so nothing is lost by paying early. Payment is in crypto; your order shows the exact amount.</p>`, { cls: 'wide' });
    return `<div class="grid">${hero}${orders}${offers}${card('What each plan includes', table(), { cls: 'wide' })}</div>`;
  }

  function table() {
    const cell = v => v === true ? '<i class="pl-yes" aria-label="included">&#10003;</i>' : v === false ? '<i class="pl-no" aria-label="not included">&#8212;</i>' : `<small>${esc(v)}</small>`;
    return `<div class="scroll-x"><table class="pl-table"><thead><tr><th></th><th>Pro</th><th>Basic</th></tr></thead><tbody>${FEATURES.map(([n, a, b]) => `<tr><td>${esc(n)}</td><td>${cell(a)}</td><td>${cell(b)}</td></tr>`).join('')}</tbody></table></div><p class="note">Basic is free for as long as you like. Your history is never deleted.</p>`;
  }

  async function pay(id) {
    const d = await S.api.rpc('get_payment_details', { p_order: id });
    ctx.openSheet('Pay for your order', `<p>Send exactly <b>$${esc(d.amountUsd)}</b>. Reference <b>${esc(d.ref)}</b>.</p>
      ${d.address ? `<p class="pl-addr"><small class="muted">${esc(d.network || '')} address</small><code>${esc(d.address)}</code><button class="btn ghost small" data-act="copy" data-key="${esc(d.address)}">Copy</button></p>` : ''}
      ${d.instructions ? `<p style="white-space:pre-wrap">${esc(d.instructions)}</p>` : ''}${d.link ? `<p><a class="btn ghost small" href="${esc(d.link)}" target="_blank" rel="noopener">Open payment link</a></p>` : ''}
      <label class="field">Transaction ID<input id="pl-tx" maxlength="200" placeholder="Paste it after paying"></label><button class="btn" data-act="plan-paid" data-key="${esc(id)}">I have paid</button>
      <p class="note">We check the payment and turn Pro on. You get a Telegram message when it is done.</p>`);
  }

  const actions = {
    'plan-order': k => ctx.guard(async () => {
      const code = document.querySelector('#pl-code')?.value.trim() || null;
      const o = await S.api.rpc('journal_order_create', { p_plan: k, p_coupon: code });
      toast(`Order ${o.ref} created${+o.discountUsd ? `, $${o.discountUsd} off` : ''}.`); await load(); render(); await pay(o.id);
    }),
    'plan-pay': k => ctx.guard(() => pay(k)),
    'plan-paid': k => ctx.guard(async () => {
      const tx = document.querySelector('#pl-tx')?.value.trim(); if (!tx) { toast('Paste the transaction ID first.', true); return; }
      await S.api.rpc('claim_payment', { p_order: k, p_paid_ref: tx }); ctx.closeSheet(); toast('Thank you. We are checking the payment.'); await load(); render();
    }),
    'plan-cancel': k => ctx.guard(async () => { await S.api.rpc('cancel_my_order', { p_order: k }); toast('Order cancelled.'); await load(); render(); }),
  };

  return { load, banner, lock, page, actions, basic, live };
}
