// Meera's demo rebalancing strategy (educational simulation, not investment advice).
//
// Idea in one line: keep money in stocks that are rising steadily, exit stocks that break
// down (trailing stop-loss), and lean harder into a clear leader ("bull-run mode"), with a
// cap so no single stock can take everything.

export const DEFAULTS = {
  stopPct: 6,        // trailing stop: exit if price falls this % from its 1-month high
  maxWeight: 40,     // max % of the portfolio in one stock
  bullMode: true,    // concentrate harder in clear leaders
  minTradePct: 5,    // ignore small reshuffles (< this % of portfolio) to avoid over-trading
  rebalanceEvery: 5, // replay: rebalance every N trading days (5 = weekly)
  costPct: 0.1,      // replay: brokerage + charges per trade, % of trade value
};

const ret = (c, i, n) => (i - n >= 0 && c[i - n] ? c[i] / c[i - n] - 1 : null);

// Momentum metrics using only data up to index i (no peeking into the future)
export function metricsAt(closes, i) {
  if (i < 25) return null;
  const c = closes;
  const r5 = ret(c, i, 5), r21 = ret(c, i, 21);
  const r63 = ret(c, i, Math.min(63, i)) ?? r21;
  const daily = [];
  for (let k = Math.max(1, i - 20); k <= i; k++) daily.push(c[k] / c[k - 1] - 1);
  const mean = daily.reduce((a, b) => a + b, 0) / daily.length;
  const vol = Math.sqrt(daily.reduce((a, b) => a + (b - mean) ** 2, 0) / daily.length) * Math.sqrt(21);
  let peak = 0;
  for (let k = Math.max(0, i - 20); k <= i; k++) peak = Math.max(peak, c[k]);
  const dd = c[i] / peak - 1; // drawdown from 1-month high (<= 0)
  const n50 = Math.min(50, i + 1);
  const sma50 = c.slice(i - n50 + 1, i + 1).reduce((a, b) => a + b, 0) / n50;
  const trendUp = c[i] >= sma50;
  // risk-adjusted momentum: blended return divided by volatility
  let score = (0.2 * r5 + 0.35 * r21 + 0.45 * r63) / Math.max(vol, 0.02);
  if (!trendUp) score -= 0.5;
  return { r5, r21, r63, vol, dd, trendUp, score, price: c[i] };
}

// Target weights (0..1 per symbol, remainder = cash)
export function targetWeights(metrics, opts = DEFAULTS) {
  const o = { ...DEFAULTS, ...opts };
  const syms = Object.keys(metrics);
  const stopped = new Set(syms.filter((s) => metrics[s] && metrics[s].dd * 100 <= -o.stopPct));
  const eligible = syms.filter((s) => metrics[s] && !stopped.has(s) && metrics[s].score > 0);
  const w = Object.fromEntries(syms.map((s) => [s, 0]));
  if (!eligible.length) return { weights: w, stopped, bull: null };

  const sorted = [...eligible].sort((a, b) => metrics[b].score - metrics[a].score);
  const top = metrics[sorted[0]].score, second = sorted[1] ? metrics[sorted[1]].score : 0;
  const bull = o.bullMode && sorted.length > 1 && top > 1.8 * Math.max(second, 0.01) ? sorted[0] : null;
  const power = o.bullMode ? 2 : 1;
  let raw = Object.fromEntries(eligible.map((s) => [s, metrics[s].score ** power]));

  // normalise, then enforce the per-stock cap and spread the excess
  const cap = o.maxWeight / 100;
  let free = [...eligible], budget = 1;
  for (let guard = 0; guard < 10 && free.length; guard++) {
    const sum = free.reduce((a, s) => a + raw[s], 0);
    let over = false;
    for (const s of free) {
      const share = (raw[s] / sum) * budget;
      if (share > cap) { w[s] = cap; over = true; }
    }
    if (!over) { free.forEach((s) => (w[s] = (raw[s] / sum) * budget)); break; }
    budget = 1 - eligible.filter((s) => w[s] === cap).reduce((a) => a + cap, 0);
    free = free.filter((s) => w[s] !== cap);
    if (!free.length) break; // everything capped: remainder stays in cash
  }
  return { weights: w, stopped, bull };
}

const pct = (x, d = 1) => (x == null ? "n/a" : `${x >= 0 ? "+" : ""}${(x * 100).toFixed(d)}%`);
const inr = (n) => "₹" + Math.round(n).toLocaleString("en-IN");

// Turn target weights into concrete moves: "sell X of A → buy Y of B"
export function buildPlan(holdings, metrics, opts = DEFAULTS, cash = 0) {
  const o = { ...DEFAULTS, ...opts };
  const syms = holdings.map((h) => h.symbol);
  const price = Object.fromEntries(holdings.map((h) => [h.symbol, metrics[h.symbol]?.price ?? h.price]));
  const value = holdings.reduce((a, h) => a + h.qty * (price[h.symbol] || 0), 0) + cash;
  const { weights, stopped, bull } = targetWeights(
    Object.fromEntries(syms.map((s) => [s, metrics[s]])), o
  );

  const rows = holdings.map((h) => {
    const p = price[h.symbol] || 0;
    const m = metrics[h.symbol];
    const curVal = h.qty * p;
    const tgtQty = p ? Math.floor((weights[h.symbol] * value) / p) : h.qty;
    let delta = tgtQty - h.qty;
    // skip small trims/top-ups, but always complete a full exit (stop-loss or weak momentum)
    const fullExit = weights[h.symbol] === 0 && h.qty > 0;
    if (Math.abs(delta * p) < (o.minTradePct / 100) * value && !fullExit) delta = 0;
    let reason, tag;
    if (!m) { reason = "Not enough price history"; tag = "hold"; delta = 0; }
    else if (stopped.has(h.symbol)) { reason = `Stop-loss hit: ${pct(m.dd)} from its 1-month high (limit −${o.stopPct}%)`; tag = "stop"; }
    else if (bull === h.symbol) { reason = `Bull run leader: 1M ${pct(m.r21)}, 3M ${pct(m.r63)} — far ahead of the rest`; tag = "bull"; }
    else if (m.score <= 0) { reason = `Weak momentum: 1M ${pct(m.r21)}, 3M ${pct(m.r63)}${m.trendUp ? "" : ", below 50-day average"}`; tag = "weak"; }
    else if (delta > 0) { reason = `Strong momentum: 1W ${pct(m.r5)}, 1M ${pct(m.r21)}, 3M ${pct(m.r63)}`; tag = "strong"; }
    else if (delta < 0) { reason = `Overweight vs its momentum — trimming to ${Math.round(weights[h.symbol] * 100)}%`; tag = "trim"; }
    else { reason = `On target (${Math.round(weights[h.symbol] * 100)}% of portfolio)`; tag = "hold"; }
    return {
      symbol: h.symbol, name: h.name, price: p, qty: h.qty, curVal, curW: value ? curVal / value : 0,
      tgtW: weights[h.symbol], tgtQty: h.qty + delta, delta, tradeVal: delta * p, reason, tag, m,
    };
  });

  // pair sells with buys so it reads as "move money from A to B"
  const sells = rows.filter((r) => r.delta < 0).map((r) => ({ ...r, left: -r.tradeVal })).sort((a, b) => b.left - a.left);
  if (cash > 1) sells.push({ symbol: "CASH", tag: "cash", left: cash }); // idle cash can fund buys too
  const buys = rows.filter((r) => r.delta > 0).map((r) => ({ ...r, left: r.tradeVal })).sort((a, b) => b.left - a.left);
  const moves = [];
  let si = 0, bi = 0;
  while (si < sells.length && bi < buys.length) {
    const amt = Math.min(sells[si].left, buys[bi].left);
    if (amt > Math.max(500, value * 0.005)) moves.push({ from: sells[si].symbol, to: buys[bi].symbol, amount: amt, fromTag: sells[si].tag, toTag: buys[bi].tag });
    sells[si].left -= amt; buys[bi].left -= amt;
    if (sells[si].left <= 1) si++;
    if (buys[bi].left <= 1) bi++;
  }
  sells.slice(si).forEach((s) => s.left > Math.max(500, value * 0.005) && s.symbol !== "CASH" && moves.push({ from: s.symbol, to: "CASH", amount: s.left, fromTag: s.tag, toTag: "cash" }));

  const cashAfter = value - rows.reduce((a, r) => a + r.tgtQty * r.price, 0);
  const name = (x) => (x === "CASH" ? "cash" : x.replace(/\.(NS|BO)$/, ""));
  const summary = !moves.length
    ? "Your portfolio already matches Meera's momentum plan. No moves needed right now."
    : moves.map((mv) => `Move ${inr(mv.amount)} from ${name(mv.from)} to ${mv.to === "CASH" ? "cash (safety)" : name(mv.to)}`).join("; ");
  return { rows, moves, value, cashAfter, bull, summary };
}

// ---------------- Time Machine replay ----------------
// series: { SYM: [{t, c}] }, startDate (ms). Both portfolios start with the same holdings
// bought at the start-date price. "You" holds; Meera rebalances every N days using only past data.
export function simulate(series, holdings, startMs, opts = DEFAULTS, bench = null) {
  const o = { ...DEFAULTS, ...opts };
  const syms = holdings.map((h) => h.symbol).filter((s) => series[s]?.length);
  if (!syms.length) return null;
  const day = (t) => new Date(t + 5.5 * 3600e3).toISOString().slice(0, 10);
  // align on dates that every stock has
  const maps = Object.fromEntries(syms.map((s) => [s, new Map(series[s].map((p) => [day(p.t), p.c]))]));
  let dates = [...maps[syms[0]].keys()].filter((d) => syms.every((s) => maps[s].has(d))).sort();
  const closes = Object.fromEntries(syms.map((s) => [s, dates.map((d) => maps[s].get(d))]));
  const startDay = day(startMs);
  let i0 = dates.findIndex((d) => d >= startDay);
  if (i0 < 0) return null;
  i0 = Math.max(i0, 30); // need some history for momentum
  const benchMap = bench ? new Map(bench.map((p) => [day(p.t), p.c])) : null;

  const qty0 = Object.fromEntries(holdings.filter((h) => syms.includes(h.symbol)).map((h) => [h.symbol, h.qty]));
  const value = (q, i, cash = 0) => syms.reduce((a, s) => a + (q[s] || 0) * closes[s][i], cash);
  const startVal = value(qty0, i0);
  let mq = { ...qty0 }, cash = 0, trades = 0, costs = 0;
  const events = [], points = [];
  const b0 = benchMap?.get(dates[i0]);

  for (let i = i0; i < dates.length; i++) {
    if ((i - i0) % o.rebalanceEvery === 0) {
      const m = Object.fromEntries(syms.map((s) => [s, metricsAt(closes[s], i)]));
      const tot = value(mq, i, cash);
      const { weights, stopped, bull } = targetWeights(m, o);
      const sells = [], buys = [];
      for (const s of syms) {
        const p = closes[s][i];
        const tq = Math.floor((weights[s] * tot) / p);
        const d = tq - (mq[s] || 0);
        if (Math.abs(d * p) < (o.minTradePct / 100) * tot && !(weights[s] === 0 && mq[s] > 0)) continue;
        if (d < 0) sells.push({ s, d, p, why: stopped.has(s) ? `stop-loss ${pct(m[s].dd)}`
          : (m[s]?.score ?? 0) <= 0 ? `momentum fading, 1M ${pct(m[s]?.r21)}` : `trimmed to ${Math.round(weights[s] * 100)}%` });
        if (d > 0) buys.push({ s, d, p, why: bull === s ? `bull run, 3M ${pct(m[s].r63)}` : `momentum, 1M ${pct(m[s]?.r21)} / 3M ${pct(m[s]?.r63)}` });
      }
      for (const x of sells) { const v = -x.d * x.p; cash += v - v * o.costPct / 100; costs += v * o.costPct / 100; mq[x.s] += x.d; trades++; }
      for (const x of buys) {
        const afford = Math.min(x.d, Math.floor(cash / (x.p * (1 + o.costPct / 100))));
        if (afford <= 0) continue;
        const v = afford * x.p; cash -= v + v * o.costPct / 100; costs += v * o.costPct / 100; mq[x.s] = (mq[x.s] || 0) + afford; trades++;
        x.d = afford;
      }
      if (sells.length || buys.some((b) => b.d > 0)) {
        const stops = sells.filter((x) => x.why.startsWith("stop")).map((x) => `${shortSym(x.s)} ${x.why.replace("stop-loss ", "")}`);
        const exits = sells.filter((x) => x.why.startsWith("momentum")).map((x) => shortSym(x.s));
        const trims = sells.filter((x) => x.why.startsWith("trimmed")).map((x) => shortSym(x.s));
        const ins = buys.filter((b) => b.d > 0).map((x) => (x.s === bull ? `🐂 ${shortSym(x.s)}` : shortSym(x.s)));
        const parts = [
          stops.length && `🛑 Stop-loss ${stops.join(", ")}`,
          exits.length && `📉 Exit ${exits.join(", ")}`,
          trims.length && `✂️ Trim ${trims.join(", ")}`,
        ].filter(Boolean);
        events.push({
          i: i - i0, date: dates[i],
          text: [parts.join(" · "), ins.length && `🚀 Into ${ins.join(", ")}`].filter(Boolean).join("  →  ") || "Rebalanced",
          detail: [...sells, ...buys.filter((b) => b.d > 0)].map((x) => `${shortSym(x.s)}: ${x.why}`).join("; "),
          kind: sells.some((x) => x.why.startsWith("stop")) ? "stop" : buys.some((b) => b.d > 0 && b.s === bull) ? "bull" : "move",
          stops: sells.filter((x) => x.why.startsWith("stop")).map((x) => shortSym(x.s)),
        });
      }
    }
    const b = benchMap?.get(dates[i]);
    points.push({
      i: i - i0, date: dates[i],
      you: value(qty0, i), meera: value(mq, i, cash),
      bench: b && b0 ? (startVal * b) / b0 : null,
    });
  }
  const last = points[points.length - 1];
  const maxDD = (key) => { let pk = 0, dd = 0; points.forEach((p) => { pk = Math.max(pk, p[key]); dd = Math.min(dd, p[key] / pk - 1); }); return dd; };
  return {
    startVal, points, events, trades, costs,
    result: {
      you: last.you / startVal - 1, meera: last.meera / startVal - 1,
      bench: last.bench ? last.bench / startVal - 1 : null,
      ddYou: maxDD("you"), ddMeera: maxDD("meera"),
    },
    finalQty: mq, cash,
  };
}

export const shortSym = (s = "") => s.replace(/\.(NS|BO)$/, "");
