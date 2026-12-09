import { nseAnnouncements } from "@/lib/nseann";
import { readFeed } from "@/lib/rss";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

// /api/news-history?c=TCS|Tata Consultancy Services,INFY|Infosys&from=2026-01-01&to=2026-12-09
export async function GET(req) {
  const p = new URL(req.url).searchParams;
  const today = new Date().toISOString().slice(0, 10);
  const to = p.get("to") || today;
  const from = p.get("from") || new Date(Date.now() - 90 * 864e5).toISOString().slice(0, 10);
  if ((Date.parse(to) - Date.parse(from)) / 864e5 > 3 * 366)
    return Response.json({ error: "Please choose a range of 3 years or less." }, { status: 400 });

  const companies = (p.get("c") || "").split(",").filter(Boolean).slice(0, 6).map((x) => {
    const [symbol, name = ""] = x.split("|");
    return { symbol: symbol.toUpperCase(), name };
  });

  // Recent BSE items (BSE's history search blocks cloud servers, so BSE = latest RSS only)
  let bse = [];
  try { bse = await readFeed("bse", "announcements"); } catch {}

  const result = {};
  const errors = [];
  await Promise.all(
    companies.map(async ({ symbol, name }) => {
      let items = [];
      try {
        items = await nseAnnouncements(symbol, from, to);
      } catch (e) {
        errors.push(`${symbol}: ${e.message}`);
      }
      const key = name.toLowerCase().replace(/\b(limited|ltd\.?)\b/g, "").replace(/[.,]/g, "").trim().split(/\s+/).slice(0, 2).join(" ");
      if (key.length > 2) {
        bse
          .filter((b) => b.title.toLowerCase().includes(key) && b.date)
          .forEach((b) => {
            const d = new Date(b.date + 5.5 * 3600e3).toISOString();
            const date = d.slice(0, 10);
            if (date < from || date > to) return;
            items.push({
              id: "bse-" + b.link + b.date, date, time: d.slice(11, 16), ts: b.date,
              symbol, company: b.title, subject: "BSE filing", details: b.description,
              summary: "", link: b.link, size: "", source: "BSE",
            });
          });
      }
      items.sort((a, b) => (b.ts || 0) - (a.ts || 0));
      result[symbol] = items;
    })
  );
  return Response.json({ from, to, companies: result, errors, fetchedAt: Date.now() });
}
