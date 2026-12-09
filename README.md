# NSE / BSE Market Dashboard

Analyse and compare NSE & BSE listed companies, with live exchange announcements.

Live: https://nse-bse-market-dashboard.vercel.app

## Features
- **Dashboard** – NIFTY 50, SENSEX, NIFTY Bank, NIFTY IT + personal watchlist (saved in browser)
- **Company page** – price chart (1D → Max), fundamentals (market cap, P/E, P/B, ROE, D/E, margins…), profile, management, company announcements
- **Compare** – up to 6 companies, % return chart + side-by-side metrics table
- **News Feed** – official NSE & BSE RSS feeds, auto-refresh every 5 minutes
- **Compare News** – announcements of up to 6 companies side by side by date, date filter, subject/keyword filter, Excel & PDF export

## Data sources (free, no API key)
| Data | Source |
|---|---|
| Prices, history, fundamentals | Yahoo Finance (`yahoo-finance2` + chart API) |
| Live announcements | NSE RSS (`nsearchives.nseindia.com/content/RSS/…`), BSE RSS (`bseindia.com/data/xml/…`) |
| Announcement history | NSE corporate-announcements API |

BSE announcement history is not included: BSE's API blocks cloud servers. Use a licensed BSE data feed for that.

## Run locally
```bash
npm install
npm run dev   # http://localhost:3000
```

## Structure
- `app/` – pages (`/`, `/company/[symbol]`, `/compare`, `/news`, `/news/compare`) and API routes (`app/api/*`)
- `lib/yahoo.js` – prices & fundamentals · `lib/rss.js` – NSE/BSE RSS · `lib/nseann.js` – NSE announcement history · `lib/exportNews.js` – Excel/PDF export
- `components/` – charts, search, news feed

Prices may be delayed ~15 min. For information only — not investment advice.
