import { history } from "@/lib/yahoo";
export const dynamic = "force-dynamic";
// /api/history?symbol=RELIANCE.NS&range=1y
export async function GET(req) {
  const p = new URL(req.url).searchParams;
  const symbol = p.get("symbol");
  const range = p.get("range") || "1y";
  if (!symbol) return Response.json({ error: "symbol required" }, { status: 400 });
  try {
    return Response.json(await history(symbol, range));
  } catch (e) {
    return Response.json({ error: e.message }, { status: 502 });
  }
}
