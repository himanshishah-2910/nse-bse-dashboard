"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

export default function NewsTabs() {
  const path = usePathname();
  const tabs = [["/news", "Live Feed"], ["/news/compare", "Compare News"]];
  return (
    <div className="tabs" style={{ marginBottom: 14 }}>
      {tabs.map(([href, label]) => (
        <Link key={href} href={href} className={`btn ${path === href ? "on" : ""}`} style={{ padding: "8px 16px", fontSize: 14 }}>
          {label}
        </Link>
      ))}
    </div>
  );
}
