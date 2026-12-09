import { profile } from "@/lib/yahoo";
export const dynamic = "force-dynamic";
export async function GET(req) {
  const symbol = new URL(req.url).searchParams.get("symbol");
  if (!symbol) return Response.json({ error: "symbol required" }, { status: 400 });
  try {
    return Response.json(await profile(symbol));
  } catch (e) {
    return Response.json({ symbol, error: e.message }, { status: 200 });
  }
}
