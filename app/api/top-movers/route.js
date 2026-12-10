import { history } from "@/lib/yahoo";
import { momentum, UNIVERSE } from "@/lib/momentum";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

let cache = { at: 0, data: null };

// Ranks 50 large NSE stocks by momentum. Cached for 10 minutes.
export async function GET() {
  if (cache.data && Date.now() - cache.at < 10 * 60 * 1000) return Response.json(cache.data);
  const out = [];
  for (let i = 0; i < UNIVERSE.length; i += 10) {
    const batch = await Promise.allSettled(UNIVERSE.slice(i, i + 10).map((s) => history(s, "6mo")));
    batch.forEach((r, k) => {
      if (r.status !== "fulfilled") return;
      const m = momentum(r.value.points.map((p) => p.c));
      if (!m) return;
      out.push({ symbol: UNIVERSE[i + k], name: r.value.meta.name, ...m });
    });
  }
  out.sort((a, b) => b.score - a.score);
  const data = { stocks: out, updated: Date.now() };
  if (out.length) cache = { at: Date.now(), data };
  return Response.json(data);
}
