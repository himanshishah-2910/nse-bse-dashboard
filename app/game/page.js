"use client";
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import SearchBox from "@/components/SearchBox";
import GameReplay from "@/components/GameReplay";
import { CountUp, Donut, Spark, PALETTE } from "@/components/GameBits";
import { DEFAULTS, metricsAt, buildPlan, shortSym } from "@/lib/strategy";

const KEY = "md_game_v1";
const PRESETS = {
  "Nifty heavyweights": ["RELIANCE", "TCS", "HDFCBANK", "INFY", "ICICIBANK", "ITC", "SBIN", "BHARTIARTL", "LT", "MARUTI"],
  "IT vs Banks": ["TCS", "INFY", "WIPRO", "HCLTECH", "TECHM", "HDFCBANK", "ICICIBANK", "SBIN", "AXISBANK", "KOTAKBANK"],
  "PSU & Defence mix": ["BEL", "HAL", "NTPC", "POWERGRID", "COALINDIA", "ONGC", "SBIN", "BHEL", "IRCTC", "GAIL"],
  "Consumer & Pharma": ["HINDUNILVR", "ITC", "NESTLEIND", "TITAN", "ASIANPAINT", "SUNPHARMA", "CIPLA", "DRREDDY", "DIVISLAB", "BRITANNIA"],
};
const inr = (v, d = 0) => (v == null || isNaN(v) ? "—" : "₹" + Number(v).toLocaleString("en-IN", { minimumFractionDigits: d, maximumFractionDigits: d }));
const pc = (v, d = 1) => (v == null || isNaN(v) ? "—" : `${v >= 0 ? "+" : ""}${(v * 100).toFixed(d)}%`);
const TAG = { stop: ["🛑", "Stop-loss"], weak: ["📉", "Weak"], trim: ["✂️", "Trim"], strong: ["🚀", "Strong"], bull: ["🐂", "Bull run"], hold: ["✅", "Hold"], cash: ["🛡️", "Cash"] };

function load() {
  try { return JSON.parse(localStorage.getItem(KEY)) || null; } catch { return null; }
}
function save(s) { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch {} }

export default function Game() {
  // portfolio: holdings [{symbol,name,qty,avg}], cash, capital (money put in)
  const [pf, setPf] = useState({ holdings: [], cash: 0, capital: 0 });
  const [loaded, setLoaded] = useState(false);
  const [quotes, setQuotes] = useState({});
  const [hist, setHist] = useState({});
  const [bench, setBench] = useState(null);
  const [opts, setOpts] = useState(DEFAULTS);
  const [form, setForm] = useState(null); // {symbol,name,qty,avg}
  const [audience, setAudience] = useState(false);
  const [applied, setApplied] = useState("");
  const [updated, setUpdated] = useState(null);

  useEffect(() => { const s = load(); if (s) setPf(s); setLoaded(true); }, []);
  useEffect(() => { if (loaded) save(pf); }, [pf, loaded]);
  useEffect(() => {
    document.body.classList.toggle("audience", audience);
    return () => document.body.classList.remove("audience");
  }, [audience]);

  const syms = pf.holdings.map((h) => h.symbol);
  const symKey = syms.join(",");

  // live prices every 30s
  useEffect(() => {
    if (!syms.length) return;
    let alive = true;
    const get = () => fetch(`/api/quote?symbols=${encodeURIComponent(symKey)}`).then((r) => r.json()).then((j) => {
      if (!alive) return;
      setQuotes((q) => ({ ...q, ...Object.fromEntries((j.quotes || []).filter((x) => !x.error).map((x) => [x.symbol, x])) }));
      setUpdated(new Date());
    }).catch(() => {});
    get();
    const id = setInterval(get, 30000);
    return () => { alive = false; clearInterval(id); };
  }, [symKey]);

  // 2 years of daily history (for momentum + replay)
  useEffect(() => {
    syms.filter((s) => !hist[s]).forEach((s) =>
      fetch(`/api/history?symbol=${encodeURIComponent(s)}&range=2y`).then((r) => r.json())
        .then((j) => setHist((h) => ({ ...h, [s]: j.points || [] }))).catch(() => setHist((h) => ({ ...h, [s]: [] })))
    );
  }, [symKey]);
  useEffect(() => {
    fetch(`/api/history?symbol=%5ENSEI&range=2y`).then((r) => r.json()).then((j) => setBench(j.points || null)).catch(() => {});
  }, []);

  // presets: fill buy price with the close ~3 months ago once history arrives
  useEffect(() => {
    const need = pf.holdings.filter((h) => h.avg == null && hist[h.symbol]?.length);
    if (!need.length) return;
    setPf((p) => {
      let capital = p.capital;
      const holdings = p.holdings.map((h) => {
        if (h.avg != null || !hist[h.symbol]?.length) return h;
        const pts = hist[h.symbol];
        const avg = +pts[Math.max(0, pts.length - 64)].c.toFixed(2);
        capital += avg * h.qty;
        return { ...h, avg };
      });
      return { ...p, holdings, capital };
    });
  }, [hist, pf.holdings]);

  const price = (s) => quotes[s]?.price ?? hist[s]?.[hist[s].length - 1]?.c ?? null;

  // momentum metrics with today's live price as the latest point
  const metrics = useMemo(() => {
    const out = {};
    syms.forEach((s) => {
      const pts = hist[s];
      if (!pts?.length) return;
      const closes = pts.map((p) => p.c);
      const lp = quotes[s]?.price;
      const lastDay = new Date(pts[pts.length - 1].t + 5.5 * 3600e3).toISOString().slice(0, 10);
      const today = new Date(Date.now() + 5.5 * 3600e3).toISOString().slice(0, 10);
      if (lp) { if (lastDay === today) closes[closes.length - 1] = lp; else closes.push(lp); }
      out[s] = metricsAt(closes, closes.length - 1);
      out[s].spark = closes.slice(-30);
    });
    return out;
  }, [hist, quotes, symKey]);

  const rows = pf.holdings.map((h) => {
    const p = price(h.symbol);
    const val = p != null ? p * h.qty : null;
    const cost = h.avg != null ? h.avg * h.qty : null; // qty 0 = sold out, still watched
    return { ...h, p, val, cost, pnl: val != null && cost != null ? val - cost : null, pnlPct: val != null && cost ? val / cost - 1 : null, chg: quotes[h.symbol]?.changePct };
  });
  const value = rows.reduce((a, r) => a + (r.val || 0), 0) + pf.cash;
  const pnl = value - pf.capital;
  const dayChg = rows.reduce((a, r) => a + (r.val && r.chg != null ? r.val - r.val / (1 + r.chg / 100) : 0), 0);
  const sorted = rows.filter((r) => r.pnlPct != null).sort((a, b) => b.pnlPct - a.pnlPct);
  const allReady = pf.holdings.length > 0 && pf.holdings.every((h) => metrics[h.symbol] && h.avg != null);

  const plan = useMemo(() => {
    if (!allReady) return null;
    const hs = pf.holdings.map((h) => ({ symbol: h.symbol, name: h.name, qty: h.qty, price: price(h.symbol) }));
    // include idle cash in the plan by treating it as extra value to deploy
    return buildPlan(hs, metrics, opts, pf.cash);
  }, [allReady, metrics, opts, pf.holdings, pf.cash]);

  const colorOf = (s) => PALETTE[syms.indexOf(s) % PALETTE.length];

  /* ---------- actions ---------- */
  const addHolding = () => {
    const qty = Math.max(1, Math.round(+form.qty || 0));
    const avg = +form.avg;
    if (!form.symbol || !qty || !(avg > 0)) return;
    setPf((p) => {
      const ex = p.holdings.find((h) => h.symbol === form.symbol);
      const holdings = ex
        ? p.holdings.map((h) => h.symbol === form.symbol ? { ...h, qty: h.qty + qty, avg: +((h.qty * h.avg + qty * avg) / (h.qty + qty)).toFixed(2) } : h)
        : [...p.holdings, { symbol: form.symbol, name: form.name, qty, avg }];
      return { ...p, holdings: holdings.slice(0, 12), capital: p.capital + qty * avg };
    });
    setForm(null);
  };
  const remove = (s) => setPf((p) => {
    const h = p.holdings.find((x) => x.symbol === s);
    return { ...p, holdings: p.holdings.filter((x) => x.symbol !== s), capital: Math.max(0, p.capital - (h?.avg || 0) * (h?.qty || 0)) };
  });
  const loadPreset = (name) => {
    setPf({ holdings: PRESETS[name].map((s) => ({ symbol: `${s}.NS`, name: s, qty: 10, avg: null })), cash: 0, capital: 0 });
    setApplied("");
  };
  const applyPlan = () => {
    if (!plan) return;
    setPf((p) => {
      let cash = p.cash;
      const holdings = p.holdings.map((h) => {
        const r = plan.rows.find((x) => x.symbol === h.symbol);
        if (!r || !r.delta) return h;
        cash -= r.delta * r.price;
        const qty = h.qty + r.delta;
        const avg = r.delta > 0 ? +((h.qty * h.avg + r.delta * r.price) / qty).toFixed(2) : h.avg;
        return { ...h, qty, avg }; // sold-out shares stay on the board (qty 0) so Meera can buy back later
      });
      return { ...p, holdings, cash: Math.max(0, +cash.toFixed(2)) };
    });
    setApplied(`Applied ${plan.moves.length} move${plan.moves.length === 1 ? "" : "s"} at live prices. Your portfolio now follows Meera's plan.`);
  };
  const discuss = (text, label) => window.dispatchEvent(new CustomEvent("meera:ask", { detail: { text, label } }));
  const discussPlan = () => {
    if (!plan) return;
    const lines = plan.rows.map((r) => `${shortSym(r.symbol)}: ${r.qty}→${r.tgtQty} shares (${r.reason})`).join("; ");
    discuss(`This is my Portfolio Challenge (simulation). Total value ${inr(value)}, P&L ${inr(pnl)} (${pc(pf.capital ? pnl / pf.capital : 0)}). Settings: stop-loss ${opts.stopPct}%, max ${opts.maxWeight}% per stock, bull-run mode ${opts.bullMode ? "on" : "off"}. Meera's plan: ${plan.summary}. Per stock: ${lines}. Explain this plan simply: why each move, and what the risks are.`, "💬 Explain my portfolio plan");
  };
  const setO = (k, v) => setOpts((o) => ({ ...o, [k]: v }));

  return (
    <div className={`game ${audience ? "audience" : ""}`}>
      {/* Hero */}
      <div className="g-hero">
        <div>
          <div className="g-badge"><span className="g-live" /> LIVE NSE PRICES {updated && `· ${updated.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", second: "2-digit" })}`}</div>
          <h1>Meera&apos;s Portfolio Challenge</h1>
          <p>Build a portfolio, see your live profit &amp; loss, and watch the AI decide which shares to cut and where to move the money.</p>
        </div>
        <div className="g-hero-r">
          <button className="btn" onClick={() => setAudience((a) => !a)}>{audience ? "Exit" : "🎤 Audience"} mode</button>
          <span className="g-disc">Simulation for learning · not investment advice</span>
        </div>
      </div>

      {/* KPIs */}
      <div className="g-kpis">
        <div className="g-kpi"><span>Money put in</span><b><CountUp value={pf.capital} format={(v) => inr(v)} /></b></div>
        <div className="g-kpi"><span>Current value</span><b><CountUp value={value} format={(v) => inr(v)} /></b>{pf.cash > 0 && <em>incl. cash {inr(pf.cash)}</em>}</div>
        <div className={`g-kpi big ${pnl >= 0 ? "pos" : "neg"}`}><span>Total profit / loss</span><b><CountUp value={pnl} format={(v) => (v >= 0 ? "+" : "−") + inr(Math.abs(v))} /></b><em>{pc(pf.capital ? pnl / pf.capital : null, 2)}</em></div>
        <div className={`g-kpi ${dayChg >= 0 ? "pos" : "neg"}`}><span>Today</span><b><CountUp value={dayChg} format={(v) => (v >= 0 ? "+" : "−") + inr(Math.abs(v))} /></b></div>
        <div className="g-kpi"><span>Best · Worst</span><b className="g-bw">{sorted[0] ? <><i className="up">{shortSym(sorted[0].symbol)} {pc(sorted[0].pnlPct, 0)}</i> · <i className="down">{shortSym(sorted[sorted.length - 1].symbol)} {pc(sorted[sorted.length - 1].pnlPct, 0)}</i></> : "—"}</b></div>
      </div>

      <div className="grid g-main">
        {/* Portfolio */}
        <div className="card">
          <div className="row between" style={{ marginBottom: 10 }}>
            <h2 style={{ margin: 0 }}>🧑 My portfolio <span className="muted small">({pf.holdings.length}/12)</span></h2>
            <div className="row">
              <select className="btn" value="" onChange={(e) => e.target.value && loadPreset(e.target.value)}>
                <option value="">Load a demo portfolio…</option>
                {Object.keys(PRESETS).map((k) => <option key={k} value={k}>{k}</option>)}
              </select>
              {pf.holdings.length > 0 && <button className="btn" onClick={() => { if (confirm("Clear the whole portfolio?")) setPf({ holdings: [], cash: 0, capital: 0 }); }}>Clear</button>}
            </div>
          </div>

          {!form ? (
            <SearchBox light placeholder="+ Add a share (search NSE / BSE)" onSelect={(r) => {
              const q = quotes[r.symbol]?.price;
              setForm({ symbol: r.symbol, name: r.name, qty: 10, avg: q ? q.toFixed(2) : "" });
              if (!q) fetch(`/api/quote?symbols=${encodeURIComponent(r.symbol)}`).then((x) => x.json()).then((j) => {
                const lp = j.quotes?.[0]?.price; if (lp) setForm((f) => f && f.symbol === r.symbol && !f.avg ? { ...f, avg: lp.toFixed(2), live: lp } : f && { ...f, live: lp });
              });
            }} />
          ) : (
            <div className="g-form">
              <b>{shortSym(form.symbol)}</b><span className="muted small">{form.name}</span>
              <label>Qty<input type="number" min="1" value={form.qty} onChange={(e) => setForm({ ...form, qty: e.target.value })} /></label>
              <label>Bought at ₹<input type="number" min="0" step="0.05" value={form.avg} onChange={(e) => setForm({ ...form, avg: e.target.value })} /></label>
              {form.live && <span className="muted small">Live {inr(form.live, 2)}</span>}
              <button className="btn primary" onClick={addHolding}>Add</button>
              <button className="btn" onClick={() => setForm(null)}>Cancel</button>
            </div>
          )}

          {!pf.holdings.length && (
            <div className="g-empty">
              <div style={{ fontSize: 40 }}>📊</div>
              <b>Start by adding your shares, or load a demo portfolio</b>
              <div className="row" style={{ justifyContent: "center" }}>
                {Object.keys(PRESETS).map((k) => <button key={k} className="btn" onClick={() => loadPreset(k)}>{k}</button>)}
              </div>
            </div>
          )}

          <div className="g-tiles">
            {rows.map((r) => {
              const m = metrics[r.symbol];
              const pr = plan?.rows.find((x) => x.symbol === r.symbol);
              const tag = pr ? TAG[pr.tag] : null;
              return (
                <div key={r.symbol} className={`g-tile ${r.qty === 0 ? "out" : r.pnl == null ? "" : r.pnl >= 0 ? "pos" : "neg"}`}>
                  <div className="row between">
                    <Link href={`/company/${encodeURIComponent(r.symbol)}`} className="g-sym"><span className="dot" style={{ background: colorOf(r.symbol) }} />{shortSym(r.symbol)}</Link>
                    <button className="g-x" onClick={() => remove(r.symbol)} title="Remove">×</button>
                  </div>
                  <div className="g-tile-sub">{r.qty} × {inr(r.avg, 2)}</div>
                  <div className="g-tile-ltp">{inr(r.p, 2)} <span className={r.chg >= 0 ? "up" : "down"}>{r.chg != null ? `${r.chg >= 0 ? "▲" : "▼"}${Math.abs(r.chg).toFixed(2)}%` : ""}</span></div>
                  <Spark data={m?.spark || []} up={(m?.r21 ?? 0) >= 0} />
                  {r.qty === 0 ? <div className="g-tile-pnl muted">Sold out · watching</div> : <div className={`g-tile-pnl ${r.pnl >= 0 ? "up" : "down"}`}>{r.pnl == null ? "…" : `${r.pnl >= 0 ? "+" : "−"}${inr(Math.abs(r.pnl))}`} <small>{pc(r.pnlPct)}</small></div>}
                  {m && (
                    <div className="g-mom" title={`Momentum score ${m.score.toFixed(2)}`}>
                      <span>Momentum</span>
                      <div className="g-mom-bar"><i style={{ width: `${Math.min(100, Math.max(4, 50 + m.score * 12))}%`, background: m.score > 0 ? "#0a8f4e" : "#d92d20" }} /></div>
                    </div>
                  )}
                  {tag && <div className={`g-tag ${pr.tag}`}>{tag[0]} {tag[1]}</div>}
                </div>
              );
            })}
          </div>
        </div>

        {/* Meera's moves */}
        <div className="card g-moves">
          <div className="row between">
            <h2 style={{ margin: 0 }}>🤖 Meera&apos;s moves</h2>
            {plan && <span className="muted small">updates live with prices</span>}
          </div>
          {!pf.holdings.length && <div className="muted" style={{ padding: "18px 0" }}>Add shares and Meera will suggest how to rebalance them.</div>}
          {pf.holdings.length > 0 && !plan && <div className="skeleton" style={{ height: 160, marginTop: 12 }} />}
          {plan && (
            <>
              {plan.bull && <div className="g-bull">🐂 Bull run detected in <b>{shortSym(plan.bull)}</b>: momentum far ahead of the rest. Meera leans into it (capped at {opts.maxWeight}%).</div>}
              {!plan.moves.length && <div className="g-ok">✅ Your portfolio already matches the momentum plan. No moves needed right now.</div>}
              <div className="g-movelist">
                {plan.moves.map((mv, i) => (
                  <div className="g-move" key={i} style={{ animationDelay: `${i * 80}ms` }}>
                    <div className={`g-move-from ${mv.fromTag}`}>{TAG[mv.fromTag]?.[0]} {shortSym(mv.from)}<small>{TAG[mv.fromTag]?.[1]}</small></div>
                    <div className="g-move-arrow"><span>{inr(mv.amount)}</span><i /></div>
                    <div className={`g-move-to ${mv.toTag}`}>{TAG[mv.toTag]?.[0]} {mv.to === "CASH" ? "Cash" : shortSym(mv.to)}<small>{TAG[mv.toTag]?.[1]}</small></div>
                  </div>
                ))}
              </div>
              <div className="g-reasons">
                {plan.rows.filter((r) => r.tag !== "hold").map((r) => (
                  <div key={r.symbol}><b>{shortSym(r.symbol)}</b> {r.delta ? <span className={r.delta > 0 ? "up" : "down"}>{r.delta > 0 ? `+${r.delta}` : r.delta} sh</span> : null} · {r.reason}</div>
                ))}
              </div>
              <div className="g-donuts">
                <Donut label="Now" slices={plan.rows.map((r) => ({ name: shortSym(r.symbol), value: r.curW, color: colorOf(r.symbol) }))} />
                <div className="g-donut-arrow">→</div>
                <Donut label="Meera's plan" slices={[...plan.rows.map((r) => ({ name: shortSym(r.symbol), value: r.tgtW, color: colorOf(r.symbol) })), { name: "Cash", value: Math.max(0, plan.cashAfter / plan.value), color: "#cbd5e1" }]} />
              </div>
              <div className="row" style={{ justifyContent: "center", marginTop: 6 }}>
                <button className="btn primary" disabled={!plan.moves.length} onClick={applyPlan}>⚡ Apply Meera&apos;s moves</button>
                <button className="btn" onClick={discussPlan}>💬 Discuss with Meera</button>
              </div>
              {applied && <div className="g-ok" style={{ marginTop: 10 }}>{applied}</div>}
            </>
          )}

          <div className="g-settings">
            <div className="g-set">
              <label>Stop-loss <b>{opts.stopPct}%</b></label>
              <input type="range" min="3" max="15" value={opts.stopPct} onChange={(e) => setO("stopPct", +e.target.value)} />
              <span className="muted small">Exit a share if it falls this much from its 1-month high</span>
            </div>
            <div className="g-set">
              <label>Max in one share <b>{opts.maxWeight}%</b></label>
              <input type="range" min="15" max="100" step="5" value={opts.maxWeight} onChange={(e) => setO("maxWeight", +e.target.value)} />
              <span className="muted small">100% = allow everything in the leader</span>
            </div>
            <div className="g-set row between">
              <label>🐂 Bull-run mode</label>
              <button className={`g-switch ${opts.bullMode ? "on" : ""}`} onClick={() => setO("bullMode", !opts.bullMode)}><i /></button>
            </div>
            <div className="g-set">
              <label>Replay: rebalance every</label>
              <div className="tabs">{[[1, "Day"], [5, "Week"], [21, "Month"]].map(([v, l]) => <button key={v} className={`btn ${opts.rebalanceEvery === v ? "on" : ""}`} onClick={() => setO("rebalanceEvery", v)}>{l}</button>)}</div>
            </div>
          </div>
        </div>
      </div>

      <GameReplay holdings={pf.holdings} hist={hist} bench={bench} opts={opts} onDiscuss={discuss} />

      <div className="card g-how">
        <h2>How Meera decides</h2>
        <div className="g-how-grid">
          <div><b>1 · Momentum score</b><p>Blends 1-week, 1-month and 3-month returns, divided by how jumpy the share is. A steady rise scores higher than a wild one. Below its 50-day average? Points off.</p></div>
          <div><b>2 · Stop-loss</b><p>If a share falls more than {opts.stopPct}% from its 1-month high, Meera sells it and protects the money.</p></div>
          <div><b>3 · Rotation</b><p>Money moves from weak and broken shares into the strongest ones, in proportion to their score. Tiny reshuffles are skipped.</p></div>
          <div><b>4 · Bull-run mode</b><p>When one share is far ahead, Meera leans harder into it, but never above {opts.maxWeight}% of the portfolio. If nothing is strong, she keeps cash.</p></div>
        </div>
        <p className="muted small" style={{ marginBottom: 0 }}>Educational simulation using Yahoo Finance prices (may be delayed ~15 min). Momentum strategies can and do lose money; past results don&apos;t predict the future. Not investment advice.</p>
      </div>
    </div>
  );
}
