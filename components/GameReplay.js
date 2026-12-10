"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { CartesianGrid, Legend, Line, LineChart, ReferenceDot, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { simulate } from "@/lib/strategy";
import { CountUp, Confetti } from "@/components/GameBits";

const STARTS = [["3M", 91], ["6M", 182], ["1Y", 365]];
const SPEEDS = [["1×", 140], ["2×", 70], ["5×", 28]];
const inr = (v) => "₹" + Math.round(v).toLocaleString("en-IN");
const pc = (v, d = 1) => (v == null ? "—" : `${v >= 0 ? "+" : ""}${(v * 100).toFixed(d)}%`);
const fmtD = (d) => new Date(d + "T00:00:00").toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "2-digit" });

export default function GameReplay({ holdings, hist, bench, opts, onDiscuss }) {
  const [start, setStart] = useState(182);
  const [speed, setSpeed] = useState(70);
  const [idx, setIdx] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [boom, setBoom] = useState(0);
  const timer = useRef(null);

  const ready = holdings.length > 0 && holdings.every((h) => hist[h.symbol]?.length);
  const sim = useMemo(() => {
    if (!ready) return null;
    const series = Object.fromEntries(holdings.map((h) => [h.symbol, hist[h.symbol]]));
    return simulate(series, holdings.map((h) => ({ symbol: h.symbol, qty: h.qty })), Date.now() - start * 864e5, opts, bench);
  }, [ready, holdings, hist, bench, opts, start]);

  const n = sim?.points.length || 0;
  const done = n > 0 && idx >= n - 1;

  useEffect(() => { setIdx(0); setPlaying(false); }, [sim]);
  useEffect(() => {
    clearInterval(timer.current);
    if (!playing || !sim) return;
    timer.current = setInterval(() => {
      setIdx((i) => {
        if (i >= n - 1) { setPlaying(false); return i; }
        return i + 1;
      });
    }, speed);
    return () => clearInterval(timer.current);
  }, [playing, speed, sim, n]);
  useEffect(() => { if (done && sim && sim.result.meera > sim.result.you) setBoom((b) => b + 1); }, [done]);

  if (!holdings.length) return null;
  if (!ready || !sim) {
    return <div className="card g-replay"><h2>⏱ Time Machine</h2><div className="skeleton" style={{ height: 200 }} /></div>;
  }

  const cur = sim.points[Math.min(idx, n - 1)];
  const shown = sim.points.slice(0, idx + 1);
  const evs = sim.events.filter((e) => e.i <= cur.i);
  const latest = evs[evs.length - 1];
  const youR = cur.you / sim.startVal - 1, meR = cur.meera / sim.startVal - 1, bR = cur.bench ? cur.bench / sim.startVal - 1 : null;
  const lead = meR - youR;
  const r = sim.result;
  const winner = r.meera > r.you ? "meera" : "you";

  return (
    <div className="card g-replay">
      <Confetti fire={boom} />
      <div className="row between" style={{ marginBottom: 6 }}>
        <div>
          <h2 style={{ margin: 0 }}>⏱ Time Machine — replay the past with real prices</h2>
          <div className="muted small">Both start with your stocks bought on {fmtD(sim.points[0].date)}. You hold; Meera rebalances every {opts.rebalanceEvery === 1 ? "day" : `${opts.rebalanceEvery} trading days`} using only data known on that day.</div>
        </div>
        <div className="row">
          <div className="tabs">{STARTS.map(([l, d]) => <button key={l} className={`btn ${start === d ? "on" : ""}`} onClick={() => setStart(d)}>{l} ago</button>)}</div>
          <div className="tabs">{SPEEDS.map(([l, s]) => <button key={l} className={`btn ${speed === s ? "on" : ""}`} onClick={() => setSpeed(s)}>{l}</button>)}</div>
        </div>
      </div>

      <div className="g-race">
        <div className="g-racer you">
          <div className="g-racer-k">🧑 You (hold)</div>
          <div className="g-racer-v"><CountUp value={cur.you} format={inr} duration={speed * 0.9} /></div>
          <div className={`g-racer-r ${youR >= 0 ? "up" : "down"}`}>{pc(youR)}</div>
        </div>
        <div className="g-vs">
          <div className="g-day">Day {cur.i + 1}<span>{fmtD(cur.date)}</span></div>
          <div className={`g-lead ${lead >= 0 ? "up" : "down"}`}>{lead >= 0 ? "Meera ahead by" : "You're ahead by"} {Math.abs(lead * 100).toFixed(1)}%</div>
          <div className="row" style={{ justifyContent: "center", gap: 8, marginTop: 8 }}>
            {!playing ? (
              <button className="btn primary g-play" onClick={() => { if (done) setIdx(0); setPlaying(true); }}>{done ? "↺ Replay" : idx > 0 ? "▶ Resume" : "▶ Start race"}</button>
            ) : (
              <button className="btn g-play" onClick={() => setPlaying(false)}>❚❚ Pause</button>
            )}
            <button className="btn" onClick={() => { setPlaying(false); setIdx(n - 1); }} title="Skip to end">⏭</button>
          </div>
        </div>
        <div className="g-racer meera">
          <div className="g-racer-k">🤖 Meera (AI)</div>
          <div className="g-racer-v"><CountUp value={cur.meera} format={inr} duration={speed * 0.9} /></div>
          <div className={`g-racer-r ${meR >= 0 ? "up" : "down"}`}>{pc(meR)}</div>
        </div>
      </div>
      <div className="g-progress"><i style={{ width: `${((idx + 1) / n) * 100}%` }} /></div>

      <div className="grid g2" style={{ marginTop: 12 }}>
        <div>
          <ResponsiveContainer width="100%" height={300}>
            <LineChart data={shown} margin={{ top: 8, right: 10, left: 0, bottom: 0 }}>
              <CartesianGrid stroke="#eef1f6" vertical={false} />
              <XAxis dataKey="date" type="category" tickFormatter={fmtD} minTickGap={50} tick={{ fontSize: 11, fill: "#64748b" }} />
              <YAxis domain={["auto", "auto"]} width={70} tick={{ fontSize: 11, fill: "#64748b" }} tickFormatter={(v) => "₹" + (v / 1000).toFixed(0) + "k"} />
              <Tooltip labelFormatter={fmtD} formatter={(v, k) => [inr(v), k === "you" ? "You (hold)" : k === "meera" ? "Meera (AI)" : "NIFTY 50"]} />
              <Legend formatter={(k) => (k === "you" ? "You (hold)" : k === "meera" ? "Meera (AI)" : "NIFTY 50")} />
              <Line dataKey="bench" stroke="#94a3b8" strokeDasharray="4 4" strokeWidth={1.5} dot={false} isAnimationActive={false} />
              <Line dataKey="you" stroke="#e8590c" strokeWidth={2.5} dot={false} isAnimationActive={false} />
              <Line dataKey="meera" stroke="#2554e8" strokeWidth={3} dot={false} isAnimationActive={false} />
              {evs.filter((e) => e.kind === "stop").map((e) => {
                const p = sim.points[e.i];
                return p ? <ReferenceDot key={e.i} x={p.date} y={p.meera} r={4} fill="#d92d20" stroke="#fff" /> : null;
              })}
            </LineChart>
          </ResponsiveContainer>
          <div className="muted small">🔴 = stop-loss triggered · grey dashed = NIFTY 50 with the same starting amount</div>
        </div>
        <div className="g-feed">
          <div className="g-feed-h">Meera&apos;s decisions <span className="muted small">({evs.length})</span></div>
          {latest && <div key={latest.i} className={`g-ev latest ${latest.kind}`}><b>Day {latest.i + 1}</b> · {fmtD(latest.date)}<div className="g-ev-main">{latest.text}</div><div className="g-ev-why">{latest.detail}</div></div>}
          <div className="g-feed-list">
            {evs.slice(0, -1).reverse().map((e) => (
              <div key={e.i} className={`g-ev ${e.kind}`}><b>Day {e.i + 1}</b> · {e.text}</div>
            ))}
            {!evs.length && <div className="muted small">Press ▶ Start race and watch Meera react to the market.</div>}
          </div>
        </div>
      </div>

      {done && (
        <div className={`g-score ${winner}`}>
          <div className="g-score-title">{winner === "meera" ? "🏆 Meera wins this round!" : "🧑 You win this round. Holding beat rotation this time!"}</div>
          <div className="g-score-grid">
            <div><span>You (hold)</span><b className={r.you >= 0 ? "up" : "down"}>{pc(r.you)}</b><em>worst dip {pc(r.ddYou)}</em></div>
            <div><span>Meera (AI)</span><b className={r.meera >= 0 ? "up" : "down"}>{pc(r.meera)}</b><em>worst dip {pc(r.ddMeera)}</em></div>
            <div><span>NIFTY 50</span><b className={(r.bench ?? 0) >= 0 ? "up" : "down"}>{pc(r.bench)}</b><em>benchmark</em></div>
            <div><span>Meera&apos;s trades</span><b>{sim.trades}</b><em>charges {inr(sim.costs)}</em></div>
          </div>
          <div className="row" style={{ justifyContent: "center", marginTop: 10 }}>
            <button className="btn primary" onClick={() => onDiscuss?.(
              `I replayed my portfolio in the Time Machine from ${fmtD(sim.points[0].date)} to ${fmtD(cur.date)}. Holding returned ${pc(r.you)} (worst dip ${pc(r.ddYou)}), Meera's momentum strategy returned ${pc(r.meera)} (worst dip ${pc(r.ddMeera)}) with ${sim.trades} trades, NIFTY 50 returned ${pc(r.bench)}. Key decisions: ${sim.events.slice(-4).map((e) => `Day ${e.i + 1}: ${e.text}`).join(" | ")}. Explain in simple words why the result came out this way.`, "💬 Why did the Time Machine result come out this way?"
            )}>💬 Ask Meera why</button>
          </div>
          <div className="muted small" style={{ textAlign: "center", marginTop: 6 }}>Simulation on past prices for learning. Past results don&apos;t predict future returns.</div>
        </div>
      )}
    </div>
  );
}
