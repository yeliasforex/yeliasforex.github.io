// Where the data comes from: the signed-in account, a local test backend (?dev=1), a shared link (?s=...), or sample data.
import { chartLoader } from './charts-remote.js';

const q = new URLSearchParams(location.search);
export const DEV = q.has('dev') && /^(127\.0\.0\.1|localhost)$/.test(location.hostname);
export const SHARE = q.get('s');
// the owner opens a customer's journal from Admin > Journal: ?view=<user id>. Read only; the database checks the owner.
export const VIEW = /^[0-9a-f-]{36}$/i.test(q.get('view') || '') ? q.get('view') : null;
const READS = { journal_data: 1, journal_contexts: 1, journal_htf: 1, journal_bars_get: 1 };
function viewAs(rpc) {
  let who = null;
  const call = async (fn, a) => {
    if (fn === 'journal_accounts_list' || fn === 'journal_plan_me') { who = who || await rpc('admin_journal_accounts', { p_user: VIEW }); return fn === 'journal_accounts_list' ? who : { ...who.plan, tier: who.tier, plans: [], orders: [] }; }
    if (READS[fn]) return rpc('admin_' + fn, a);
    throw new Error('Read only: this is a customer journal.');
  };
  call.who = () => who; return call;
}

const loadScript = src => new Promise((ok, no) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = no; document.head.appendChild(s); });

async function devRpc(fn, args, signedIn = true) {
  const r = await fetch('/rest/v1/rpc/' + fn, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(signedIn ? { Authorization: 'Bearer dev-user' } : {}) }, body: JSON.stringify(args || {}) });
  const out = await r.json(); if (!r.ok) throw new Error(out?.message || 'request failed'); return out;
}

export async function connect() {
  if (DEV && VIEW) { const v = viewAs((fn, a) => devRpc(fn, a)); return { signedIn: true, rpc: v, anon: v, view: VIEW, who: v.who, signIn: null }; }
  if (DEV) return { signedIn: !SHARE, rpc: (fn, a) => devRpc(fn, a), anon: (fn, a) => devRpc(fn, a, false), signIn: () => {} };
  // on the website the journal lives in /journal/ and uses the site's own sign-in
  try {
    if (!/^(127\.0\.0\.1|localhost)$/.test(location.hostname)) await loadScript('../app.js');
  } catch (e) { /* not on the website: sample data only */ }
  const gte = window.gte;
  if (!gte?.client) return { signedIn: false, offline: true, rpc: async () => { throw new Error('Sign-in is available on the website'); }, anon: async () => { throw new Error('Not connected'); }, signIn: null };
  const sb = await gte.client(), session = await gte.session();
  const plain = async (fn, a) => { const { data, error } = await sb.rpc(fn, a); if (error) throw new Error(error.message); return data; };
  // a chart kept in file storage comes back as a file name: fetch it through the journal-charts function
  const chart = chartLoader({ invoke: async body => { const { data, error } = await sb.functions.invoke('journal-charts', { body }); if (error) throw new Error(error.message); return data; } });
  const rpc = async (fn, a) => { const r = await plain(fn, a); return fn === 'journal_bars_get' && r && !r.bars && r.remote ? (await chart(a.p_acc, a.p_position)) || r : r; };
  if (VIEW && session) { const v = viewAs(rpc); return { signedIn: true, rpc: v, anon: v, view: VIEW, who: v.who, signIn: null, site: true }; }
  return { signedIn: !!session, rpc, anon: rpc, signIn: () => { location.href = '../signin.html?next=journal.html'; }, site: true };
}
