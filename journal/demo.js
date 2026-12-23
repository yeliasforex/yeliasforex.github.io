// Clearly-labelled sample data for new visitors. Generated, not real results.
import { seeded } from './engine.js';

export function demoData(now = Math.floor(Date.now() / 1000), seed = 11) {
  const rnd = seeded(seed), pick = a => a[Math.floor(rnd() * a.length)];
  const trades = [], events = [], bars = {}, hourly = {}; let id = 90000, balance = 10000;
  const today = Math.floor(now / 86400) * 86400;
  for (let d = 62; d >= 0; d--) {
    const day = today - d * 86400, wd = new Date(day * 1000).getUTCDay(); if (wd === 0 || wd === 6) continue;
    const bad = rnd() < 0.2, n = bad ? 7 + Math.floor(rnd() * 6) : 1 + Math.floor(rnd() * 4);
    let clock = day + (7 + rnd() * 2) * 3600, lastLoss = false, lossRun = 0;
    for (let i = 0; i < n; i++) {
      const revenge = bad && lastLoss && rnd() < 0.55;
      clock += revenge ? 60 + rnd() * 360 : 1500 + rnd() * (bad ? 2400 : 7200);
      const ea = !bad && rnd() < 0.22, symbol = rnd() < 0.82 ? 'XAUUSD' : 'EURUSD', gold = symbol === 'XAUUSD';
      const dir = rnd() < 0.55 ? 1 : -1, base = gold ? 4050 + Math.sin(d / 6) * 90 + rnd() * 20 : 1.09 + rnd() * 0.02, unit = gold ? 1 : 0.0001 * 1.2;
      const lots = +(revenge ? 0.2 + rnd() * 0.15 : 0.08 + rnd() * 0.05 + (bad && lossRun >= 3 ? lossRun * 0.04 : 0)).toFixed(2);
      const riskDist = (gold ? 5 + rnd() * 4 : 14 + rnd() * 8) * unit, mpp = gold ? 100 : 100000;
      const noStop = !ea && bad && rnd() < 0.09, widen = !ea && !noStop && rnd() < (bad ? 0.18 : 0.04);
      const win = rnd() < (revenge || bad ? 0.30 : 0.53);
      const r = win ? 0.4 + rnd() * 1.8 : widen ? -1.3 - rnd() * 0.8 : noStop ? -1.2 - rnd() * 1.6 : -0.55 - rnd() * 0.45;
      const manual = !ea ? rnd() < 0.4 : rnd() < 0.3, hold = Math.floor((win ? 420 + rnd() * 2600 : (widen || noStop) ? 5200 + rnd() * 5000 : 300 + rnd() * 2000));
      const open = Math.floor(clock), close = open + hold; if (close > now - 120) break;
      const op = +base.toFixed(gold ? 2 : 5), cp = +(op + dir * r * riskDist).toFixed(gold ? 2 : 5), sl = +(op - dir * riskDist).toFixed(gold ? 2 : 5), tp = +(op + dir * 2 * riskDist).toFixed(gold ? 2 : 5);
      const risk = +(riskDist * mpp * lots).toFixed(2), profit = +(r * risk).toFixed(2), commission = -+(lots * 7).toFixed(2);
      const slLast = noStop ? null : widen ? +(sl - dir * riskDist * 0.9).toFixed(gold ? 2 : 5) : sl;
      id++;
      trades.push({ position_id: id, symbol, dir, lots, open_time: open, close_time: close, open_price: op, close_price: cp, sl_open: noStop ? null : sl, sl_last: slLast, tp,
        profit, commission, swap: 0, risk_money: noStop ? null : risk, mfe_money: +((r > 0 ? r + rnd() * 0.9 : rnd() * 1.3) * risk).toFixed(2), mae_money: +(Math.min(r, -rnd() * 0.7) * risk).toFixed(2),
        spread_points: Math.round(gold ? 12 + rnd() * 14 : 2 + rnd() * 6), slip_points: Math.round(rnd() * 5 - 1), source: ea ? 'ea' : (rnd() < 0.18 ? 'mobile' : 'desktop'), magic: ea ? 261101 + (id % 3) : 0,
        close_reason: manual ? 'client' : win ? 'tp' : 'sl', manual_close: manual, news_event: !ea && rnd() < 0.05 ? 'USD Non-Farm Payrolls' : null });
      events.push({ position_id: id, at: open, kind: 'entry', price: op, value: lots });
      if (!noStop) events.push({ position_id: id, at: open + 2, kind: 'sl', price: null, value: sl });
      if (widen) events.push({ position_id: id, at: open + Math.floor(hold * 0.45), kind: 'sl', price: null, value: slLast });
      events.push({ position_id: id, at: close, kind: 'exit', price: cp, value: profit });
      bars[id] = path(rnd, open, close, op, cp, riskDist, dir, gold ? 2 : 5);
      hourly[id] = hours(seeded(id + 7), bars[id], gold ? 5.5 : 0.0011, gold ? 2 : 5);
      trades.at(-1).context = picture(seeded(id), op, dir, gold ? 5.5 : 0.0011, open);
      balance += profit + commission; lastLoss = profit < 0; lossRun = lastLoss ? lossRun + 1 : 0; clock = close;
    }
  }
  return { demo: true, now, account: { name: 'Sample account', balance: +balance.toFixed(2), currency: 'USD', demo: true }, rules: { maxTrades: 6, maxDailyLossPct: 3, maxRiskPct: 3, maxDrawdownPct: 40 }, trades, events, flags: [], bars, htf: hourly };
}

// made-up hourly bars around the trade that agree with its one-minute bars where they overlap
function hours(r, minute, atr, digits) {
  const own = new Map(); for (const b of minute) { const t = b[0] - b[0] % 3600, g = own.get(t); if (!g) own.set(t, [t, b[1], b[2], b[3], b[4]]); else { g[2] = Math.max(g[2], b[2]); g[3] = Math.min(g[3], b[3]); g[4] = b[4]; } }
  const mid = [...own.values()], step = (from, t, back) => { const c = from + (r() - 0.5) * atr * 1.4, o = back ? c : from, close = back ? from : c; return [t, +o.toFixed(digits), +(Math.max(o, close) + r() * atr * 0.5).toFixed(digits), +(Math.min(o, close) - r() * atr * 0.5).toFixed(digits), +close.toFixed(digits)]; };
  const before = []; let p = mid[0][1]; for (let i = 1; i <= 96; i++) { const b = step(p, mid[0][0] - i * 3600, true); before.unshift(b); p = b[1]; }
  const after = []; p = mid.at(-1)[4]; for (let i = 1; i <= 24; i++) { const b = step(p, mid.at(-1)[0] + i * 3600, false); after.push(b); p = b[4]; }
  return [...before, ...mid, ...after];
}

// a made-up higher-timeframe picture, from its own random stream so the trades themselves do not change
function picture(r, price, dir, atr, at) {
  const t = () => { const x = r(); return x < 0.45 ? dir : x < 0.75 ? 0 : -dir; }, near = (a, b) => +(price + dir * atr * (a + r() * (b - a))).toFixed(5);
  const yesterday = near(-3, 1.5), floor = near(-3, -0.4), top = near(0.6, 4), asia = Math.floor(at % 86400 / 3600) >= 7 ? near(-2.5, 1) : null;
  const h = dir > 0 ? { ph: yesterday, pl: near(-6, -2.5), ah: asia, al: asia === null ? null : near(-4, -2.5) } : { pl: yesterday, ph: near(-6, -2.5), al: asia, ah: asia === null ? null : near(-4, -2.5) };
  return { v: 1, atr, h1: t(), h4: t(), d1: t(), ...h, th: Math.max(price, floor, top) , tl: Math.min(price, floor) - atr * r(), fl: dir > 0 ? floor : top, ft: 1 + Math.floor(r() * 3), ce: dir > 0 ? top : floor, ct: 1 + Math.floor(r() * 2),
    pull: +((r() - 0.5) * 3).toFixed(2), rsi: +(30 + r() * 40).toFixed(1), adr: +(0.3 + r() * 0.9).toFixed(2) };
}

// one-minute bars from 90 minutes before the entry to 60 minutes after the exit, passing through both prices
function path(rnd, open, close, op, cp, risk, dir, digits) {
  const start = open - 90 * 60, end = Math.min(close + 60 * 60, start + 599 * 60), out = [];
  let prev = op - dir * risk * (rnd() - 0.35) * 1.6;
  const t0 = Math.floor(start / 60) * 60;
  for (let t = t0; t <= end; t += 60) {
    let target;
    if (t < open) target = prev + (op - prev) / Math.max(1, (open - t) / 60);
    else if (t < close) target = prev + (cp - prev) / Math.max(1, (close - t) / 60);
    else target = prev;
    const noise = risk * 0.12, c = +((target) + (rnd() - 0.5) * noise).toFixed(digits), o = +prev.toFixed(digits);
    out.push([t, o, +(Math.max(o, c) + rnd() * noise * 0.6).toFixed(digits), +(Math.min(o, c) - rnd() * noise * 0.6).toFixed(digits), c]);
    prev = c;
  }
  return out;
}
