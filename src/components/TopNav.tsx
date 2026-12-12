"use client";

import React from "react";
import { ChevronDown, Sparkles, Server, Layers, Activity } from "lucide-react";
import { REGION_FORECASTS, type RegionId } from "@/lib/carbonScheduler";

export type NavTab = "overview" | "server-room" | "job-queue" | "grid-forecast";

interface TopNavProps {
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  selectedRegion: RegionId;
  onChangeRegion: (region: RegionId) => void;
  jobCount: number;
  isOptimized: boolean;
  isOptimizing: boolean;
  onOptimize: () => void;
}

export default function TopNav({
  activeTab,
  onSelectTab,
  selectedRegion,
  onChangeRegion,
  jobCount,
  isOptimized,
  isOptimizing,
  onOptimize,
}: TopNavProps) {
  return (
    <header className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.06] bg-[#111317] px-5 py-3">
      {/* Left: Brand + Pill Navigation */}
      <div className="flex flex-wrap items-center gap-5">
        <div className="flex items-center gap-2.5">
          {/* Custom Geometric CarbonShift Logo Mark */}
          <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-emerald-400/30 bg-gradient-to-br from-blue-500/20 via-cyan-500/15 to-emerald-500/20 shadow-[0_0_16px_rgba(16,185,129,0.2)]">
            <svg
              viewBox="0 0 24 24"
              className="h-4.5 w-4.5"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
            >
              <path
                d="M12 2.5L20 7V17L12 21.5L4 17V7L12 2.5Z"
                stroke="#3B82F6"
                strokeWidth="1.75"
                strokeLinejoin="round"
              />
              <path
                d="M13.5 6.5L8.5 12.5H12L10.5 17.5L15.5 11.5H12L13.5 6.5Z"
                fill="#10B981"
              />
            </svg>
          </div>
          <div className="flex items-baseline gap-1.5">
            <span className="text-sm font-semibold tracking-tight text-white">
              CarbonShift
            </span>
            <span className="hidden text-[10px] font-medium uppercase tracking-wider text-emerald-400/90 sm:inline">
              Twin OS
            </span>
          </div>
        </div>

        {/* Navigation Pills */}
        <nav className="flex items-center gap-1 rounded-xl border border-white/[0.06] bg-[#181B20] p-1">
          <button
            type="button"
            onClick={() => onSelectTab("overview")}
            className={`rounded-lg px-3 py-1.5 text-xs font-medium transition ${
              activeTab === "overview"
                ? "bg-[#233554] text-[#60A5FA] shadow-sm"
                : "text-slate-400 hover:text-slate-200"
            }`}
          >
            Overview
          </button>
          <button
            type="button"
            onClick={() => onSelectTab("server-room")}
            className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition ${
              activeTab === "server-room"
                ? "bg-[#233554] text-[#60A5FA] shadow-sm"
                : "text-slate-400 hover:text-slate-200"
            }`}
          >
            <Server className="h-3.5 w-3.5" />
            <span>Server room</span>
          </button>
          <button
            type="button"
            onClick={() => onSelectTab("job-queue")}
            className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition ${
              activeTab === "job-queue"
                ? "bg-[#233554] text-[#60A5FA] shadow-sm"
                : "text-slate-400 hover:text-slate-200"
            }`}
          >
            <Layers className="h-3.5 w-3.5" />
            <span>Job Queue</span>
            <span className="rounded-full bg-blue-500/20 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-blue-300">
              {jobCount}
            </span>
          </button>
          <button
            type="button"
            onClick={() => onSelectTab("grid-forecast")}
            className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition ${
              activeTab === "grid-forecast"
                ? "bg-[#233554] text-[#60A5FA] shadow-sm"
                : "text-slate-400 hover:text-slate-200"
            }`}
          >
            <Activity className="h-3.5 w-3.5" />
            <span>Grid Forecast</span>
          </button>
        </nav>
      </div>

      {/* Right: Optimize CTA + Region Selector + Operator Badge */}
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={onOptimize}
          className={`flex items-center gap-2 rounded-xl border px-3.5 py-1.5 text-xs font-semibold transition-all ${
            isOptimized
              ? "border-emerald-400/40 bg-emerald-500/15 text-emerald-300 shadow-[0_0_18px_rgba(16,185,129,0.22)] hover:bg-emerald-500/25"
              : "border-blue-400/50 bg-gradient-to-r from-blue-600/30 to-emerald-500/30 text-white shadow-[0_0_20px_rgba(59,130,246,0.3)] hover:border-blue-400"
          }`}
        >
          <Sparkles className={`h-3.5 w-3.5 ${isOptimizing ? "animate-spin text-cyan-300" : "text-emerald-400"}`} />
          <span>
            {isOptimizing
              ? "Optimizing..."
              : isOptimized
              ? "Optimize Carbon Schedule"
              : "Enable Carbon Shift"}
          </span>
        </button>

        {/* Region Selector */}
        <div className="relative">
          <select
            value={selectedRegion}
            onChange={(e) => onChangeRegion(e.target.value as RegionId)}
            aria-label="Select data center region"
            className="appearance-none rounded-xl border border-white/[0.08] bg-[#181B20] py-1.5 pl-3 pr-8 text-xs font-medium text-slate-200 outline-none transition hover:border-white/20 focus:border-blue-500/60"
          >
            {Object.values(REGION_FORECASTS).map((reg) => (
              <option key={reg.id} value={reg.id} className="bg-[#181B20] text-slate-200">
                {reg.name} ({reg.avgIntensity} gCO₂/kWh)
              </option>
            ))}
          </select>
          <ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
        </div>

        {/* Operator Profile Badge */}
        <div className="flex items-center gap-2.5 rounded-xl border border-white/[0.06] bg-[#181B20] px-2.5 py-1">
          <div className="flex h-6 w-6 items-center justify-center rounded-full bg-gradient-to-tr from-blue-500 to-emerald-400 text-[10px] font-bold text-slate-950">
            CM
          </div>
          <div className="hidden leading-tight sm:block">
            <div className="text-[11px] font-medium text-slate-200">Chethana M</div>
            <div className="text-[10px] text-slate-400">Grid Operator</div>
          </div>
        </div>
      </div>
    </header>
  );
}
