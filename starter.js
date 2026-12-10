/* "Start here" for a new customer with no licence yet (My account). The host robot welcomes them, four steps they tick off
   (watch live, test it free, Telegram, find a plan), our real account right now, and a plan finder by account size.
   Steps are remembered only in this browser. my-account.js calls gteStart.html(S) and, after wiring, gteStart.mount(root, S). */
(function () {
  'use strict';
  var LIVE = 'https://www.youtube.com/@GoldTriEngine/live', TG = 'https://t.me/+l7QyD_fRy25mNWJl', FEED = 'https://raw.githubusercontent.com/yeliasforex/gte-live/main/account.json';
  var reduce = window.GTE_REDUCED !== undefined ? window.GTE_REDUCED : (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return {'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]; }); };
  var money = function (v, d) { return '$' + Number(v).toLocaleString('en-US', {minimumFractionDigits: d || 0, maximumFractionDigits: d || 0}); };
  var I = function (d) { return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + d + '</svg>'; };
  var IC = {
    live: '<rect x="2" y="5" width="20" height="14" rx="3"/><path d="M10 9.5v5l4.5-2.5z" fill="currentColor"/>',
    test: '<path d="M4 19V5M4 19h16"/><path d="M8 15l3-4 3 2 5-6"/>',
    tg: '<path d="M21 4 3 11l6 2 2 6 3-4 5 4z"/><path d="m9 13 8-6"/>',
    plan: '<circle cx="12" cy="12" r="9"/><path d="M12 7v10M9 9.5c0-1.4 1.3-2 3-2s3 .6 3 2-1.3 1.8-3 2.3-3 .9-3 2.3 1.3 2 3 2 3-.6 3-2"/>',
    ok: '<path d="M5 12.5l4.5 4.5L19 7.5"/>', arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>', key: '<circle cx="8" cy="15" r="4"/><path d="M10.8 12.2 20 3M16 7l3 3"/>'
  };
  var STEPS = [
    {k: 'live', t: 'Watch it trade live', s: 'Every trade, win or loss, on YouTube with the AI host.', b: 'Open the live stream', href: LIVE, ext: 1, say: 'First, watch me trade live. Every entry and every exit, explained as it happens.'},
    {k: 'test', t: 'Test it free on your MT5', s: 'Run the real EA in your own Strategy Tester. No card, no key.', b: 'Get the free backtest EA', href: 'free-backtest.html', say: 'Next, test me yourself. The free backtest runs on your own MetaTrader 5.'},
    {k: 'tg', t: 'Get every trade on Telegram', s: 'Entries, stops and results on your phone, as they happen.', b: 'Join the channel', href: TG, ext: 1, say: 'Join the Telegram channel and every trade reaches your phone.'},
    {k: 'plan', t: 'Find your plan', s: 'Tell us your account size, we show the plan that fits.', b: 'Find my plan', href: '#gst-plan', say: 'Last step: tell me your account size and I will show the plan that fits.'}
  ];
  var key = 'gte_start', done = {}, S0 = null, root = null;
  function load(email) { key = 'gte_start_' + String(email || 'me').toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 40); try { done = JSON.parse(localStorage.getItem(key) || '{}') || {}; } catch (e) { done = {}; } }
  function save() { try { localStorage.setItem(key, JSON.stringify(done)); } catch (e) {} }
  var count = function () { return STEPS.filter(function (s) { return done[s.k]; }).length; };
  var nextStep = function () { return STEPS.filter(function (s) { return !done[s.k]; })[0] || null; };
  var plans = function () { var p = (S0 && S0.plans && S0.plans.length ? S0.plans : (window.gte && gte.fallbackPlans) || []).filter(function (x) { return x.active !== false; }); return p.slice().sort(function (a, b) { return (a.limit_usd == null ? 1e12 : a.limit_usd) - (b.limit_usd == null ? 1e12 : b.limit_usd); }); };
  var planFor = function (size) { var L = plans(); return L.filter(function (p) { return p.limit_usd == null || size <= p.limit_usd; })[0] || L[L.length - 1]; };
  var SIZES = [1000, 2500, 5000, 7500, 10000, 15000, 20000, 35000, 50000, 100000];

  function html(S) {
    S0 = S; load(S && S.profile && S.profile.email);
    var name = ((S && S.profile && S.profile.email) || '').split('@')[0].split(/[._+\-0-9]/)[0];
    name = /^[a-z]{2,14}$/i.test(name) ? name.charAt(0).toUpperCase() + name.slice(1).toLowerCase() : '';
    var n = count(), nx = nextStep();
    return '<section class="gst" id="gst" aria-label="Start here">' +
      '<div class="gst-hero"><div class="gst-aur" aria-hidden="true"><i></i><i></i><i></i></div><div class="gst-grid" aria-hidden="true"></div>' +
        '<div class="gst-copy"><span class="gst-eyebrow"><i></i>Account ready</span>' +
          '<h2>Welcome aboard' + (name ? ', <em>' + esc(name) + '</em>' : '') + '.</h2>' +
          '<p>See GoldTriEngine work before you pay. Four short steps.</p>' +
          '<div class="gst-prog"><div class="gst-ring" style="--p:' + (n / STEPS.length) + '"><svg viewBox="0 0 44 44" aria-hidden="true"><circle cx="22" cy="22" r="19"/><circle class="v" cx="22" cy="22" r="19" pathLength="1"/></svg><b>' + n + '/' + STEPS.length + '</b></div>' +
          '<div><b class="gst-pt">' + (nx ? 'Next: ' + esc(nx.t) : 'All done. You know it inside out.') + '</b><small>' + (nx ? 'Remembered in this browser' : 'Pick your plan whenever you are ready') + '</small></div></div></div>' +
        '<div class="gst-host"><div class="gst-say" id="gst-say">' + esc(nx ? nx.say : 'You have seen it all. Your plan is one click away.') + '</div><div class="gst-rb" id="gst-rb"><div class="gst-pad" aria-hidden="true"></div></div></div>' +
      '</div>' +
      '<ol class="gst-steps">' + STEPS.map(function (s, i) {
        var on = !!done[s.k], isNext = nx && nx.k === s.k;
        return '<li class="gst-st' + (on ? ' done' : '') + (isNext ? ' next' : '') + '" data-k="' + s.k + '" style="--i:' + i + '">' +
          '<a class="gst-st-a" href="' + esc(s.href) + '"' + (s.ext ? ' target="_blank" rel="noopener"' : '') + ' data-step="' + s.k + '">' +
          '<span class="gst-ic">' + I(IC[s.k]) + '<i class="gst-tick">' + I(IC.ok) + '</i></span><span class="gst-n">Step ' + (i + 1) + '</span>' +
          '<b>' + esc(s.t) + '</b><small>' + esc(s.s) + '</small><span class="gst-go">' + (on ? 'Done, open again' : esc(s.b)) + I(IC.arrow) + '</span></a></li>';
      }).join('') + '</ol>' +
      '<div class="gst-row">' +
        '<a class="gst-live" id="gst-live" href="index.html#account" aria-label="Our real account, right now"><div class="gst-lh"><span class="gst-dot"></span><b>Our real account, right now</b><small id="gst-lu">loading</small></div>' +
          '<div class="gst-lb"><div><span>Balance</span><b id="gst-bal">-</b><em id="gst-net"></em></div><svg class="gst-spark" id="gst-spark" viewBox="0 0 200 56" preserveAspectRatio="none" aria-hidden="true"></svg></div>' +
          '<div class="gst-kp"><div><span>Trades</span><b id="gst-tr">-</b></div><div><span>Won</span><b id="gst-wr">-</b></div><div><span>Largest dip</span><b id="gst-dd">-</b></div></div>' +
          '<div class="gst-last" id="gst-last"></div><span class="gst-more">See every trade' + I(IC.arrow) + '</span></a>' +
        '<div class="gst-plan" id="gst-plan"><h3>Find your plan</h3><p>How much will you trade with?</p>' +
          '<div class="gst-amt"><b id="gst-amt">$5,000</b><input type="range" id="gst-sz" min="0" max="' + (SIZES.length - 1) + '" step="1" value="2" aria-label="Account size"><div class="gst-tk">' + ['$1k', '$5k', '$20k', '$100k'].map(function (t) { return '<span>' + t + '</span>'; }).join('') + '</div></div>' +
          '<div class="gst-pc" id="gst-pc"></div>' +
          '<form class="gst-key" id="gst-key" onsubmit="return false"><span>' + I(IC.key) + 'Have a key?</span><input id="ck" placeholder="GTE-XXXX-XXXX-XXXX" autocapitalize="characters" aria-label="Licence key"><button class="btn sm" id="ckGo" type="button">Add</button></form></div>' +
      '</div></section>';
  }

  function paintPlan(silent) {
    var sz = SIZES[+root.querySelector('#gst-sz').value], p = planFor(sz), el = root.querySelector('#gst-pc');
    root.querySelector('#gst-amt').textContent = sz >= 100000 ? '$100,000+' : money(sz);
    if (!p) { el.innerHTML = ''; return; }
    var nm = el.dataset.p !== p.id; el.dataset.p = p.id;
    el.innerHTML = '<div class="gst-pcard' + (nm && !silent ? ' pop' : '') + '"><div><span>Your plan</span><b>' + esc(p.name) + (p.popular ? ' <i>popular</i>' : '') + '</b><small>' + (p.limit_usd == null ? 'Any account size' : 'Accounts up to ' + money(p.limit_usd)) + ' · 1 MT5 account · 1 year</small></div>' +
      '<div class="gst-price"><b>' + money(p.price_usd) + '</b><small>one payment</small></div>' +
      '<a class="btn mint gst-buy" href="pricing.html#buy-' + esc(p.id) + '" data-step="plan">Choose ' + esc(p.name) + I(IC.arrow) + '</a></div>';
  }

  function spark(curve) {
    var el = root.querySelector('#gst-spark'); if (!el || !curve || curve.length < 2) return;
    var step = Math.max(1, Math.floor(curve.length / 120)), pts = curve.filter(function (_, i) { return i % step === 0; }).map(function (r) { return +r[1]; });
    var mn = Math.min.apply(null, pts), mx = Math.max.apply(null, pts), W = 200, H = 56, rg = mx - mn || 1;
    var d = pts.map(function (v, i) { return (i ? 'L' : 'M') + (i / (pts.length - 1) * W).toFixed(1) + ' ' + (H - 5 - (v - mn) / rg * (H - 10)).toFixed(1); }).join('');
    el.innerHTML = '<defs><linearGradient id="gsg" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="currentColor" stop-opacity=".28"/><stop offset="1" stop-color="currentColor" stop-opacity="0"/></linearGradient></defs>' +
      '<path d="' + d + 'L' + W + ' ' + H + 'L0 ' + H + 'Z" fill="url(#gsg)"/><path class="ln" d="' + d + '" pathLength="1" fill="none" stroke="currentColor" stroke-width="2" vector-effect="non-scaling-stroke"/>';
  }
  function countUp(el, to, fmt) {
    if (reduce) { el.textContent = fmt(to); return; }
    var t0 = performance.now(); (function f(t) { var k = Math.min(1, (t - t0) / 1100), e = 1 - Math.pow(1 - k, 3); el.textContent = fmt(to * e); if (k < 1) requestAnimationFrame(f); })(t0);
  }
  function live() {
    fetch(FEED + '?t=' + Math.floor(Date.now() / 6e4), {cache: 'no-store'}).then(function (r) { return r.json(); }).then(function (d) {
      var s = d.summary || {}, q = function (id) { return root.querySelector(id); };
      countUp(q('#gst-bal'), +s.balance || 0, function (v) { return money(v, 2); });
      var net = +s.net_profit || 0; q('#gst-net').textContent = (net >= 0 ? '+' : '-') + money(Math.abs(net), 2) + ' (' + (net >= 0 ? '+' : '') + (+s.gain_pct || 0).toFixed(2) + '%) since ' + new Date((d.account && d.account.started) || Date.now()).toLocaleDateString('en-GB', {day: 'numeric', month: 'short'});
      q('#gst-net').className = net >= 0 ? 'up' : 'dn';
      q('#gst-tr').textContent = s.trades != null ? s.trades : '-'; q('#gst-wr').textContent = s.win_rate != null ? Math.round(s.win_rate) + '%' : '-'; q('#gst-dd').textContent = s.max_drawdown_pct != null ? '-' + (+s.max_drawdown_pct).toFixed(1) + '%' : '-';
      var mins = Math.round((Date.now() - new Date(d.updated)) / 6e4);
      q('#gst-lu').textContent = ((d.account && d.account.type) ? d.account.type + ' account · ' : '') + (mins < 2 ? 'updated just now' : mins < 90 ? 'updated ' + mins + ' min ago' : 'updated ' + Math.round(mins / 60) + ' h ago');
      spark(d.equity_curve);
      var open = (d.open || []).map(function (t) { return '<span class="gst-tr on"><i></i>' + esc(t.engine || '') + ' ' + esc((t.side || '').toUpperCase()) + ' · open</span>'; });
      var last = (d.history || []).slice(-3).reverse().map(function (t) { var p = +t.profit || 0; return '<span class="gst-tr ' + (p >= 0 ? 'up' : 'dn') + '">' + esc(t.engine || '') + ' ' + esc((t.side || '').toUpperCase()) + ' <b>' + (p >= 0 ? '+' : '-') + money(Math.abs(p), 2) + '</b></span>'; });
      q('#gst-last').innerHTML = open.concat(last).join('');
      root.querySelector('#gst-live').classList.add('ok');
    }).catch(function () { var l = root.querySelector('#gst-lu'); if (l) l.textContent = 'tap to open the live account'; });
  }

  var rbFrame = null;
  function post(m) { try { rbFrame && rbFrame.contentWindow.postMessage(m, '*'); } catch (e) {} }
  function robot() {
    var box = root.querySelector('#gst-rb'); if (!box) return;
    if (reduce) { box.insertAdjacentHTML('beforeend', '<img src="host-wave.webp" alt="" class="gst-rbi">'); return; }
    var cs = document.documentElement.getAttribute('data-theme') === 'light' ? 'light' : 'dark';
    rbFrame = document.createElement('iframe'); rbFrame.title = 'Your host'; rbFrame.setAttribute('tabindex', '-1'); rbFrame.allowTransparency = true;
    rbFrame.src = 'robot3d.html?scene=happy&full=1&lq=1&cs=' + cs + '&v=20261103cs1';
    rbFrame.onload = function () { setTimeout(function () { post({pose: 'wave', talk: 2600}); }, 900); setTimeout(function () { post({pose: 'point'}); }, 4200); };
    rbFrame.style.colorScheme = cs; box.appendChild(rbFrame);
    new MutationObserver(function () { var c2 = document.documentElement.getAttribute('data-theme') === 'light' ? 'light' : 'dark'; rbFrame.style.colorScheme = c2; post({scheme: c2}); }).observe(document.documentElement, {attributes: true, attributeFilter: ['data-theme']});
    box.addEventListener('click', function () { post({pose: 'wave', talk: 1800}); });
    new IntersectionObserver(function (es) { post({paused: !es[0].isIntersecting || document.hidden}); }).observe(box);
    addEventListener('pointermove', function (e) { var r = box.getBoundingClientRect(); post({look: [Math.max(-1, Math.min(1, (e.clientX - r.left - r.width / 2) / (innerWidth * .45))), Math.max(-1, Math.min(1, (e.clientY - r.top - r.height / 3) / (innerHeight * .5)))]}); }, {passive: true});
  }

  function mark(k) {
    if (done[k]) return; done[k] = Date.now(); save();
    var li = root.querySelector('.gst-st[data-k="' + k + '"]'); if (li) { li.classList.add('done', 'just'); var g = li.querySelector('.gst-go'); if (g) g.innerHTML = 'Done, open again' + I(IC.arrow); }
    var n = count(), nx = nextStep();
    root.querySelector('.gst-ring').style.setProperty('--p', n / STEPS.length); root.querySelector('.gst-ring b').textContent = n + '/' + STEPS.length;
    root.querySelector('.gst-pt').textContent = nx ? 'Next: ' + nx.t : 'All done. You know it inside out.';
    root.querySelectorAll('.gst-st').forEach(function (x) { x.classList.toggle('next', !!nx && x.dataset.k === nx.k); });
    var say = root.querySelector('#gst-say'); say.classList.add('sw'); setTimeout(function () { say.textContent = nx ? nx.say : 'Great work, you have seen it all. Your plan is one click away.'; say.classList.remove('sw'); }, 220);
    post({pose: n === STEPS.length ? 'cheer' : 'thumbs', talk: 1800});
    if (n === STEPS.length) celebrate();
  }
  function celebrate() {
    if (reduce) return; var h = root.querySelector('.gst-hero'), c = ['#3EE09A', '#E3B95F', '#6C8CFF', '#22D3EE'];
    for (var i = 0; i < 26; i++) { var s = document.createElement('i'); s.className = 'gst-conf'; s.style.cssText = '--x:' + (Math.random() * 100) + '%;--d:' + (Math.random() * .5) + 's;--r:' + (Math.random() * 720 - 360) + 'deg;background:' + c[i % 4]; h.appendChild(s); setTimeout(function (x) { x.remove(); }.bind(null, s), 2400); }
  }

  function mount(el, S) {
    root = el.querySelector('#gst'); if (!root) return; S0 = S || S0;
    root.addEventListener('click', function (e) {
      var a = e.target.closest('[data-step]'); if (!a) return; var k = a.getAttribute('data-step');
      if (k === 'plan' && a.getAttribute('href') === '#gst-plan') { e.preventDefault(); var p = root.querySelector('#gst-plan'); p.scrollIntoView({behavior: reduce ? 'auto' : 'smooth', block: 'center'}); p.classList.remove('flash'); void p.offsetWidth; p.classList.add('flash'); root.querySelector('#gst-sz').focus({preventScroll: true}); return; }
      mark(k);
    });
    var sz = root.querySelector('#gst-sz'); sz.addEventListener('input', function () { paintPlan(); });
    paintPlan(true); live(); robot();
    if (!reduce) requestAnimationFrame(function () { root.classList.add('in'); }); else root.classList.add('in');
  }
  window.gteStart = {html: html, mount: mount};
})();
