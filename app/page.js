"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import NewsFeed from "@/components/NewsFeed";
import SearchBox from "@/components/SearchBox";
import { inr, num, pct, cls, vol, shortSym, exOf, loadWatch, saveWatch } from "@/lib/format";

const INDICES = [
  ["^NSEI", "NIFTY 50"], ["^BSESN", "SENSEX"], ["^NSEBANK", "NIFTY BANK"], ["^CNXIT", "NIFTY IT"],
];

function useQuotes(symbols, every = 60000) {
  const [q, setQ] = useState({});
  useEffect(() => {
    if (!symbols.length) return;
    let alive = true;
    const load = async () => {
      try {
        const r = await fetch(`/api/quote?symbols=${encodeURIComponent(symbols.join(","))}`).then((r) => r.json());
        if (alive) setQ(Object.fromEntries((r.quotes || []).map((x) => [x.symbol, x])));
      } catch {}
    };
    load();
    const id = setInterval(load, every);
    return () => { alive = false; clearInterval(id); };
  }, [symbols.join(","), every]);
  return q;
}

export default function Home() {
  const router = useRouter();
  const [watch, setWatch] = useState([]);
  useEffect(() => setWatch(loadWatch()), []);
  const idx = useQuotes(INDICES.map((i) => i[0]));
  const wq = useQuotes(watch);

  const add = (r) => { const n = [...new Set([...watch, r.symbol])]; setWatch(n); saveWatch(n); };
  const remove = (s) => { const n = watch.filter((x) => x !== s); setWatch(n); saveWatch(n); };

  return (
    <div className="grid" style={{ gap: 18 }}>
      <div className="grid g4">
        {INDICES.map(([s, label]) => {
          const x = idx[s];
          return (
            <div className="card index-card" key={s}>
              <span className="muted small">{label}</span>
              {x?.price != null ? (
                <>
                  <span style={{ fontSize: 22, fontWeight: 700 }}>{num(x.price)}</span>
                  <span className={`small ${cls(x.change)}`}>{x.change > 0 ? "+" : ""}{num(x.change)} ({pct(x.changePct)})</span>
                </>
              ) : <div className="skeleton" style={{ height: 40 }} />}
            </div>
          );
        })}
      </div>

      <div className="grid g2">
        <div className="card">
          <div className="row between" style={{ marginBottom: 10 }}>
            <h2 style={{ margin: 0 }}>My Watchlist</h2>
            <div className="row">
              <SearchBox light onSelect={add} placeholder="+ Add company" />
              <Link className="btn primary" href={`/compare?s=${watch.slice(0, 4).join(",")}`}>Compare</Link>
            </div>
          </div>
          <div style={{ overflowX: "auto" }}>
            <table>
              <thead>
                <tr><th>Company</th><th className="r">Price</th><th className="r">Change</th><th className="r">Day range</th><th className="r">52W range</th><th className="r">Volume</th><th></th></tr>
              </thead>
              <tbody>
                {watch.map((s) => {
                  const x = wq[s];
                  return (
                    <tr key={s} className="click" onClick={() => router.push(`/company/${encodeURIComponent(s)}`)}>
                      <td>
                        <div className="row" style={{ gap: 6 }}>
                          <b>{shortSym(s)}</b><span className={`pill ${exOf(s).toLowerCase()}`}>{exOf(s)}</span>
                        </div>
                        <div className="muted small">{x?.name || ""}</div>
                      </td>
                      <td className="r"><b>{inr(x?.price)}</b></td>
                      <td className="r"><span className={`chg ${cls(x?.changePct)}`}>{pct(x?.changePct)}</span></td>
                      <td className="r small">{x ? `${num(x.dayLow)} – ${num(x.dayHigh)}` : "—"}</td>
                      <td className="r small">{x ? `${num(x.low52)} – ${num(x.high52)}` : "—"}</td>
                      <td className="r small">{vol(x?.volume)}</td>
                      <td className="r"><button className="btn" style={{ padding: "2px 8px" }} onClick={(e) => { e.stopPropagation(); remove(s); }}>✕</button></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <p className="muted small" style={{ marginBottom: 0 }}>Prices refresh every minute. Click a company for full details.</p>
        </div>
        <NewsFeed limit={40} />
      </div>
    </div>
  );
}
