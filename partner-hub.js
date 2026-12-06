/* Partner page: the same one-tap switcher as My account (My EA / Journal / Partner). Only approved partners ever reach this page. */
(function () {
  var bar = document.getElementById('pd-app'); if (!bar || document.querySelector('.hub-sw')) return;
  var st = document.createElement('style');
  st.textContent = '.acsw{display:none!important}.hub-sw{display:flex;gap:4px;padding:4px;border-radius:16px;background:color-mix(in srgb,currentColor 7%,transparent);margin:0 0 14px}.hub-sw a{flex:1;min-width:0;display:flex;align-items:center;justify-content:center;gap:8px;padding:10px 8px;border-radius:12px;color:inherit;font:600 .9rem/1.1 inherit;text-decoration:none;transition:background .25s}.hub-sw a:hover{background:color-mix(in srgb,currentColor 9%,transparent)}.hub-sw svg{width:18px;height:18px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}.hub-sw .on{color:#fff;background:linear-gradient(135deg,#d49a1e,#e0589a)}@media(max-width:520px){.hub-sw a{flex-direction:column;gap:4px;padding:8px 4px;font-size:.74rem}}';
  document.head.appendChild(st);
  var d = document.createElement('div'); d.className = 'hub-sw'; d.setAttribute('aria-label', 'Your products');
  d.innerHTML = '<a href="my-account.html#hub=ea"><svg viewBox="0 0 24 24"><path d="M3 17l5-6 4 3 8-9"/><path d="M3 21h18"/></svg><span>My EA</span></a>' +
    '<a href="my-account.html#hub=journal"><svg viewBox="0 0 24 24"><path d="M4 19V5a2 2 0 0 1 2-2h12v18H6a2 2 0 0 1-2-2z"/><path d="m8 13 3-3 2 2 3-4"/></svg><span>Journal</span></a>' +
    '<a class="on" href="partner.html" aria-current="page"><svg viewBox="0 0 24 24"><circle cx="9" cy="8" r="3.2"/><path d="M3 20a6 6 0 0 1 12 0"/><path d="M16 5.5a3 3 0 0 1 0 5.7M18 20a5.4 5.4 0 0 0-2.6-4.6"/></svg><span>Partner</span></a>';
  bar.insertBefore(d, bar.firstChild);
})();
