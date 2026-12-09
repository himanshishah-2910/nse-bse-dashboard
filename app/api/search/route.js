import { search } from "@/lib/yahoo";
export const dynamic = "force-dynamic";
export async function GET(req) {
  const q = new URL(req.url).searchParams.get("q") || "";
  if (q.trim().length < 2) return Response.json({ results: [] });
  try {
    return Response.json({ results: await search(q) });
  } catch (e) {
    return Response.json({ results: [], error: e.message }, { status: 502 });
  }
}
