"use client";

import React, { useEffect, useState } from "react";
import AppShell from "@/components/AppShell";
import { api, API_BASE_URL } from "@/lib/api";
import { Download, FileSpreadsheet } from "lucide-react";

export default function AnalyticsPage() {
  const [overview, setOverview] = useState<{
    total_workloads: number;
    total_energy_kwh: number;
    summary: {
      baseline_co2_kg: number;
      total_co2_kg: number;
      co2_saved_kg: number;
      co2_saved_percent: number;
    };
    recent_runs: Array<{
      id: number;
      mode: string;
      co2_saved_kg: number;
      co2_saved_percent: number;
      created_at: string;
    }>;
  } | null>(null);
  const [reportId, setReportId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api
      .get<NonNullable<typeof overview>>("/api/v1/analytics/overview")
      .then(setOverview)
      .catch((e) => setError(e instanceof Error ? e.message : "Backend unreachable"));
  }, []);

  const generateReport = async () => {
    try {
      const rep = await api.post<{ id: string }>("/api/v1/reports/generate", {
        title: "CarbonShift Daily Emissions Report",
        period: "daily",
        region: "ap-south",
      });
      setReportId(rep.id);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to generate report");
    }
  };

  return (
    <AppShell
      title="Analytics & Reports"
      subtitle="Historical emissions, energy consumption, and downloadable audit reports"
    >
      <div className="mx-auto max-w-6xl space-y-5">
        {error && (
          <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-300">
            {error}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/[0.06] bg-[#161A20] p-4">
          <div className="flex items-center gap-2 text-xs text-slate-300">
            <FileSpreadsheet className="h-4 w-4 text-emerald-400" />
            <span>Generate and export Scope 2 carbon-aware scheduling reports</span>
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={generateReport}
              className="rounded-xl bg-emerald-500 px-3.5 py-2 text-xs font-semibold text-slate-950"
            >
              Generate Report
            </button>
            {reportId && (
              <a
                href={`${API_BASE_URL}/api/v1/reports/${reportId}/download`}
                className="flex items-center gap-1 rounded-xl border border-cyan-400/30 bg-cyan-500/15 px-3.5 py-2 text-xs font-semibold text-cyan-300"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Download {reportId}.json</span>
              </a>
            )}
          </div>
        </div>

        {overview && (
          <>
            <div className="grid gap-4 md:grid-cols-4">
              <div className="rounded-2xl border border-white/[0.06] bg-[#161A20] p-4">
                <span className="text-xs text-slate-400">Total Workloads</span>
                <p className="mt-1 text-2xl font-bold text-white">
                  {overview.total_workloads}
                </p>
              </div>
              <div className="rounded-2xl border border-white/[0.06] bg-[#161A20] p-4">
                <span className="text-xs text-slate-400">Total Energy</span>
                <p className="mt-1 text-2xl font-bold text-white">
                  {overview.total_energy_kwh} kWh
                </p>
              </div>
              <div className="rounded-2xl border border-white/[0.06] bg-[#161A20] p-4">
                <span className="text-xs text-slate-400">Baseline Emissions</span>
                <p className="mt-1 text-2xl font-bold text-white">
                  {overview.summary.baseline_co2_kg.toFixed(1)} kg
                </p>
              </div>
              <div className="rounded-2xl border border-emerald-400/30 bg-emerald-500/10 p-4">
                <span className="text-xs text-emerald-300">Emissions Avoided</span>
                <p className="mt-1 text-2xl font-bold text-white">
                  {overview.summary.co2_saved_kg.toFixed(1)} kg (
                  {overview.summary.co2_saved_percent.toFixed(1)}%)
                </p>
              </div>
            </div>

            <div className="rounded-2xl border border-white/[0.06] bg-[#161A20] p-5">
              <h2 className="mb-3 text-sm font-semibold text-white">
                Recent Optimization Runs
              </h2>
              <div className="space-y-2 text-xs">
                {overview.recent_runs.length === 0 ? (
                  <p className="text-slate-400">No persisted runs yet. Run the Optimizer to record history.</p>
                ) : (
                  overview.recent_runs.map((r) => (
                    <div
                      key={r.id}
                      className="flex items-center justify-between rounded-xl border border-white/[0.05] bg-[#111317] px-4 py-2.5"
                    >
                      <span className="font-mono text-white">
                        Run #{r.id} · {r.mode}
                      </span>
                      <span className="font-mono text-emerald-300">
                        Saved {r.co2_saved_kg.toFixed(1)} kg ({r.co2_saved_percent.toFixed(1)}%)
                      </span>
                    </div>
                  ))
                )}
              </div>
            </div>
          </>
        )}
      </div>
    </AppShell>
  );
}
