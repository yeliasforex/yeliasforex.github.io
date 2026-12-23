/* Partner dashboard: the Auto Journal card (journal rate, link, sales and earnings). Load after partner.js:
   <script src="partner-journal.js" defer></script>. Journal commissions also appear in the normal ledger and payouts. */
(function () {
  var DEMO = new URLSearchParams(location.search).has('demo'), host = document.getElementById('pd-overview');
  if (!host) return;
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var css = document.createElement('style');
  css.textContent = '#pjr{margin:14px 0;padding:18px;border-radius:18px;border:1px solid rgba(124,92,245,.32);background:linear-gradient(120deg,rgba(34,211,238,.10),rgba(124,92,245,.10))}' +
    '#pjr h3{margin:0 0 4px;font-size:1.05rem}#pjr p{margin:0 0 12px;opacity:.8;font-size:.9rem;line-height:1.5}#pjr .pj-g{display:grid;grid-template-columns:repeat(auto-fit,minmax(120px,1fr));gap:10px;margin-bottom:12px}' +
    '#pjr .pj-g div{padding:10px 12px;border-radius:12px;background:rgba(127,127,127,.08)}#pjr .pj-g b{display:block;font-size:1.25rem}#pjr .pj-g span{font-size:.78rem;opacity:.7}' +
    '#pjr .pj-l{display:flex;gap:8px;flex-wrap:wrap;align-items:center}#pjr code{padding:6px 10px;border-radius:10px;background:rgba(127,127,127,.12);word-break:break-all}';
  document.head.appendChild(css);
  function draw(i) {
    if (!i || document.getElementById('pjr')) return;
    var link = 'https://goldtriengine.com/journal/start.html?ref=' + encodeURIComponent(i.code);
    var box = document.createElement('div'); box.id = 'pjr';
    box.innerHTML = '<h3>Auto Journal: a second product to share</h3><p>The journal is free for the first year, so it is an easy yes for your audience. When they keep Journal Pro after that, you earn <b>' + esc(i.rate) +
      '%</b> of every journal order, renewals included. Your code works on their first journal order.</p>' +
      '<div class="pj-g"><div><b>' + esc(i.trials) + '</b><span>people you sent use the journal</span></div><div><b>' + esc(i.paid) + '</b><span>journal orders paid</span></div><div><b>$' + Number(i.earned).toFixed(2) + '</b><span>earned from the journal</span></div></div>' +
      '<div class="pj-l"><code>' + esc(link) + '</code><button class="btn sm" type="button">Copy journal link</button></div>';
    box.querySelector('button').onclick = function () { navigator.clipboard.writeText(link).then(function () { box.querySelector('button').textContent = 'Copied'; }); };
    host.insertBefore(box, host.children[1] || null);
  }
  new MutationObserver(function () { if (window.__pji) draw(window.__pji); }).observe(host, { childList: true });
  (async function () {
    if (DEMO) window.__pji = { code: 'RAHIM', rate: 20, trials: 37, paid: 4, earned: 63.2 };
    else { try { var c = await gte.client(), r = await c.rpc('partner_journal_info'); if (!r.error) window.__pji = r.data; } catch (e) {} }
    draw(window.__pji);
  })();
})();
