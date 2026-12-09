import { quote } from "@/lib/yahoo";
export const dynamic = "force-dynamic";
// /api/quote?symbols=RELIANCE.NS,TCS.NS
export async function GET(req) {
  const syms = (new URL(req.url).searchParams.get("symbols") || "")
    .split(",").map((s) => s.trim()).filter(Boolean).slice(0, 25);
  const out = await Promise.allSettled(syms.map((s) => quote(s)));
  return Response.json({
    quotes: out.map((r, i) => (r.status === "fulfilled" ? r.value : { symbol: syms[i], error: r.reason?.message })),
  });
}
