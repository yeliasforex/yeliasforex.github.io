// Replay charts that were moved to file storage: asked for in batches and kept in this browser,
// so the same chart is not fetched twice (the free storage allows a limited number of requests).
export function browserCache() {
  if (typeof indexedDB === 'undefined') return { get: async () => null, put: async () => {} };
  let open;
  const db = () => open || (open = new Promise((ok, no) => { const r = indexedDB.open('gtej_charts', 1); r.onupgradeneeded = () => r.result.createObjectStore('c'); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); }));
  const run = async (mode, fn) => { const d = await db(); return new Promise((ok, no) => { const t = d.transaction('c', mode), q = fn(t.objectStore('c')); t.oncomplete = () => ok(q?.result ?? null); t.onerror = () => no(t.error); }); };
  return { get: k => run('readonly', s => s.get(k)).catch(() => null), put: (k, v) => run('readwrite', s => s.put(v, k)).catch(() => {}) };
}

// invoke(body) calls the journal-charts function and returns its reply
export function chartLoader({ invoke, cache = browserCache(), size = 40, wait = 30 }) {
  const queues = new Map();
  async function flush(account) {
    const q = queues.get(account); queues.delete(account); if (!q) return;
    clearTimeout(q.timer);
    try {
      const r = await invoke({ action: 'get', account, positions: [...q.want.keys()] });
      for (const [position, waiting] of q.want) { const chart = r?.charts?.[position] || null; if (chart) cache.put(`${account}/${position}`, chart); waiting.forEach(w => w(chart)); }
    } catch (e) { for (const waiting of q.want.values()) waiting.forEach(w => w(null)); }      // a chart is extra: never break the screen
  }
  return async function get(account, position) {
    const kept = await cache.get(`${account}/${position}`); if (kept) return kept;
    return new Promise(done => {
      let q = queues.get(account); if (!q) { q = { want: new Map(), timer: setTimeout(() => flush(account), wait) }; queues.set(account, q); }
      const p = +position; if (!q.want.has(p)) q.want.set(p, []); q.want.get(p).push(done);
      if (q.want.size >= size) flush(account);
    });
  };
}
