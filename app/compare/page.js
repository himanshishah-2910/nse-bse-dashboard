"use client";
import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { CompareChart, COLORS } from "@/components/Charts";
import SearchBox from "@/components/SearchBox";
import { inr, num, pct, crore, shortSym, exOf } from "@/lib/format";

const RANGES = [["1mo", "1M"], ["6mo", "6M"], ["1y", "1Y"], ["5y", "5Y"]];

// [label, getter, formatter, higher-is-better?]
const ROWS = [
  ["Price", (d) => d.q?.price, (v) => inr(v), null],
  ["Today", (d) => d.q?.changePct, (v) => pct(v), true],
  ["Return (period)", (d) => d.ret, (v) => pct(v), true],
  ["Market Cap", (d) => d.p?.marketCap, crore, true],
  ["P/E", (d) => d.p?.pe, (v) => num(v), false],
  ["Price / Book", (d) => d.p?.pb, (v) => num(v), false],
  ["EPS", (d) => d.p?.eps, (v) => inr(v), true],
  ["ROE", (d) => d.p?.roe, (v) => pct(v, 1, false), true],
  ["Profit Margin", (d) => d.p?.profitMargin, (v) => pct(v, 1, false), true],
  ["Revenue Growth", (d) => d.p?.revenueGrowth, (v) => pct(v, 1), true],
  ["Debt / Equity", (d) => d.p?.debtToEquity, (v) => num(v), false],
  ["Dividend Yield", (d) => d.p?.dividendYield, (v) => pct(v, 2, false), true],
  ["Revenue (TTM)", (d) => d.p?.revenue, crore, true],
  ["52W High", (d) => d.q?.high52, (v) => inr(v), null],
  ["52W Low", (d) => d.q?.low52, (v) => inr(v), null],
  ["Sector", (d) => d.p?.sector, (v) => v || "—", null],
];

function ComparePage() {
  const sp = useSearchParams();
  const router = useRouter();
  const syms = (sp.get("s") || "").split(",").filter(Boolean).slice(0, 6);
  const [range, setRange] = useState("1y");
  const [data, setData] = useState({});

  const setSyms = (list) => router.replace(`/compare?s=${list.join(",")}`);

  useEffect(() => {
    syms.forEach((s) => {
      fetch(`/api/history?symbol=${encodeURIComponent(s)}&range=${range}`).then((r) => r.json()).then((h) =>
        setData((d) => ({ ...d, [s]: { ...d[s], h } })));
    });
  }, [syms.join(","), range]);

  // Today's quote for each company (vs yesterday's close)
  useEffect(() => {
    if (!syms.length) return;
    fetch(`/api/quote?symbols=${encodeURIComponent(syms.join(","))}`).then((r) => r.json()).then((j) =>
      setData((d) => {
        const n = { ...d };
        (j.quotes || []).forEach((x) => { if (!x.error) n[x.symbol] = { ...n[x.symbol], live: x }; });
        return n;
      })).catch(() => {});
  }, [syms.join(",")]);

  useEffect(() => {
    syms.forEach((s) => {
      if (data[s]?.p) return;
      fetch(`/api/profile?symbol=${encodeURIComponent(s)}`).then((r) => r.json()).then((p) =>
        setData((d) => ({ ...d, [s]: { ...d[s], p } })));
    });
  }, [syms.join(",")]);

  const rows = syms.map((s) => {
    const d = data[s] || {};
    const pts = d.h?.points || [];
    const ret = pts.length > 1 ? ((pts[pts.length - 1].c - pts[0].c) / pts[0].c) * 100 : null;
    // q = today's quote; 52W values fall back to the chart meta
    return { s, ...d, ret, q: d.live || d.h?.meta };
  });
  const series = rows.filter((r) => r.h?.points?.length).map((r) => ({ symbol: r.s, points: r.h.points }));

  return (
    <div className="grid" style={{ gap: 18 }}>
      <div className="card">
        <div className="row between" style={{ marginBottom: 12 }}>
          <h2 style={{ margin: 0 }}>Compare companies</h2>
          <SearchBox light placeholder="+ Add company to compare" onSelect={(r) => setSyms([...new Set([...syms, r.symbol])].slice(0, 6))} />
        </div>
        <div className="row" style={{ marginBottom: 12 }}>
          {syms.map((s, i) => (
            <span className="chip" key={s}>
              <span className="dot" style={{ background: COLORS[i % COLORS.length] }} />
              <b>{shortSym(s)}</b><span className="muted small">{exOf(s)}</span>
              <button onClick={() => setSyms(syms.filter((x) => x !== s))}>×</button>
            </span>
          ))}
          {!syms.length && <span className="muted">Add up to 6 companies — NSE or BSE.</span>}
        </div>
        <div className="tabs" style={{ marginBottom: 6 }}>
          {RANGES.map(([k, l]) => <button key={k} className={`btn ${range === k ? "on" : ""}`} onClick={() => setRange(k)}>{l}</button>)}
          <span className="muted small" style={{ alignSelf: "center", marginLeft: 6 }}>Chart shows % return from the start of the period</span>
        </div>
        {syms.length > 0 && <CompareChart series={series} range={range} />}
      </div>

      {syms.length > 0 && (
        <div className="card" style={{ overflowX: "auto" }}>
          <h2>Side-by-side</h2>
          <table>
            <thead>
              <tr><th>Metric</th>{rows.map((r, i) => (
                <th key={r.s} className="r" style={{ color: COLORS[i % COLORS.length] }}>
                  <a href={`/company/${encodeURIComponent(r.s)}`}>{shortSym(r.s)}</a>
                </th>))}</tr>
            </thead>
            <tbody>
              {ROWS.map(([label, get, fmt, hib]) => {
                const vals = rows.map((r) => get(r));
                const nums = vals.filter((v) => typeof v === "number" && !isNaN(v));
                const best = hib == null || nums.length < 2 ? null : hib ? Math.max(...nums) : Math.min(...nums.filter((n) => n > 0));
                return (
                  <tr key={label}>
                    <td className="muted">{label}</td>
                    {vals.map((v, i) => (
                      <td key={i} className={`r ${best != null && v === best ? "best" : ""}`}>{fmt(v)}</td>
                    ))}
                  </tr>
                );
              })}
            </tbody>
          </table>
          <p className="muted small" style={{ marginBottom: 0 }}>Green = best in row (lower is better for P/E, P/B and Debt/Equity).</p>
        </div>
      )}
    </div>
  );
}

export default function Page() {
  return <Suspense fallback={<div className="skeleton" style={{ height: 300 }} />}><ComparePage /></Suspense>;
}
