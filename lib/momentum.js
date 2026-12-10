// Simple, explainable momentum used by AI Picks (works on server and in the browser).
// Rising stock = gaining over 1 week / 1 month / 3 months and trading above its 50-day average.

const ret = (c, n) => (c.length > n && c[c.length - 1 - n] ? c[c.length - 1] / c[c.length - 1 - n] - 1 : null);

export function momentum(closes) {
  const c = (closes || []).filter((x) => x != null);
  if (c.length < 25) return null;
  const r1w = ret(c, 5), r1m = ret(c, 21), r3m = ret(c, Math.min(63, c.length - 1));
  const last50 = c.slice(-50);
  const avg50 = last50.reduce((a, b) => a + b, 0) / last50.length;
  const above50 = c[c.length - 1] >= avg50;
  // score: weighted gain, small bonus/penalty for the 50-day trend
  const score = 0.3 * (r1w ?? 0) + 0.4 * (r1m ?? 0) + 0.3 * (r3m ?? 0) + (above50 ? 0.01 : -0.02);
  return {
    price: c[c.length - 1],
    dayPct: c.length > 1 ? (c[c.length - 1] / c[c.length - 2] - 1) * 100 : null,
    r1w, r1m, r3m, above50, score,
    rising: score > 0 && above50 && (r1m ?? 0) > 0,
  };
}

// 50 large NSE companies the AI scans for top movers
export const UNIVERSE = [
  "RELIANCE", "TCS", "HDFCBANK", "ICICIBANK", "INFY", "BHARTIARTL", "ITC", "SBIN", "LT", "HINDUNILVR",
  "KOTAKBANK", "AXISBANK", "BAJFINANCE", "MARUTI", "SUNPHARMA", "HCLTECH", "TITAN", "ASIANPAINT", "NTPC", "ULTRACEMCO",
  "M&M", "POWERGRID", "WIPRO", "NESTLEIND", "ONGC", "TATASTEEL", "JSWSTEEL", "ADANIPORTS", "COALINDIA", "BAJAJFINSV",
  "TECHM", "GRASIM", "HINDALCO", "CIPLA", "DRREDDY", "BRITANNIA", "EICHERMOT", "HEROMOTOCO", "APOLLOHOSP", "DIVISLAB",
  "TATACONSUM", "BPCL", "SBILIFE", "HDFCLIFE", "INDUSINDBK", "BEL", "TRENT", "SHRIRAMFIN", "ADANIENT", "BAJAJ-AUTO",
].map((s) => `${s}.NS`);
