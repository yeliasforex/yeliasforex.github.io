// GTE Auto Journal - the personal coach, trade stories, day replay figures and the challenge tracker.
// Pure functions. coach() is mirrored by JCoachAt() in ea/GTEJ_Core.mqh and the two are compared by the tests.
// Everything describes the trader's own past. Nothing here predicts the market.
import { net, rOf, dayKey, hourOf, sessionOf, mean, sum, median, seeded, counts, RULE_INFO } from './engine.js';

// A situation counts only if it differs from the usual by `gap` R and by `sure` standard errors; `strong` counts double.
export const COACH = { minHistory: 20, minFactor: 10, gap: 0.2, sure: 2, strong: 3 };
const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const weekday = (ts, tz) => new Date((ts + tz * 60) * 1000).getUTCDay();
const hand = trades => trades.filter(t => t.source !== 'ea').sort((a, b) => a.open_time - b.open_time || a.position_id - b.position_id);
const ordinal = k => k >= 6 ? '6th or later' : ['1st', '2nd', '3rd', '4th', '5th'][k - 1];
const waitBand = s => s < 300 ? 0 : s < 900 ? 1 : s < 3600 ? 2 : 3;
export const WAITS = ['under 5 min', '5 to 15 min', '15 to 60 min', 'over an hour'];

// for every hand-made trade: its number that day and what was already known about the trade before it
function describe(list, tz) {
  const closes = list.filter(t => t.close_time != null).sort((a, b) => a.close_time - b.close_time);
  const seen = new Map(); let i = 0, prev = null;
  return list.map(t => {
    while (i < closes.length && closes[i].close_time <= t.open_time) prev = closes[i++];
    const day = dayKey(t.open_time, tz), number = (seen.get(day) || 0) + 1; seen.set(day, number);
    let after = null;
    if (prev && dayKey(prev.close_time, tz) === day) { const v = net(prev); if (v < 0) after = 'L' + waitBand(t.open_time - prev.close_time); else if (v > 0) after = 'W'; }
    return { t, number, after };
  });
}

// the record in situations like the one at time `at`, using only trades already closed by then
export function coach(trades, at, tz = 0) {
  const list = hand(trades), rows = describe(list, tz), hist = rows.filter(x => x.t.close_time != null && x.t.close_time <= at && rOf(x.t) !== null);
  const day = dayKey(at, tz), number = list.filter(t => t.open_time < at && dayKey(t.open_time, tz) === day).length + 1;
  let prev = null; for (const t of list) if (t.close_time != null && t.close_time <= at && (!prev || t.close_time >= prev.close_time)) prev = t;
  let after = null; if (prev && dayKey(prev.close_time, tz) === day) { const v = net(prev); if (v < 0) after = 'L' + waitBand(at - prev.close_time); else if (v > 0) after = 'W'; }
  const base = hist.length ? mean(hist.map(x => rOf(x.t))) : 0;
  const sd = hist.length > 1 ? Math.sqrt(sum(hist.map(x => (rOf(x.t) - base) ** 2)) / (hist.length - 1)) : 0;
  const factor = (key, label, match) => {
    const m = hist.filter(match), rs = m.map(x => rOf(x.t)), avg = rs.length ? mean(rs) : 0;
    const se = rs.length ? sd / Math.sqrt(rs.length) : 0, bar = Math.max(COACH.gap, COACH.sure * se);
    const verdict = rs.length < COACH.minFactor ? 'few' : avg < 0 && avg <= base - bar ? 'against' : avg > 0 && avg >= base + bar ? 'for' : 'neutral';
    const strong = verdict === 'against' && base - avg >= COACH.strong * se;
    return { key, label, n: rs.length, avg, strong, winRate: rs.length ? rs.filter(r => r > 0).length / rs.length : null, verdict, ids: m.map(x => x.t.position_id) };
  };
  const n6 = Math.min(number, 6), hr = hourOf(at, tz), wd = weekday(at, tz);
  const factors = [factor('number', `${ordinal(n6)} trade of the day`, x => Math.min(x.number, 6) === n6)];
  if (after) factors.push(factor('after', after === 'W' ? 'Straight after a win' : `Re-entry ${WAITS[+after[1]]} after a loss`, x => x.after === after));
  factors.push(factor('hour', `Entries around ${String(hr).padStart(2, '0')}:00`, x => hourOf(x.t.open_time, tz) === hr));
  factors.push(factor('weekday', `${WEEKDAYS[wd]}s`, x => weekday(x.t.open_time, tz) === wd));
  const against = sum(factors.map(f => f.verdict === 'against' ? (f.strong ? 2 : 1) : 0));
  const level = hist.length < COACH.minHistory ? -1 : against >= 2 ? 2 : against;
  return { level, history: hist.length, base, number, factors };
}

export const coachHeadline = c => c.level < 0 ? `Your coach starts after ${COACH.minHistory} closed trades with a stop`
  : c.level === 2 ? 'Your record is clearly against a trade right now' : c.level === 1 ? 'One part of your record is against a trade right now' : 'Nothing in your record argues against a trade right now';

// ---------- one trade told in sentences ----------
const mins = s => s < 90 ? `${Math.round(s)} seconds` : s < 5400 ? `${Math.round(s / 60)} minutes` : s < 129600 ? `${(s / 3600).toFixed(1)} hours` : `${Math.round(s / 86400)} days`;
export function story(trades, t, flags, tz = 0, fmt = v => v.toFixed(2)) {
  const out = [], list = hand(trades), r = rOf(t), n = net(t), own = flags.filter(f => f.position_id === t.position_id && counts(f));
  const say = (tone, text) => out.push({ tone, text });
  if (t.source === 'ea') say('', 'An automated program placed this trade.');
  else {
    const row = describe(list, tz).find(x => x.t.position_id === t.position_id);
    let prev = null; for (const p of list) if (p !== t && p.close_time != null && p.close_time <= t.open_time && (!prev || p.close_time >= prev.close_time)) prev = p;
    let start = `Your ${row.number === 1 ? 'first' : row.number < 6 ? ordinal(row.number) : row.number + 'th'} trade of the day, in the ${sessionOf(t.open_time)} session.`;
    if (prev && dayKey(prev.close_time, tz) === dayKey(t.open_time, tz) && net(prev) !== 0 && net(prev) !== null) start += ` Opened ${mins(t.open_time - prev.close_time)} after a ${net(prev) < 0 ? 'loss' : 'win'} of ${fmt(Math.abs(net(prev)))}.`;
    say(own.some(f => ['revenge', 'tilt', 'overtrading'].includes(f.rule)) ? 'bad' : '', start);
    const usual = median(list.filter(p => p.open_time < t.open_time).slice(-50).map(p => p.lots));
    if (usual) { const k = t.lots / usual; if (k >= 1.4) say('bad', `Size was ${k.toFixed(1)} times your usual.`); else if (k <= 0.7) say('', 'Size was smaller than your usual.'); else say('good', 'Size was in your usual range.'); }
  }
  if (!t.sl_open && !t.found_late) say('bad', t.sl_last ? 'It was opened without a stop; one was added later.' : 'It had no stop, so the possible loss had no limit.');
  else if (own.some(f => f.rule === 'stop_widened')) say('bad', 'The stop was moved further away while the trade was open.');
  else if (t.sl_open) say('good', 'A stop was set and never moved further away.');
  if (t.risk_money > 0 && t.mfe_money != null && t.mae_money != null) say('', `While open it was at best ${(Math.max(0, t.mfe_money) / t.risk_money).toFixed(1)}R ahead and at worst ${(Math.abs(Math.min(0, t.mae_money)) / t.risk_money).toFixed(1)}R behind.`);
  if (t.close_time == null) say('', 'It is still open.');
  else {
    const how = t.close_reason === 'tp' ? 'by its target' : t.close_reason === 'sl' ? 'by its stop' : t.close_reason === 'so' ? 'by a stop-out' : t.manual_close ? 'by hand' : '';
    say(n > 0 || (n == null && r > 0) ? 'good' : 'bad', `Closed ${how ? how + ' ' : ''}after ${mins(t.close_time - t.open_time)}${n != null ? ` for ${n < 0 ? '-' : '+'}${fmt(Math.abs(n))}` : ''}${r != null ? ` (${r > 0 ? '+' : ''}${r.toFixed(2)}R)` : ''}.`);
    if (r != null && r < -1.15) say('bad', 'It lost more than the risk you planned.');
    if (n > 0 && own.length) say('', 'It made money, but the habit behind it is the same one that costs you elsewhere.');
  }
  for (const f of own) if (!['stop_widened', 'no_stop'].includes(f.rule)) say(f.level === 'notice' ? '' : 'bad', `${RULE_INFO[f.rule].name}: ${f.evidence || RULE_INFO[f.rule].tip}`);
  return out;
}

// ---------- one day, step by step ----------
export function daySteps(trades, flags, day, tz = 0) {
  const list = trades.filter(t => dayKey(t.open_time, tz) === day), steps = [];
  const money = list.every(t => t.close_time == null || net(t) !== null);
  for (const t of list) {
    const own = flags.filter(f => f.position_id === t.position_id && counts(f));
    steps.push({ at: t.open_time, kind: 'open', t, flags: own.filter(f => !RULE_INFO[f.rule]?.outcome) });
    if (t.close_time != null) steps.push({ at: t.close_time, kind: 'close', t, flags: own.filter(f => RULE_INFO[f.rule]?.outcome), value: money ? net(t) : (rOf(t) ?? 0) });
  }
  steps.sort((a, b) => a.at - b.at || (a.kind === 'close' ? -1 : 1));
  let total = 0, peak = 0; for (const s of steps) { if (s.kind === 'close') total += s.value; peak = Math.max(peak, total); s.total = total; s.peak = peak; }
  return { money, steps, total, peak, trades: list.length, flagged: list.filter(t => flags.some(f => f.position_id === t.position_id && counts(f))).length };
}

// ---------- challenge tracker (closed results only) ----------
export const CHALLENGE = { start: null, balance: null, target: 10, daily: 5, total: 10, minDays: 4, trailing: false };
export function challenge(trades, cfg, balanceNow, now, tz = 0) {
  const c = { ...CHALLENGE, ...cfg };
  const closed = trades.filter(t => t.close_time != null && net(t) !== null && (!c.start || dayKey(t.close_time, tz) >= c.start)).sort((a, b) => a.close_time - b.close_time);
  const start = c.balance > 0 ? c.balance : (balanceNow > 0 ? balanceNow - sum(closed.map(net)) : 10000);
  const goal = start * c.target / 100, dayMax = start * c.daily / 100, allMax = start * c.total / 100;
  let eq = start, peak = start, day = null, dayStart = start, worstDay = 0, worstFall = 0, breach = null, reached = null; const days = new Set(), curve = [];
  for (const t of closed) {
    const d = dayKey(t.close_time, tz); if (d !== day) { day = d; dayStart = eq; }
    days.add(d); eq += net(t); peak = Math.max(peak, eq);
    const dayLoss = dayStart - eq, fall = (c.trailing ? peak : start) - eq;
    worstDay = Math.max(worstDay, dayLoss); worstFall = Math.max(worstFall, fall);
    if (!breach && c.daily > 0 && dayLoss >= dayMax - 1e-9) breach = { day: d, rule: 'daily loss limit', id: t.position_id };
    if (!breach && c.total > 0 && fall >= allMax - 1e-9) breach = { day: d, rule: c.trailing ? 'trailing loss limit' : 'total loss limit', id: t.position_id };
    if (!breach && !reached && eq - start >= goal - 1e-9 && days.size >= c.minDays) reached = d;
    curve.push([t.close_time, eq]);
  }
  const today = dayKey(now, tz), todayLoss = day === today ? Math.max(0, dayStart - eq) : 0;
  const floor = (c.trailing ? peak : start) - allMax;
  const status = reached ? 'passed' : breach ? 'failed' : 'running';
  return { cfg: c, start, equity: eq, profit: eq - start, goal, dayMax, allMax, worstDay, worstFall, days: days.size, breach: reached ? null : breach, reached, status, curve, floor,
    dayRoom: Math.max(0, Math.min(dayMax - todayLoss, eq - floor)), totalRoom: Math.max(0, eq - floor), trades: closed.length };
}

// Replays the trader's own results in random order many times: how often is the target met before a limit breaks?
export function passOdds(trades, state, { risk = 1, runs = 1500, maxDays = 120, seed = 5 } = {}) {
  const hist = trades.filter(t => t.close_time != null && rOf(t) !== null), rs = hist.map(rOf);
  if (rs.length < 30 || state.status !== 'running') return null;
  const byDay = new Map(); for (const t of hist) { const d = dayKey(t.close_time); byDay.set(d, (byDay.get(d) || 0) + 1); }
  const perDay = [...byDay.values()], rnd = seeded(seed), pick = a => a[Math.floor(rnd() * a.length)], c = state.cfg, stake = state.start * risk / 100;
  let pass = 0, fail = 0; const passDays = [];
  for (let k = 0; k < runs; k++) {
    let eq = state.equity, peak = Math.max(state.equity, state.floor + state.allMax), days = state.days, done = false;
    for (let d = 1; d <= maxDays && !done; d++) {
      const dayStart = eq, n = pick(perDay); days++;
      for (let i = 0; i < n && !done; i++) {
        eq += stake * pick(rs); peak = Math.max(peak, eq);
        if ((c.daily > 0 && dayStart - eq >= state.dayMax) || (c.total > 0 && (c.trailing ? peak : state.start) - eq >= state.allMax)) { fail++; done = true; }
        else if (eq - state.start >= state.goal && days >= c.minDays) { pass++; passDays.push(d); done = true; }
      }
    }
  }
  return { risk, pass: pass / runs, fail: fail / runs, open: 1 - (pass + fail) / runs, days: median(passDays), n: rs.length };
}
