import { FEEDS } from "@/lib/rss";
export async function GET() {
  const out = {};
  for (const [s, f] of Object.entries(FEEDS)) out[s] = Object.fromEntries(Object.entries(f).map(([k, v]) => [k, v.label]));
  return Response.json(out);
}
