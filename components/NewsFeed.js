"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import { timeAgo } from "@/lib/format";

const NSE_TABS = [
  ["all", "All"], ["announcements", "Announcements"], ["results", "Results"],
  ["actions", "Corporate Actions"], ["board", "Board Meetings"], ["insider", "Insider Trading"], ["circulars", "Circulars"],
];
const BSE_TABS = [["all", "All"], ["announcements", "Announcements"], ["notices", "Notices"]];

// Auto-refreshing feed of official NSE + BSE RSS announcements
export default function NewsFeed({ match, limit = 60, showControls = true, title = "Exchange Announcements" }) {
  const [source, setSource] = useState("all");
  const [feed, setFeed] = useState("all");
  const [data, setData] = useState({ items: [], errors: [] });
  const [loading, setLoading] = useState(true);
  const [text, setText] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const r = await fetch(`/api/rss?source=${source}&feed=${feed}`).then((r) => r.json());
      setData(r);
    } catch (e) {
      setData({ items: [], errors: [e.message] });
    }
    setLoading(false);
  }, [source, feed]);

  useEffect(() => {
    load();
    const id = setInterval(load, 5 * 60 * 1000); // auto refresh every 5 min
    return () => clearInterval(id);
  }, [load]);

  const items = useMemo(() => {
    let list = data.items || [];
    // match = { symbol, name } for a single company page
    if (match) {
      const nm = (match.name || "").toLowerCase();
      list = list.filter((i) =>
        (match.symbol && i.symbol === match.symbol) ||
        (nm.length > 2 && (i.title + " " + i.description).toLowerCase().includes(nm)));
    }
    const t = text.trim().toLowerCase();
    if (t) list = list.filter((i) => (i.title + " " + i.description + " " + (i.symbol || "")).toLowerCase().includes(t));
    return list.slice(0, limit);
  }, [data, match, text, limit]);

  const tabs = source === "bse" ? BSE_TABS : source === "nse" ? NSE_TABS : NSE_TABS.slice(0, 6);

  return (
    <div className="card">
      <div className="row between" style={{ marginBottom: 10 }}>
        <h2 style={{ margin: 0 }}>{title}</h2>
        <span className="muted small">
          {loading ? "Refreshing…" : data.fetchedAt ? `Updated ${timeAgo(data.fetchedAt)} · auto-refresh 5 min` : ""}
          {" "}<button className="btn" style={{ padding: "3px 8px", marginLeft: 6 }} onClick={load}>↻</button>
        </span>
      </div>
      {showControls && (
        <>
          <div className="tabs" style={{ marginBottom: 8 }}>
            {[["all", "NSE + BSE"], ["nse", "NSE"], ["bse", "BSE"]].map(([k, l]) => (
              <button key={k} className={`btn ${source === k ? "on" : ""}`} onClick={() => { setSource(k); setFeed("all"); }}>{l}</button>
            ))}
          </div>
          <div className="tabs" style={{ marginBottom: 10 }}>
            {tabs.map(([k, l]) => (
              <button key={k} className={`btn ${feed === k ? "on" : ""}`} onClick={() => setFeed(k)}>{l}</button>
            ))}
          </div>
          <div className="search light" style={{ width: "100%", marginBottom: 6 }}>
            <input value={text} onChange={(e) => setText(e.target.value)} placeholder="Filter by company or keyword…" />
          </div>
        </>
      )}
      {data.errors?.length > 0 && !items.length && !loading && (
        <div className="err">Some feeds could not be reached right now: {data.errors.join("; ")}</div>
      )}
      <div className="news scroll">
        {loading && !items.length && [1, 2, 3, 4].map((i) => <div key={i} className="skeleton" style={{ margin: "14px 0" }} />)}
        {!loading && !items.length && <div className="muted small" style={{ padding: "12px 0" }}>No announcements match.</div>}
        {items.map((n, i) => (
          <div className="news-item" key={i}>
            <a href={n.link} target="_blank" rel="noreferrer">
              <div className="row small" style={{ marginBottom: 4 }}>
                <span className={`pill ${n.source.toLowerCase()}`}>{n.source}</span>
                <span className="muted">{n.category}</span>
                <span className="muted">· {n.date ? timeAgo(n.date) : n.dateText}</span>
              </div>
              <div className="t">{n.title}{n.symbol && <span className="muted small"> · {n.symbol}</span>}</div>
              {n.description && n.description !== n.title && <div className="d">{n.description}</div>}
            </a>
          </div>
        ))}
      </div>
    </div>
  );
}
