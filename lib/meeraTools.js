// Tools Meera can call. Each returns compact JSON built from the dashboard's own data sources.
import { search, quote, history, profile } from "@/lib/yahoo";
import { readMany, FEEDS } from "@/lib/rss";
import { nseAnnouncements } from "@/lib/nseann";

const r2 = (n) => (n == null || isNaN(n) ? null : Math.round(n * 100) / 100);
const crore = (n) => (n == null ? null : `₹${Math.round(n / 1e7).toLocaleString("en-IN")} Cr`);
const cut = (s = "", n = 400) => (s.length > n ? s.slice(0, n) + "…" : s);
const todayIST = () => new Date(Date.now() + 5.5 * 3600e3).toISOString().slice(0, 10);
const daysAgo = (n) => new Date(Date.now() + 5.5 * 3600e3 - n * 864e5).toISOString().slice(0, 10);

// Accept "TCS", "TCS.NS", "500325.BO", "^NSEI"
const yahooSym = (s) => {
  s = String(s || "").trim().toUpperCase();
  if (!s) return s;
  if (s.startsWith("^") || /\.(NS|BO)$/.test(s) || s.includes("=")) return s;
  return /^\d+$/.test(s) ? `${s}.BO` : `${s}.NS`;
};
const nseSym = (s) => String(s || "").trim().toUpperCase().replace(/\.(NS|BO)$/, "");

export const TOOL_SPECS = [
  {
    name: "search_company",
    description: "Find NSE/BSE listed companies or indices by name or partial symbol. Use first when the user names a company and you are not sure of its trading symbol.",
    parameters: { type: "object", properties: { query: { type: "string" } }, required: ["query"] },
  },
  {
    name: "get_quotes",
    description: "Latest price, day change, day range, 52-week range and volume for up to 10 symbols. Symbols like TCS, RELIANCE.NS, 500325.BO or indices ^NSEI (NIFTY 50), ^BSESN (SENSEX), ^NSEBANK, ^CNXIT.",
    parameters: { type: "object", properties: { symbols: { type: "array", items: { type: "string" } } }, required: ["symbols"] },
  },
  {
    name: "get_fundamentals",
    description: "Company profile and fundamentals: sector, industry, market cap, P/E, P/B, EPS, ROE, ROA, debt/equity, margins, revenue, growth, dividend yield, cash, debt, management, business description.",
    parameters: { type: "object", properties: { symbol: { type: "string" } }, required: ["symbol"] },
  },
  {
    name: "get_price_history",
    description: "Price performance over a period: start/end price, % return, highest and lowest close with dates, plus a sampled price series.",
    parameters: {
      type: "object",
      properties: {
        symbol: { type: "string" },
        range: { type: "string", enum: ["5d", "1mo", "6mo", "1y", "5y", "max"] },
      },
      required: ["symbol", "range"],
    },
  },
  {
    name: "get_live_feed",
    description: "Latest exchange announcements from the official NSE and BSE RSS feeds (roughly the last day). Filter by keyword (company name, symbol or topic like 'dividend').",
    parameters: {
      type: "object",
      properties: {
        source: { type: "string", enum: ["all", "nse", "bse"] },
        feed: { type: "string", enum: ["all", "announcements", "results", "actions", "board", "insider", "circulars", "notices"] },
        keyword: { type: "string" },
        limit: { type: "integer" },
      },
    },
  },
  {
    name: "get_announcements_history",
    description: "Historical corporate announcements of one company from NSE for any date range (up to 3 years). Use for questions like 'what did X announce in the last 3 months', 'any dividend/board meeting/order news'. Dates are YYYY-MM-DD.",
    parameters: {
      type: "object",
      properties: {
        symbol: { type: "string", description: "NSE trading symbol, e.g. TCS, INFY, RELIANCE" },
        from: { type: "string" },
        to: { type: "string" },
        keyword: { type: "string", description: "optional text filter on subject/details" },
        limit: { type: "integer" },
      },
      required: ["symbol"],
    },
  },
];

export async function runTool(name, a = {}) {
  switch (name) {
    case "search_company": {
      const res = await search(a.query || "");
      return { results: res.slice(0, 10) };
    }
    case "get_quotes": {
      const syms = (a.symbols || []).slice(0, 10).map(yahooSym);
      const out = await Promise.allSettled(syms.map((s) => quote(s)));
      return {
        note: "Prices from Yahoo Finance, may be delayed ~15 min. Currency INR.",
        quotes: out.map((r, i) =>
          r.status === "fulfilled"
            ? {
                symbol: syms[i], name: r.value.name, price: r2(r.value.price), change: r2(r.value.change),
                changePct: r2(r.value.changePct), prevClose: r2(r.value.prevClose), dayLow: r2(r.value.dayLow),
                dayHigh: r2(r.value.dayHigh), high52: r2(r.value.high52), low52: r2(r.value.low52),
                volume: r.value.volume, asOf: r.value.time ? new Date(r.value.time).toISOString() : null,
              }
            : { symbol: syms[i], error: "not found" }
        ),
      };
    }
    case "get_fundamentals": {
      const p = await profile(yahooSym(a.symbol));
      return {
        symbol: p.symbol, name: p.name, sector: p.sector, industry: p.industry, city: p.city, website: p.website,
        employees: p.employees, marketCap: crore(p.marketCap), pe: r2(p.pe), forwardPe: r2(p.forwardPe), pb: r2(p.pb),
        eps: r2(p.eps), bookValue: r2(p.bookValue), roePct: r2(p.roe), roaPct: r2(p.roa), debtToEquity: r2(p.debtToEquity),
        profitMarginPct: r2(p.profitMargin), revenueTTM: crore(p.revenue), revenueGrowthPct: r2(p.revenueGrowth),
        earningsGrowthPct: r2(p.earningsGrowth), dividendYieldPct: r2(p.dividendYield), totalCash: crore(p.totalCash),
        totalDebt: crore(p.totalDebt), beta: r2(p.beta), high52: r2(p.high52), low52: r2(p.low52),
        officers: p.officers, about: cut(p.about, 700), source: "Yahoo Finance",
      };
    }
    case "get_price_history": {
      const { meta, points } = await history(yahooSym(a.symbol), a.range || "1y");
      if (!points.length) return { error: "no price data" };
      const first = points[0], last = points[points.length - 1];
      let hi = first, lo = first;
      points.forEach((p) => { if (p.c > hi.c) hi = p; if (p.c < lo.c) lo = p; });
      const d = (p) => new Date(p.t + 5.5 * 3600e3).toISOString().slice(0, 10);
      const step = Math.max(1, Math.floor(points.length / 24));
      return {
        symbol: meta.symbol, name: meta.name, range: a.range,
        start: { date: d(first), close: r2(first.c) }, end: { date: d(last), close: r2(last.c) },
        returnPct: r2(((last.c - first.c) / first.c) * 100),
        highestClose: { date: d(hi), close: r2(hi.c) }, lowestClose: { date: d(lo), close: r2(lo.c) },
        sampled: points.filter((_, i) => i % step === 0).map((p) => [d(p), r2(p.c)]),
      };
    }
    case "get_live_feed": {
      const source = a.source || "all";
      const feed = a.feed || "all";
      const sources = source === "all" ? ["nse", "bse"] : [source];
      const list = [];
      sources.forEach((s) => {
        const keys = feed === "all" ? Object.keys(FEEDS[s]).filter((k) => !["sensex", "circulars", "notices"].includes(k)) : [feed].filter((k) => FEEDS[s][k]);
        keys.forEach((k) => list.push([s, k]));
      });
      let { items } = await readMany(list);
      const kw = (a.keyword || "").toLowerCase().trim();
      if (kw) items = items.filter((i) => `${i.title} ${i.description} ${i.symbol || ""}`.toLowerCase().includes(kw));
      const lim = Math.min(a.limit || 15, 30);
      return {
        total: items.length,
        items: items.slice(0, lim).map((i) => ({
          source: i.source, category: i.category, company: i.title, symbol: i.symbol,
          when: i.date ? new Date(i.date + 5.5 * 3600e3).toISOString().slice(0, 16).replace("T", " ") + " IST" : i.dateText,
          details: cut(i.description, 300), link: i.link,
        })),
      };
    }
    case "get_announcements_history": {
      const to = a.to || todayIST();
      const from = a.from || daysAgo(90);
      let items = await nseAnnouncements(nseSym(a.symbol), from, to);
      const kw = (a.keyword || "").toLowerCase().trim();
      if (kw) items = items.filter((i) => `${i.subject} ${i.details} ${i.summary}`.toLowerCase().includes(kw));
      const bySubject = {};
      items.forEach((i) => (bySubject[i.subject] = (bySubject[i.subject] || 0) + 1));
      const lim = Math.min(a.limit || 20, 40);
      return {
        symbol: nseSym(a.symbol), from, to, total: items.length, countBySubject: bySubject, source: "NSE corporate announcements",
        items: items.slice(0, lim).map((i) => ({
          date: i.date, time: i.time, subject: i.subject, details: cut(i.details, 350),
          summary: cut(i.summary, 400), link: i.link,
        })),
      };
    }
    default:
      return { error: `unknown tool ${name}` };
  }
}
