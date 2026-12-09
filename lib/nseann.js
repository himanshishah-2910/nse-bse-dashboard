// Historical corporate announcements from NSE (same data as nseindia.com > Corporate Filings > Announcements)
const UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36";

let jar = { cookie: "", at: 0 };

async function cookie(force = false) {
  if (!force && jar.cookie && Date.now() - jar.at < 4 * 60 * 1000) return jar.cookie;
  const r = await fetch("https://www.nseindia.com/companies-listing/corporate-filings-announcements", {
    headers: { "User-Agent": UA, Accept: "text/html", "Accept-Language": "en-US,en;q=0.9" },
    redirect: "manual",
    cache: "no-store",
  });
  const sc = r.headers.getSetCookie ? r.headers.getSetCookie() : [];
  jar = { cookie: sc.map((c) => c.split(";")[0]).join("; "), at: Date.now() };
  return jar.cookie;
}

const dmy = (d) =>
  `${String(d.getUTCDate()).padStart(2, "0")}-${String(d.getUTCMonth() + 1).padStart(2, "0")}-${d.getUTCFullYear()}`;

async function call(symbol, from, to, retry = true) {
  const url = `https://www.nseindia.com/api/corporate-announcements?index=equities&symbol=${encodeURIComponent(
    symbol
  )}&from_date=${dmy(from)}&to_date=${dmy(to)}`;
  const r = await fetch(url, {
    headers: {
      "User-Agent": UA,
      Accept: "application/json, text/plain, */*",
      "Accept-Language": "en-US,en;q=0.9",
      Referer: "https://www.nseindia.com/companies-listing/corporate-filings-announcements",
      Cookie: await cookie(),
    },
    next: { revalidate: 900 },
  });
  if ((r.status === 401 || r.status === 403) && retry) {
    await cookie(true);
    return call(symbol, from, to, false);
  }
  if (!r.ok) throw new Error(`NSE ${r.status}`);
  const j = await r.json();
  return Array.isArray(j) ? j : j?.data || [];
}

// Split long ranges into 90-day windows so NSE returns everything
export async function nseAnnouncements(symbol, fromISO, toISO) {
  const from = new Date(fromISO + "T00:00:00Z");
  const to = new Date(toISO + "T00:00:00Z");
  const windows = [];
  for (let s = new Date(from); s <= to; ) {
    const e = new Date(Math.min(to.getTime(), s.getTime() + 89 * 864e5));
    windows.push([new Date(s), e]);
    s = new Date(e.getTime() + 864e5);
  }
  const out = [];
  const seen = new Set();
  // a few at a time to stay polite
  for (let i = 0; i < windows.length; i += 4) {
    const res = await Promise.all(windows.slice(i, i + 4).map(([a, b]) => call(symbol, a, b)));
    res.flat().forEach((x) => {
      const id = x.seq_id || x.attchmntFile || x.an_dt + x.desc;
      if (seen.has(id)) return;
      seen.add(id);
      const sd = x.sort_date || "";
      out.push({
        id,
        date: sd.slice(0, 10),
        time: sd.slice(11, 16),
        ts: Date.parse(sd.replace(" ", "T") + "+05:30") || null,
        symbol: x.symbol || symbol,
        company: x.sm_name || symbol,
        subject: x.desc || "Announcement",
        details: (x.attchmntText || "").replace(/\s+/g, " ").trim(),
        summary: x.voiceSummary || "",
        link: x.attchmntFile || "",
        size: x.fileSize || x.attFileSize || "",
        source: "NSE",
      });
    });
  }
  out.sort((a, b) => (b.ts || 0) - (a.ts || 0));
  return out;
}
