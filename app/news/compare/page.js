"use client";
import { Suspense, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import NewsTabs from "@/components/NewsTabs";
import SearchBox from "@/components/SearchBox";
import { COLORS } from "@/components/Charts";
import { buildGrid, exportExcel, exportPDF } from "@/lib/exportNews";

const iso = (d) => d.toISOString().slice(0, 10);
const daysAgo = (n) => iso(new Date(Date.now() - n * 864e5));
const PRESETS = [
  ["7D", () => daysAgo(7)], ["1M", () => daysAgo(30)], ["3M", () => daysAgo(90)],
  ["6M", () => daysAgo(182)], ["1Y", () => daysAgo(365)], ["YTD", () => `${new Date().getFullYear()}-01-01`],
];
const fmtDate = (d) =>
  new Date(d + "T00:00:00").toLocaleDateString("en-IN", { weekday: "short", day: "2-digit", month: "short", year: "numeric" });

// Turn a search pick (NSE or BSE) into an NSE trading symbol
async function toNseSymbol(r) {
  const s = r.symbol.replace(/\.(NS|BO)$/, "");
  if (r.symbol.endsWith(".NS") || /[A-Z]/i.test(s)) return s.toUpperCase();
  try {
    const j = await fetch(`/api/search?q=${encodeURIComponent(r.name)}`).then((x) => x.json());
    const ns = (j.results || []).find((x) => x.symbol.endsWith(".NS"));
    if (ns) return ns.symbol.replace(".NS", "");
  } catch {}
  return null;
}

function CompareNews() {
  const sp = useSearchParams();
  const router = useRouter();
  const companies = (sp.get("c") || "").split(",").filter(Boolean).map((x) => {
    const [symbol, name = ""] = x.split("|");
    return { symbol, name };
  });
  const from = sp.get("from") || daysAgo(90);
  const to = sp.get("to") || iso(new Date());

  const [data, setData] = useState({});
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState("");
  const [text, setText] = useState("");
  const [subject, setSubject] = useState("all");
  const [busy, setBusy] = useState("");
  const [note, setNote] = useState("");

  const setParams = (next) => {
    const q = new URLSearchParams();
    const cs = next.companies ?? companies;
    if (cs.length) q.set("c", cs.map((c) => `${c.symbol}|${c.name}`).join(","));
    q.set("from", next.from ?? from);
    q.set("to", next.to ?? to);
    router.replace(`/news/compare?${q.toString()}`);
  };

  const key = companies.map((c) => c.symbol).join(",") + from + to;
  useEffect(() => {
    if (!companies.length) { setData({}); return; }
    setLoading(true); setErr("");
    const c = companies.map((x) => `${x.symbol}|${x.name}`).join(",");
    fetch(`/api/news-history?c=${encodeURIComponent(c)}&from=${from}&to=${to}`)
      .then((r) => r.json())
      .then((j) => {
        if (j.error) setErr(j.error);
        setData(j.companies || {});
        if (j.errors?.length) setErr(`Some data could not be loaded: ${j.errors.join("; ")}`);
      })
      .catch((e) => setErr(e.message))
      .finally(() => setLoading(false));
  }, [key]);

  const add = async (r) => {
    setNote("");
    const sym = await toNseSymbol(r);
    if (!sym) { setNote(`Couldn't find an NSE listing for ${r.name}.`); return; }
    if (companies.some((c) => c.symbol === sym)) return;
    if (companies.length >= 6) { setNote("You can compare up to 6 companies."); return; }
    setParams({ companies: [...companies, { symbol: sym, name: r.name.replace(/,/g, "") }] });
  };

  // filters
  const filtered = useMemo(() => {
    const t = text.trim().toLowerCase();
    const out = {};
    companies.forEach((c) => {
      out[c.symbol] = (data[c.symbol] || []).filter(
        (i) =>
          (subject === "all" || i.subject === subject) &&
          (!t || `${i.subject} ${i.details} ${i.summary}`.toLowerCase().includes(t))
      );
    });
    return out;
  }, [data, text, subject, key]);

  const subjects = useMemo(
    () => [...new Set(Object.values(data).flat().map((i) => i.subject))].sort(),
    [data]
  );
  const grid = useMemo(() => buildGrid(companies, filtered), [filtered]);
  const total = Object.values(filtered).reduce((a, b) => a + b.length, 0);

  const doExport = async (kind) => {
    setBusy(kind);
    try {
      const args = { companies, data: filtered, from, to };
      kind === "xlsx" ? await exportExcel(args) : await exportPDF(args);
    } catch (e) { setErr("Export failed: " + e.message); }
    setBusy("");
  };

  return (
    <div>
      <NewsTabs />
      <div className="card" style={{ marginBottom: 16 }}>
        <div className="row between" style={{ marginBottom: 12 }}>
          <h2 style={{ margin: 0 }}>Compare company announcements</h2>
          <div className="row">
            <button className="btn" disabled={!total || !!busy} onClick={() => doExport("xlsx")}>
              {busy === "xlsx" ? "Preparing…" : "⬇ Excel"}
            </button>
            <button className="btn" disabled={!total || !!busy} onClick={() => doExport("pdf")}>
              {busy === "pdf" ? "Preparing…" : "⬇ PDF"}
            </button>
          </div>
        </div>

        <div className="row" style={{ marginBottom: 12, alignItems: "flex-start" }}>
          <SearchBox light onSelect={add} placeholder="+ Add company (NSE or BSE)" />
          <div className="row" style={{ flex: 1 }}>
            {companies.map((c, i) => (
              <span className="chip" key={c.symbol}>
                <span className="dot" style={{ background: COLORS[i % COLORS.length] }} />
                <b>{c.symbol}</b>
                <span className="muted small">{c.name}</span>
                <button onClick={() => setParams({ companies: companies.filter((x) => x.symbol !== c.symbol) })}>×</button>
              </span>
            ))}
            {!companies.length && <span className="muted">Search and add up to 6 companies to compare their announcements.</span>}
          </div>
        </div>
        {note && <div className="err" style={{ marginBottom: 10 }}>{note}</div>}

        <div className="row" style={{ gap: 14 }}>
          <div className="tabs">
            {PRESETS.map(([label, fn]) => {
              const f = fn();
              return (
                <button key={label} className={`btn ${from === f && to === iso(new Date()) ? "on" : ""}`}
                  onClick={() => setParams({ from: f, to: iso(new Date()) })}>{label}</button>
              );
            })}
          </div>
          <label className="row small muted" style={{ gap: 6 }}>
            From <input type="date" className="btn" value={from} max={to} onChange={(e) => e.target.value && setParams({ from: e.target.value })} />
          </label>
          <label className="row small muted" style={{ gap: 6 }}>
            To <input type="date" className="btn" value={to} min={from} max={iso(new Date())} onChange={(e) => e.target.value && setParams({ to: e.target.value })} />
          </label>
          <select className="btn" value={subject} onChange={(e) => setSubject(e.target.value)}>
            <option value="all">All subjects</option>
            {subjects.map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
          <div className="search light" style={{ width: 240, marginLeft: 0 }}>
            <input value={text} onChange={(e) => setText(e.target.value)} placeholder="Keyword (e.g. dividend, order)" />
          </div>
        </div>
      </div>

      {err && <div className="err" style={{ marginBottom: 12 }}>{err}</div>}

      {companies.length > 0 && (
        <div className="card" style={{ padding: 0, overflow: "hidden" }}>
          <div className="row between" style={{ padding: "14px 18px" }}>
            <b>{loading ? "Loading announcements…" : `${total} announcements · ${grid.length} days`}</b>
            <span className="muted small">NSE full history · BSE latest filings · newest first</span>
          </div>
          <div className="cmp-wrap">
            <table className="cmp">
              <thead>
                <tr>
                  <th className="cmp-date">Date</th>
                  {companies.map((c, i) => (
                    <th key={c.symbol} style={{ borderTop: `3px solid ${COLORS[i % COLORS.length]}` }}>
                      {c.name || c.symbol}
                      <div className="muted small" style={{ textTransform: "none", fontWeight: 500 }}>
                        {c.symbol} · {(filtered[c.symbol] || []).length} items
                      </div>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {loading && !grid.length && (
                  <tr><td colSpan={companies.length + 1}><div className="skeleton" style={{ height: 120 }} /></td></tr>
                )}
                {!loading && !grid.length && (
                  <tr><td colSpan={companies.length + 1} className="muted" style={{ padding: 24 }}>No announcements in this period.</td></tr>
                )}
                {grid.map((r) => (
                  <tr key={r.date}>
                    <td className="cmp-date">{fmtDate(r.date)}</td>
                    {r.cells.map((items, ci) => (
                      <td key={ci}>
                        {items.map((i) => (
                          <div className="ann" key={i.id}>
                            <div className="row small" style={{ gap: 6 }}>
                              <span className={`pill ${i.source.toLowerCase()}`}>{i.source}</span>
                              <b>{i.subject}</b>
                              <span className="muted">{i.time}</span>
                            </div>
                            {i.details && <div className="ann-d">{i.details}</div>}
                            {i.summary && (
                              <details className="small"><summary className="muted">Summary</summary><div className="ann-d">{i.summary}</div></details>
                            )}
                            {i.link && <a className="small ann-l" href={i.link} target="_blank" rel="noreferrer">Open document{i.size ? ` (${i.size})` : ""} ↗</a>}
                          </div>
                        ))}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

export default function Page() {
  return (
    <Suspense fallback={<div className="skeleton" style={{ height: 300 }} />}>
      <CompareNews />
    </Suspense>
  );
}
