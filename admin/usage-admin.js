/* Admin > Usage: everything the site consumes against free-plan limits. Seven sections, each laid out differently:
   Overview (health + problems with fixes), Database (pie, trend, tables), Services (ring gauges), Messages (bars),
   Journal (funnel, plans, charts), Jobs (every scheduled job with fixes), Plans & prices (what upgrading costs).
   Loaded by admin/index.html; uses its globals: sb, $, esc, toast, DEMO. Click any card, bar, slice or row for details. */
(function () {
  var cache = null, loading = false, sec = window._usec || 'overview', METERS = [];
  var MB = 1048576, GB = 1073741824, C = { ok: '#1f9d6b', warn: '#d49a1e', bad: '#dc3c3c', brand: '#7c5cf5', cyan: '#22b8d4', blue: '#4f7df0', grey: '#9aa3b5', pink: '#e0589a' };
  var css = document.createElement('style');
  css.textContent = '#ua{--ua-line:var(--line-2,rgba(127,127,127,.25))}' +
    '#ua .ua-top{display:flex;flex-wrap:wrap;gap:10px;align-items:center;margin-bottom:10px}#ua .ua-top h2{margin:0;font-size:1.15rem}' +
    '#ua .ua-chips{display:flex;gap:6px;overflow:auto;padding:2px 0 12px;margin-bottom:6px}#ua .ua-chips button{white-space:nowrap;padding:7px 14px;border-radius:999px;border:1px solid var(--ua-line);background:transparent;color:inherit;font:inherit;font-size:.86rem;cursor:pointer}' +
    '#ua .ua-chips button.on{background:linear-gradient(135deg,#7c5cf5,#22b8d4);color:#fff;border-color:transparent;font-weight:700}#ua .ua-chips b{display:inline-block;min-width:18px;margin-left:6px;padding:0 5px;border-radius:9px;background:#dc3c3c;color:#fff;font-size:.72rem}' +
    '#ua .ua-pill{display:inline-block;padding:3px 11px;border-radius:999px;font-weight:700;font-size:.8rem}#ua .ok{background:rgba(31,157,107,.16);color:#14804f}#ua .warn{background:rgba(201,138,18,.18);color:#a06a05}#ua .bad{background:rgba(220,60,60,.16);color:#c02f2f}#ua .info{background:rgba(79,125,240,.15);color:#3358c4}' +
    '#ua .ua-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(230px,1fr));gap:12px;margin-bottom:14px}#ua .ua-2{display:grid;grid-template-columns:repeat(auto-fit,minmax(300px,1fr));gap:12px;margin-bottom:14px}' +
    '#ua .ua-c{position:relative;padding:15px 16px;border-radius:18px;background:var(--panel,rgba(127,127,127,.07));border:1px solid var(--ua-line);text-align:left;font:inherit;color:inherit;width:100%}' +
    '#ua button.ua-c,#ua .ua-click{cursor:pointer;transition:transform .15s,box-shadow .15s}#ua button.ua-c:hover,#ua .ua-click:hover{transform:translateY(-2px);box-shadow:0 12px 26px -14px rgba(60,60,160,.55)}' +
    '#ua .ua-c small{display:block;opacity:.7;margin-bottom:2px}#ua .ua-c .n{display:block;font-size:1.3rem;font-weight:700;margin:2px 0 6px}#ua .of{font-size:.8rem;font-weight:500;opacity:.65}' +
    '#ua .ua-bar{height:9px;border-radius:9px;background:rgba(127,127,127,.18);overflow:hidden}#ua .ua-bar i{display:block;height:100%;border-radius:9px}' +
    '#ua .ua-rem{display:flex;justify-content:space-between;gap:8px;font-size:.78rem;margin-top:6px;opacity:.85}' +
    '#ua .ua-q{position:absolute;top:10px;right:12px;width:20px;height:20px;border-radius:50%;display:grid;place-items:center;font-size:.72rem;font-weight:700;background:rgba(127,127,127,.2)}' +
    '#ua .ua-h{margin:20px 0 8px;font-weight:700;display:flex;align-items:center;gap:8px}#ua .ua-h span{font-weight:400;opacity:.65;font-size:.85rem}#ua table{width:100%}#ua tr.ua-click{cursor:pointer}' +
    '#ua .ua-prob{display:flex;gap:12px;align-items:flex-start;padding:12px 14px;border-radius:16px;border:1px solid var(--ua-line);margin-bottom:10px;border-left-width:5px;cursor:pointer;background:var(--panel,rgba(127,127,127,.05))}' +
    '#ua .ua-prob.bad{border-left-color:#dc3c3c}#ua .ua-prob.warn{border-left-color:#d49a1e}#ua .ua-prob.info{border-left-color:#4f7df0}#ua .ua-prob b{display:block}#ua .ua-prob span{opacity:.8;font-size:.9rem}' +
    '#ua .ua-hero{display:flex;flex-wrap:wrap;gap:20px;align-items:center;padding:18px;border-radius:22px;border:1px solid var(--ua-line);background:linear-gradient(120deg,rgba(124,92,245,.10),rgba(34,184,212,.10));margin-bottom:14px}' +
    '#ua .ua-hero .t{flex:1;min-width:220px}#ua .ua-hero h3{margin:0 0 4px;font-size:1.25rem}#ua .legend{display:flex;flex-wrap:wrap;gap:6px 14px;font-size:.82rem;margin-top:8px}#ua .legend i{display:inline-block;width:10px;height:10px;border-radius:3px;margin-right:5px}' +
    '#ua .ua-note{font-size:.82rem;opacity:.7;margin:6px 0 0}#ua svg text{font-family:inherit}' +
    '.ua-sheet{position:fixed;inset:0;z-index:60;display:flex;align-items:flex-end;justify-content:center;background:rgba(10,14,30,.55);backdrop-filter:blur(3px)}' +
    '.ua-sheet>div{width:min(680px,100%);max-height:88vh;overflow:auto;padding:20px 22px 26px;border-radius:22px 22px 0 0;background:var(--bg,#fff);color:var(--ink,#16192b);box-shadow:0 -20px 60px rgba(0,0,0,.35)}' +
    '.ua-sheet h3{margin:0 0 4px}.ua-sheet .row2{display:flex;gap:10px;flex-wrap:wrap;margin:12px 0}.ua-sheet .row2 div{flex:1;min-width:110px;padding:10px 12px;border-radius:12px;background:rgba(127,127,127,.1)}' +
    '.ua-sheet .row2 b{display:block;font-size:1.1rem}.ua-sheet p,.ua-sheet li{line-height:1.5}.ua-sheet ol{padding-left:20px;margin:6px 0}.ua-sheet a.btn,.ua-sheet button.btn{display:inline-block;margin:8px 8px 0 0}' +
    '.ua-sheet pre{white-space:pre-wrap;word-break:break-word;padding:10px 12px;border-radius:12px;background:rgba(127,127,127,.12);font-size:.82rem}.ua-sheet .tag{display:inline-block;padding:2px 10px;border-radius:999px;font-size:.75rem;font-weight:700;margin-bottom:6px}';
  document.head.appendChild(css);

  // ---------- helpers ----------
  var fmtB = function (b) { b = Number(b) || 0; return b >= GB ? (b / GB).toFixed(2) + ' GB' : b >= MB ? (b / MB).toFixed(1) + ' MB' : b >= 1024 ? Math.round(b / 1024) + ' KB' : b + ' B'; };
  var fmtN = function (n) { return Number(n || 0).toLocaleString('en-US'); };
  var lvl = function (p) { return p >= 85 ? 'bad' : p >= 60 ? 'warn' : 'ok'; };
  var pct = function (a, b) { return b ? Math.min(100, Math.round(100 * a / b)) : 0; };
  var ago = function (t) { if (!t) return 'never'; var m = (Date.now() - new Date(t)) / 6e4; return m < 2 ? 'just now' : m < 90 ? Math.round(m) + ' min ago' : m < 2880 ? Math.round(m / 60) + ' h ago' : Math.round(m / 1440) + ' d ago'; };
  var col = function (l) { return C[l] || C.grey; };
  function forecastDays(hist, limit) {
    var h = (hist || []); if (h.length < 3) return null;
    var a = h[Math.max(0, h.length - 14)], b = h[h.length - 1], d = Math.max(1, (new Date(b.day) - new Date(a.day)) / 864e5), slope = (b.bytes - a.bytes) / d;
    if (slope <= 0) return { days: Infinity, slope: slope }; return { days: (limit - b.bytes) / slope, slope: slope };
  }
  var fcText = function (f) { return !f ? 'forecast starts after 3 days of history' : f.days === Infinity ? 'not growing' : f.days > 3650 ? 'more than 10 years left' : f.days < 1 ? 'full in under a day' : 'full in about ' + Math.round(f.days) + ' days'; };

  // ---------- SVG pieces ----------
  function ring(p, label, sub, level) {
    var r = 38, c = 2 * Math.PI * r, d = c * Math.min(p, 100) / 100;
    return '<svg viewBox="0 0 100 100" width="96" height="96" role="img" aria-label="' + esc(label) + ' ' + p + ' percent"><circle cx="50" cy="50" r="' + r + '" fill="none" stroke="rgba(127,127,127,.2)" stroke-width="11"/><circle cx="50" cy="50" r="' + r + '" fill="none" stroke="' + col(level) + '" stroke-width="11" stroke-linecap="round" stroke-dasharray="' + d.toFixed(1) + ' ' + c.toFixed(1) + '" transform="rotate(-90 50 50)"/><text x="50" y="55" text-anchor="middle" font-size="19" font-weight="700" fill="currentColor">' + p + '%</text></svg>';
  }
  function donut(slices, size, centerTop, centerSub) {
    var tot = slices.reduce(function (s, x) { return s + x.v; }, 0) || 1, r = 52, c = 2 * Math.PI * r, off = 0, out = '';
    slices.forEach(function (x, i) { var len = c * x.v / tot; out += '<circle class="ua-click" data-s="' + i + '" cx="70" cy="70" r="' + r + '" fill="none" stroke="' + x.c + '" stroke-width="24" stroke-dasharray="' + len.toFixed(2) + ' ' + (c - len).toFixed(2) + '" stroke-dashoffset="' + (-off).toFixed(2) + '" transform="rotate(-90 70 70)"><title>' + esc(x.n) + ': ' + esc(x.t || fmtN(x.v)) + ' (' + Math.round(100 * x.v / tot) + '%)</title></circle>'; off += len; });
    return '<svg viewBox="0 0 140 140" width="' + size + '" height="' + size + '" role="img">' + out + '<text x="70" y="68" text-anchor="middle" font-size="15" font-weight="700" fill="currentColor">' + esc(centerTop || '') + '</text><text x="70" y="84" text-anchor="middle" font-size="9" fill="currentColor" opacity=".65">' + esc(centerSub || '') + '</text></svg>';
  }
  function legend(slices) { var tot = slices.reduce(function (s, x) { return s + x.v; }, 0) || 1; return '<div class="legend">' + slices.map(function (x) { return '<span><i style="background:' + x.c + '"></i>' + esc(x.n) + ' ' + Math.round(100 * x.v / tot) + '%</span>'; }).join('') + '</div>'; }
  function hbars(rows, max) { // rows: [{n, v, t, c}]
    max = max || Math.max.apply(null, rows.map(function (r) { return r.v; })) || 1;
    return rows.map(function (r, i) { return '<div class="ua-click" data-b="' + i + '" style="margin:8px 0"><div style="display:flex;justify-content:space-between;font-size:.84rem"><span>' + esc(r.n) + '</span><b>' + esc(r.t != null ? r.t : fmtN(r.v)) + '</b></div><div class="ua-bar"><i style="width:' + Math.max(r.v ? 2 : 0, Math.round(100 * r.v / max)) + '%;background:' + (r.c || C.brand) + '"></i></div></div>'; }).join('');
  }
  function lineChart(hist, limit, fc) {
    if (!hist || hist.length < 2) return '<p class="ua-note">The size trend appears after a couple of days: the database takes one snapshot a day (the first was just taken).</p>';
    var w = 600, h = 170, pad = 28, n = hist.length, max = Math.max(limit, Math.max.apply(null, hist.map(function (x) { return x.bytes; }))) * 1.05, X = function (i) { return pad + i * (w - pad - 10) / (n - 1); }, Y = function (b) { return h - 24 - (b / max) * (h - 40); };
    var pts = hist.map(function (x, i) { return X(i).toFixed(1) + ',' + Y(x.bytes).toFixed(1); }).join(' '), area = X(0) + ',' + (h - 24) + ' ' + pts + ' ' + X(n - 1) + ',' + (h - 24);
    var ly = Y(limit);
    return '<svg viewBox="0 0 ' + w + ' ' + h + '" width="100%" role="img" aria-label="Database size over time"><defs><linearGradient id="uag" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#7c5cf5" stop-opacity=".35"/><stop offset="1" stop-color="#7c5cf5" stop-opacity="0"/></linearGradient></defs>' +
      '<line x1="' + pad + '" x2="' + (w - 10) + '" y1="' + ly + '" y2="' + ly + '" stroke="#dc3c3c" stroke-dasharray="5 4"/><text x="' + (w - 12) + '" y="' + (ly - 5) + '" text-anchor="end" font-size="10" fill="#dc3c3c">limit ' + fmtB(limit) + '</text>' +
      '<polygon points="' + area + '" fill="url(#uag)"/><polyline fill="none" stroke="#7c5cf5" stroke-width="2.6" stroke-linejoin="round" points="' + pts + '"/>' +
      hist.map(function (x, i) { return '<circle cx="' + X(i) + '" cy="' + Y(x.bytes) + '" r="3.2" fill="#7c5cf5"><title>' + esc(x.day) + ': ' + fmtB(x.bytes) + '</title></circle>'; }).join('') +
      '<text x="' + pad + '" y="' + (h - 6) + '" font-size="10" fill="currentColor" opacity=".7">' + esc(hist[0].day) + '</text><text x="' + (w - 10) + '" y="' + (h - 6) + '" text-anchor="end" font-size="10" fill="currentColor" opacity=".7">' + esc(hist[n - 1].day) + ' · ' + fmtB(hist[n - 1].bytes) + '</text></svg>' +
      '<p class="ua-note">' + esc(fcText(fc)) + '. The dashed red line is the free limit.</p>';
  }

  // ---------- knowledge: what each thing is, and how to fix it ----------
  var TABLE_INFO = {
    social_stats: ['Follower and view counts collected from YouTube, TikTok and others, one row per check.', 'Keep 90 days: delete from public.social_stats where at < now() - interval \'90 days\';'],
    site_events: ['Visitor events (page views, clicks) for the Visitors tab.', 'Keep 90 days: delete from public.site_events where at < now() - interval \'90 days\';'],
    site_visits: ['One row per visit for the Visitors tab.', 'Keep 180 days: delete from public.site_visits where at < now() - interval \'180 days\';'],
    notifications: ['Telegram messages sent to customers (kept as a record).', 'Keep 60 days: delete from public.notifications where created_at < now() - interval \'60 days\' and status <> \'pending\';'],
    push_outbox: ['Phone alerts queued and sent.', 'Keep 30 days: delete from public.push_outbox where created_at < now() - interval \'30 days\' and status <> \'pending\';'],
    license_equity_log: ['Equity points reported by each EA, for the charts on My account.', 'Keep 90 days: delete from public.license_equity_log where at < now() - interval \'90 days\';'],
    pc_health: ['PC health reports from the streaming PC.', 'Normally tiny; check it is not growing every minute.'],
    journal_trades: ['Every trade recorded by the Auto Journal. This is real customer data: do not delete.', 'It grows with customers. Plan an upgrade rather than trimming.'],
    journal_bars: ['Replay chart data before it moves to Oracle.', 'Should stay near empty once the 5-minute job runs. If it grows, the job is failing.']
  };
  var JOB_FIX = {
    'journal-charts': ['Moves replay charts to Oracle every 5 minutes.', ['Open Supabase > Edge Functions > journal-charts > Logs and read the last error.', 'If it says storage unavailable: check the Oracle secrets are still saved (Edge Functions > Secrets) and the bucket exists.', 'If it says not_allowed: the chart password in the vault is missing; run 20261206000300_journal_chart_secret.sql again.']],
    'journal-offline': ['Alerts people whose MT5 stopped reporting with a trade open.', ['Open the SQL editor and run: select public.jr_offline_check(); to see the error.', 'Make sure 20261129000100_journal.sql functions exist (Admin > Journal shows people).']],
    'journal-weekly': ['Sends the Saturday weekly journal summary on Telegram.', ['Run: select public.jr_weekly_reports(); in the SQL editor to see the error.', 'Check customers have Telegram connected (notifications table).']],
    'journal-cleanup': ['Deletes old journal alert log rows.', ['Run the delete statement from the job by hand to see the error.']],
    'journal-plan-reminders': ['Telegram reminders before a free year or paid Pro ends.', ['Run: select public._jr_plan_reminders(); to see the error.']],
    'usage-snapshot': ['Takes one snapshot a day for the trend and forecast on this page.', ['Run: select public._usage_snapshot(); to see the error.']]
  };
  var PRICES = [
    ['Supabase (database, sign-in, functions)', 'Free', '500 MB database, 50,000 monthly users, 500,000 function calls, 5 GB egress, 1 GB files', 'Pro $25 a month: 8 GB database, 100,000 monthly users, 2 million function calls, 250 GB egress, daily backups', 'https://supabase.com/dashboard/project/ekljeyquxvlfbeadgszx/settings/billing/usage', 'Free projects pause after a week with no activity and have no backups. Pro removes both.'],
    ['Oracle Cloud (replay charts)', 'Always Free (after the 30-day trial credit)', '10 GB standard storage, about 50,000 requests a month', 'Pay as you go: about $0.0255 per GB per month for storage, requests are a fraction of a cent per thousand', 'https://cloud.oracle.com/', 'Upgrading the account is only needed if you pass the free allowance. 10 GB holds roughly 600,000 charts.'],
    ['Resend (customer email)', 'Free', '100 emails a day, 3,000 a month', 'Pro $20 a month: 50,000 emails a month', 'https://resend.com/overview', 'Only needed if you send many broadcast emails.'],
    ['GitHub Pages (the website)', 'Free', 'About 1 GB site, about 100 GB traffic a month, 10 builds an hour', 'No paid step; heavy sites move to Cloudflare Pages (also free) or a paid host', 'https://github.com/yeliasforex/yeliasforex.github.io/settings/pages', 'Publishing many times in an hour can hit the build limit; wait and publish once.'],
    ['Cloudflare Workers (api.goldtriengine.com)', 'Free', '100,000 requests a day. The journal program uses this address; the trading EA only if you release the updated version (about 288 check-ins a day per running EA)', 'Paid plan $5 a month: 10 million requests a month', 'https://dash.cloudflare.com/b96291cb9c4ea953fdb5d309dcfacb2a/workers/services/view/journal-api/production/metrics', 'See the requests used today under Metrics. If the free limit is passed, the rest of the day fails and the trading EA falls back to the direct address.'],
    ['Cloudflare (domain and cache)', 'Free', 'Unlimited bandwidth on the free proxy', 'Pro $20 a month adds extra security and image tools', 'https://dash.cloudflare.com/', 'Nothing to watch here for now.'],
    ['YouTube Data API (live stream tools)', 'Free', '10,000 quota units a day', 'Ask Google for more quota (free, needs a form)', 'https://console.cloud.google.com/apis/dashboard', 'Only the stream bot uses it.'],
    ['Telegram bot', 'Free', 'About 30 messages a second, 1 a second to the same chat', 'No paid plan', 'https://t.me/BotFather', 'Alerts are spread out, so this is not a limit in practice.']
  ];

  // ---------- data ----------
  function demo() {
    var day = function (n) { return new Date(Date.now() - n * 864e5).toISOString().slice(0, 10); };
    return { u: { as_of: new Date().toISOString(),
      database: { bytes: 47371955, limit: 524288000, tables: [{ name: 'social_stats', bytes: 1867776, rows: 2756 }, { name: 'site_events', bytes: 860160, rows: 3065 }, { name: 'site_visits', bytes: 688128, rows: 1870 }, { name: 'pc_health', bytes: 434176, rows: 1 }, { name: 'notifications', bytes: 409600, rows: 285 }, { name: 'license_equity_log', bytes: 368640, rows: 638 }, { name: 'journal_trades', bytes: 262144, rows: 410 }], history: [40, 30, 20, 10, 0].map(function (n, i) { return { day: day(n), bytes: 43000000 + i * 1100000 }; }) },
      users: { registered: 19, active_30d: 11, new_7d: 3, limit: 50000 }, functions: { month_calls: 3120, today_calls: 144, limit: 500000 },
      oracle: { requests_month: 612, puts: 240, gets: 360, dels: 12, limit_requests: 50000, files: 240, bytes: 18200000, limit_bytes: 10 * GB, waiting: 0, to_delete: 0 },
      email: { today: 4, month: 61, failed_month: 1, limit_day: 100, limit_month: 3000 }, chat: { today: 37, week: 190, visitors_today: 12 },
      messages: { telegram_sent_24h: 41, telegram_failed_24h: 2, telegram_pending: 0, push_sent_24h: 17, push_failed_24h: 1, push_pending: 0 },
      journal: { users: 9, accounts: 12, active_24h: 5, trades: 1480, flags: 321, alerts_24h: 14, charts_in_db: 0, charts_db_bytes: 0, charts_oracle: 240 },
      site: { events_30d: 3065, events_total: 3065, visits_total: 1870, licenses: 4, orders: 6 },
      jobs: [{ name: 'journal-charts', schedule: '*/5 * * * *', active: true, last_status: 'succeeded', last_run: new Date().toISOString(), failed_24h: 0, runs_24h: 288 }, { name: 'journal-weekly', schedule: '23 7 * * 6', active: true, last_status: 'succeeded', last_run: new Date(Date.now() - 864e5).toISOString(), failed_24h: 0, runs_24h: 0 }, { name: 'blog-publish', schedule: '0 * * * *', active: true, last_status: 'failed', last_run: new Date(Date.now() - 36e5).toISOString(), last_message: 'timeout', failed_24h: 2, runs_24h: 24 }] },
      jo: { users: 9, trials_started_month: 4, trials_ending_30d: 1, basic: 2, paying: 3, revenue_month: 79, revenue_total: 316, ended_trials: 3, converted: 1 } };
  }
  async function load() {
    if (typeof DEMO !== 'undefined' && DEMO) { cache = demo(); return; }
    var r = await sb.rpc('admin_usage'); if (r.error) throw new Error(r.error.message);
    var jo = null; try { var q = await sb.rpc('admin_journal_overview'); if (!q.error) jo = q.data; } catch (e) {}
    cache = { u: r.data, jo: jo };
  }

  // ---------- problems and fixes, worked out from the numbers ----------
  function problems(u) {
    var P = [], d = u.database, o = u.oracle, em = u.email, ms = u.messages, fn = u.functions, us = u.users;
    var add = function (level, title, text, fix, extra) { P.push({ level: level, title: title, text: text, fix: fix, extra: extra || {} }); };
    var dp = pct(d.bytes, d.limit), fc = forecastDays(d.history, d.limit);
    if (dp >= 60) add(dp >= 85 ? 'bad' : 'warn', 'Database is ' + dp + '% full', fmtB(d.bytes) + ' of ' + fmtB(d.limit) + ' used. ' + fcText(fc) + '.', ['Open Database > Biggest tables and trim the largest logs (suggested statements are shown there).', 'Or upgrade Supabase to Pro ($25 a month, 8 GB).'], { link: 'https://supabase.com/dashboard/project/ekljeyquxvlfbeadgszx/settings/billing/usage' });
    else if (fc && fc.days < 120 && fc.days !== Infinity) add('warn', 'Database will fill up soon', 'At the current growth, the free database is full ' + fcText(fc).replace('full in ', 'in ') + '.', ['Trim old visitor events and social stats, or plan the Supabase upgrade.']);
    var top = (d.tables || [])[0]; if (top && Number(top.bytes) > 0.4 * Number(d.bytes) && Number(d.bytes) > 20 * MB) add('info', top.name + ' is ' + pct(top.bytes, d.bytes) + '% of the database', 'One table holds most of the space.', ['Open Database and click the table for what it holds and how to trim it.']);
    var rp = pct(o.requests_month, o.limit_requests); if (rp >= 60) add(rp >= 85 ? 'bad' : 'warn', 'Oracle requests at ' + rp + '% for this month', fmtN(o.requests_month) + ' of ' + fmtN(o.limit_requests) + '.', ['Keep fewer charts per account (the 400-chart limit script) or upgrade Oracle (pay as you go, cents per thousand).']);
    var sp = pct(o.bytes, o.limit_bytes); if (sp >= 60) add(sp >= 85 ? 'bad' : 'warn', 'Oracle storage at ' + sp + '%', fmtB(o.bytes) + ' of ' + fmtB(o.limit_bytes) + '.', ['Delete old charts or move to pay-as-you-go storage.']);
    if (Number(o.waiting) > 50) add('bad', Number(o.waiting) + ' charts are waiting to move to Oracle', 'They stay in the database until the 5-minute job moves them, so the job may be failing.', JOB_FIX['journal-charts'][1]);
    var ep = pct(em.today, em.limit_day); if (ep >= 60) add(ep >= 85 ? 'bad' : 'warn', 'Email at ' + ep + '% of today\'s limit', em.today + ' of ' + em.limit_day + ' today.', ['Wait until tomorrow before sending a big broadcast, or upgrade Resend ($20 a month).']);
    var emp = pct(em.month, em.limit_month); if (emp >= 60) add(emp >= 85 ? 'bad' : 'warn', 'Email at ' + emp + '% of this month', em.month + ' of ' + em.limit_month + '.', ['Upgrade Resend or reduce automatic emails (Admin > Email).']);
    if (Number(em.failed_month) > 0) add('warn', em.failed_month + ' email(s) failed this month', 'A failed email usually means a wrong address or a blocked sender.', ['Open Admin > Email, filter failed, and read the error. Fix the address or remove the person.']);
    if (Number(ms.telegram_failed_24h) > 0) add('warn', ms.telegram_failed_24h + ' Telegram message(s) failed in 24 hours', 'Most often the customer blocked or removed the bot.', ['Nothing to fix on your side. If many fail, check the Telegram bot token in Edge Functions > Secrets.']);
    if (Number(ms.telegram_pending) > 10) add('bad', ms.telegram_pending + ' Telegram messages are stuck waiting', 'They should be sent within seconds.', ['Check the Telegram scheduled job is on (Jobs section) and the bot token secret is saved.']);
    if (Number(ms.push_failed_24h) > 0) add('info', ms.push_failed_24h + ' phone alert(s) failed in 24 hours', 'Usually an expired subscription (the person removed the app).', ['No action needed; expired subscriptions are skipped next time.']);
    if (Number(ms.push_pending) > 10) add('bad', ms.push_pending + ' phone alerts are stuck waiting', 'They should leave within seconds.', ['Open Edge Functions > push-send > Logs and read the last error.']);
    var fp = pct(fn.month_calls, fn.limit); if (fp >= 60) add(fp >= 85 ? 'bad' : 'warn', 'Function calls at ' + fp + '%', fmtN(fn.month_calls) + ' of ' + fmtN(fn.limit) + ' counted (journal-charts only).', ['Check Supabase\'s own usage page for the full total; upgrade if near the limit.']);
    var up = pct(us.registered, us.limit); if (up >= 60) add('warn', 'Users at ' + up + ' % of the free limit', fmtN(us.registered) + ' registered.', ['Supabase Pro raises the monthly active users to 100,000.']);
    (u.jobs || []).forEach(function (j) {
      var info = JOB_FIX[j.name] || ['A scheduled job.', ['Open the job in the SQL editor and run its command by hand to see the error. cron.job_run_details shows the message.']];
      if (!j.active) add('warn', 'Job "' + j.name + '" is switched off', info[0], ['Switch it back on: select cron.alter_job((select jobid from cron.job where jobname = \'' + j.name + '\'), active := true);']);
      else if (j.failed_24h > 0 || j.last_status === 'failed') add('bad', 'Job "' + j.name + '" failed ' + j.failed_24h + ' time(s) in 24 hours', info[0] + (j.last_message ? ' Last message: ' + j.last_message : ''), info[1]);
    });
    if (!(d.history || []).length || d.history.length < 2) add('info', 'The daily trend has little history yet', 'The usage snapshot job takes one reading a day, so the forecast needs a few days.', ['Make sure the usage-snapshot job is on (Jobs section). The forecast then appears by itself.']);
    var rank = { bad: 0, warn: 1, info: 2 }; P.sort(function (a, b) { return rank[a.level] - rank[b.level]; }); return P;
  }

  // ---------- the detail sheet ----------
  function sheet(m) {
    var el = document.createElement('div'); el.className = 'ua-sheet';
    var facts = (m.facts || []).map(function (f) { return '<div><small>' + esc(f[0]) + '</small><b>' + esc(f[1]) + '</b></div>'; }).join('');
    el.innerHTML = '<div>' + (m.level ? '<span class="tag ' + m.level + '">' + ({ bad: 'Needs attention', warn: 'Keep an eye on it', info: 'Good to know', ok: 'All good' }[m.level]) + '</span>' : '') + '<h3>' + esc(m.title) + '</h3>' + (m.sub ? '<p style="opacity:.75;margin:2px 0 0">' + esc(m.sub) + '</p>' : '') +
      (facts ? '<div class="row2">' + facts + '</div>' : '') + (m.what ? '<p>' + esc(m.what) + '</p>' : '') +
      (m.fix && m.fix.length ? '<p><b>How to fix it</b></p><ol>' + m.fix.map(function (s) { return '<li>' + esc(s) + '</li>'; }).join('') + '</ol>' : '') +
      (m.sql ? '<p><b>Statement you can run in the SQL editor</b></p><pre>' + esc(m.sql) + '</pre><button class="btn sm" type="button" id="uaCopy">Copy statement</button>' : '') +
      (m.link ? '<a class="btn sm mint" href="' + esc(m.link) + '" target="_blank" rel="noopener">' + esc(m.linkText || 'Open the provider\'s page') + '</a>' : '') + '<button class="btn sm" type="button" id="uaX">Close</button></div>';
    document.body.appendChild(el); var close = function () { el.remove(); };
    el.onclick = function (e) { if (e.target === el) close(); }; el.querySelector('#uaX').onclick = close;
    var cp = el.querySelector('#uaCopy'); if (cp) cp.onclick = function () { navigator.clipboard.writeText(m.sql).then(function () { cp.textContent = 'Copied'; }); };
  }
  function meterCard(o) {
    var p = pct(o.used, o.limit), lv = lvl(p), i = METERS.push(o) - 1;
    o.level = lv; o.facts = o.facts || [['Used', o.fmt ? o.fmt(o.used) : fmtN(o.used)], ['Limit', o.fmt ? o.fmt(o.limit) : fmtN(o.limit)], ['Left', o.fmt ? o.fmt(Math.max(0, o.limit - o.used)) : fmtN(Math.max(0, o.limit - o.used))]];
    return '<button class="ua-c" type="button" data-m="' + i + '"><span class="ua-q" title="Click for details">?</span><small>' + esc(o.title) + '</small><b class="n">' + esc(o.fmt ? o.fmt(o.used) : fmtN(o.used)) + ' <span class="of">of ' + esc(o.fmt ? o.fmt(o.limit) : fmtN(o.limit)) + '</span></b><div class="ua-bar"><i style="width:' + Math.max(p ? 2 : 0, p) + '%;background:' + col(lv) + '"></i></div><div class="ua-rem"><span>' + p + '% used</span><span>' + esc(o.fmt ? o.fmt(Math.max(0, o.limit - o.used)) : fmtN(Math.max(0, o.limit - o.used))) + ' left</span></div></button>';
  }
  function ringCard(o) {
    var p = pct(o.used, o.limit), lv = lvl(p), i = METERS.push(o) - 1; o.level = lv;
    o.facts = [['Used', o.fmt ? o.fmt(o.used) : fmtN(o.used)], ['Limit', o.fmt ? o.fmt(o.limit) : fmtN(o.limit)], ['Left', o.fmt ? o.fmt(Math.max(0, o.limit - o.used)) : fmtN(Math.max(0, o.limit - o.used))]];
    return '<button class="ua-c" type="button" data-m="' + i + '" style="display:flex;gap:14px;align-items:center"><span class="ua-q">?</span>' + ring(p, o.title, '', lv) + '<span><small>' + esc(o.title) + '</small><b class="n">' + esc(o.fmt ? o.fmt(o.used) : fmtN(o.used)) + '</b><span class="of">of ' + esc(o.fmt ? o.fmt(o.limit) : fmtN(o.limit)) + '</span><div class="ua-rem" style="display:block">' + esc(o.fmt ? o.fmt(Math.max(0, o.limit - o.used)) : fmtN(Math.max(0, o.limit - o.used))) + ' left</div></span></button>';
  }
  function statCard(title, value, note, level, sheetData) { var i = METERS.push(sheetData) - 1; return '<button class="ua-c" type="button" data-m="' + i + '"><span class="ua-q">?</span><small>' + esc(title) + '</small><b class="n" style="color:' + (level ? col(level) : 'inherit') + '">' + esc(value) + '</b><span class="of">' + esc(note) + '</span></button>'; }

  // ---------- the meters, shared by Overview and Services ----------
  function services(u) {
    var d = u.database, o = u.oracle, em = u.email, fn = u.functions, us = u.users;
    return {
      db: { title: 'Database size', used: Number(d.bytes), limit: Number(d.limit), fmt: fmtB, sub: 'Supabase free plan: 500 MB', what: 'Everything you store: sign-ups, orders, visitor events, blog posts, journal trades. ' + fcText(forecastDays(d.history, d.limit)) + '.', fix: ['Trim old logs (Database section lists them with ready statements).', 'Or upgrade to Supabase Pro ($25 a month, 8 GB).'], link: 'https://supabase.com/dashboard/project/ekljeyquxvlfbeadgszx/settings/billing/usage' },
      ostore: { title: 'Oracle charts: stored', used: Number(o.bytes), limit: Number(o.limit_bytes), fmt: fmtB, sub: 'Oracle always-free: 10 GB', what: fmtN(o.files) + ' chart files in the bucket; ' + fmtN(o.waiting) + ' waiting to move; ' + fmtN(o.to_delete) + ' waiting to be deleted. Measured from the size of each chart moved.', fix: ['Delete old charts, or upgrade the Oracle account (about $0.0255 per GB a month).'], link: 'https://cloud.oracle.com/object-storage/buckets?region=ap-singapore-1' },
      oreq: { title: 'Oracle requests this month', used: Number(o.requests_month), limit: Number(o.limit_requests), sub: 'About 50,000 a month free (check Oracle\'s page)', what: fmtN(o.puts) + ' saves, ' + fmtN(o.gets) + ' reads, ' + fmtN(o.dels) + ' deletes, counted by the chart function.', fix: ['Keep fewer charts per account or upgrade (requests cost fractions of a cent).'], link: 'https://cloud.oracle.com/object-storage/buckets?region=ap-singapore-1' },
      fn: { title: 'Function calls this month', used: Number(fn.month_calls), limit: Number(fn.limit), sub: 'Supabase free: 500,000 a month', what: 'Only journal-charts counts itself, so the true total is a little higher. Chat, push and email functions are not included.', fix: ['Check the full figure on Supabase\'s usage page.'], link: 'https://supabase.com/dashboard/project/ekljeyquxvlfbeadgszx/settings/billing/usage' },
      users: { title: 'Registered users', used: Number(us.registered), limit: Number(us.limit), sub: 'Supabase free: 50,000 monthly active users', what: fmtN(us.active_30d) + ' signed in during the last 30 days; ' + fmtN(us.new_7d) + ' new this week. Only people who sign in during a month count against the limit.', link: 'https://supabase.com/dashboard/project/ekljeyquxvlfbeadgszx/auth/users' },
      emd: { title: 'Emails today', used: Number(em.today), limit: Number(em.limit_day), sub: 'Resend free: 100 a day', what: 'Welcome, order, journal and support emails, counted from your email log. ' + fmtN(em.failed_month) + ' failed this month.', fix: ['Upgrade Resend ($20 a month for 50,000) or send big broadcasts on another day.'], link: 'https://resend.com/overview' },
      emm: { title: 'Emails this month', used: Number(em.month), limit: Number(em.limit_month), sub: 'Resend free: 3,000 a month', what: 'The same email log for the whole month.', link: 'https://resend.com/overview' }
    };
  }

  // ---------- sections ----------
  function secOverview(u, jo) {
    var P = problems(u), S = services(u), worst = 0, bad = P.filter(function (p) { return p.level === 'bad'; }).length, warn = P.filter(function (p) { return p.level === 'warn'; }).length;
    ['db', 'ostore', 'oreq', 'fn', 'users', 'emd', 'emm'].forEach(function (k) { worst = Math.max(worst, pct(S[k].used, S[k].limit)); });
    var lvAll = bad ? 'bad' : warn || worst >= 60 ? 'warn' : 'ok', msg = lvAll === 'ok' ? 'Everything is comfortable.' : lvAll === 'warn' ? 'A few things deserve a look.' : 'Something needs attention now.';
    var hero = '<div class="ua-hero">' + ring(worst, 'Highest meter', '', lvl(worst)) + '<div class="t"><h3>' + msg + '</h3><div>Highest limit used: <b>' + worst + '%</b> · <b>' + bad + '</b> need attention · <b>' + warn + '</b> to watch · <b>$0</b> paid to providers (all on free plans)</div><div class="ua-note">Updated ' + ago(u.as_of) + '. Click any card for details and fixes.</div></div></div>';
    var probs = P.length ? P.map(function (p, i) { var k = METERS.push({ title: p.title, level: p.level, what: p.text, fix: p.fix, link: p.extra.link }) - 1; return '<div class="ua-prob ' + p.level + '" data-m="' + k + '"><div style="font-size:1.3rem">' + (p.level === 'bad' ? '⛔' : p.level === 'warn' ? '⚠️' : 'ℹ️') + '</div><div><b>' + esc(p.title) + '</b><span>' + esc(p.text) + '</span><div style="margin-top:4px;font-size:.84rem"><b style="display:inline">Fix:</b> ' + esc(p.fix[0]) + '</div></div></div>'; }).join('') : '<div class="ua-prob" style="cursor:default;border-left-color:#1f9d6b"><div style="font-size:1.3rem">✅</div><div><b>No problems found</b><span>Every measured number is well inside its free limit and every scheduled job ran fine.</span></div></div>';
    var cards = ['db', 'ostore', 'oreq', 'fn', 'users', 'emd'].map(function (k) { return meterCard(S[k]); }).join('');
    return hero + '<div class="ua-h">Problems and fixes <span>sorted by how urgent</span></div>' + probs + '<div class="ua-h">Your free limits <span>used, limit and what is left</span></div><div class="ua-grid">' + cards + '</div>';
  }
  function secDatabase(u) {
    var d = u.database, tabs = d.tables || [], tot = Number(d.bytes), fc = forecastDays(d.history, d.limit), shown = tabs.slice(0, 7), other = Math.max(0, tot - tabs.reduce(function (s, t) { return s + Number(t.bytes); }, 0)) + tabs.slice(7).reduce(function (s, t) { return s + Number(t.bytes); }, 0);
    var palette = [C.brand, C.cyan, C.blue, C.pink, C.warn, C.ok, '#8a6df0'];
    var slices = shown.map(function (t, i) { return { n: t.name, v: Number(t.bytes), t: fmtB(t.bytes), c: palette[i % palette.length], table: t.name }; }); if (other > 0) slices.push({ n: 'everything else', v: other, t: fmtB(other), c: C.grey });
    var p = pct(tot, d.limit), perUser = Number(u.users.registered) ? Math.round(tot / u.users.registered) : 0;
    var DB = { title: 'Database size', used: tot, limit: Number(d.limit), fmt: fmtB, sub: 'Supabase free plan: 500 MB', what: 'Everything you store. ' + fcText(fc) + '.', fix: ['Trim old logs (statements are in the table list below).', 'Or upgrade Supabase to Pro ($25 a month, 8 GB).'], link: 'https://supabase.com/dashboard/project/ekljeyquxvlfbeadgszx/settings/billing/usage' };
    var k = METERS.push(DB) - 1;
    var rows = tabs.map(function (t, i) { var q = pct(t.bytes, tot), info = TABLE_INFO[t.name], j = METERS.push({ title: t.name, sub: fmtN(t.rows) + ' rows (about) · ' + fmtB(t.bytes), level: q >= 40 ? 'warn' : 'info', facts: [['Size', fmtB(t.bytes)], ['Share of database', q + '%'], ['Rows (about)', fmtN(t.rows)]], what: info ? info[0] : 'A table in your database.', fix: info ? [info[1].indexOf('delete') === 0 || info[1].indexOf('Keep') === 0 ? 'Trim it with the statement below, after checking nothing needs the old rows.' : info[1]] : [], sql: info && /delete from/.test(info[1]) ? info[1].replace(/^[^:]*: /, '') : null }) - 1; return '<tr class="ua-click" data-m="' + j + '"><td class="mono">' + esc(t.name) + '</td><td>' + fmtN(t.rows) + '</td><td>' + fmtB(t.bytes) + '</td><td style="width:32%"><div class="ua-bar"><i style="width:' + Math.max(2, q * 2.5) + '%;background:' + (q >= 40 ? C.warn : C.brand) + '"></i></div></td><td>' + q + '%</td></tr>'; }).join('');
    return '<div class="ua-2"><div class="ua-c ua-click" data-m="' + k + '"><b>Where the space goes</b><div style="display:flex;gap:16px;align-items:center;flex-wrap:wrap;margin-top:8px">' + donut(slices, 170, fmtB(tot), p + '% of ' + fmtB(d.limit)) + '<div style="flex:1;min-width:150px">' + legend(slices) + '</div></div><p class="ua-note">Click a table below for what it holds and how to trim it.</p></div>' +
      '<div class="ua-c"><b>Size over time and forecast</b><div style="margin-top:6px">' + lineChart(d.history || [], d.limit, fc) + '</div></div></div>' +
      '<div class="ua-grid">' + meterCard(Object.assign({}, DB)) + statCard('Average per registered user', fmtB(perUser), perUser ? 'the free database fits about ' + fmtN(Math.floor((d.limit - tot) / perUser)) + ' more people at this average' : 'no users yet', null, { title: 'Space per user', what: 'Total database size divided by registered users. It overstates the cost of a new user because most of the size is logs and posts, but it is a safe planning number.', facts: [['Database', fmtB(tot)], ['Users', fmtN(u.users.registered)], ['Per user', fmtB(perUser)]] }) + statCard('Free space left', fmtB(Math.max(0, d.limit - tot)), fcText(fc), lvl(p), { title: 'Free space left', what: 'What remains before the free 500 MB is full. ' + fcText(fc) + '.', facts: [['Left', fmtB(Math.max(0, d.limit - tot))], ['Used', p + '%']] }) + '</div>' +
      '<div class="ua-h">Biggest tables <span>click a row for details and a safe trim statement</span></div><div class="ua-c" style="padding:6px 10px"><div class="tblw"><table class="tbl"><tr><th>Table</th><th>Rows</th><th>Size</th><th></th><th>Share</th></tr>' + rows + '</table></div></div>';
  }
  function secServices(u) {
    var S = services(u), o = u.oracle, tot = Number(o.puts) + Number(o.gets) + Number(o.dels), sl = [{ n: 'saves', v: Number(o.puts), c: C.brand }, { n: 'reads', v: Number(o.gets), c: C.cyan }, { n: 'deletes', v: Number(o.dels), c: C.pink }];
    var rings = ['db', 'ostore', 'oreq', 'fn', 'users', 'emd', 'emm'].map(function (k) { return ringCard(S[k]); }).join('');
    var kk = METERS.push({ title: 'Oracle requests by kind', what: 'Saves happen when a chart moves to Oracle; reads when a customer opens a replay in a new browser; deletes when a trade or journal is removed.', facts: [['Saves', fmtN(o.puts)], ['Reads', fmtN(o.gets)], ['Deletes', fmtN(o.dels)]] }) - 1;
    return '<div class="ua-grid" style="grid-template-columns:repeat(auto-fit,minmax(280px,1fr))">' + rings + '</div><div class="ua-2"><div class="ua-c ua-click" data-m="' + kk + '"><b>Oracle requests this month</b><div style="display:flex;gap:16px;align-items:center;flex-wrap:wrap;margin-top:8px">' + donut(sl, 130, fmtN(tot), 'requests') + '<div style="flex:1;min-width:140px">' + legend(sl) + '<p class="ua-note">' + fmtN(o.files) + ' files stored · ' + fmtN(o.waiting) + ' waiting · ' + fmtN(o.to_delete) + ' to delete</p></div></div></div>' +
      '<div class="ua-c"><b>Calls today</b><p class="ua-note">The chart function ran <b>' + fmtN(u.functions.today_calls) + '</b> times today and <b>' + fmtN(u.functions.month_calls) + '</b> this month.</p><p class="ua-note">Sign-ins: ' + fmtN(u.users.active_30d) + ' of ' + fmtN(u.users.registered) + ' registered people signed in during the last 30 days.</p></div></div>';
  }
  function secMessages(u) {
    var ms = u.messages, em = u.email, ch = u.chat;
    var mk = function (t, rows, what, fix) { var k = METERS.push({ title: t, what: what, fix: fix, facts: rows.map(function (r) { return [r.n, fmtN(r.v)]; }) }) - 1; return '<div class="ua-c ua-click" data-m="' + k + '"><b>' + esc(t) + '</b>' + hbars(rows) + '</div>'; };
    return '<div class="ua-2">' + mk('Telegram messages (last 24 hours)', [{ n: 'Sent', v: Number(ms.telegram_sent_24h), c: C.ok }, { n: 'Failed', v: Number(ms.telegram_failed_24h), c: C.bad }, { n: 'Waiting', v: Number(ms.telegram_pending), c: C.warn }], 'Alerts and notices to customers. Failed ones usually mean the customer blocked the bot. Waiting ones should clear in seconds.', ['If many fail or wait, check the Telegram bot token in Edge Functions > Secrets.']) +
      mk('Phone alerts (last 24 hours)', [{ n: 'Sent', v: Number(ms.push_sent_24h), c: C.ok }, { n: 'Failed', v: Number(ms.push_failed_24h), c: C.bad }, { n: 'Waiting', v: Number(ms.push_pending), c: C.warn }], 'Web push alerts to installed apps. Failed usually means the person removed the app.', ['Open Edge Functions > push-send > Logs if many are waiting.']) + '</div>' +
      '<div class="ua-2">' + mk('Email (Resend)', [{ n: 'Sent today (limit ' + em.limit_day + ')', v: Number(em.today), c: C.brand }, { n: 'Sent this month (limit ' + fmtN(em.limit_month) + ')', v: Number(em.month), c: C.blue }, { n: 'Failed this month', v: Number(em.failed_month), c: C.bad }], 'Counted from your email log.', ['Open Admin > Email, filter by failed, and read the error.']) +
      mk('AI chat helper', [{ n: 'Messages today', v: Number(ch.today), c: C.cyan }, { n: 'Visitors today', v: Number(ch.visitors_today), c: C.pink }, { n: 'Messages in 7 days', v: Number(ch.week), c: C.blue }], 'Messages to the site chat helper. The per-visitor daily limit is set inside the chat function.') + '</div>' +
      '<div class="ua-c"><b>What is normal</b><p class="ua-note">A few failed Telegram or phone messages a day is normal: people block bots and remove apps. Worry only when messages are <b>waiting</b> for more than a few minutes, or when many fail at once.</p></div>';
  }
  function secJournal(u, jo) {
    var j = u.journal, o = u.oracle, mk = function (t, what, facts) { return METERS.push({ title: t, what: what, facts: facts }) - 1 };
    var funnel = [{ n: 'People with a journal', v: Number(j.users), c: C.brand }, { n: 'MT5 accounts', v: Number(j.accounts), c: C.blue }, { n: 'Active in the last 24 h', v: Number(j.active_24h), c: C.ok }].map(function (r) { return r; });
    var plan = jo ? [{ n: 'Free year', v: Math.max(0, Number(jo.users) - Number(jo.basic) - Number(jo.paying)), c: C.ok, t: fmtN(Math.max(0, Number(jo.users) - Number(jo.basic) - Number(jo.paying))) }, { n: 'Paying', v: Number(jo.paying), c: C.brand }, { n: 'Basic', v: Number(jo.basic), c: C.warn }].filter(function (x) { return x.v > 0; }) : [];
    var cs = [{ n: 'In Oracle', v: Number(j.charts_oracle), c: C.cyan }, { n: 'Waiting in database', v: Number(j.charts_in_db), c: C.warn }].filter(function (x) { return x.v > 0; });
    var k1 = mk('Journal growth', 'People, MT5 accounts and how many are sending data right now.', [['People', fmtN(j.users)], ['Accounts', fmtN(j.accounts)], ['Active 24 h', fmtN(j.active_24h)]]);
    var k2 = mk('Where the replay charts live', 'Charts wait in the database until the 5-minute job moves them to Oracle. A growing "waiting" number means the job is failing.', [['In Oracle', fmtN(j.charts_oracle)], ['Waiting', fmtN(j.charts_in_db)], ['Waiting size', fmtB(j.charts_db_bytes)]]);
    var k3 = mk('Journal plans', 'How the people with a journal are split: free year, paying Journal Pro, or Basic.', jo ? [['Free year', fmtN(plan.length ? plan[0].v : 0)], ['Paying', fmtN(jo.paying)], ['Basic', fmtN(jo.basic)]] : []);
    return '<div class="ua-2"><div class="ua-c ua-click" data-m="' + k1 + '"><b>People and accounts</b>' + hbars(funnel) + '</div>' +
      '<div class="ua-c ua-click" data-m="' + k2 + '"><b>Replay charts</b>' + (cs.length ? '<div style="display:flex;gap:14px;align-items:center;flex-wrap:wrap;margin-top:6px">' + donut(cs, 120, fmtN(Number(j.charts_oracle) + Number(j.charts_in_db)), 'charts') + legend(cs) + '</div>' : '<p class="ua-note">No charts stored yet.</p>') + '</div></div>' +
      '<div class="ua-2">' + (plan.length ? '<div class="ua-c ua-click" data-m="' + k3 + '"><b>Journal plans</b><div style="display:flex;gap:14px;align-items:center;flex-wrap:wrap;margin-top:6px">' + donut(plan, 120, fmtN(jo.users), 'people') + legend(plan) + '</div>' + (jo ? '<p class="ua-note">Journal revenue: <b>$' + fmtN(Math.round(jo.revenue_month)) + '</b> this month · <b>$' + fmtN(Math.round(jo.revenue_total)) + '</b> in total</p>' : '') + '</div>' : '') +
      '<div class="ua-grid" style="grid-template-columns:repeat(auto-fit,minmax(150px,1fr));margin:0">' + statCard('Trades recorded', fmtN(j.trades), 'the main database growth', null, { title: 'Trades recorded', what: 'Every closed trade the Journal program sent. Each costs a few hundred bytes, so 100,000 trades is only about 50 MB.', facts: [['Trades', fmtN(j.trades)]] }) + statCard('Behaviour flags', fmtN(j.flags), 'rule hits on those trades', null, { title: 'Behaviour flags', what: 'Revenge trades, missing stops and other rule hits stored with each trade.', facts: [['Flags', fmtN(j.flags)]] }) + statCard('Alerts in 24 h', fmtN(j.alerts_24h), 'sent to MT5 and phones', null, { title: 'Alerts in 24 hours', what: 'Live warnings sent for risky trades.', facts: [['Alerts', fmtN(j.alerts_24h)]] }) + '</div></div>';
  }
  function secJobs(u) {
    var jobs = u.jobs || [];
    if (!jobs.length) return '<div class="ua-c">No scheduled jobs found (or the report cannot read them).</div>';
    var rows = jobs.map(function (x) {
      var bad = x.active && (x.failed_24h > 0 || x.last_status === 'failed'), info = JOB_FIX[x.name] || ['A scheduled job.', ['Run its command by hand in the SQL editor to see the error.']];
      var k = METERS.push({ title: x.name, level: !x.active ? 'warn' : bad ? 'bad' : 'ok', sub: 'Schedule (UTC): ' + x.schedule, what: info[0] + (x.last_message ? ' Last message: ' + x.last_message : ''), facts: [['Last run', ago(x.last_run)], ['Result', x.last_status || 'no run yet'], ['Runs in 24 h', String(x.runs_24h)], ['Failed in 24 h', String(x.failed_24h)]], fix: bad || !x.active ? (x.active ? info[1] : ['Switch it back on in the SQL editor: select cron.alter_job((select jobid from cron.job where jobname = \'' + x.name + '\'), active := true);']) : null }) - 1;
      return '<tr class="ua-click" data-m="' + k + '"><td class="mono">' + esc(x.name) + '</td><td class="mono">' + esc(x.schedule) + '</td><td>' + (x.active ? 'on' : '<b>off</b>') + '</td><td>' + ago(x.last_run) + '</td><td><span class="ua-pill ' + (!x.active ? 'warn' : x.last_status == null ? 'info' : bad ? 'bad' : 'ok') + '">' + esc(x.last_status || 'no run yet') + '</span></td><td>' + x.runs_24h + ' runs · ' + (x.failed_24h ? '<b style="color:#c02f2f">' + x.failed_24h + ' failed</b>' : '0 failed') + '</td></tr>';
    }).join('');
    var ok = jobs.filter(function (x) { return x.active && !(x.failed_24h > 0 || x.last_status === 'failed'); }).length, sl = [{ n: 'Running fine', v: ok, c: C.ok }, { n: 'Failing', v: jobs.filter(function (x) { return x.active && (x.failed_24h > 0 || x.last_status === 'failed'); }).length, c: C.bad }, { n: 'Switched off', v: jobs.filter(function (x) { return !x.active; }).length, c: C.warn }].filter(function (x) { return x.v > 0; });
    return '<div class="ua-2"><div class="ua-c"><b>Job health</b><div style="display:flex;gap:14px;align-items:center;flex-wrap:wrap;margin-top:6px">' + donut(sl, 120, ok + '/' + jobs.length, 'healthy') + legend(sl) + '</div></div><div class="ua-c"><b>How to read this</b><p class="ua-note">Every automatic task of your site (alerts, reports, publishing, the chart mover) is one row. Click a row for what it does and, if it failed, the steps to fix it. Times are UTC.</p></div></div>' +
      '<div class="ua-c" style="padding:6px 10px"><div class="tblw"><table class="tbl"><tr><th>Job</th><th>Schedule (UTC)</th><th>State</th><th>Last run</th><th>Result</th><th>Last 24 hours</th></tr>' + rows + '</table></div></div>';
  }
  function secPrices(u) {
    var S = services(u), rows = PRICES.map(function (p, i) { var k = METERS.push({ title: p[0], sub: 'Plan now: ' + p[1], what: p[5], facts: [['Free limit', p[2]], ['If you upgrade', p[3]]], link: p[4], linkText: 'Open ' + p[0].split(' (')[0] }) - 1; return '<tr class="ua-click" data-m="' + k + '"><td><b>' + esc(p[0]) + '</b></td><td><span class="ua-pill ok">' + esc(p[1]) + '</span></td><td>' + esc(p[2]) + '</td><td>' + esc(p[3]) + '</td></tr>'; }).join('');
    var d = u.database, fc = forecastDays(d.history, d.limit);
    return '<div class="ua-hero"><div class="t"><h3>You pay $0 to providers today</h3><div>Every service is on its free plan. The first one you are likely to outgrow is the <b>Supabase database</b> (' + pct(d.bytes, d.limit) + '% used, ' + fcText(fc) + ').</div><div class="ua-note">Prices are the providers\' public prices as last checked and can change: click a row to open their page.</div></div></div>' +
      '<div class="ua-c" style="padding:6px 10px"><div class="tblw"><table class="tbl"><tr><th>Service</th><th>Your plan</th><th>Free limit</th><th>What upgrading gives and costs</th></tr>' + rows + '</table></div></div>' +
      '<div class="ua-h">What to expect as you grow</div><div class="ua-2"><div class="ua-c"><b>Rule of thumb</b><p class="ua-note">The free Supabase database is the limit you will meet first. When it passes about 70%, move to Supabase Pro ($25 a month): it also removes the free-project pause and adds daily backups, which matter once real customer money data is stored.</p></div><div class="ua-c"><b>Costs that stay near zero</b><p class="ua-note">Oracle charts (about 17 KB per chart): 10 GB holds roughly 600,000 charts. GitHub Pages and Cloudflare are free for a site like yours. Telegram has no cost.</p></div></div>';
  }

  var SECTIONS = [['overview', 'Overview', secOverview], ['database', 'Database', secDatabase], ['services', 'Services', secServices], ['messages', 'Messages', secMessages], ['journal', 'Journal', secJournal], ['jobs', 'Jobs', secJobs], ['prices', 'Plans & prices', secPrices]];

  window.vUsage = function () {
    var v = $('#view');
    if (!cache) {
      v.innerHTML = '<div class="card" id="ua">Loading usage...</div>';
      if (!loading) { loading = true; load().then(function () { loading = false; window.vUsage(); }).catch(function (e) { loading = false; v.innerHTML = '<div class="card">Usage is not installed yet (' + esc(e.message) + '). Run 20261206000600_admin_usage.sql first.</div>'; }); }
      return;
    }
    METERS = []; var u = cache.u, S = SECTIONS.filter(function (s) { return s[0] === sec; })[0] || SECTIONS[0], nBad = problems(u).filter(function (p) { return p.level === 'bad'; }).length;
    var body = S[2](u, cache.jo);
    v.innerHTML = '<div id="ua"><div class="ua-top"><h2>Usage &amp; limits</h2><span class="ua-pill ' + (nBad ? 'bad' : 'ok') + '">' + (nBad ? nBad + ' need attention' : 'No urgent problems') + '</span><span style="flex:1"></span><span class="ua-note" style="margin:0">updated ' + ago(u.as_of) + '</span><button class="btn sm" id="uaR" type="button">Refresh</button></div>' +
      '<div class="ua-chips">' + SECTIONS.map(function (s) { return '<button type="button" data-sec="' + s[0] + '" class="' + (s[0] === sec ? 'on' : '') + '">' + s[1] + (s[0] === 'overview' && nBad ? '<b>' + nBad + '</b>' : '') + '</button>'; }).join('') + '</div>' + body + '</div>';
    $('#uaR').onclick = function () { cache = null; window.vUsage(); };
    v.querySelectorAll('[data-sec]').forEach(function (b) { b.onclick = function () { sec = window._usec = b.dataset.sec; window.vUsage(); }; });
    v.querySelectorAll('[data-m]').forEach(function (b) { b.onclick = function () { sheet(METERS[+b.dataset.m]); }; });
  };
})();
