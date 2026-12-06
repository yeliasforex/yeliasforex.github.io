// My account: the Auto Journal card. Shown to every signed-in user, licensed or not.
// Load after my-account.js:  <script src="journal-entry.js" defer></script>
(function () {
  var A = document.getElementById('acct'); if (!A || !window.gte) return;
  var DEMO = gte.DEMO, data;
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return {'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]; }); };
  var ago = function (t) { if (!t) return 'not yet'; var m = Math.round((Date.now() - new Date(t)) / 60000); return m < 2 ? 'just now' : m < 60 ? m + ' min ago' : m < 1440 ? Math.round(m / 60) + ' h ago' : Math.round(m / 1440) + ' days ago'; };
  var css = document.createElement('style');
  css.textContent = '#jxa{position:relative;display:flex;flex-wrap:wrap;gap:14px;align-items:center;padding:16px 18px;margin-bottom:14px;border-radius:18px;text-decoration:none;color:inherit;overflow:hidden;' +
    'background:linear-gradient(120deg,color-mix(in srgb,#22D3EE 12%,var(--panel)),color-mix(in srgb,#7C5CF5 12%,var(--panel)));border:1px solid color-mix(in srgb,#7C5CF5 30%,var(--line-2));transition:transform .2s,box-shadow .2s}' +
    '#jxa:hover{transform:translateY(-2px);box-shadow:0 14px 30px -18px rgba(90,70,220,.6)}' +
    '#jxa .jxa-i{flex:none;width:46px;height:46px;border-radius:14px;display:grid;place-items:center;background:linear-gradient(135deg,#22D3EE,#7C5CF5);color:#fff}' +
    '#jxa .jxa-i svg{width:24px;height:24px}#jxa .jxa-t{flex:1;min-width:190px;display:flex;flex-direction:column;gap:3px}' +
    '#jxa .jxa-t b{font-size:1.02rem}#jxa .jxa-t b em{font-style:normal;font-size:10px;font-weight:800;padding:2px 6px;border-radius:6px;margin-left:6px;vertical-align:2px;background:linear-gradient(135deg,#22D3EE,#7C5CF5);color:#fff}' +
    '#jxa .jxa-t span{color:var(--muted);font-size:.88rem;line-height:1.45}' +
    '#jxa .jxa-acc{display:flex;flex-wrap:wrap;gap:6px;margin-top:6px}#jxa .jxa-acc i{font-style:normal;font-size:.8rem;padding:3px 9px;border-radius:999px;background:color-mix(in srgb,var(--ink,#888) 7%,transparent)}' +
    '#jxa .jxa-acc i::before{content:"";display:inline-block;width:7px;height:7px;border-radius:50%;margin-right:6px;background:#9aa3b5}#jxa .jxa-acc i.on::before{background:#2fd39a;box-shadow:0 0 0 3px rgba(47,211,154,.18)}' +
    '#jxa .jxa-l{font-style:normal;font-size:10.5px;font-weight:800;padding:2px 8px;border-radius:999px;margin-left:8px;vertical-align:2px;background:rgba(47,211,154,.16);color:#15936a}#jxa .jxa-l.warn{background:rgba(224,160,40,.18);color:#b07a10}#jxa .jxa-l.bad{background:rgba(230,80,80,.16);color:#c03030}' +
    '#jxa .jxa-b{display:flex;gap:8px;flex-wrap:wrap}';
  document.head.appendChild(css);
  var icon = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 19V5a2 2 0 0 1 2-2h12v18H6a2 2 0 0 1-2-2z"/><path d="m8 13 3-3 2 2 3-4"/></svg>';
  function html() {
    var list = (data && data.accounts) || [];
    if (!list.length) return '<span class="jxa-i">' + icon + '</span><span class="jxa-t"><b>Auto Journal<em>NEW</em></b><span>Free for your first year. Every MT5 trade recorded, graded and explained, with revenge-trade alerts.</span></span><span class="btn sm mint">Start free</span>';
    var trades = list.reduce(function (n, a) { return n + (a.trades || 0); }, 0), p = data.plan, lvl = '';
    if (p) lvl = p.paused ? '<em class="jxa-l bad">Paused</em>' : p.tier === 'basic' ? '<em class="jxa-l warn">Basic</em>' : '<em class="jxa-l">' + (p.src === 'trial' ? 'Pro · free year' : 'Pro') + '</em>';
    var when = p && p.tier !== 'basic' && p.ends ? (p.days_left <= 30 ? ' · Pro ends in ' + p.days_left + ' days' : ' · until ' + new Date(p.ends * 1000).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })) : p && p.tier === 'basic' ? ' · recording only' : '';
    return '<span class="jxa-i">' + icon + '</span><span class="jxa-t"><b>Auto Journal' + lvl + '</b><span>' + trades + ' trades journaled across ' + list.length + (list.length > 1 ? ' accounts' : ' account') + when + '</span><span class="jxa-acc">' +
      list.slice(0, 4).map(function (a) { var live = a.last_seen && Date.now() - new Date(a.last_seen) < 15 * 60000; return '<i class="' + (live ? 'on' : '') + '" title="' + (live ? 'Connected now' : 'Last seen ' + ago(a.last_seen)) + '">' + esc(a.name || a.login) + (a.ea_licensed ? ' &middot; EA licence' : '') + ' &middot; ' + (live ? 'live' : ago(a.last_seen)) + '</i>'; }).join('') +
      '</span></span>' + (p && (p.tier === 'basic' || (p.days_left != null && p.days_left <= 30)) ? '<span class="jxa-b"><span class="btn sm" data-plan>' + (p.tier === 'basic' ? 'Get Pro' : 'Keep Pro') + '</span><span class="btn sm mint">Open journal</span></span>' : '<span class="btn sm mint">Open journal</span>');
  }
  function place() {
    if (!data || A.querySelector('#jxa') || !A.firstChild) return;
    var a = document.createElement('a'); a.id = 'jxa'; a.href = 'journal/'; a.innerHTML = html();
    a.addEventListener('click', function (e) { if (e.target.closest('[data-plan]')) { e.preventDefault(); location.href = 'journal/#plan'; } });
    var pe = A.querySelector('#pe'); A.insertBefore(a, pe ? pe.nextSibling : A.firstChild);
  }
  new MutationObserver(place).observe(A, { childList: true });
  (async function () {
    if (DEMO) data = { plan: { tier: 'pro', src: 'trial', days_left: 12, ends: Math.round(Date.now() / 1000 + 12 * 86400) }, accounts: [{ name: 'IC Markets live', trades: 214, last_seen: new Date(Date.now() - 3e5).toISOString() }, { name: 'Demo', trades: 41, last_seen: new Date(Date.now() - 2 * 864e5).toISOString() }] };
    else { try { var sb = await gte.client(), s = await gte.session(); if (!s) return; var r = await sb.rpc('journal_accounts_list'); data = r.error ? { accounts: [] } : r.data;
      if (data.accounts && data.accounts.length) { var pm = await sb.rpc('journal_plan_me'); if (!pm.error) data.plan = pm.data; } } catch (e) { data = { accounts: [] }; } }
    place();
  })();
  // the shortcut row is built by account-fx.js: add ['journal/', 'Journal', 'jr'] to SHORT and ICON.jr there
})();
