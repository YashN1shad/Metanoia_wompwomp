"use client";

import React, { useEffect, useState } from "react";
import AppShell, { showToast } from "@/components/AppShell";
import { AnimatedNumber, MotionCard } from "@/components/MotionPrimitives";
import { api, API_BASE_URL } from "@/lib/api";
import {
  CheckCircle2,
  Download,
  FileSpreadsheet,
  FileText,
  Printer,
  Trash2,
} from "lucide-react";

interface ReportTemplate {
  id: string;
  name: string;
  description: string;
}

interface ReportSummaryRow {
  id: string;
  title: string;
  period: string;
  report_type: string;
  region: string;
  status: string;
  created_at: string;
}

interface GeneratedReport {
  id: string;
  title: string;
  report_type: string;
  period: string;
  region: string;
  generated_at_utc: string;
  provenance: {
    carbon_source: string;
    data_type: string;
    ambient_source: string;
  };
  executive_summary: string | null;
  summary: {
    baseline_co2_kg: number;
    total_co2_kg: number;
    co2_saved_kg: number;
    co2_saved_percent: number;
    average_pue: number;
  };
  workload_stats: {
    total: number;
    urgent: number;
    flexible: number;
    deferred: number;
    infeasible: number;
    total_energy_kwh: number;
  };
  benchmark: Array<{
    algorithm: string;
    total_co2_kg: number;
    co2_saved_kg: number;
    co2_saved_percent: number;
    solver_time_ms: number;
  }>;
  methodology: string | null;
  limitations: string[];
}

export default function ReportGeneratorPage() {
  const [templates, setTemplates] = useState<ReportTemplate[]>([]);
  const [history, setHistory] = useState<ReportSummaryRow[]>([]);
  const [activeReport, setActiveReport] = useState<GeneratedReport | null>(null);
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [title, setTitle] = useState("CarbonShift Sustainability & Optimization Report");
  const [reportType, setReportType] = useState("complete_sustainability");
  const [region, setRegion] = useState<"ap-south" | "us-west" | "eu-north">("ap-south");
  const [period, setPeriod] = useState("24h-simulation");
  const [includeExec, setIncludeExec] = useState(true);
  const [includeTables, setIncludeTables] = useState(true);
  const [includeMethodology, setIncludeMethodology] = useState(true);

  const refreshHistory = () => {
    api
      .get<ReportSummaryRow[]>("/api/v1/reports")
      .then(setHistory)
      .catch(() => {});
  };

  useEffect(() => {
    let active = true;
    Promise.all([
      api.get<ReportTemplate[]>("/api/v1/reports/templates"),
      api.get<ReportSummaryRow[]>("/api/v1/reports"),
    ])
      .then(([tpls, hist]) => {
        if (!active) return;
        setTemplates(tpls);
        setHistory(hist);
      })
      .catch((e) => {
        if (active) setError(e instanceof Error ? e.message : "Backend unreachable");
      });
    return () => {
      active = false;
    };
  }, []);

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    setGenerating(true);
    setError(null);
    try {
      const rep = await api.post<GeneratedReport>("/api/v1/reports/generate", {
        title,
        report_type: reportType,
        period,
        region,
        include_charts: true,
        include_tables: includeTables,
        include_explanations: true,
        include_methodology: includeMethodology,
        include_executive_summary: includeExec,
      });
      setActiveReport(rep);
      refreshHistory();
      showToast(`Generated ${rep.id} (${rep.report_type})`, "success");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Report generation failed");
    } finally {
      setGenerating(false);
    }
  };

  const handleOpenReport = async (id: string) => {
    try {
      const rep = await api.get<GeneratedReport>(`/api/v1/reports/${id}/preview`);
      setActiveReport(rep);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load report");
    }
  };

  const handleDeleteReport = async (id: string) => {
    await api.del(`/api/v1/reports/${id}`).catch(() => {});
    if (activeReport?.id === id) setActiveReport(null);
    refreshHistory();
  };

  return (
    <AppShell
      title="Report Generator"
      subtitle="Enterprise sustainability, workload scheduling, energy, and CP-SAT performance reports"
    >
      <div className="mx-auto max-w-6xl space-y-6 animate-fade-slide">
        {error && (
          <div className="no-print rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-300">
            {error}
          </div>
        )}

        {/* Templates */}
        <div className="no-print grid gap-3 md:grid-cols-5">
          {templates.map((t, i) => (
            <button
              key={t.id}
              type="button"
              onClick={() => {
                setReportType(t.id);
                setTitle(`CarbonShift — ${t.name}`);
              }}
              style={{ animationDelay: `${i * 40}ms` }}
              className={`animate-fade-slide rounded-2xl border p-3.5 text-left transition-all ${
                reportType === t.id
                  ? "border-emerald-400/50 bg-emerald-500/15 shadow-[0_0_20px_rgba(16,185,129,0.12)]"
                  : "border-white/[0.06] bg-[#161A20] hover:border-white/20"
              }`}
            >
              <span className="block text-xs font-semibold text-white">{t.name}</span>
              <span className="mt-1 block text-[11px] leading-snug text-slate-400">
                {t.description}
              </span>
            </button>
          ))}
        </div>

        {/* Configuration Form */}
        <form
          onSubmit={handleGenerate}
          className="no-print space-y-4 rounded-2xl border border-white/[0.06] bg-[#161A20] p-5"
        >
          <div className="grid gap-3 md:grid-cols-4">
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Report title"
              className="rounded-xl border border-white/10 bg-[#111317] px-3 py-2 text-xs text-white md:col-span-2"
              required
            />
            <select
              value={region}
              onChange={(e) => setRegion(e.target.value as "ap-south" | "us-west" | "eu-north")}
              className="rounded-xl border border-white/10 bg-[#111317] px-3 py-2 text-xs text-white"
            >
              <option value="ap-south">ap-south (India / energymap.in)</option>
              <option value="us-west">us-west</option>
              <option value="eu-north">eu-north</option>
            </select>
            <input
              value={period}
              onChange={(e) => setPeriod(e.target.value)}
              placeholder="Reporting period"
              className="rounded-xl border border-white/10 bg-[#111317] px-3 py-2 text-xs text-white"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-4 text-xs text-slate-300">
              <label className="flex items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={includeExec}
                  onChange={(e) => setIncludeExec(e.target.checked)}
                />
                <span>Executive Summary</span>
              </label>
              <label className="flex items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={includeTables}
                  onChange={(e) => setIncludeTables(e.target.checked)}
                />
                <span>Detailed Tables</span>
              </label>
              <label className="flex items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={includeMethodology}
                  onChange={(e) => setIncludeMethodology(e.target.checked)}
                />
                <span>Methodology &amp; Provenance</span>
              </label>
            </div>

            <button
              type="submit"
              disabled={generating}
              className="flex items-center gap-1.5 rounded-xl bg-emerald-500 px-4 py-2 text-xs font-semibold text-slate-950 transition hover:bg-emerald-400 active:scale-[0.98] disabled:opacity-50"
            >
              <FileSpreadsheet className="h-3.5 w-3.5" />
              <span>{generating ? "Generating..." : "Generate Report"}</span>
            </button>
          </div>
        </form>

        {/* Live Report Preview */}
        {activeReport && (
          <div className="print-report space-y-5 rounded-2xl border border-emerald-400/25 bg-[#161A20] p-6 animate-fade-slide">
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-white/[0.06] pb-4">
              <div>
                <span className="rounded-full bg-emerald-500/15 px-2.5 py-0.5 font-mono text-[10px] font-semibold uppercase text-emerald-300">
                  {activeReport.report_type.replaceAll("_", " ")} · {activeReport.provenance.data_type}
                </span>
                <h2 className="mt-2 text-lg font-bold text-white">
                  {activeReport.title}
                </h2>
                <p className="text-xs text-slate-400">
                  Period: {activeReport.period} · Region: {activeReport.region} · Generated:{" "}
                  {new Date(activeReport.generated_at_utc).toLocaleString()}
                </p>
              </div>

              <div className="no-print flex flex-wrap gap-2">
                <a
                  href={`${API_BASE_URL}/api/v1/reports/${activeReport.id}/download?format=csv`}
                  className="flex items-center gap-1 rounded-xl border border-white/10 bg-[#111317] px-3 py-1.5 text-xs font-medium text-slate-200 hover:border-emerald-400/40"
                >
                  <Download className="h-3.5 w-3.5 text-emerald-400" />
                  <span>CSV</span>
                </a>
                <a
                  href={`${API_BASE_URL}/api/v1/reports/${activeReport.id}/download?format=xlsx`}
                  className="flex items-center gap-1 rounded-xl border border-white/10 bg-[#111317] px-3 py-1.5 text-xs font-medium text-slate-200 hover:border-cyan-400/40"
                >
                  <FileSpreadsheet className="h-3.5 w-3.5 text-cyan-400" />
                  <span>Excel (.xlsx)</span>
                </a>
                <a
                  href={`${API_BASE_URL}/api/v1/reports/${activeReport.id}/download?format=json`}
                  className="flex items-center gap-1 rounded-xl border border-white/10 bg-[#111317] px-3 py-1.5 text-xs font-medium text-slate-200 hover:border-white/30"
                >
                  <FileText className="h-3.5 w-3.5" />
                  <span>JSON</span>
                </a>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="flex items-center gap-1 rounded-xl bg-emerald-500 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-emerald-400"
                >
                  <Printer className="h-3.5 w-3.5" />
                  <span>PDF (Print)</span>
                </button>
              </div>
            </div>

            {activeReport.executive_summary && (
              <div className="rounded-xl border border-white/[0.06] bg-[#111317] p-4 text-xs leading-relaxed text-slate-200">
                <strong className="mb-1 block text-emerald-300">Executive Summary</strong>
                {activeReport.executive_summary}
              </div>
            )}

            <div className="grid gap-3 md:grid-cols-4">
              <MotionCard className="p-4" delayMs={0}>
                <span className="text-xs text-slate-400">Estimated CO₂ Avoided</span>
                <p className="mt-1 text-2xl font-bold text-emerald-300">
                  <AnimatedNumber value={activeReport.summary.co2_saved_kg} suffix=" kg" />
                </p>
                <span className="text-[11px] text-slate-400">
                  {activeReport.summary.co2_saved_percent.toFixed(1)}% vs Baseline
                </span>
              </MotionCard>
              <MotionCard className="p-4" delayMs={60}>
                <span className="text-xs text-slate-400">Baseline → Optimized</span>
                <p className="mt-1 text-lg font-bold text-white tabular-nums">
                  {activeReport.summary.baseline_co2_kg.toFixed(1)} →{" "}
                  {activeReport.summary.total_co2_kg.toFixed(1)} kg
                </p>
              </MotionCard>
              <MotionCard className="p-4" delayMs={120}>
                <span className="text-xs text-slate-400">Total IT Energy</span>
                <p className="mt-1 text-2xl font-bold text-white">
                  <AnimatedNumber value={activeReport.workload_stats.total_energy_kwh} suffix=" kWh" />
                </p>
                <span className="text-[11px] text-slate-400">
                  {activeReport.workload_stats.total} workloads ({activeReport.workload_stats.deferred} shifted)
                </span>
              </MotionCard>
              <MotionCard className="p-4" delayMs={180}>
                <span className="text-xs text-slate-400">Average Facility PUE</span>
                <p className="mt-1 text-2xl font-bold text-cyan-300">
                  <AnimatedNumber value={activeReport.summary.average_pue} decimals={2} />
                </p>
              </MotionCard>
            </div>

            {activeReport.benchmark.length > 0 && (
              <div>
                <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-400">
                  Optimization Algorithm Comparison
                </h3>
                <div className="overflow-x-auto rounded-xl border border-white/[0.06]">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-white/[0.06] bg-[#111317] text-slate-400">
                      <tr>
                        <th className="px-3 py-2">Algorithm</th>
                        <th className="px-3 py-2">Total CO₂ (kg)</th>
                        <th className="px-3 py-2">Avoided (kg)</th>
                        <th className="px-3 py-2">Reduction (%)</th>
                        <th className="px-3 py-2">Runtime (ms)</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/[0.04]">
                      {activeReport.benchmark.map((b) => (
                        <tr key={b.algorithm}>
                          <td className="px-3 py-2 font-mono uppercase text-white">{b.algorithm}</td>
                          <td className="px-3 py-2 tabular-nums">{b.total_co2_kg.toFixed(2)}</td>
                          <td className="px-3 py-2 tabular-nums text-emerald-300">{b.co2_saved_kg.toFixed(2)}</td>
                          <td className="px-3 py-2 tabular-nums">{b.co2_saved_percent.toFixed(1)}%</td>
                          <td className="px-3 py-2 tabular-nums">{b.solver_time_ms.toFixed(1)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {activeReport.methodology && (
              <div className="space-y-2 rounded-xl border border-white/[0.06] bg-[#111317] p-4 text-[11px] text-slate-300">
                <div>
                  <strong className="text-white">Methodology:</strong> {activeReport.methodology}
                </div>
                <div>
                  <strong className="text-white">Provenance:</strong> Carbon source ={" "}
                  <span className="font-mono">{activeReport.provenance.carbon_source}</span> · Ambient weather ={" "}
                  <span className="font-mono">{activeReport.provenance.ambient_source}</span>
                </div>
                <div>
                  <strong className="text-amber-300">Limitations:</strong>{" "}
                  {activeReport.limitations.join(" ")}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Recent Reports History */}
        <div className="no-print rounded-2xl border border-white/[0.06] bg-[#161A20] p-5">
          <h2 className="mb-3 text-sm font-semibold text-white">Recent Reports</h2>
          {history.length === 0 ? (
            <p className="text-xs text-slate-400">No reports generated yet.</p>
          ) : (
            <div className="space-y-2 text-xs">
              {history.map((r) => (
                <div
                  key={r.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/[0.05] bg-[#111317] px-3.5 py-2.5"
                >
                  <div className="flex items-center gap-2">
                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                    <span className="font-semibold text-white">{r.title}</span>
                    <span className="font-mono text-[10px] text-slate-400">
                      ({r.report_type} · {r.period} · {r.region})
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleOpenReport(r.id)}
                      className="rounded-lg border border-white/10 px-2.5 py-1 text-[11px] text-slate-200 hover:bg-white/5"
                    >
                      Preview
                    </button>
                    <a
                      href={`${API_BASE_URL}/api/v1/reports/${r.id}/download?format=xlsx`}
                      className="rounded-lg border border-cyan-400/30 px-2.5 py-1 text-[11px] text-cyan-300 hover:bg-cyan-500/10"
                    >
                      XLSX
                    </a>
                    <button
                      type="button"
                      onClick={() => handleDeleteReport(r.id)}
                      className="rounded-lg p-1 text-slate-400 hover:bg-rose-500/20 hover:text-rose-300"
                      aria-label={`Delete ${r.title}`}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </AppShell>
  );
}
