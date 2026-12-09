import { FEEDS, readMany } from "@/lib/rss";
export const dynamic = "force-dynamic";
// /api/rss?source=nse|bse|all&feed=announcements|results|...|all
export async function GET(req) {
  const p = new URL(req.url).searchParams;
  const source = p.get("source") || "all";
  const feed = p.get("feed") || "all";
  const sources = source === "all" ? ["nse", "bse"] : [source];
  const list = [];
  for (const s of sources) {
    const keys = feed === "all"
      ? Object.keys(FEEDS[s] || {}).filter((k) => !["circulars", "sensex", "notices"].includes(k))
      : [feed].filter((k) => FEEDS[s]?.[k]);
    keys.forEach((k) => list.push([s, k]));
  }
  const { items, errors } = await readMany(list);
  return Response.json(
    { items: items.slice(0, 300), errors, fetchedAt: Date.now() },
    { headers: { "Cache-Control": "s-maxage=300, stale-while-revalidate=600" } }
  );
}
export async function OPTIONS() { return new Response(null); }
