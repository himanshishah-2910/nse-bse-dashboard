"use client";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";

export default function SearchBox({ onSelect, light = false, placeholder = "Search company (e.g. Tata Motors)" }) {
  const [q, setQ] = useState("");
  const [res, setRes] = useState([]);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const router = useRouter();
  const box = useRef(null);

  useEffect(() => {
    if (q.trim().length < 2) { setRes([]); return; }
    setLoading(true);
    const id = setTimeout(async () => {
      try {
        const r = await fetch(`/api/search?q=${encodeURIComponent(q)}`).then((r) => r.json());
        setRes(r.results || []);
        setOpen(true);
      } catch { setRes([]); }
      setLoading(false);
    }, 280);
    return () => clearTimeout(id);
  }, [q]);

  useEffect(() => {
    const h = (e) => box.current && !box.current.contains(e.target) && setOpen(false);
    document.addEventListener("mousedown", h);
    return () => document.removeEventListener("mousedown", h);
  }, []);

  const pick = (r) => {
    setOpen(false); setQ("");
    if (onSelect) onSelect(r);
    else router.push(`/company/${encodeURIComponent(r.symbol)}`);
  };

  return (
    <div className={`search ${light ? "light" : ""}`} ref={box}>
      <input value={q} onChange={(e) => setQ(e.target.value)} onFocus={() => res.length && setOpen(true)} placeholder={placeholder} />
      {open && (
        <div className="dropdown">
          {loading && !res.length && <div className="muted small" style={{ padding: 12 }}>Searching…</div>}
          {!loading && !res.length && <div className="muted small" style={{ padding: 12 }}>No NSE/BSE match</div>}
          {res.map((r) => (
            <button key={r.symbol} onClick={() => pick(r)}>
              <span className={`pill ${r.exchange.toLowerCase()}`}>{r.exchange}</span>
              <span style={{ flex: 1 }}>
                <b>{r.symbol.replace(/\.(NS|BO)$/, "")}</b>
                <div className="muted small">{r.name}</div>
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
