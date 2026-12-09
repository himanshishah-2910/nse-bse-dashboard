"use client";
import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { PriceChart } from "@/components/Charts";
import NewsFeed from "@/components/NewsFeed";
import { inr, num, pct, cls, crore, vol, shortSym, exOf, loadWatch, saveWatch } from "@/lib/format";

const RANGES = [["1d", "1D"], ["5d", "1W"], ["1mo", "1M"], ["6mo", "6M"], ["1y", "1Y"], ["5y", "5Y"], ["max", "Max"]];

// Words to look for in exchange announcements
const nameKey = (n = "") =>
  n.replace(/\b(limited|ltd\.?|ltd)\b/gi, "").replace(/[.,]/g, "").trim().split(/\s+/).slice(0, 2).join(" ");

export default function Company() {
  const { symbol: raw } = useParams();
  const symbol = decodeURIComponent(raw);
  const router = useRouter();
  const [range, setRange] = useState("1y");
  const [hist, setHist] = useState(null);
  const [live, setLive] = useState(null);
  const [prof, setProf] = useState(null);
  const [err, setErr] = useState("");
  const [inWatch, setInWatch] = useState(false);

  useEffect(() => setInWatch(loadWatch().includes(symbol)), [symbol]);

  useEffect(() => {
    setHist(null); setErr("");
    fetch(`/api/history?symbol=${encodeURIComponent(symbol)}&range=${range}`)
      .then((r) => r.json())
      .then((r) => (r.error ? setErr(r.error) : setHist(r)))
      .catch((e) => setErr(e.message));
  }, [symbol, range]);

  // Today's quote (vs yesterday's close), refreshed every minute, independent of the chart range
  useEffect(() => {
    setLive(null);
    const load = () => fetch(`/api/quote?symbols=${encodeURIComponent(symbol)}`).then((r) => r.json())
      .then((j) => { const x = j.quotes?.[0]; if (x && !x.error) setLive(x); }).catch(() => {});
    load();
    const id = setInterval(load, 60000);
    return () => clearInterval(id);
  }, [symbol]);

  useEffect(() => {
    setProf(null);
    fetch(`/api/profile?symbol=${encodeURIComponent(symbol)}`).then((r) => r.json()).then(setProf).catch(() => setProf({}));
  }, [symbol]);

  const q = live || (range === "1d" ? hist?.meta : null);
  const pts = hist?.points || [];
  const rangeRet = pts.length > 1 ? ((pts[pts.length - 1].c - pts[0].c) / pts[0].c) * 100 : null;
  const other = symbol.endsWith(".NS") ? symbol.replace(".NS", ".BO") : symbol.endsWith(".BO") ? symbol.replace(".BO", ".NS") : null;
  const name = prof?.name || q?.name || shortSym(symbol);

  const toggleWatch = () => {
    const w = loadWatch();
    const n = inWatch ? w.filter((x) => x !== symbol) : [...w, symbol];
    saveWatch(n); setInWatch(!inWatch);
  };

  const stats = [
    ["Market Cap", crore(prof?.marketCap)], ["P/E (TTM)", num(prof?.pe)], ["Price / Book", num(prof?.pb)],
    ["EPS (TTM)", inr(prof?.eps)], ["Book Value", inr(prof?.bookValue)], ["Dividend Yield", pct(prof?.dividendYield, 2, false)],
    ["ROE", pct(prof?.roe, 1, false)], ["ROA", pct(prof?.roa, 1, false)], ["Debt / Equity", num(prof?.debtToEquity)],
    ["Profit Margin", pct(prof?.profitMargin, 1, false)], ["Revenue (TTM)", crore(prof?.revenue)], ["Revenue Growth", pct(prof?.revenueGrowth, 1)],
    ["Earnings Growth", pct(prof?.earningsGrowth, 1)], ["Total Cash", crore(prof?.totalCash)], ["Total Debt", crore(prof?.totalDebt)],
    ["Beta", num(prof?.beta)],
  ];

  return (
    <div className="grid" style={{ gap: 18 }}>
      <div className="card">
        <div className="row between">
          <div>
            <div className="row" style={{ gap: 8 }}>
              <h1 style={{ margin: 0, fontSize: 24 }}>{name}</h1>
              <span className={`pill ${exOf(symbol).toLowerCase()}`}>{exOf(symbol)}: {shortSym(symbol)}</span>
            </div>
            <div className="muted small" style={{ marginTop: 4 }}>
              {[prof?.sector, prof?.industry, prof?.city].filter(Boolean).join(" · ")}
            </div>
          </div>
          <div className="row">
            {other && <button className="btn" onClick={() => router.push(`/company/${encodeURIComponent(other)}`)}>View on {exOf(other)}</button>}
            <button className="btn" onClick={toggleWatch}>{inWatch ? "★ In watchlist" : "☆ Add to watchlist"}</button>
            <Link className="btn primary" href={`/compare?s=${symbol}`}>Compare</Link>
          </div>
        </div>
        <div className="row" style={{ marginTop: 14, gap: 14, alignItems: "baseline" }}>
          <span className="big">{inr(q?.price)}</span>
          {q && <span className={`chg ${cls(q.change)}`}>{q.change > 0 ? "+" : ""}{num(q.change)} ({pct(q.changePct)}) today</span>}
          {rangeRet != null && <span className={`small ${cls(rangeRet)}`}>{pct(rangeRet)} over selected period</span>}
        </div>
        {err && <div className="err" style={{ marginTop: 10 }}>Couldn't load price data: {err}</div>}
        <div className="tabs" style={{ margin: "14px 0 6px" }}>
          {RANGES.map(([k, l]) => <button key={k} className={`btn ${range === k ? "on" : ""}`} onClick={() => setRange(k)}>{l}</button>)}
        </div>
        <PriceChart points={pts} range={range} />
        <div className="grid g4" style={{ marginTop: 12 }}>
          {[["Prev Close", inr(q?.prevClose)], ["Day Range", q ? `${num(q.dayLow)} – ${num(q.dayHigh)}` : "—"],
            ["52W Range", q ? `${num(q.low52)} – ${num(q.high52)}` : "—"], ["Volume", vol(q?.volume)]].map(([k, v]) => (
            <div className="stat" key={k}><div className="k">{k}</div><div className="v">{v}</div></div>
          ))}
        </div>
      </div>

      <div className="grid g2">
        <div className="grid" style={{ gap: 16, alignContent: "start" }}>
          <div className="card">
            <h2>Fundamentals</h2>
            {prof?.error && <div className="err" style={{ marginBottom: 10 }}>Fundamentals are temporarily unavailable for this stock.</div>}
            <div className="grid g4">
              {stats.map(([k, v]) => (
                <div className="stat" key={k}><div className="k">{k}</div><div className="v">{prof ? v : <div className="skeleton" />}</div></div>
              ))}
            </div>
          </div>
          {prof?.about && (
            <div className="card">
              <h2>About the company</h2>
              <p className="about">{prof.about}</p>
              <div className="row small muted">
                {prof.website && <a className="btn" href={prof.website} target="_blank" rel="noreferrer">Website ↗</a>}
                {prof.employees && <span>{num(prof.employees, 0)} employees</span>}
              </div>
              {prof.officers?.length > 0 && (
                <table style={{ marginTop: 12 }}>
                  <tbody>{prof.officers.map((o) => <tr key={o.name}><td>{o.name}</td><td className="muted small">{o.title}</td></tr>)}</tbody>
                </table>
              )}
            </div>
          )}
        </div>
        <NewsFeed match={{ symbol: symbol.endsWith(".NS") ? shortSym(symbol) : null, name: nameKey(name) }} title={`${shortSym(symbol)} announcements`} showControls={false} limit={30} />
      </div>
    </div>
  );
}
