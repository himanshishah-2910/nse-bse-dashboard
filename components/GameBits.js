"use client";
import { useEffect, useRef, useState } from "react";
import { Cell, Line, LineChart, Pie, PieChart, ResponsiveContainer, Tooltip, YAxis } from "recharts";

export const PALETTE = ["#2554e8", "#e8590c", "#0a8f4e", "#9333ea", "#d92d20", "#0891b2", "#ca8a04", "#db2777", "#4f46e5", "#059669", "#64748b"];

// Number that animates smoothly to its new value
export function CountUp({ value, format = (v) => v.toFixed(0), duration = 700 }) {
  const [shown, setShown] = useState(value ?? 0);
  const from = useRef(value ?? 0);
  useEffect(() => {
    if (value == null || isNaN(value)) return;
    const start = performance.now(), a = from.current, b = value;
    let raf;
    const step = (t) => {
      const k = Math.min(1, (t - start) / duration);
      const e = 1 - Math.pow(1 - k, 3);
      setShown(a + (b - a) * e);
      if (k < 1) raf = requestAnimationFrame(step);
      else from.current = b;
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [value]);
  return <>{format(shown)}</>;
}

export function Spark({ data = [], up = true, height = 34 }) {
  if (data.length < 2) return <div style={{ height }} />;
  return (
    <ResponsiveContainer width="100%" height={height}>
      <LineChart data={data.map((c, i) => ({ i, c }))} margin={{ top: 2, bottom: 2, left: 0, right: 0 }}>
        <YAxis hide domain={["dataMin", "dataMax"]} />
        <Line type="monotone" dataKey="c" stroke={up ? "#0a8f4e" : "#d92d20"} strokeWidth={1.8} dot={false} isAnimationActive={false} />
      </LineChart>
    </ResponsiveContainer>
  );
}

export function Donut({ slices = [], label, size = 150 }) {
  const data = slices.filter((s) => s.value > 0);
  return (
    <div style={{ textAlign: "center" }}>
      <div style={{ width: size, height: size, margin: "0 auto", position: "relative" }}>
        <ResponsiveContainer>
          <PieChart>
            <Pie data={data} dataKey="value" nameKey="name" innerRadius={size * 0.32} outerRadius={size * 0.48} paddingAngle={1.5} isAnimationActive>
              {data.map((s) => <Cell key={s.name} fill={s.color} />)}
            </Pie>
            <Tooltip formatter={(v, n) => [`${(v * 100).toFixed(1)}%`, n]} />
          </PieChart>
        </ResponsiveContainer>
      </div>
      <div className="g-donut-label">{label}</div>
    </div>
  );
}

// Lightweight confetti burst (no library)
export function Confetti({ fire }) {
  const ref = useRef(null);
  useEffect(() => {
    if (!fire || !ref.current) return;
    const cv = ref.current, ctx = cv.getContext("2d");
    cv.width = window.innerWidth; cv.height = window.innerHeight;
    const parts = Array.from({ length: 160 }, () => ({
      x: cv.width / 2 + (Math.random() - 0.5) * 200, y: cv.height * 0.35,
      vx: (Math.random() - 0.5) * 14, vy: -Math.random() * 14 - 4,
      s: 5 + Math.random() * 6, r: Math.random() * 6, c: PALETTE[Math.floor(Math.random() * 8)],
    }));
    let raf, t = 0;
    const tick = () => {
      ctx.clearRect(0, 0, cv.width, cv.height);
      parts.forEach((p) => {
        p.vy += 0.35; p.x += p.vx; p.y += p.vy; p.r += 0.15;
        ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.r); ctx.fillStyle = p.c;
        ctx.fillRect(-p.s / 2, -p.s / 4, p.s, p.s / 2); ctx.restore();
      });
      if (++t < 150) raf = requestAnimationFrame(tick); else ctx.clearRect(0, 0, cv.width, cv.height);
    };
    tick();
    return () => cancelAnimationFrame(raf);
  }, [fire]);
  return <canvas ref={ref} className="g-confetti" />;
}
