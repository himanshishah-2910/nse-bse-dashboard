import { XMLParser } from "fast-xml-parser";

const UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36";

// Official exchange RSS feeds (free, no key)
export const FEEDS = {
  nse: {
    announcements: { page: "https://www.nseindia.com/companies-listing/corporate-filings-announcements", label: "Announcements", url: "https://nsearchives.nseindia.com/content/RSS/Online_announcements.xml" },
    results: { page: "https://www.nseindia.com/companies-listing/corporate-filings-financial-results", label: "Financial Results", url: "https://nsearchives.nseindia.com/content/RSS/Financial_Results.xml" },
    actions: { page: "https://www.nseindia.com/companies-listing/corporate-filings-actions", label: "Corporate Actions", url: "https://nsearchives.nseindia.com/content/RSS/Corporate_action.xml" },
    board: { page: "https://www.nseindia.com/companies-listing/corporate-filings-board-meetings", label: "Board Meetings", url: "https://nsearchives.nseindia.com/content/RSS/Board_Meetings.xml" },
    insider: { page: "https://www.nseindia.com/companies-listing/corporate-filings-insider-trading", label: "Insider Trading", url: "https://nsearchives.nseindia.com/content/RSS/InsiderTrading.xml" },
    circulars: { label: "NSE Circulars", url: "https://nsearchives.nseindia.com/content/RSS/Circulars.xml" },
  },
  bse: {
    announcements: {
      label: "Announcements",
      url: "https://www.bseindia.com/data/xml/announcements.xml",
      alt: "https://beta.bseindia.com/data/xml/announcements.xml",
    },
    notices: { label: "BSE Notices", url: "https://www.bseindia.com/data/xml/notices.xml" },
    sensex: { label: "Sensex", url: "https://www.bseindia.com/data/xml/sensexrss.xml" },
  },
};

const parser = new XMLParser({ ignoreAttributes: true, trimValues: true, processEntities: true });

const strip = (s) =>
  String(s ?? "")
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ")
    .trim();

function parseDate(s) {
  if (!s) return null;
  let t = Date.parse(s);
  if (!isNaN(t)) return t;
  // NSE style: "05-Dec-2026 18:30:00"
  const m = String(s).match(/(\d{1,2})-([A-Za-z]{3})-(\d{4})\s*(\d{1,2}:\d{2}(?::\d{2})?)?/);
  if (m) {
    t = Date.parse(`${m[2]} ${m[1]}, ${m[3]} ${m[4] || "00:00"} GMT+0530`);
    if (!isNaN(t)) return t;
  }
  return null;
}

async function fetchXml(url, source) {
  const res = await fetch(url, {
    headers: {
      "User-Agent": UA,
      Accept: "application/rss+xml, application/xml, text/xml, */*",
      "Accept-Language": "en-US,en;q=0.9",
      Referer: source === "bse" ? "https://www.bseindia.com/" : "https://www.nseindia.com/",
    },
    next: { revalidate: 300 }, // re-check the feed every 5 minutes
  });
  if (!res.ok) throw new Error(`${res.status}`);
  return res.text();
}

export async function readFeed(source, key) {
  const feed = FEEDS[source]?.[key];
  if (!feed) throw new Error("Unknown feed");
  let xml;
  try {
    xml = await fetchXml(feed.url, source);
  } catch (e) {
    if (!feed.alt) throw e;
    xml = await fetchXml(feed.alt, source);
  }
  const doc = parser.parse(xml);
  let items = doc?.rss?.channel?.item || doc?.feed?.entry || doc?.["rdf:RDF"]?.item || [];
  if (!Array.isArray(items)) items = [items];
  return items.map((it) => {
    const date = it.pubDate || it.published || it.updated || it["dc:date"];
    let link = typeof it.link === "string" ? it.link : it.link?.href || it.guid || "";
    const description = strip(it.description || it.summary);
    // NSE puts the trading symbol at the start: "RELIANCE   : Reliance ... informed"
    const sm = source === "nse" ? description.match(/^([A-Z0-9&\-]{2,20})\s+:/) : null;
    const symbol = sm ? sm[1] : null;
    if (!link || !String(link).trim()) {
      link = symbol
        ? `https://www.nseindia.com/get-quotes/equity?symbol=${encodeURIComponent(symbol)}`
        : feed.page || "";
    }
    return {
      title: strip(it.title),
      description: description.slice(0, 400),
      symbol,
      link: String(link).trim(),
      date: parseDate(date),
      dateText: date ? String(date) : "",
      source: source.toUpperCase(),
      category: feed.label,
    };
  });
}

// Merge several feeds into one list, newest first
export async function readMany(list) {
  const results = await Promise.allSettled(list.map(([s, k]) => readFeed(s, k)));
  const items = [];
  const errors = [];
  results.forEach((r, i) => {
    if (r.status === "fulfilled") {
      // drop mutual-fund NAV noise, and cap each feed so one feed can't crowd out the rest
      const clean = r.value.filter((x) => !/Declaration of NAV/i.test(x.description));
      items.push(...clean.slice(0, 80));
    }
    else errors.push(`${list[i][0].toUpperCase()} ${list[i][1]}: ${r.reason?.message}`);
  });
  items.sort((a, b) => (b.date || 0) - (a.date || 0));
  return { items, errors };
}
