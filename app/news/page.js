import NewsFeed from "@/components/NewsFeed";
import NewsTabs from "@/components/NewsTabs";
export const metadata = { title: "NSE & BSE News Feed — MarketDash" };
export default function News() {
  return (
    <div>
      <NewsTabs />
      <NewsFeed limit={200} title="NSE & BSE live announcements" />
    </div>
  );
}
