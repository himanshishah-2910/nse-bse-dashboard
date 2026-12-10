import YahooFinance from "yahoo-finance2";

const UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36";

let yf;
function client() {
  if (!yf) yf = new YahooFinance({ suppressNotices: ["yahooSurvey", "ripHistorical"] });
  return yf;
}

async function getJSON(url, revalidate = 60) {
  const res = await fetch(url, {
    headers: { "User-Agent": UA, Accept: "application/json" },
    next: { revalidate },
  });
  if (!res.ok) throw new Error(`Yahoo ${res.status}`);
  return res.json();
}

// Search NSE + BSE listed companies
export async function search(q) {
  const url = `https://query2.finance.yahoo.com/v1/finance/search?q=${encodeURIComponent(
    q
  )}&quotesCount=20&newsCount=0&region=IN&lang=en-IN`;
  const data = await getJSON(url, 3600);
  return (data.quotes || [])
    .filter((x) => /\.(NS|BO)$/.test(x.symbol || "") || x.symbol?.startsWith("^"))
    .map((x) => ({
      symbol: x.symbol,
      name: x.longname || x.shortname || x.symbol,
      exchange: x.symbol.endsWith(".NS") ? "NSE" : x.symbol.endsWith(".BO") ? "BSE" : x.exchDisp || "",
      type: x.quoteType,
    }));
}

// Price history + live-ish quote (from chart meta). No key needed.
export async function history(symbol, range = "1y", interval) {
  const iv =
    interval ||
    ({ "1d": "5m", "5d": "30m", "1mo": "1d", "6mo": "1d", "1y": "1d", "2y": "1d", "5y": "1wk", max: "1mo" }[range] || "1d");
  const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(
    symbol
  )}?range=${range}&interval=${iv}&includePrePost=false`;
  const data = await getJSON(url, range === "1d" || range === "5d" ? 60 : 900);
  const r = data?.chart?.result?.[0];
  if (!r) throw new Error(data?.chart?.error?.description || "No data");
  const ts = r.timestamp || [];
  const q = r.indicators?.quote?.[0] || {};
  const points = ts
    .map((t, i) => ({
      t: t * 1000,
      o: q.open?.[i],
      h: q.high?.[i],
      l: q.low?.[i],
      c: q.close?.[i],
      v: q.volume?.[i],
    }))
    .filter((p) => p.c != null);
  return { meta: metaToQuote(r.meta, range), points };
}

// chartPreviousClose is the close *before the chart window*, so it only equals
// yesterday's close for a 1-day chart. Never use it for longer ranges.
function metaToQuote(m = {}, range = "1d") {
  const prev = m.previousClose ?? (range === "1d" ? m.chartPreviousClose : null);
  const price = m.regularMarketPrice;
  return {
    symbol: m.symbol,
    name: m.longName || m.shortName || m.symbol,
    currency: m.currency,
    exchange: m.fullExchangeName || m.exchangeName,
    price,
    prevClose: prev,
    change: price != null && prev != null ? price - prev : null,
    changePct: price != null && prev ? ((price - prev) / prev) * 100 : null,
    dayHigh: m.regularMarketDayHigh,
    dayLow: m.regularMarketDayLow,
    volume: m.regularMarketVolume,
    high52: m.fiftyTwoWeekHigh,
    low52: m.fiftyTwoWeekLow,
    time: m.regularMarketTime ? m.regularMarketTime * 1000 : null,
  };
}

export async function quote(symbol) {
  const { meta } = await history(symbol, "1d", "5m");
  return meta;
}

const raw = (v) => (v && typeof v === "object" && "raw" in v ? v.raw : v);

// Company details + fundamentals
export async function profile(symbol) {
  const [s, qt] = await Promise.all([
    client().quoteSummary(
      symbol,
      { modules: ["price", "summaryDetail", "defaultKeyStatistics", "financialData", "assetProfile"] },
      { validateResult: false }
    ),
    client().quote(symbol, {}, { validateResult: false }).catch(() => null),
  ]);
  const p = s.price || {};
  const d = s.summaryDetail || {};
  const k = s.defaultKeyStatistics || {};
  const f = s.financialData || {};
  const a = s.assetProfile || {};
  const shares = raw(k.sharesOutstanding ?? k.impliedSharesOutstanding) ?? qt?.sharesOutstanding;
  const px = raw(p.regularMarketPrice ?? f.currentPrice) ?? qt?.regularMarketPrice;
  // Some companies (e.g. Infosys, Wipro) report financials in USD: convert to INR
  let fx = 1;
  const fc = f.financialCurrency;
  if (fc && fc !== "INR") {
    try { fx = (await quote(`${fc}INR=X`)).price || 1; } catch {}
  }
  const money = (v) => (raw(v) != null ? raw(v) * fx : null);
  return {
    symbol,
    name: p.longName || p.shortName,
    sector: a.sector,
    industry: a.industry,
    website: a.website,
    city: a.city,
    employees: a.fullTimeEmployees,
    about: a.longBusinessSummary,
    officers: (a.companyOfficers || []).slice(0, 5).map((o) => ({ name: o.name, title: o.title })),
    marketCap: raw(p.marketCap ?? d.marketCap) ?? qt?.marketCap ?? (shares && px ? shares * px : null),
    pe: raw(d.trailingPE) ?? qt?.trailingPE,
    forwardPe: raw(d.forwardPE ?? k.forwardPE),
    pb: raw(k.priceToBook) ?? qt?.priceToBook,
    eps: raw(k.trailingEps) ?? qt?.epsTrailingTwelveMonths,
    bookValue: raw(k.bookValue) ?? qt?.bookValue,
    dividendYield: raw(d.dividendYield) != null ? raw(d.dividendYield) * 100 : null,
    beta: raw(d.beta ?? k.beta),
    roe: raw(f.returnOnEquity) != null ? raw(f.returnOnEquity) * 100 : null,
    roa: raw(f.returnOnAssets) != null ? raw(f.returnOnAssets) * 100 : null,
    debtToEquity: raw(f.debtToEquity),
    profitMargin: raw(f.profitMargins) != null ? raw(f.profitMargins) * 100 : null,
    revenue: money(f.totalRevenue),
    revenueGrowth: raw(f.revenueGrowth) != null ? raw(f.revenueGrowth) * 100 : null,
    earningsGrowth: raw(f.earningsGrowth) != null ? raw(f.earningsGrowth) * 100 : null,
    totalCash: money(f.totalCash),
    totalDebt: money(f.totalDebt),
    reportedCurrency: fc || "INR",
    high52: raw(d.fiftyTwoWeekHigh),
    low52: raw(d.fiftyTwoWeekLow),
    avgVolume: raw(d.averageVolume),
  };
}
