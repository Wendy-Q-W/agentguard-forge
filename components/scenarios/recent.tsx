"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { loadReport, recentReports, type Recent } from "@/lib/storage/browser-history";
import { sourceLabels } from "@/components/layout/sources";
import { Icon } from "@/components/layout/icons";

export function RecentReports() {
  const [items, setItems] = useState<Recent[]>([]);
  useEffect(() => {
    function refresh() {
      try {
        const store = window.localStorage;
        // Do not display a source inferred solely from an editable index entry.
        setItems(recentReports(store).filter((item) => {
          try { return !!loadReport(store, "reports", item.reportId); }
          catch { return false; }
        }));
      } catch { setItems([]); }
    }
    const timer = window.setTimeout(refresh, 0);
    window.addEventListener("storage", refresh);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("storage", refresh);
    };
  }, []);
  if (!items.length) return null;
  return (
    <section className="recent">
      <h2>Recent reports</h2>
      <p>This browser keeps 10 reports. Entries are unverified until opened. Export reports before the oldest is replaced.</p>
      {items.map((item) => (
        <Link key={item.reportId} href={"/reports/" + item.reportId} className="recent-link">
          <Icon name="clock"/><b>{item.scenarioId}</b><span>{sourceLabels[item.source]}</span>
          <time>{item.generatedAt.replace("T", " ").slice(0, 19)} UTC</time>
          <code>{item.pairId.slice(0, 8)}</code><Icon name="chevron"/>
        </Link>
      ))}
    </section>
  );
}
