/* My account hub: ONE header with a product switcher (My EA / Journal / Partner) and a Journal panel that replaces the old journal card.
   - The switcher is always there, for everyone, so nobody has to guess where things are.
   - The first screen is chosen by what the person has: licence -> My EA; journal only -> Journal; both -> the one used last.
   - The Journal panel shows a live, animated picture of their own trading (habit score ring + equity curve) or, if they have not
     connected yet, a sample of what they will get.
   Loaded after my-account.js:  <script src="journal-entry.js" defer></script>  (uses the site's own sign-in) */
(function () {
  var A = document.getElementById('acct'), BAR = document.querySelector('.ma-bar'); if (!A || !BAR || !window.gte) return;
  var DEMO = gte.DEMO, KEY = 'gte_hub', S = { accounts: null, plan: null, licence: null, view: null, partner: null };
  var reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var ago = function (t) { if (!t) return 'not yet'; var m = Math.round((Date.now() - new Date(t)) / 60000); return m < 2 ? 'just now' : m < 60 ? m + ' min ago' : m < 1440 ? Math.round(m / 60) + ' h ago' : Math.round(m / 1440) + ' days ago'; };
  var live = function (a) { return a.last_seen && Date.now() - new Date(a.last_seen) < 15 * 60000; };

  var css = document.createElement('style');
  css.textContent =
    '.hub-sw{order:3;flex:1 1 100%;display:flex;gap:4px;padding:4px;border-radius:16px;background:color-mix(in srgb,var(--fg,#16192b) 7%,transparent);margin-top:2px}' +
    '.hub-sw a,.hub-sw button{flex:1;min-width:0;display:flex;align-items:center;justify-content:center;gap:8px;padding:10px 8px;border:0;border-radius:12px;background:transparent;color:var(--fg-2,inherit);font:600 .9rem/1.1 var(--sans,inherit);text-decoration:none;cursor:pointer;position:relative;transition:background .25s,color .25s,transform .2s,box-shadow .25s}' +
    '.hub-sw svg{flex:none;width:18px;height:18px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}' +
    '.hub-sw a:hover,.hub-sw button:hover{background:color-mix(in srgb,var(--fg,#16192b) 8%,transparent)}' +
    '.hub-sw .on{color:#fff;background:linear-gradient(135deg,#4f7df0,#7c5cf5);box-shadow:0 8px 18px -10px rgba(91,70,230,.8)}.hub-sw .on.jr{background:linear-gradient(135deg,#22b8d4,#7c5cf5)}' +
    '.hub-sw i{font-style:normal;font-size:.66rem;font-weight:800;padding:2px 6px;border-radius:99px;background:#1f9d6b;color:#fff;line-height:1}.hub-sw i.dot{width:8px;height:8px;padding:0;background:#2fd39a;box-shadow:0 0 0 3px rgba(47,211,154,.25)}.hub-sw i.free{background:linear-gradient(135deg,#22d3ee,#7c5cf5)}' +
    '.acsw{display:none!important}.ma-bar[data-hub=journal] .ma-quick{display:none}' +
    '@media(max-width:520px){.hub-sw a,.hub-sw button{flex-direction:column;gap:4px;padding:8px 4px;font-size:.74rem}.hub-sw i:not(.dot){position:absolute;top:4px;right:6px}.hub-sw i.dot{position:absolute;top:8px;right:calc(50% - 26px)}}' +
    '#acct[data-hub=journal]>:not(#jxp){display:none!important}#acct[data-hub=ea]>#jxp{display:none}#acct>#jxp{grid-column:1/-1!important}' +
    '#jxp{margin-bottom:16px;animation:jxIn .5s both}@keyframes jxIn{from{opacity:0;transform:translateY(10px)}}' +
    '.jx-hero{position:relative;overflow:hidden;display:grid;grid-template-columns:auto minmax(0,1.25fr) minmax(0,1fr);gap:26px;align-items:center;padding:26px 28px;border-radius:26px;color:#e9eeff;background:radial-gradient(120% 140% at 0% 0%,#1d2a63 0%,#101636 55%,#0b1026 100%);border:1px solid rgba(124,92,245,.35);box-shadow:0 30px 70px -40px rgba(60,50,200,.7)}' +
    '.jx-hero::before,.jx-hero::after{content:"";position:absolute;border-radius:50%;filter:blur(60px);opacity:.5;pointer-events:none}.jx-hero::before{width:260px;height:260px;background:#22b8d4;left:-90px;bottom:-130px}.jx-hero::after{width:260px;height:260px;background:#7c5cf5;right:-80px;top:-120px;animation:jxFloat 9s ease-in-out infinite alternate}' +
    '@keyframes jxFloat{to{transform:translate(-40px,30px)}}.jx-hero>*{position:relative;z-index:1}' +
    '.jx-ring{position:relative;width:150px;height:150px}.jx-ring svg{width:100%;height:100%;transform:rotate(-90deg)}.jx-ring .bg{fill:none;stroke:rgba(255,255,255,.12);stroke-width:11}.jx-ring .fg{fill:none;stroke:url(#jxg);stroke-width:11;stroke-linecap:round;stroke-dasharray:0 999;transition:stroke-dasharray 1.4s cubic-bezier(.2,.8,.2,1)}' +
    '.jx-ring .c{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center}.jx-ring b{font-size:2.3rem;line-height:1;letter-spacing:-.02em}.jx-ring small{font-size:.72rem;opacity:.75;margin-top:4px;text-transform:uppercase;letter-spacing:.08em}' +
    '.jx-mid h2{margin:0 0 6px;font-size:1.4rem;display:flex;flex-wrap:wrap;gap:8px;align-items:center}.jx-pill{font-size:.7rem;font-weight:800;padding:3px 10px;border-radius:99px;background:rgba(47,211,154,.2);color:#6ff0c0}.jx-pill.warn{background:rgba(224,160,40,.22);color:#ffd27a}.jx-pill.bad{background:rgba(230,80,80,.22);color:#ff9a9a}.jx-pill.new{background:linear-gradient(135deg,#22d3ee,#7c5cf5);color:#fff}' +
    '.jx-mid p{margin:0 0 14px;opacity:.82;line-height:1.5;max-width:52ch}.jx-stats{display:flex;flex-wrap:wrap;gap:10px;margin-bottom:14px}.jx-stats div{min-width:96px;padding:10px 14px;border-radius:14px;background:rgba(255,255,255,.07);border:1px solid rgba(255,255,255,.08)}.jx-stats b{display:block;font-size:1.25rem}.jx-stats span{font-size:.74rem;opacity:.7}' +
    '.jx-acc{display:flex;flex-wrap:wrap;gap:6px;margin-bottom:14px}.jx-acc i{font-style:normal;font-size:.8rem;padding:4px 10px;border-radius:99px;background:rgba(255,255,255,.09)}.jx-acc i::before{content:"";display:inline-block;width:7px;height:7px;border-radius:50%;margin-right:6px;background:#8b93ad}.jx-acc i.on::before{background:#2fd39a;box-shadow:0 0 0 3px rgba(47,211,154,.25);animation:jxPulse 2s infinite}.jx-acc i.lic{background:rgba(124,92,245,.3)}' +
    '@keyframes jxPulse{70%{box-shadow:0 0 0 8px transparent}}.jx-cta{display:flex;flex-wrap:wrap;gap:10px}.jx-cta a{display:inline-flex;align-items:center;gap:8px;padding:11px 18px;border-radius:14px;font-weight:700;font-size:.92rem;text-decoration:none;transition:transform .2s,box-shadow .2s}' +
    '.jx-cta a:hover{transform:translateY(-2px)}.jx-cta .main{color:#06231a;background:linear-gradient(135deg,#34e0a1,#22b8d4);box-shadow:0 12px 26px -14px rgba(34,224,161,.9)}.jx-cta .ghost{color:#e9eeff;background:rgba(255,255,255,.1);border:1px solid rgba(255,255,255,.16)}' +
    '.jx-spark{position:relative;min-height:170px;display:flex;flex-direction:column;justify-content:flex-end}.jx-spark svg{width:100%;height:140px;overflow:visible}.jx-spark .ln{fill:none;stroke:url(#jxl);stroke-width:3.2;stroke-linecap:round;stroke-linejoin:round;stroke-dasharray:1;stroke-dashoffset:1;animation:jxDraw 2.2s .25s cubic-bezier(.3,.7,.2,1) forwards}' +
    '@keyframes jxDraw{to{stroke-dashoffset:0}}.jx-spark .ar{fill:url(#jxa);opacity:0;animation:jxFade 1s 1.6s forwards}@keyframes jxFade{to{opacity:1}}.jx-spark .dt{opacity:0;animation:jxFade .4s 2.3s forwards}.jx-spark .dt circle.ring{animation:jxPing 2s 2.5s infinite}@keyframes jxPing{0%{r:5;opacity:.9}100%{r:16;opacity:0}}' +
    '.jx-spark .gd{stroke:rgba(255,255,255,.08)}.jx-spark figcaption{font-size:.76rem;opacity:.7;display:flex;justify-content:space-between;margin-top:6px}' +
    '.jx-chip{position:absolute;right:0;top:0;display:flex;gap:8px;align-items:center;padding:8px 12px;border-radius:14px;font-size:.78rem;background:rgba(255,92,92,.16);border:1px solid rgba(255,92,92,.4);animation:jxChip 8s 3s infinite both}@keyframes jxChip{0%,6%{opacity:0;transform:translateY(-8px)}12%,72%{opacity:1;transform:none}80%,100%{opacity:0;transform:translateY(-8px)}}' +
    '.jx-steps{display:flex;flex-wrap:wrap;gap:8px;margin:0 0 14px;padding:0;list-style:none}.jx-steps li{display:flex;gap:8px;align-items:center;font-size:.85rem;padding:7px 12px;border-radius:99px;background:rgba(255,255,255,.08)}.jx-steps b{display:grid;place-items:center;width:20px;height:20px;border-radius:50%;font-size:.72rem;background:linear-gradient(135deg,#22d3ee,#7c5cf5)}' +
    '@media(max-width:900px){.jx-hero{grid-template-columns:1fr;gap:18px;padding:20px 18px;border-radius:22px}.jx-ring{margin:0 auto}.jx-spark{min-height:150px}}' +
    '@media(prefers-reduced-motion:reduce){#jxp *,#jxp{animation:none!important;transition:none!important}.jx-spark .ln{stroke-dashoffset:0}.jx-spark .ar,.jx-spark .dt{opacity:1}.jx-chip{opacity:1}}';

  css.textContent +=
    '.ma-bar{position:relative;isolation:isolate;overflow:hidden;padding:18px 18px 14px!important;border-radius:28px!important;border:1px solid rgba(157,132,240,.38)!important;color:#eef2ff;background:radial-gradient(120% 160% at 0% 0%,#22307a 0%,#121a44 52%,#0b1026 100%)!important;box-shadow:0 30px 70px -38px rgba(60,50,200,.75),inset 0 1px 0 rgba(255,255,255,.08)!important;gap:12px 14px!important}' +
    '.ma-bar::before,.ma-bar::after{content:"";z-index:-1;position:absolute;border-radius:50%;pointer-events:none;filter:blur(55px);opacity:.55}.ma-bar::before{width:240px;height:240px;left:-80px;bottom:-140px;background:#22b8d4}.ma-bar::after{width:240px;height:240px;right:-70px;top:-130px;background:#c28b1e;animation:jxFloat 10s ease-in-out infinite alternate}' +
    '.ma-bar>*{position:relative;z-index:1}.ma-bar .ma-quick{display:none!important}' +
    '.ma-bar .ma-nm,.ma-bar .ma-mail{color:#f4f6ff!important;-webkit-text-fill-color:#f4f6ff!important}.ma-bar .ma-em{color:rgba(226,232,255,.72)!important;-webkit-text-fill-color:rgba(226,232,255,.72)!important}' +
    '.ma-bar .ma-id{flex:1 1 180px!important}.ma-bar .ma-nm,.ma-bar .ma-mail,.ma-bar .ma-em{white-space:normal!important;overflow:visible!important;text-overflow:clip!important;-webkit-mask-image:none!important;mask-image:none!important;overflow-wrap:anywhere}.ma-bar .ma-mail{font-weight:700;font-size:1.05rem;display:block}.ma-bar .ma-em{display:block;font-size:.78rem;white-space:nowrap!important;overflow:hidden!important;text-overflow:ellipsis!important;overflow-wrap:normal!important;max-width:100%}.ma-bar .ma-tx{min-width:0}.ma-bar .ma-bell,.ma-bar .ma-gear,.ma-bar .ma-out{order:1!important;width:38px!important;height:38px!important;flex:none}.ma-bar .ma-gear svg,.ma-bar .ma-bell svg{color:inherit;stroke:currentColor}.ma-bar .ma-id{order:0!important}.ma-bar .ma-id>div{min-width:0}.ma-bar .ma-av{width:52px!important;height:52px!important;font-size:1.3rem!important;box-shadow:0 0 0 2px #0b1026,0 0 0 4px rgba(224,176,70,.9),0 10px 26px -8px rgba(224,176,70,.8)!important}' +
    '.ma-bar .ma-bell,.ma-bar .ma-gear,.ma-bar .ma-out{background:rgba(255,255,255,.09)!important;border:1px solid rgba(255,255,255,.18)!important;color:#eef2ff!important}.ma-bar .ma-bell.has{color:#ffd27a!important;border-color:rgba(255,210,122,.6)!important}' +
    '.hub-chips{order:2;flex:1 1 100%;display:flex;flex-wrap:wrap;gap:6px}.hub-chips span{display:inline-flex;align-items:center;gap:6px;font-size:.72rem;font-weight:700;letter-spacing:.02em;padding:4px 10px;border-radius:99px;background:rgba(255,255,255,.09);border:1px solid rgba(255,255,255,.12);color:#dfe6ff}.hub-chips span::before{content:"";width:7px;height:7px;border-radius:50%;background:#8b93ad}.hub-chips .ok::before{background:#2fd39a;box-shadow:0 0 0 3px rgba(47,211,154,.25)}.hub-chips .gold::before{background:#f0b84a}' +
    '.hub-sw{background:rgba(255,255,255,.07)!important;border:1px solid rgba(255,255,255,.12);backdrop-filter:blur(8px)}.hub-sw a,.hub-sw button{color:rgba(232,237,255,.78)!important}.hub-sw a:hover,.hub-sw button:hover{background:rgba(255,255,255,.1)!important;color:#fff!important}.hub-sw .on{color:#fff!important;background:linear-gradient(135deg,#4f7df0,#8b5cf6)!important;box-shadow:0 10px 24px -10px rgba(120,90,255,.95),inset 0 1px 0 rgba(255,255,255,.3)!important}.hub-sw .on.jr{background:linear-gradient(135deg,#22b8d4,#7c5cf5)!important}' +
    '@media(prefers-reduced-motion:reduce){.ma-bar::after{animation:none}}';

  css.textContent +=
    // ---- day mode: bright, airy versions of the same design ----
    '[data-theme=light] .ma-bar{color:#16192b!important;background:radial-gradient(120% 160% at 0% 0%,#e4ecff 0%,#f4f1ff 55%,#fff6e6 100%)!important;border:1px solid rgba(124,92,245,.22)!important;box-shadow:0 26px 60px -38px rgba(80,70,200,.45),inset 0 1px 0 #fff!important}' +
    '[data-theme=light] .ma-bar::before{background:#8fd8ea;opacity:.45}[data-theme=light] .ma-bar::after{background:#f3cf86;opacity:.5}' +
    '[data-theme=light] .ma-bar .ma-nm,[data-theme=light] .ma-bar .ma-mail{color:#16192b!important;-webkit-text-fill-color:#16192b!important}[data-theme=light] .ma-bar .ma-em{color:#5b6280!important;-webkit-text-fill-color:#5b6280!important}' +
    '[data-theme=light] .ma-bar .ma-av{box-shadow:0 0 0 2px #fff,0 0 0 4px rgba(200,150,40,.9),0 10px 22px -10px rgba(200,150,40,.8)!important}' +
    '[data-theme=light] .ma-bar .ma-bell,[data-theme=light] .ma-bar .ma-gear,[data-theme=light] .ma-bar .ma-out{background:rgba(255,255,255,.8)!important;border:1px solid rgba(90,100,160,.22)!important;color:#2a3158!important}[data-theme=light] .ma-bar .ma-bell.has{color:#b9780a!important;border-color:rgba(185,120,10,.5)!important}' +
    '[data-theme=light] .hub-chips span{background:rgba(255,255,255,.75);border-color:rgba(90,100,160,.18);color:#33407a}[data-theme=light] .hub-chips span::before{background:#aab1cc}[data-theme=light] .hub-chips .ok::before{background:#1f9d6b;box-shadow:0 0 0 3px rgba(31,157,107,.2)}[data-theme=light] .hub-chips .gold::before{background:#d9941a}' +
    '[data-theme=light] .hub-sw{background:rgba(255,255,255,.7)!important;border:1px solid rgba(90,100,160,.18)}[data-theme=light] .hub-sw a,[data-theme=light] .hub-sw button{color:#4a5380!important}[data-theme=light] .hub-sw a:hover,[data-theme=light] .hub-sw button:hover{background:rgba(124,92,245,.1)!important;color:#1d2352!important}[data-theme=light] .hub-sw .on{color:#fff!important}' +
    '[data-theme=light] .jx-hero{color:#16192b;background:radial-gradient(120% 140% at 0% 0%,#e6efff 0%,#f6f3ff 55%,#fff7e8 100%);border:1px solid rgba(124,92,245,.22);box-shadow:0 26px 60px -40px rgba(80,70,200,.4),inset 0 1px 0 #fff}' +
    '[data-theme=light] .jx-hero::before{background:#8fd8ea;opacity:.4}[data-theme=light] .jx-hero::after{background:#c9b8ff;opacity:.45}' +
    '[data-theme=light] .jx-ring .bg{stroke:rgba(60,70,130,.12)}[data-theme=light] .jx-ring small{opacity:.65}' +
    '[data-theme=light] .jx-mid p{opacity:.75}[data-theme=light] .jx-stats div{background:rgba(255,255,255,.75);border-color:rgba(90,100,160,.16)}' +
    '[data-theme=light] .jx-acc i{background:rgba(255,255,255,.8);color:#33407a}[data-theme=light] .jx-acc i.lic{background:rgba(124,92,245,.15)}[data-theme=light] .jx-steps li{background:rgba(255,255,255,.8);color:#33407a}' +
    '[data-theme=light] .jx-cta .ghost{color:#2a3158;background:rgba(255,255,255,.85);border-color:rgba(90,100,160,.25)}[data-theme=light] .jx-cta .main{color:#05281d}' +
    '[data-theme=light] .jx-pill{background:rgba(31,157,107,.16);color:#0f7a52}[data-theme=light] .jx-pill.warn{background:rgba(224,160,40,.2);color:#8a5a00}[data-theme=light] .jx-pill.bad{background:rgba(230,80,80,.16);color:#b02727}[data-theme=light] .jx-pill.new{color:#fff;background:linear-gradient(135deg,#22b8d4,#7c5cf5)}' +
    '[data-theme=light] .jx-spark .gd{stroke:rgba(60,70,130,.12)}[data-theme=light] .jx-spark .dt circle[fill="#fff"]{fill:#fff}[data-theme=light] .jx-chip{background:rgba(255,92,92,.12);border-color:rgba(220,70,70,.4);color:#8a1f1f}';
  document.head.appendChild(css);

  var ic = {
    ea: '<svg viewBox="0 0 24 24"><path d="M3 17l5-6 4 3 8-9"/><path d="M3 21h18"/></svg>',
    jr: '<svg viewBox="0 0 24 24"><path d="M4 19V5a2 2 0 0 1 2-2h12v18H6a2 2 0 0 1-2-2z"/><path d="m8 13 3-3 2 2 3-4"/></svg>',
    pt: '<svg viewBox="0 0 24 24"><circle cx="9" cy="8" r="3.2"/><path d="M3 20a6 6 0 0 1 12 0"/><path d="M16 5.5a3 3 0 0 1 0 5.7M18 20a5.4 5.4 0 0 0-2.6-4.6"/></svg>'
  };
  var SW = document.createElement('div'); SW.className = 'hub-sw'; SW.setAttribute('role', 'tablist'); SW.setAttribute('aria-label', 'Your products');
  BAR.appendChild(SW);
  function paintSwitch() {
    var v = S.view || 'ea', acc = S.accounts || [], any = acc.some(live), pe = window.GTE_PE, pt = S.partner || (pe && (pe.status === 'active' || pe.status === 'paused') ? pe : null);
    SW.innerHTML =
      '<button type="button" role="tab" data-hub="ea" class="' + (v === 'ea' ? 'on' : '') + '" aria-selected="' + (v === 'ea') + '" title="Your GoldTriEngine EA: licenses, results, orders">' + ic.ea + '<span>My EA</span></button>' +
      '<button type="button" role="tab" data-hub="journal" class="jr ' + (v === 'journal' ? 'on' : '') + '" aria-selected="' + (v === 'journal') + '" title="Your automatic trading journal">' + ic.jr + '<span>Journal</span>' + (acc.length ? (any ? '<i class="dot" title="Connected"></i>' : '') : '<i class="free">FREE</i>') + '</button>' +
      (pt ? '<a role="tab" class="pt" href="partner.html" title="Your partner dashboard">' + ic.pt + '<span>Partner</span></a>' : '');
    var ch = BAR.querySelector('.hub-chips'); if (!ch) { ch = document.createElement('div'); ch.className = 'hub-chips'; BAR.insertBefore(ch, SW); }
    ch.innerHTML = (S.licence ? '<span class="ok">EA licence active</span>' : '<span>No EA licence yet</span>') + (acc.length ? '<span class="' + (any ? 'ok' : '') + '">Journal ' + (any ? 'connected' : 'ready') + '</span>' : '<span class="gold">Journal free for a year</span>') + (pt ? '<span class="gold">Partner</span>' : '');
    BAR.dataset.hub = v; A.dataset.hub = v;
    SW.querySelectorAll('[data-hub]').forEach(function (b) { b.onclick = function () { choose(b.dataset.hub, true); }; });
  }
  function choose(v, remember) { S.view = v; if (remember) { try { localStorage.setItem(KEY, v); } catch (e) {} } paintSwitch(); if (v === 'journal') place(); }

  var P = document.createElement('section'); P.id = 'jxp';
  function place() { if (!A.contains(P)) A.insertBefore(P, A.firstChild); }
  new MutationObserver(function () { if (S.accounts) place(); }).observe(A, { childList: true });
  var cacheViz = null;
  async function vizData(list) {
    if (cacheViz) return cacheViz;
    var E = await import('./journal/engine.js'), now = Math.floor(Date.now() / 1000), d, real = false;
    var withTrades = (list || []).filter(function (a) { return a.trades > 0; })[0];
    if (withTrades && !DEMO) { try { var sb = await gte.client(), r = await sb.rpc('journal_data', { p_acc: withTrades.id, p_limit: 600 }); if (!r.error && r.data && r.data.trades && r.data.trades.length) { d = r.data; real = true; } } catch (e) {} }
    if (!d) { var D = await import('./journal/demo.js'); d = D.demoData(now); }
    var a = E.analyze(d, { now: now }), closed = a.trades.filter(function (t) { return t.close_time != null; }).sort(function (x, y) { return x.close_time - y.close_time; }).slice(-60);
    var money = closed.every(function (t) { return t.net != null; }), run = 0, pts = closed.map(function (t) { run += money ? t.net : (t.r || 0); return run; });
    var dayStart = now - (now % 86400), todays = a.trades.filter(function (t) { return t.open_time >= dayStart && t.source !== 'ea'; }), wins = closed.filter(function (t) { return (t.net != null ? t.net : t.r) > 0; }).length;
    cacheViz = { real: real, score: Math.round(a.score), pts: pts, money: money, n: a.trades.length, today: todays.length, flagsToday: a.flags.filter(function (f) { return f.at >= dayStart && (f.level === 'warning' || f.level === 'urgent'); }).length, win: closed.length ? Math.round(100 * wins / closed.length) : null, net: run };
    return cacheViz;
  }

  function spark(pts) {
    if (!pts || pts.length < 2) return '<p style="opacity:.7">Your curve appears with your first trades.</p>';
    var w = 320, h = 140, min = Math.min.apply(null, pts), max = Math.max.apply(null, pts), span = (max - min) || 1, n = pts.length;
    var X = function (i) { return 8 + i * (w - 16) / (n - 1); }, Y = function (v) { return h - 14 - (v - min) / span * (h - 34); };
    var d = pts.map(function (v, i) { return (i ? 'L' : 'M') + X(i).toFixed(1) + ' ' + Y(v).toFixed(1); }).join(' '), lx = X(n - 1), ly = Y(pts[n - 1]);
    return '<svg viewBox="0 0 ' + w + ' ' + h + '" role="img" aria-label="Equity curve of your recent trades"><defs><linearGradient id="jxl" x1="0" x2="1"><stop offset="0" stop-color="#22d3ee"/><stop offset="1" stop-color="#9d84f0"/></linearGradient>' +
      '<linearGradient id="jxa" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#7c5cf5" stop-opacity=".45"/><stop offset="1" stop-color="#7c5cf5" stop-opacity="0"/></linearGradient></defs>' +
      [1, 2, 3].map(function (k) { return '<line class="gd" x1="0" x2="' + w + '" y1="' + (k * h / 4) + '" y2="' + (k * h / 4) + '"/>'; }).join('') +
      '<path class="ar" d="' + d + ' L' + lx.toFixed(1) + ' ' + (h - 4) + ' L8 ' + (h - 4) + ' Z"/><path class="ln" pathLength="1" d="' + d + '"/>' +
      '<g class="dt"><circle class="ring" cx="' + lx.toFixed(1) + '" cy="' + ly.toFixed(1) + '" r="5" fill="none" stroke="#9d84f0" stroke-width="2"/><circle cx="' + lx.toFixed(1) + '" cy="' + ly.toFixed(1) + '" r="5.5" fill="#fff" stroke="#7c5cf5" stroke-width="3"/></g></svg>';
  }
  function ring(score) {
    var c = 2 * Math.PI * 62;
    return '<div class="jx-ring"><svg viewBox="0 0 150 150" aria-hidden="true"><defs><linearGradient id="jxg" x1="0" x2="1" y1="0" y2="1"><stop offset="0" stop-color="#34e0a1"/><stop offset="1" stop-color="#22b8d4"/></linearGradient></defs><circle class="bg" cx="75" cy="75" r="62"/><circle class="fg" cx="75" cy="75" r="62" data-len="' + (c * score / 100).toFixed(1) + '" data-c="' + c.toFixed(1) + '"/></svg><div class="c"><b data-count="' + score + '">0</b><small>Habit score</small></div></div>';
  }
  function animate(root) {
    var f = root.querySelector('.fg'); if (f) setTimeout(function () { f.style.strokeDasharray = f.dataset.len + ' ' + f.dataset.c; }, 60);
    root.querySelectorAll('[data-count]').forEach(function (el) {
      var to = +el.dataset.count, t0 = performance.now(), dur = 1300; if (reduce) { el.textContent = to; return; }
      (function step(t) { var k = Math.min(1, (t - t0) / dur); el.textContent = Math.round(to * (1 - Math.pow(1 - k, 3))); if (k < 1) requestAnimationFrame(step); })(t0);
    });
  }

  async function render() {
    var acc = S.accounts || [], p = S.plan, v = null, has = acc.length > 0, anyLive = acc.some(live), synced = acc.some(function (a) { return a.trades > 0; });
    try { v = await vizData(acc); } catch (e) { v = null; }
    var sample = !v || !v.real, score = v ? v.score : 85, pts = v ? v.pts : [];
    var pill = !has ? '<span class="jx-pill new">FREE for your first year</span>' : p && p.paused ? '<span class="jx-pill bad">Paused</span>' : p && p.tier === 'basic' ? '<span class="jx-pill warn">Basic</span>' : '<span class="jx-pill">' + (p && p.src === 'trial' ? 'Pro · free year' : 'Pro') + '</span>';
    var money = v && v.money ? function (n) { return (n < 0 ? '-' : n > 0 ? '+' : '') + '$' + Math.abs(Math.round(n)).toLocaleString('en-US'); } : function (n) { return (n < 0 ? '-' : '+') + Math.abs(n).toFixed(1) + 'R'; };
    var title, text, body, cta;
    if (!has) {
      title = 'Your trading, recorded and explained';
      text = S.licence ? 'Your GoldTriEngine EA already reports its own trades. The journal is for the trades you place yourself: it records them automatically, grades each one, warns you about revenge trading and shows what each habit costs. Free for your first year.'
        : 'Connect MetaTrader 5 once and every trade records itself: graded, replayed and explained, with a warning when a habit starts to cost you. Free for your first year, no typing.';
      body = '<ul class="jx-steps"><li><b>1</b>Connect MT5</li><li><b>2</b>Trade as usual</li><li><b>3</b>See what your habits cost</li></ul>';
      cta = '<a class="main" href="journal/#setup">Connect MetaTrader 5 &rarr;</a><a class="ghost" href="journal/">See a sample journal</a>';
    } else if (!synced) {
      title = 'Waiting for your first trade';
      text = 'Your connection is ready. Open MetaTrader 5, start the GTE Journal program and the first trades appear here by themselves.';
      body = '<div class="jx-acc">' + acc.slice(0, 4).map(function (a) { return '<i class="' + (live(a) ? 'on' : '') + '">' + esc(a.name || a.login) + ' · ' + (live(a) ? 'connected' : 'not connected yet') + '</i>'; }).join('') + '</div>';
      cta = '<a class="main" href="journal/#setup">Finish connecting &rarr;</a><a class="ghost" href="journal/">Open the journal</a>';
    } else {
      title = 'Auto Journal';
      text = anyLive ? 'Your trades are being recorded automatically. This is how you traded recently.' : 'Your journal is up to date. Start MetaTrader 5 and new trades appear by themselves.';
      var stats = '<div class="jx-stats"><div><b data-count="' + acc.reduce(function (n, a) { return n + (a.trades || 0); }, 0) + '">0</b><span>trades recorded</span></div><div><b>' + (v ? v.today + ' · ' + v.flagsToday : '-') + '</b><span>today: trades · warnings</span></div><div><b>' + (v && v.win != null ? v.win + '%' : '-') + '</b><span>won, last ' + (v ? Math.min(60, v.pts.length) : 0) + '</span></div></div>';
      body = stats + '<div class="jx-acc">' + acc.slice(0, 4).map(function (a) { return '<i class="' + (live(a) ? 'on' : '') + (a.ea_licensed ? ' lic' : '') + '" title="' + (live(a) ? 'Connected now' : 'Last seen ' + ago(a.last_seen)) + '">' + esc(a.name || a.login) + (a.ea_licensed ? ' · EA licence' : '') + ' · ' + (live(a) ? 'live' : ago(a.last_seen)) + '</i>'; }).join('') + '</div>';
      var keep = p && (p.tier === 'basic' || (p.days_left != null && p.days_left <= 30));
      cta = '<a class="main" href="journal/">Open my journal &rarr;</a><a class="ghost" href="journal/#setup">Connect another account</a>' + (keep ? '<a class="ghost" href="journal/#plan">' + (p.tier === 'basic' ? 'Get Pro' : 'Keep Pro · ' + p.days_left + ' days left') + '</a>' : '');
    }
    var caption = sample ? '<span>Sample data</span><span>what you will see</span>' : '<span>Your last ' + v.pts.length + ' trades</span><span>' + money(v.net) + '</span>';
    P.innerHTML = '<div class="jx-hero">' + ring(score) + '<div class="jx-mid"><h2>' + esc(title) + ' ' + pill + '</h2><p>' + esc(text) + '</p>' + body + '<div class="jx-cta">' + cta + '</div></div>' +
      '<figure class="jx-spark" style="margin:0">' + (sample || (v && v.flagsToday) ? '<div class="jx-chip" aria-hidden="true"><span>&#9888;</span><span>' + (sample ? 'Revenge trade caught' : v.flagsToday + ' habit warning' + (v.flagsToday > 1 ? 's' : '') + ' today') + '</span></div>' : '') + spark(pts) + '<figcaption>' + caption + '</figcaption></figure></div>';
    animate(P);
  }

  async function load() {
    var acc = [], plan = null;
    if (DEMO) { acc = [{ id: 'd1', name: 'IC Markets live', trades: 214, last_seen: new Date(Date.now() - 3e5).toISOString(), ea_licensed: true }, { id: 'd2', name: 'Prop challenge', trades: 41, last_seen: new Date(Date.now() - 2 * 864e5).toISOString() }]; plan = { tier: 'pro', src: 'trial', days_left: 12 }; S.licence = true; var q = new URLSearchParams(location.search); if (q.get('hub') === 'new') { acc = []; S.licence = false; } else if (q.get('hub') === 'eaonly') { acc = []; } else if (q.get('hub') === 'jronly') { S.licence = false; } }
    else {
      try {
        var sb = await gte.client(), s = await gte.session(); if (!s) return;
        var r = await sb.rpc('journal_accounts_list'); acc = r.error ? [] : (r.data.accounts || []);
        if (acc.length) { var pm = await sb.rpc('journal_plan_me'); if (!pm.error) plan = pm.data; }
        var l = await sb.from('licenses').select('id').limit(1); S.licence = !!(l.data && l.data.length);
      } catch (e) { acc = []; }
    }
    S.accounts = acc; S.plan = plan;
    var saved = null; try { saved = localStorage.getItem(KEY); } catch (e) {}
    var first = /tab=|go=/.test(location.hash) ? 'ea' : /hub=journal/.test(location.hash) ? 'journal' : /hub=ea/.test(location.hash) ? 'ea' : (!S.licence && acc.length) ? 'journal' : (S.licence && !acc.length) ? 'ea' : (saved === 'journal' || saved === 'ea') ? saved : 'ea';
    paintSwitch(); choose(first, false); place(); render();
  }
  addEventListener('hashchange', function () { if (/tab=|go=/.test(location.hash) && S.view === 'journal') choose('ea', false); });
  document.addEventListener('gte-partner', function () { S.partner = window.GTE_PE && (window.GTE_PE.status === 'active' || window.GTE_PE.status === 'paused') ? window.GTE_PE : null; paintSwitch(); });
  paintSwitch(); load();
})();
