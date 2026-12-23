/* Fills numbers marked data-fact="..." from the database (public_facts), so prices and backtest figures on this page never go out of date.
   The text already in the page is the fallback (and what search engines read). */
(function () {
  var URL = 'https://ekljeyquxvlfbeadgszx.supabase.co/rest/v1/rpc/public_facts', KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImVrbGpleXF1eHZsZmJlYWRnc3p4Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTIyOTI5MzYsImV4cCI6MjEwNzg2ODkzNn0.SlM13aMEy-mTO_iuPTvZz5l4BO0xZnvPBJKAVnZKVx8';
  var els = document.querySelectorAll('[data-fact]'); if (!els.length) return;
  function paint(f) { els.forEach(function (e) { var v = f[e.getAttribute('data-fact')]; if (v != null && typeof v !== 'object') e.textContent = v; }); }
  try { var c = JSON.parse(sessionStorage.getItem('gte_facts') || 'null'); if (c && Date.now() - c.t < 36e5) { paint(c.f); return; } } catch (e) {}
  fetch(URL, {method: 'POST', headers: {apikey: KEY, Authorization: 'Bearer ' + KEY, 'Content-Type': 'application/json'}, body: '{}'})
    .then(function (r) { return r.ok ? r.json() : null; }).then(function (f) { if (!f) return; paint(f); try { sessionStorage.setItem('gte_facts', JSON.stringify({t: Date.now(), f: f})); } catch (e) {} }).catch(function () {});
})();
