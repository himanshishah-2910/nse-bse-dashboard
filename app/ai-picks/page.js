"use client";
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import SearchBox from "@/components/SearchBox";
import { momentum } from "@/lib/momentum";

const KEY = "md_aipicks_v1";
const inr = (v, d = 0) => (v == null || isNaN(v) ? "—" : "₹" + Number(v).toLocaleString("en-IN", { minimumFractionDigits: d, maximumFractionDigits: d }));
const pc = (v) => (v == null || isNaN(v) ? "—" : `${v >= 0 ? "+" : ""}${(v * 100).toFixed(1)}%`);
const short = (s = "") => s.replace(/\.(NS|BO)$/, "");

export default function AIPicks() {
  const [top, setTop] = useState(null);
  const [holdings, setHoldings] = useState([]); // [{symbol, name, qty, buy}]
  const [loaded, setLoaded] = useState(false);
  const [mom, setMom] = useState({}); // momentum for holdings not in the top-50 list
  const [form, setForm] = useState(null);
  const [done, setDone] = useState("");

  useEffect(() => {
    try { setHoldings(JSON.parse(localStorage.getItem(KEY)) || []); } catch {}
    setLoaded(true);
    const load = () => fetch("/api/top-movers").then((r) => r.json()).then(setTop).catch(() => setTop({ stocks: [] }));
    load();
    const id = setInterval(load, 5 * 60 * 1000);
    return () => clearInterval(id);
  }, []);
  useEffect(() => { if (loaded) try { localStorage.setItem(KEY, JSON.stringify(holdings)); } catch {} }, [holdings, loaded]);

  const bySym = useMemo(() => Object.fromEntries((top?.stocks || []).map((s) => [s.symbol, s])), [top]);

  // momentum for portfolio stocks outside the top-50 universe
  useEffect(() => {
    holdings.forEach((h) => {
      if (bySym[h.symbol] || mom[h.symbol] !== undefined || !top) return;
      setMom((m) => ({ ...m, [h.symbol]: null }));
      fetch(`/api/history?symbol=${encodeURIComponent(h.symbol)}&range=6mo`).then((r) => r.json())
        .then((j) => setMom((m) => ({ ...m, [h.symbol]: momentum((j.points || []).map((p) => p.c)) })))
        .catch(() => {});
    });
  }, [holdings, bySym, top]);

  const info = (s) => bySym[s] || mom[s] || null;
  const rows = holdings.map((h) => {
    const m = info(h.symbol);
    const price = m?.price ?? null;
    const val = price != null ? price * h.qty : null;
    const pnl = val != null ? val - h.buy * h.qty : null;
    return { ...h, m, price, val, pnl, pnlPct: pnl != null ? pnl / (h.buy * h.qty) : null };
  });
  const invested = rows.reduce((a, r) => a + r.buy * r.qty, 0);
  const current = rows.reduce((a, r) => a + (r.val ?? r.buy * r.qty), 0);
  const total = current - invested;

  const picks = (top?.stocks || []).filter((s) => s.rising).slice(0, 5);

  // AI suggestion: move money out of falling stocks into the top rising stocks
  const moves = useMemo(() => {
    const falling = rows.filter((r) => r.m && !r.m.rising && r.val).sort((a, b) => b.val - a.val);
    const targets = picks.filter((p) => !falling.some((f) => f.symbol === p.symbol));
    if (!targets.length) return [];
    return falling.map((f, i) => ({ from: f, to: targets[i % Math.min(3, targets.length)], amount: f.val }));
  }, [rows, picks]);

  const add = () => {
    const qty = Math.max(1, Math.round(+form.qty || 0)), buy = +form.buy;
    if (!form.symbol || !(buy > 0)) return;
    setHoldings((hs) => [...hs.filter((h) => h.symbol !== form.symbol), { symbol: form.symbol, name: form.name, qty, buy }]);
    setForm(null); setDone("");
  };
  const applyMove = (mv) => {
    // simulated switch: sell the falling stock, buy the rising one with the same money
    const qty = Math.floor(mv.amount / mv.to.price);
    if (qty < 1) return;
    setHoldings((hs) => {
      const rest = hs.filter((h) => h.symbol !== mv.from.symbol);
      const ex = rest.find((h) => h.symbol === mv.to.symbol);
      if (ex) return rest.map((h) => h.symbol === mv.to.symbol ? { ...h, qty: h.qty + qty, buy: +((h.qty * h.buy + qty * mv.to.price) / (h.qty + qty)).toFixed(2) } : h);
      return [...rest, { symbol: mv.to.symbol, name: mv.to.name, qty, buy: +mv.to.price.toFixed(2) }];
    });
    setDone(`Switched ${short(mv.from.symbol)} → ${short(mv.to.symbol)} (${qty} shares at ${inr(mv.to.price, 2)}).`);
  };
  const askMeera = () => {
    const txt = moves.length
      ? `On the AI Picks page the AI suggests: ${moves.map((m) => `move ${inr(m.amount)} from ${short(m.from.symbol)} (1M ${pc(m.from.m.r1m)}) to ${short(m.to.symbol)} (1M ${pc(m.to.r1m)})`).join("; ")}. Explain simply why, and the risks.`
      : `On the AI Picks page the top moving stocks are ${picks.map((p) => `${short(p.symbol)} (1M ${pc(p.r1m)})`).join(", ")}. Explain simply why they rank on top, and the risks.`;
    window.dispatchEvent(new CustomEvent("meera:ask", { detail: { text: txt, label: "💬 Explain the AI suggestion" } }));
  };

  return (
    <div className="ap">
      <div className="ap-hero">
        <h1>🤖 AI Picks</h1>
        <p>The AI finds the stocks moving up the most, and tells you which falling stock to switch out of to keep your portfolio positive.</p>
      </div>

      {/* 1. Top movers */}
      <div className="card">
        <div className="row between" style={{ marginBottom: 10 }}>
          <h2 style={{ margin: 0 }}>🔥 Top moving stocks: where to invest</h2>
          <span className="muted small">Scanned {top?.stocks?.length || "…"} large NSE stocks{top?.updated ? ` · ${new Date(top.updated).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })}` : ""}</span>
        </div>
        {!top && <div className="skeleton" style={{ height: 120 }} />}
        {top && !picks.length && <div className="muted">No stock is in a clear uptrend right now. The AI suggests waiting.</div>}
        <div className="ap-top">
          {picks.map((p, i) => (
            <Link key={p.symbol} href={`/company/${encodeURIComponent(p.symbol)}`} className="ap-pick">
              <span className="ap-rank">#{i + 1}</span>
              <b>{short(p.symbol)}</b>
              <div className="muted small" style={{ whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{p.name}</div>
              <div className="ap-price">{inr(p.price, 2)}</div>
              <div className="ap-rets">
                <span className={p.r1w >= 0 ? "up" : "down"}>1W {pc(p.r1w)}</span>
                <span className={p.r1m >= 0 ? "up" : "down"}>1M {pc(p.r1m)}</span>
                <span className={p.r3m >= 0 ? "up" : "down"}>3M {pc(p.r3m)}</span>
              </div>
            </Link>
          ))}
        </div>
      </div>

      {/* 2. My portfolio */}
      <div className="card">
        <h2>📁 My portfolio</h2>
        {!form ? (
          <div style={{ maxWidth: 380, marginBottom: 10 }}>
            <SearchBox light placeholder="+ Add a stock you own" onSelect={(r) => setForm({ symbol: r.symbol, name: r.name, qty: 10, buy: "" })} />
          </div>
        ) : (
          <div className="ap-add">
            <b>{short(form.symbol)}</b>
            <label className="small muted">Qty <input type="number" min="1" value={form.qty} onChange={(e) => setForm({ ...form, qty: e.target.value })} /></label>
            <label className="small muted">Bought at ₹ <input type="number" min="0" step="0.05" value={form.buy} onChange={(e) => setForm({ ...form, buy: e.target.value })} autoFocus /></label>
            <button className="btn primary" onClick={add}>Add</button>
            <button className="btn" onClick={() => setForm(null)}>Cancel</button>
          </div>
        )}
        {holdings.length > 0 && (
          <>
            <div className="ap-total">
              <div><span>Invested</span><b>{inr(invested)}</b></div>
              <div><span>Current value</span><b>{inr(current)}</b></div>
              <div><span>Profit / Loss</span><b className={total >= 0 ? "up" : "down"}>{total >= 0 ? "+" : "−"}{inr(Math.abs(total))} ({pc(invested ? total / invested : 0)})</b></div>
            </div>
            <div style={{ overflowX: "auto" }}>
              <table>
                <thead><tr><th>Stock</th><th className="r">Qty</th><th className="r">Bought at</th><th className="r">Now</th><th className="r">P&amp;L</th><th>Trend</th><th></th></tr></thead>
                <tbody>
                  {rows.map((r) => (
                    <tr key={r.symbol}>
                      <td><b>{short(r.symbol)}</b></td>
                      <td className="r">{r.qty}</td>
                      <td className="r">{inr(r.buy, 2)}</td>
                      <td className="r">{inr(r.price, 2)}</td>
                      <td className={`r ${r.pnl >= 0 ? "up" : "down"}`}>{r.pnl == null ? "…" : `${r.pnl >= 0 ? "+" : "−"}${inr(Math.abs(r.pnl))} (${pc(r.pnlPct)})`}</td>
                      <td>{r.m ? <span className={`ap-trend ${r.m.rising ? "rise" : "fall"}`}>{r.m.rising ? "▲ Rising" : "▼ Falling"}</span> : <span className="muted small">…</span>}</td>
                      <td className="r"><button className="btn" style={{ padding: "2px 8px" }} onClick={() => setHoldings((hs) => hs.filter((h) => h.symbol !== r.symbol))}>✕</button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
        {!holdings.length && !form && <div className="muted small">Add the stocks you own with quantity and buy price to get the AI suggestion.</div>}
      </div>

      {/* 3. AI suggestion */}
      {holdings.length > 0 && (
        <div className="card">
          <div className="row between" style={{ marginBottom: 10 }}>
            <h2 style={{ margin: 0 }}>💡 AI suggestion: keep your portfolio positive</h2>
            <button className="btn" onClick={askMeera}>💬 Ask Meera why</button>
          </div>
          {!top ? <div className="skeleton" style={{ height: 80 }} /> : moves.length ? (
            <div className="grid" style={{ gap: 10 }}>
              {moves.map((mv) => (
                <div className="ap-move" key={mv.from.symbol}>
                  <div className="ap-from"><b>{short(mv.from.symbol)}</b>Falling · 1M {pc(mv.from.m.r1m)}</div>
                  <div className="ap-arrow"><i>→</i>Move {inr(mv.amount)}<div style={{ marginTop: 6 }}><button className="btn primary" onClick={() => applyMove(mv)}>Switch</button></div></div>
                  <div className="ap-to"><b>{short(mv.to.symbol)}</b>Rising · 1M {pc(mv.to.r1m)}</div>
                </div>
              ))}
            </div>
          ) : (
            <div className="ap-note">✅ All your stocks are rising. Keep holding.{picks[0] ? ` To grow more, the top mover right now is ${short(picks[0].symbol)} (1M ${pc(picks[0].r1m)}).` : ""}</div>
          )}
          {done && <div className="ap-note" style={{ marginTop: 10 }}>{done}</div>}
          <p className="muted small" style={{ marginBottom: 0, marginTop: 10 }}>How the AI decides: a stock is <b>rising</b> when it is up over the last month, its overall 1-week, 1-month and 3-month gain is positive, and it trades above its 50-day average. Money from falling stocks goes to the strongest risers. Prices from Yahoo Finance, may be delayed. A learning demo, not investment advice.</p>
        </div>
      )}
    </div>
  );
}
