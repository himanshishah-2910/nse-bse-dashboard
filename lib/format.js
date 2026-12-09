export const inr = (n, d = 2) =>
  n == null || isNaN(n) ? "—" : "₹" + Number(n).toLocaleString("en-IN", { minimumFractionDigits: d, maximumFractionDigits: d });

export const num = (n, d = 2) =>
  n == null || isNaN(n) ? "—" : Number(n).toLocaleString("en-IN", { maximumFractionDigits: d });

export const pct = (n, d = 2, sign = true) =>
  n == null || isNaN(n) ? "—" : `${sign && n > 0 ? "+" : ""}${Number(n).toFixed(d)}%`;

// Indian style: crore / lakh
export const crore = (n) => {
  if (n == null || isNaN(n)) return "—";
  const cr = n / 1e7;
  if (cr >= 100000) return `₹${(cr / 100000).toFixed(2)} L Cr`;
  if (cr >= 1) return `₹${cr.toLocaleString("en-IN", { maximumFractionDigits: 0 })} Cr`;
  return `₹${(n / 1e5).toFixed(2)} L`;
};

export const vol = (n) => {
  if (n == null) return "—";
  if (n >= 1e7) return (n / 1e7).toFixed(2) + " Cr";
  if (n >= 1e5) return (n / 1e5).toFixed(2) + " L";
  return n.toLocaleString("en-IN");
};

export const timeAgo = (t) => {
  if (!t) return "";
  const s = (Date.now() - t) / 1000;
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} hr ago`;
  return new Date(t).toLocaleDateString("en-IN", { day: "numeric", month: "short" });
};

export const cls = (n) => (n == null ? "" : n >= 0 ? "up" : "down");

export const shortSym = (s = "") => s.replace(/\.(NS|BO)$/, "");
export const exOf = (s = "") => (s.endsWith(".NS") ? "NSE" : s.endsWith(".BO") ? "BSE" : "Index");

// Watchlist saved in the browser
const KEY = "md_watchlist_v1";
export const DEFAULT_WATCH = ["RELIANCE.NS", "TCS.NS", "HDFCBANK.NS", "INFY.NS", "ICICIBANK.NS", "ITC.NS"];
export function loadWatch() {
  try {
    const v = JSON.parse(localStorage.getItem(KEY));
    return Array.isArray(v) && v.length ? v : DEFAULT_WATCH;
  } catch {
    return DEFAULT_WATCH;
  }
}
export function saveWatch(list) {
  try {
    localStorage.setItem(KEY, JSON.stringify(list));
  } catch {}
}
