"use client";

import React from "react";
import { Leaf, Zap, Wind, ArrowRight } from "lucide-react";
import {
  formatHour,
  type RackTelemetry,
  type ScheduledJob,
} from "@/lib/carbonScheduler";

interface RightInspectorColumnProps {
  selectedRack: RackTelemetry;
  allJobs: ScheduledJob[];
  onOpenDetails: () => void;
}

export default function RightInspectorColumn({
  selectedRack,
  allJobs,
  onOpenDetails,
}: RightInspectorColumnProps) {
  const capPct = Math.round(
    (selectedRack.powerDrawKw / selectedRack.capacityKw) * 100
  );

  // Show selected rack's jobs first, then pad up to 6 from global queue
  const rackJobIds = new Set(selectedRack.jobs.map((j) => j.id));
  const displayedJobs = [
    ...selectedRack.jobs,
    ...allJobs.filter((j) => !rackJobIds.has(j.id)),
  ].slice(0, 6);

  const ringRadius = 15;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringOffset =
    ringCircumference - (selectedRack.cpuLoadPct / 100) * ringCircumference;

  return (
    <div className="flex h-full flex-col justify-between gap-3.5 rounded-2xl border border-white/[0.06] bg-[#181B20] p-4 shadow-lg">
      <div>
        {/* Header */}
        <div className="flex items-start justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold tracking-tight text-white">
              {selectedRack.label}
            </h2>
            <p className="text-xs text-slate-400">{selectedRack.cluster}</p>
          </div>
          <span
            className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium ${
              selectedRack.isGreenWindow
                ? "border-emerald-500/30 bg-emerald-500/15 text-emerald-400 shadow-[0_0_12px_rgba(16,185,129,0.2)]"
                : "border-amber-500/30 bg-amber-500/15 text-amber-400"
            }`}
          >
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                selectedRack.isGreenWindow ? "bg-emerald-400" : "bg-amber-400"
              }`}
            />
            {selectedRack.isGreenWindow ? "Optimal Window" : "Peak Window"}
          </span>
        </div>

        {/* 2x2 Metric Grid */}
        <div className="mt-4 grid grid-cols-2 gap-2.5">
          {/* CPU / GPU load */}
          <div className="rounded-xl border border-white/[0.05] bg-[#13161B] p-3">
            <div className="flex items-center justify-between">
              <span className="text-[11px] text-slate-400">CPU / GPU load</span>
              <svg width="36" height="36" viewBox="0 0 36 36" className="-rotate-90">
                <circle
                  cx="18"
                  cy="18"
                  r={ringRadius}
                  fill="none"
                  stroke="rgba(255,255,255,0.08)"
                  strokeWidth="3"
                />
                <circle
                  cx="18"
                  cy="18"
                  r={ringRadius}
                  fill="none"
                  stroke="#3B82F6"
                  strokeWidth="3"
                  strokeDasharray={ringCircumference}
                  strokeDashoffset={ringOffset}
                  strokeLinecap="round"
                />
              </svg>
            </div>
            <div className="-mt-1 text-lg font-semibold text-white">
              {selectedRack.cpuLoadPct}%
            </div>
            <div className="mt-0.5 text-[10px] text-slate-400">
              {selectedRack.activeJobsCount} active jobs
            </div>
          </div>

          {/* Carbon intensity */}
          <div className="rounded-xl border border-white/[0.05] bg-[#13161B] p-3">
            <div className="flex items-center justify-between">
              <span className="text-[11px] text-slate-400">Carbon intensity</span>
              <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-emerald-500/15 text-emerald-400">
                <Leaf className="h-3.5 w-3.5" />
              </div>
            </div>
            <div className="mt-1 text-lg font-semibold text-white">
              {selectedRack.gridIntensity}{" "}
              <span className="text-xs font-normal text-slate-400">gCO₂</span>
            </div>
            <div
              className={`mt-0.5 text-[10px] ${
                selectedRack.deltaVsAvgPct <= 0
                  ? "text-emerald-400"
                  : "text-amber-400"
              }`}
            >
              {selectedRack.deltaVsAvgPct > 0 ? "+" : ""}
              {selectedRack.deltaVsAvgPct}% vs grid avg
            </div>
          </div>

          {/* Power draw */}
          <div className="rounded-xl border border-white/[0.05] bg-[#13161B] p-3">
            <div className="flex items-center justify-between">
              <span className="text-[11px] text-slate-400">Power draw</span>
              <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-blue-500/15 text-blue-400">
                <Zap className="h-3.5 w-3.5" />
              </div>
            </div>
            <div className="mt-1 text-lg font-semibold text-white">
              {selectedRack.powerDrawKw}{" "}
              <span className="text-xs font-normal text-slate-400">kW</span>
            </div>
            <div className="mt-0.5 text-[10px] text-slate-400">
              Capacity {selectedRack.capacityKw.toFixed(1)} kW ({capPct}%)
            </div>
          </div>

          {/* Window status */}
          <div className="rounded-xl border border-white/[0.05] bg-[#13161B] p-3">
            <div className="flex items-center justify-between">
              <span className="text-[11px] text-slate-400">Window status</span>
              <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-cyan-500/15 text-cyan-400">
                <Wind className="h-3.5 w-3.5" />
              </div>
            </div>
            <div className="mt-1 text-sm font-semibold text-white">
              {selectedRack.isGreenWindow ? "Green Window" : "Peak Tariff"}
            </div>
            <div className="mt-1 text-[10px] text-slate-400">
              Optimal until {selectedRack.windowUntil}
            </div>
          </div>
        </div>

        {/* Scheduled Batch Jobs Table */}
        <div className="mt-4">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-medium text-slate-300">
              Scheduled Batch Jobs
            </h3>
            <span className="text-[10px] text-slate-500">
              {displayedJobs.length} shown
            </span>
          </div>

          <div className="mt-2.5 overflow-hidden rounded-xl border border-white/[0.05] bg-[#13161B]">
            <table className="w-full text-left text-[11px]">
              <thead>
                <tr className="border-b border-white/[0.05] text-[10px] text-slate-500">
                  <th className="px-2.5 py-2 font-medium">#</th>
                  <th className="px-2 py-2 font-medium">Job / Node</th>
                  <th className="px-2 py-2 font-medium">Load</th>
                  <th className="px-2.5 py-2 text-right font-medium">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.04]">
                {displayedJobs.map((job, idx) => (
                  <tr key={job.id} className="hover:bg-white/[0.02]">
                    <td className="px-2.5 py-2 font-mono text-[10px] text-slate-500">
                      0{idx + 1}
                    </td>
                    <td className="max-w-[115px] truncate px-2 py-2 font-medium text-slate-200">
                      {job.name}
                    </td>
                    <td className="px-2 py-2">
                      <div className="flex items-center gap-1.5">
                        <div className="h-1.5 w-14 overflow-hidden rounded-full bg-white/10">
                          <div
                            className="h-full rounded-full bg-gradient-to-r from-blue-500 to-cyan-400"
                            style={{ width: `${job.cpuLoadPct}%` }}
                          />
                        </div>
                      </div>
                    </td>
                    <td className="px-2.5 py-2 text-right whitespace-nowrap">
                      {job.status === "Running" ? (
                        <span className="inline-flex items-center gap-1 text-[10px] font-medium text-emerald-400">
                          <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                          Running
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-[10px] font-medium text-amber-400">
                          <span className="h-1.5 w-1.5 rounded-full bg-amber-400" />
                          Deferred {formatHour(job.optimalStart)}
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Primary CTA Button */}
      <button
        type="button"
        onClick={onOpenDetails}
        className="flex w-full items-center justify-center gap-2 rounded-xl border border-blue-500/30 bg-[#1B2B48] py-2.5 text-xs font-semibold text-blue-300 transition hover:border-blue-400/60 hover:bg-[#23375C] hover:text-white"
      >
        <span>View rack &amp; emissions details</span>
        <ArrowRight className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}
