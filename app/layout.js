import "./globals.css";
import Link from "next/link";
import SearchBox from "@/components/SearchBox";
import Meera from "@/components/Meera";

export const metadata = {
  title: "Market Dashboard — NSE & BSE",
  description: "Analyse and compare NSE and BSE companies, with live exchange announcements.",
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body>
        <header className="topbar">
          <Link href="/" className="brand">
            <span className="logo">₹</span> Market<b>Dash</b>
          </Link>
          <nav>
            <Link href="/">Dashboard</Link>
            <Link href="/compare">Compare</Link>
            <Link href="/news">News Feed</Link>
            <Link href="/news/compare">Compare News</Link>
            <Link href="/game" className="nav-hot">🎮 Portfolio Challenge</Link>
          </nav>
          <SearchBox />
        </header>
        <main className="wrap">{children}</main>
        <footer className="foot">
          Prices from Yahoo Finance (may be delayed ~15 min). Announcements from official NSE &amp; BSE RSS feeds,
          refreshed every 5 minutes. For information only — not investment advice.
        </footer>
        <Meera />
      </body>
    </html>
  );
}
