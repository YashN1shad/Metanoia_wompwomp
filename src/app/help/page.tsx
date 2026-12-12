"use client";

import React, { useEffect, useState } from "react";
import AppShell from "@/components/AppShell";
import { api } from "@/lib/api";
import { Search } from "lucide-react";

interface HelpArticle {
  slug: string;
  category: string;
  title: string;
  summary: string;
  content: string;
}

const OFFLINE_ARTICLES: HelpArticle[] = [
  {
    slug: "carbon-aware-scheduling-overview",
    category: "Getting Started",
    title: "How CarbonShift Schedules Flexible Workloads",
    summary: "OR-Tools CP-SAT shifts deferrable jobs into low-carbon windows.",
    content:
      "Urgent jobs execute immediately; flexible jobs minimize sum(power_kw * PUE * carbon_intensity) within arrival and deadline constraints.",
  },
  {
    slug: "energymap-in-live-integration",
    category: "Carbon Intelligence",
    title: "Connecting Live India Grid Data from energymap.in",
    summary: "Configure ENERGYMAP_API_KEY in backend/.env.",
    content:
      "Set ENERGYMAP_API_KEY in backend/.env and restart uvicorn. Free tier uses All-India intensity; Institutional+ supports state=karnataka.",
  },
];

export default function HelpCentrePage() {
  const [query, setQuery] = useState("");
  const [articles, setArticles] = useState<HelpArticle[]>(OFFLINE_ARTICLES);

  useEffect(() => {
    api
      .get<HelpArticle[]>(`/api/v1/help/search?q=${encodeURIComponent(query)}`)
      .then(setArticles)
      .catch(() => {
        const q = query.trim().toLowerCase();
        setArticles(
          q
            ? OFFLINE_ARTICLES.filter(
                (a) =>
                  a.title.toLowerCase().includes(q) ||
                  a.content.toLowerCase().includes(q)
              )
            : OFFLINE_ARTICLES
        );
      });
  }, [query]);

  return (
    <AppShell
      title="Help Centre"
      subtitle="Guides, troubleshooting, and architecture documentation (works offline)"
    >
      <div className="mx-auto max-w-4xl space-y-5">
        <div className="relative">
          <Search className="absolute left-3.5 top-3 h-4 w-4 text-slate-500" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search help articles (e.g. energymap, CP-SAT, upload)..."
            className="w-full rounded-xl border border-white/10 bg-[#161A20] py-2.5 pl-10 pr-4 text-xs text-white"
          />
        </div>

        <div className="space-y-3">
          {articles.map((a) => (
            <article
              key={a.slug}
              className="rounded-2xl border border-white/[0.06] bg-[#161A20] p-5"
            >
              <span className="rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[10px] font-semibold uppercase text-emerald-300">
                {a.category}
              </span>
              <h2 className="mt-2 text-sm font-semibold text-white">{a.title}</h2>
              <p className="mt-1 text-xs text-slate-400">{a.summary}</p>
              <p className="mt-2.5 text-xs leading-relaxed text-slate-300">
                {a.content}
              </p>
            </article>
          ))}
        </div>
      </div>
    </AppShell>
  );
}
