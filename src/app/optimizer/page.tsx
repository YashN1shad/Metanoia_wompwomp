"use client";

import React, { useEffect, useState } from "react";
import AppShell from "@/components/AppShell";
import { api } from "@/lib/api";
import { Cpu, Play } from "lucide-react";

interface ScheduledJob {
  id: string;
  name: string;
  assigned_server_id: number;
  scheduled_start_hour: number;
  scheduled_end_hour: number;
  co2_saved_grams: number;
  rationale: string;
}

interface BenchmarkItem {
  algorithm: string;
  total_co2_kg: number;
  co2_saved_kg: number;
  co2_saved_percent: number;
  solver_time_ms: number;
}

export default function OptimizerPage() {
  const [region, setRegion] = useState("ap-south");
  const [scenario, setScenario] = useState("default");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [summary, setSummary] = useState<{
    baseline_co2_kg: number;
    total_co2_kg: number;
    co2_saved_kg: number;
    co2_saved_percent: number;
    average_pue: number;
    solver_time_ms: number;
  } | null>(null);
  const [jobs, setJobs] = useState<ScheduledJob[]>([]);
  const [benchmark, setBenchmark] = useState<BenchmarkItem[]>([]);

  const runOptimize = async () => {
    setLoading(true);
    setError(null);
    try {
      const [sim, bench] = await Promise.all([
        api.post<{
          summary: {
            baseline_co2_kg: number;
            total_co2_kg: number;
            co2_saved_kg: number;
            co2_saved_percent: number;
            average_pue: number;
            solver_time_ms: number;
          };
          scheduled_jobs: ScheduledJob[];
        }>("/api/v1/optimizer/run", {
          mode: "carbon_aware",
          scenario,
          region,
          rack_maintenance: {},
        }),
        api.post<{ results: BenchmarkItem[] }>(
          `/api/v1/optimizer/scenarios?scenario=${scenario}&region=${region}`
        ),
      ]);
      setSummary(sim.summary);
      setJobs(sim.scheduled_jobs);
      setBenchmark(bench.results);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Optimizer error");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let active = true;
    Promise.all([
      api.post<{
        summary: {
          baseline_co2_kg: number;
          total_co2_kg: number;
          co2_saved_kg: number;
          co2_saved_percent: number;
          average_pue: number;
          solver_time_ms: number;
        };
        scheduled_jobs: ScheduledJob[];
      }>("/api/v1/optimizer/run", {
        mode: "carbon_aware",
        scenario: "default",
        region: "ap-south",
        rack_maintenance: {},
      }),
      api.post<{ results: BenchmarkItem[] }>(
        "/api/v1/optimizer/scenarios?scenario=default&region=ap-south"
      ),
    ])
      .then(([sim, bench]) => {
        if (!active) return;
        setSummary(sim.summary);
        setJobs(sim.scheduled_jobs);
        setBenchmark(bench.results);
      })
      .catch((e) => {
        if (active) setError(e instanceof Error ? e.message : "Optimizer error");
      });
    return () => {
      active = false;
    };
  }, []);

  return (
    <AppShell
      title="Optimizer & Schedule Timeline"
      subtitle="OR-Tools CP-SAT solver, 4-algorithm benchmark, and per-job decision explanations"
    >
      <div className="mx-auto max-w-6xl space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/[0.06] bg-[#161A20] p-4">
          <div className="flex gap-3">
            <select
              value={region}
              onChange={(e) => setRegion(e.target.value)}
              className="rounded-xl border border-white/10 bg-[#111317] px-3 py-2 text-xs text-white"
            >
              <option value="ap-south">ap-south (India / energymap.in)</option>
              <option value="us-west">us-west</option>
              <option value="eu-north">eu-north</option>
            </select>
            <select
              value={scenario}
              onChange={(e) => setScenario(e.target.value)}
              className="rounded-xl border border-white/10 bg-[#111317] px-3 py-2 text-xs text-white"
            >
              <option value="default">default</option>
              <option value="solar_peak">solar_peak</option>
              <option value="windy_night">windy_night</option>
              <option value="high_carbon">high_carbon</option>
            </select>
          </div>
          <button
            type="button"
            disabled={loading}
            onClick={runOptimize}
            className="flex items-center gap-2 rounded-xl bg-emerald-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-emerald-400 disabled:opacity-50"
          >
            <Play className="h-3.5 w-3.5" />
            <span>{loading ? "Solving..." : "Run CP-SAT Optimizer"}</span>
          </button>
        </div>

        {error && (
          <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-300">
            {error}
          </div>
        )}

        {summary && (
          <div className="grid gap-4 md:grid-cols-4">
            <div className="rounded-2xl border border-emerald-400/30 bg-emerald-500/10 p-4">
              <span className="text-xs text-emerald-300">CO₂ Saved</span>
              <p className="mt-1 text-2xl font-bold text-white">
                {summary.co2_saved_kg.toFixed(1)} kg
              </p>
              <span className="text-xs text-emerald-300">
                {summary.co2_saved_percent.toFixed(1)}% vs Baseline
              </span>
            </div>
            <div className="rounded-2xl border border-white/[0.06] bg-[#161A20] p-4">
              <span className="text-xs text-slate-400">Baseline → Optimized</span>
              <p className="mt-1 text-lg font-bold text-white">
                {summary.baseline_co2_kg.toFixed(1)} → {summary.total_co2_kg.toFixed(1)} kg
              </p>
            </div>
            <div className="rounded-2xl border border-white/[0.06] bg-[#161A20] p-4">
              <span className="text-xs text-slate-400">Average Facility PUE</span>
              <p className="mt-1 text-2xl font-bold text-white">
                {summary.average_pue.toFixed(2)}
              </p>
            </div>
            <div className="rounded-2xl border border-white/[0.06] bg-[#161A20] p-4">
              <span className="text-xs text-slate-400">Solver Runtime</span>
              <p className="mt-1 text-2xl font-bold text-white">
                {summary.solver_time_ms.toFixed(1)} ms
              </p>
            </div>
          </div>
        )}

        {/* Benchmark */}
        <div className="rounded-2xl border border-white/[0.06] bg-[#161A20] p-5">
          <div className="mb-3 flex items-center gap-2">
            <Cpu className="h-4 w-4 text-cyan-400" />
            <h2 className="text-sm font-semibold text-white">
              4-Algorithm Benchmark
            </h2>
          </div>
          <div className="grid gap-3 md:grid-cols-4">
            {benchmark.map((b) => (
              <div
                key={b.algorithm}
                className="rounded-xl border border-white/[0.06] bg-[#111317] p-3.5"
              >
                <span className="font-mono text-xs font-semibold uppercase text-cyan-300">
                  {b.algorithm}
                </span>
                <p className="mt-1 text-lg font-bold text-white">
                  {b.total_co2_kg.toFixed(1)} kg
                </p>
                <p className="text-xs text-emerald-400">
                  Saved: {b.co2_saved_kg.toFixed(1)} kg ({b.co2_saved_percent.toFixed(1)}%)
                </p>
              </div>
            ))}
          </div>
        </div>

        {/* 24h Schedule Timeline & Rationale */}
        <div className="rounded-2xl border border-white/[0.06] bg-[#161A20] p-5">
          <h2 className="mb-3 text-sm font-semibold text-white">
            24-Hour Workload Placement &amp; Decision Explanations
          </h2>
          <div className="space-y-2.5">
            {jobs.map((j) => {
              const startH = j.scheduled_start_hour ?? 0;
              const endH = j.scheduled_end_hour ?? startH + 1;
              const savedKg = (j.co2_saved_grams ?? 0) / 1000;
              const leftPct = (startH / 24) * 100;
              const widthPct = Math.max(4, ((endH - startH) / 24) * 100);
              return (
                <div
                  key={j.id}
                  className="rounded-xl border border-white/[0.05] bg-[#111317] p-3"
                >
                  <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-white">
                      {j.name} <span className="font-mono text-slate-500">({j.id})</span>
                    </span>
                    <span className="font-mono text-emerald-300">
                      Rack 0{j.assigned_server_id} · {startH}:00–{endH}:00 · Saved{" "}
                      {savedKg.toFixed(2)} kg
                    </span>
                  </div>
                  <div className="relative h-3 w-full overflow-hidden rounded-full bg-slate-800">
                    <div
                      style={{ left: `${leftPct}%`, width: `${widthPct}%` }}
                      className="absolute inset-y-0 rounded-full bg-gradient-to-r from-emerald-400 to-cyan-400"
                    />
                  </div>
                  <p className="mt-1.5 text-[11px] text-slate-400">{j.rationale}</p>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </AppShell>
  );
}
