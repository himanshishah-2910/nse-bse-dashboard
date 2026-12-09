"use client";
import { Area, AreaChart, CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

export const COLORS = ["#2554e8", "#e8590c", "#0a8f4e", "#9333ea", "#d92d20", "#0891b2"];

const fmtDate = (range) => (t) => {
  const d = new Date(t);
  if (range === "1d") return d.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" });
  if (range === "5y" || range === "max") return d.toLocaleDateString("en-IN", { month: "short", year: "2-digit" });
  return d.toLocaleDateString("en-IN", { day: "numeric", month: "short" });
};

export function PriceChart({ points = [], range = "1y" }) {
  if (!points.length) return <div className="skeleton" style={{ height: 300 }} />;
  const up = points[points.length - 1].c >= points[0].c;
  const color = up ? "#0a8f4e" : "#d92d20";
  return (
    <ResponsiveContainer width="100%" height={320}>
      <AreaChart data={points} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
        <defs>
          <linearGradient id="pg" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={color} stopOpacity={0.22} />
            <stop offset="100%" stopColor={color} stopOpacity={0} />
          </linearGradient>
        </defs>
        <CartesianGrid stroke="#eef1f6" vertical={false} />
        <XAxis dataKey="t" tickFormatter={fmtDate(range)} minTickGap={40} tick={{ fontSize: 12, fill: "#64748b" }} />
        <YAxis domain={["auto", "auto"]} width={64} tick={{ fontSize: 12, fill: "#64748b" }}
          tickFormatter={(v) => "₹" + Number(v).toLocaleString("en-IN", { maximumFractionDigits: 0 })} />
        <Tooltip labelFormatter={(t) => new Date(t).toLocaleString("en-IN")}
          formatter={(v) => ["₹" + Number(v).toLocaleString("en-IN", { maximumFractionDigits: 2 }), "Close"]} />
        <Area type="monotone" dataKey="c" stroke={color} strokeWidth={2} fill="url(#pg)" dot={false} />
      </AreaChart>
    </ResponsiveContainer>
  );
}

// Compare: % return from start of range, so different prices line up
export function CompareChart({ series = [], range = "1y" }) {
  if (!series.length) return <div className="skeleton" style={{ height: 320 }} />;
  const map = new Map();
  series.forEach((s) => {
    const base = s.points[0]?.c;
    s.points.forEach((p) => {
      const day = range === "1d" || range === "5d" ? p.t : new Date(new Date(p.t).toDateString()).getTime();
      const row = map.get(day) || { t: day };
      row[s.symbol] = base ? ((p.c - base) / base) * 100 : null;
      map.set(day, row);
    });
  });
  const data = [...map.values()].sort((a, b) => a.t - b.t);
  return (
    <ResponsiveContainer width="100%" height={340}>
      <LineChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
        <CartesianGrid stroke="#eef1f6" vertical={false} />
        <XAxis dataKey="t" tickFormatter={fmtDate(range)} minTickGap={40} tick={{ fontSize: 12, fill: "#64748b" }} />
        <YAxis width={52} tick={{ fontSize: 12, fill: "#64748b" }} tickFormatter={(v) => `${v.toFixed(0)}%`} />
        <Tooltip labelFormatter={(t) => new Date(t).toLocaleDateString("en-IN")}
          formatter={(v, n) => [`${v > 0 ? "+" : ""}${Number(v).toFixed(2)}%`, n.replace(/\.(NS|BO)$/, "")]} />
        <Legend formatter={(v) => v.replace(/\.(NS|BO)$/, "")} />
        {series.map((s, i) => (
          <Line key={s.symbol} type="monotone" dataKey={s.symbol} stroke={COLORS[i % COLORS.length]} strokeWidth={2} dot={false} connectNulls />
        ))}
      </LineChart>
    </ResponsiveContainer>
  );
}
