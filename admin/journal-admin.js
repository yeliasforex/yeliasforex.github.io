/* Admin > Journal: who has the free year, Pro or Basic, and the owner's controls (extend, gift, end, pause).
   Loaded by admin/index.html after its main script; uses its globals: sb, $, esc, usd, kx, toast, DEMO. Journal orders are confirmed in the Orders tab. */
(function () {
  var F = window._jf || 'all', Q = '', cache = null;
  var demo = function () {
    var d = function (n) { return Math.round(Date.now() / 1000 + n * 86400); }, ago = function (n) { return new Date(Date.now() - n * 864e5).toISOString(); };
    return { over: { users: 214, trials_started_month: 38, trials_ending_30d: 11, basic: 41, paying: 9, revenue_month: 316, revenue_total: 1183, ended_trials: 52, converted: 11,
        log: [{ at: ago(1), actor: 'owner', email: 'sam@example.com', action: 'extend', detail: { months: 3, note: 'helped with bug report' } }] },
      users: [
        { user_id: 'u1', email: 'amina@example.com', src: 'trial', ends: d(12), days_left: 12, tier: 'pro', accounts: 1, trades: 312, last_seen: ago(0.01), paid_usd: 0, list: [{ name: 'IC live', login: 51234567, broker: 'IC Markets', demo: false }] },
        { user_id: 'u2', email: 'lee@example.com', src: 'paid', ends: d(301), days_left: 301, tier: 'pro', accounts: 2, trades: 1204, last_seen: ago(0.2), paid_usd: 79, list: [{ name: 'Main', login: 7001, broker: 'Fusion Markets', demo: false }, { name: 'Prop', login: 9002, broker: 'FTMO', demo: false }] },
        { user_id: 'u3', email: 'omar@example.com', src: 'basic', ends: null, days_left: null, tier: 'basic', accounts: 1, trades: 655, last_seen: ago(3), paid_usd: 0, list: [{ name: 'Demo', login: 3003, broker: 'Pepperstone', demo: true }] },
        { user_id: 'u4', email: 'sam@example.com', src: 'gift', ends: d(88), days_left: 88, tier: 'pro', accounts: 1, trades: 98, last_seen: ago(20), paid_usd: 0, list: [] },
        { user_id: 'u5', email: 'spam@example.com', src: 'trial', ends: d(200), days_left: 200, tier: 'pro', paused: true, pause_note: 'token shared publicly', accounts: 3, trades: 12, last_seen: ago(9), paid_usd: 0, list: [] }] };
  };
  var call = async function (n, a) { if (window.DEMO || (typeof DEMO !== 'undefined' && DEMO)) return null; var r = await sb.rpc(n, a || {}); if (r.error) throw new Error(r.error.message); return r.data; };
  var date = function (s) { return s ? new Date(s * 1000).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '-'; };
  var ago = function (t) { if (!t) return 'never'; var m = (Date.now() - new Date(t)) / 6e4; return m < 20 ? 'now' : m < 1440 ? Math.round(m / 60) + ' h ago' : Math.round(m / 1440) + ' d ago'; };
  var LEVEL = { trial: ['Free year', 'var(--ok, #1f9d6b)'], paid: ['Pro (paid)', 'var(--blue, #3b6fe0)'], gift: ['Pro (gift)', '#8b5cf6'], basic: ['Basic', 'var(--warn, #c98a12)'] };
  var FL = { all: 'Everyone', ending: 'Ending in 30 days', trial: 'Free year', paid: 'Paying', basic: 'Basic', quiet: 'Quiet 14+ days', paused: 'Paused' };

  async function load() {
    if (typeof DEMO !== 'undefined' && DEMO) { var x = demo(); cache = { partners: [{ id: 'p1', code: 'RAHIM', name: 'Rahim', status: 'active', rate_journal: 20, rate_sale: 20, paid: 4 }, { id: 'p2', code: 'GOLDJOE', name: 'Gold Joe', status: 'active', rate_journal: 25, rate_sale: 25, paid: 1 }], over: x.over, users: x.users.filter(function (u) { return F === 'all' || (F === 'ending' ? u.days_left != null && u.days_left <= 30 : F === 'paused' ? u.paused : F === 'quiet' ? (Date.now() - new Date(u.last_seen)) > 14 * 864e5 : u.src === F); }).filter(function (u) { return !Q || u.email.indexOf(Q) >= 0; }) }; return; }
    var r = await Promise.all([call('admin_journal_overview'), call('admin_journal_users', { p_filter: F, p_search: Q || null }), call('admin_partner_journal_rates').catch(function () { return []; })]);
    cache = { over: r[0], users: r[1] || [], partners: r[2] || [] };
  }

  window.vJournal = function () {
    var v = $('#view');
    if (!cache) { v.innerHTML = '<div class="card">Loading the journal...</div>'; load().then(window.vJournal).catch(function (e) { v.innerHTML = '<div class="card">The journal plans are not installed yet (' + esc(e.message) + '). Run 20261206000100_journal_plans.sql first.</div>'; }); return; }
    var o = cache.over, conv = o.ended_trials ? Math.round(100 * o.converted / o.ended_trials) : 0;
    v.innerHTML = '<div class="grid" style="margin-bottom:14px">' +
      kx('Journal users', o.users, 'people with at least one MT5 account') +
      kx('Free years started', o.trials_started_month, 'this month') +
      kx('Free years ending', o.trials_ending_30d, 'in the next 30 days', 'var(--warn)', o.trials_ending_30d > 0) +
      kx('Paying', o.paying, 'Journal Pro running now', 'var(--ok)') +
      kx('On Basic', o.basic, 'free, recording only') +
      kx('Journal revenue', Math.round(o.revenue_month), 'this month · ' + usd(o.revenue_total) + ' in total', null, false, '$') +
      kx('Paid after the free year, %', conv, o.converted + ' of ' + o.ended_trials + ' whose year ended') + '</div>' +
      '<div class="card"><div class="row"><b>People</b><span style="flex:1"></span><input id="jq" placeholder="Search e-mail" value="' + esc(Q) + '" style="max-width:200px"><select id="jf">' +
      Object.keys(FL).map(function (k) { return '<option value="' + k + '"' + (k === F ? ' selected' : '') + '>' + FL[k] + '</option>'; }).join('') + '</select></div>' +
      '<div class="tblw"><table class="tbl"><tr><th>Customer</th><th>Level</th><th>Ends</th><th>MT5 accounts</th><th>Trades</th><th>Last seen</th><th>Paid</th><th></th></tr>' +
      (cache.users.length ? cache.users.map(function (u) {
        var L = LEVEL[u.src] || [u.src, ''];
        return '<tr class="click" data-view="' + esc(u.user_id) + '" title="Open this journal exactly as the customer sees it"><td>' + esc(u.email) + (u.paused ? ' <span class="pill" style="background:#fde2e2;color:#b42318">paused</span>' : '') + '</td><td><b style="color:' + L[1] + '">' + L[0] + '</b></td><td>' + (u.ends ? date(u.ends) + '<div class="mute">' + u.days_left + ' days</div>' : '-') + '</td>' +
          '<td>' + u.accounts + ((u.list || []).length ? '<div class="mute">' + u.list.map(function (a) { return esc(a.broker || '') + (a.demo ? ' demo' : '') + (a.ea_licensed ? ' <b style="color:#7c5cf5" title="EA licence is bound to this account">EA licence</b>' : ''); }).join(', ') + '</div>' : '') + ((u.licenses || []).length ? '<div class="mute">EA licence: ' + u.licenses.map(function (l) { return esc(l.plan) + ' on ' + (l.account || 'not bound yet'); }).join(', ') + '</div>' : '') + '</td><td>' + u.trades + '</td><td>' + ago(u.last_seen) + '</td><td>' + (u.paid_usd ? usd(u.paid_usd) : '-') + '</td>' +
          '<td style="white-space:nowrap"><a class="btn sm" href="../journal/?view=' + esc(u.user_id) + '" target="_blank" rel="noopener">Open journal</a> <select data-u="' + esc(u.user_id) + '" class="ja"><option value="">Action...</option><option value="extend:1">Add 1 month</option><option value="extend:3">Add 3 months</option><option value="extend:6">Add 6 months</option><option value="extend:12">Add 12 months</option><option value="end">End Pro now</option>' +
          (u.paused ? '<option value="resume">Resume syncing</option>' : '<option value="pause">Pause syncing</option>') + '</select></td></tr>';
      }).join('') : '<tr><td colspan="8" class="mute">Nobody in this list.</td></tr>') + '</table></div>' +
      '<p class="mute" style="margin-top:8px">Select a person, or Open journal, to see their journal exactly as they see it (read only; each look is logged). Added months start after the time the person already has. Journal orders are confirmed in Orders, like EA orders, and never create a licence. Partner commission on journal orders uses each partner\'s journal rate.</p></div>' +
      '<div class="card"><b>Partner commission on journal orders</b><p class="mute" style="margin:6px 0 10px">Each partner earns this percentage of every journal order from people they sent, renewals included. EA rates are set in Affiliates.</p>' +
      ((cache.partners || []).length ? '<div class="tblw"><table class="tbl"><tr><th>Partner</th><th>Journal orders paid</th><th>Journal %</th><th></th></tr>' + cache.partners.map(function (p) { return '<tr><td><b>' + esc(p.name) + '</b> <span class="mono mute">' + esc(p.code) + '</span></td><td>' + p.paid + '</td><td><input type="number" min="0" max="50" step="0.5" value="' + p.rate_journal + '" style="width:70px" id="pj' + esc(p.id) + '"></td><td><button class="btn sm" data-pj="' + esc(p.id) + '">Save</button></td></tr>'; }).join('') + '</table></div>' : '<p class="mute">No active partners.</p>') + '</div>' +
      '<div class="card"><b>Recent journal actions</b>' + ((o.log || []).length ? '<div class="tblw"><table class="tbl"><tr><th>When</th><th>Who</th><th>Customer</th><th>Action</th></tr>' + o.log.map(function (l) { return '<tr><td>' + ago(l.at) + '</td><td>' + esc(l.actor) + '</td><td>' + esc(l.email || '') + '</td><td>' + esc(l.action) + (l.detail && l.detail.months ? ' ' + l.detail.months + ' months' : '') + (l.detail && l.detail.note ? '<div class="mute">' + esc(l.detail.note) + '</div>' : '') + '</td></tr>'; }).join('') + '</table></div>' : '<p class="mute">No actions yet.</p>') + '</div>';
    // tiles open the list behind them; a row opens that person's journal as they see it
    var TF = { 'Free years ending': 'ending', 'Paying': 'paid', 'On Basic': 'basic', 'Journal users': 'all', 'Free years started': 'trial' };
    v.querySelectorAll('.kpi').forEach(function (k) { var l = (k.firstChild && k.firstChild.textContent || '').trim(); if (TF[l]) { k.style.cursor = 'pointer'; k.title = 'Show these people'; k.onclick = function () { F = window._jf = TF[l]; cache = null; window.vJournal(); }; } });
    v.querySelectorAll('tr[data-view]').forEach(function (r) { r.onclick = function (e) { if (e.target.closest('select,a,button')) return; window.open('../journal/?view=' + r.dataset.view, '_blank', 'noopener'); }; });
    $('#jf').onchange = function (e) { F = window._jf = e.target.value; cache = null; window.vJournal(); };
    $('#jq').onchange = function (e) { Q = e.target.value.trim(); cache = null; window.vJournal(); };
    v.querySelectorAll('[data-pj]').forEach(function (b) { b.onclick = async function () { var id = b.dataset.pj, val = +document.getElementById('pj' + id).value;
      try { if (typeof DEMO !== 'undefined' && DEMO) toast('Demo: journal rate ' + val + '%'); else { await call('admin_partner_journal_rate_set', { p_id: id, p_rate: val }); toast('Saved: ' + val + '%'); } } catch (e) { toast(e.message, true); } }; });
    v.querySelectorAll('select.ja').forEach(function (s) {
      s.onchange = async function () {
        var val = s.value; if (!val) return; var p = val.split(':'), act = p[0], months = p[1] ? +p[1] : null, note = '';
        var label = s.options[s.selectedIndex].text;
        if (act === 'pause') { note = prompt('Why pause syncing? (kept in the log)') || ''; if (!note) { s.value = ''; return; } }
        else if (!confirm(label + ' for this person?')) { s.value = ''; return; }
        try { if (typeof DEMO !== 'undefined' && DEMO) toast('Demo: ' + label); else { await call('admin_journal_set', { p_user: s.dataset.u, p_action: act, p_months: months, p_note: note }); toast('Done: ' + label); } cache = null; window.vJournal(); }
        catch (e) { toast(e.message, true); s.value = ''; }
      };
    });
  };
})();
