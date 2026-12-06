// Text that came from outside (MetaTrader, a report file, a shared link, a typed tag) never contains markup.
// Screens still escape what they print; this is the second lock on the same door.
const clean = (v, most = 200) => typeof v === 'string' ? v.replace(/[<>\u0000-\u0008\u000b-\u001f]/g, '').slice(0, most) : v;
export function safeData(d) {
  if (!d) return d;
  const a = d.account; if (a) { for (const k of ['name', 'broker', 'server']) if (typeof a[k] === 'string') a[k] = clean(a[k], 100); if (a.currency !== undefined) a.currency = /^[A-Za-z]{3,6}$/.test(a.currency || '') ? a.currency : 'USD'; }
  for (const t of d.trades || []) {
    for (const [k, most] of [['symbol', 32], ['close_reason', 20], ['news_event', 60], ['note', 1000]]) if (typeof t[k] === 'string') t[k] = clean(t[k], most);
    if (!['desktop', 'mobile', 'web', 'ea', 'upload', 'unknown', undefined].includes(t.source)) t.source = 'unknown';
    if (t.labels) { const out = {}; for (const [k, v] of Object.entries(t.labels)) if (/^[a-z]{1,12}$/.test(k)) out[k] = typeof v === 'string' ? clean(v, 60) : v; t.labels = out; }
    t.position_id = Number(t.position_id);
  }
  for (const f of d.flags || []) { if (typeof f.evidence === 'string') f.evidence = clean(f.evidence); if (!/^[a-z_]{3,24}$/.test(f.rule || '')) f.rule = 'news'; if (!['notice', 'warning', 'urgent'].includes(f.level)) f.level = 'notice'; }
  return d;
}
