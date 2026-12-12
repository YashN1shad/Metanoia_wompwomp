"use client";

import React, { useState } from "react";
import { X, Leaf, Zap, Wind, Plus, ArrowRight, Clock } from "lucide-react";
import {
  formatHour,
  RACK_SPECS,
  type BatchJob,
  type RackTelemetry,
  type RegionForecast,
  type ScheduleResult,
} from "@/lib/carbonScheduler";

export type ModalTab = "emissions" | "jobs" | "forecast";

interface EmissionsModalProps {
  isOpen: boolean;
  initialTab: ModalTab;
  onClose: () => void;
  schedule: ScheduleResult;
  region: RegionForecast;
  selectedRack: RackTelemetry;
  onAddJob: (job: Omit<BatchJob, "id">) => void;
}

export default function EmissionsModal({
  isOpen,
  initialTab,
  onClose,
  schedule,
  region,
  selectedRack,
  onAddJob,
}: EmissionsModalProps) {
  const [tab, setTab] = useState<ModalTab>(initialTab);
  const [name, setName] = useState("custom-ai-finetune");
  const [rackId, setRackId] = useState(selectedRack.id);
  const [powerDrawKw, setPowerDrawKw] = useState(2.4);
  const [durationHours, setDurationHours] = useState(2);
  const [submittedAt, setSubmittedAt] = useState(9);
  const [deadline, setDeadline] = useState(17);

  React.useEffect(() => {
    if (isOpen) {
      setTab(initialTab);
      setRackId(selectedRack.id);
    }
  }, [isOpen, initialTab, selectedRack.id]);

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const safeSubmitted = Math.max(0, Math.min(22, submittedAt));
    const safeDuration = Math.max(1, Math.min(6, durationHours));
    const safeDeadline = Math.max(
      safeSubmitted + safeDuration,
      Math.min(24, deadline)
    );

    onAddJob({
      name: name.trim() || "batch-compute-job",
      rackId,
      powerDrawKw: Math.max(0.5, Math.min(5.0, powerDrawKw)),
      durationHours: safeDuration,
      submittedAt: safeSubmitted,
      deadline: safeDeadline,
      cpuLoadPct: Math.min(95, Math.round(45 + powerDrawKw * 12)),
      priority: "flex",
    });
    setName(`batch-job-${schedule.jobs.length + 1}`);
    setTab("jobs");
  };

  const maxCarbon = Math.max(...region.hourlyCarbon, 100);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
      <div className="flex max-h-[88vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-white/10 bg-[#15181E] shadow-2xl">
        {/* Modal Header */}
        <div className="flex items-center justify-between border-b border-white/[0.06] px-6 py-4">
          <div>
            <h2 className="text-base font-semibold text-white">
              CarbonShift Emissions &amp; Scheduler Inspector
            </h2>
            <p className="text-xs text-slate-400">
              {region.name} ({region.shortLabel}) • Selected: {selectedRack.label}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-white/10 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Summary KPI Strip */}
        <div className="grid grid-cols-2 gap-3 border-b border-white/[0.06] bg-[#111317] px-6 py-4 sm:grid-cols-4">
          <div className="rounded-xl border border-emerald-500/20 bg-[#181B20] p-3">
            <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
              <Leaf className="h-3.5 w-3.5 text-emerald-400" />
              CO₂ Saved
            </div>
            <div className="mt-1 text-lg font-semibold text-emerald-400">
              {schedule.totalCo2SavedKg} kg
            </div>
            <div className="text-[10px] text-slate-500">
              {schedule.totalBaselineCo2Kg} kg → {schedule.totalOptimalCo2Kg} kg
            </div>
          </div>

          <div className="rounded-xl border border-blue-500/20 bg-[#181B20] p-3">
            <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
              <Zap className="h-3.5 w-3.5 text-blue-400" />
              Energy Shifted
            </div>
            <div className="mt-1 text-lg font-semibold text-blue-400">
              {schedule.energyShiftedKwh} kWh
            </div>
            <div className="text-[10px] text-slate-500">
              Moved to clean valleys
            </div>
          </div>

          <div className="rounded-xl border border-cyan-500/20 bg-[#181B20] p-3">
            <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
              <Wind className="h-3.5 w-3.5 text-cyan-400" />
              Renewable Utilization
            </div>
            <div className="mt-1 text-lg font-semibold text-cyan-400">
              {schedule.renewableUtilizationPct}%
            </div>
            <div className="text-[10px] text-slate-500">
              +{Math.max(0, schedule.renewableUtilizationPct - region.renewableShare).toFixed(1)}% shift gain
            </div>
          </div>

          <div className="rounded-xl border border-white/[0.06] bg-[#181B20] p-3">
            <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
              <Clock className="h-3.5 w-3.5 text-amber-400" />
              Active Queue
            </div>
            <div className="mt-1 text-lg font-semibold text-white">
              {schedule.jobs.length} Jobs
            </div>
            <div className="text-[10px] text-slate-500">
              100% deadline compliant
            </div>
          </div>
        </div>

        {/* Sub-navigation tabs */}
        <div className="flex gap-2 border-b border-white/[0.06] px-6 py-2.5">
          {(
            [
              ["emissions", "Job Timeline & Shifts"],
              ["jobs", "Submit Deferrable Job"],
              ["forecast", "24h Grid Carbon Forecast"],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                tab === id
                  ? "bg-[#233554] text-blue-300"
                  : "text-slate-400 hover:bg-white/5 hover:text-slate-200"
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {/* Tab Body */}
        <div className="flex-1 overflow-y-auto p-6">
          {tab === "emissions" && (
            <div className="overflow-x-auto rounded-xl border border-white/[0.06] bg-[#111317]">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-white/[0.06] text-[11px] text-slate-400">
                    <th className="px-4 py-3 font-medium">Job Name</th>
                    <th className="px-4 py-3 font-medium">Rack</th>
                    <th className="px-4 py-3 font-medium">Power</th>
                    <th className="px-4 py-3 font-medium">Baseline → Optimal</th>
                    <th className="px-4 py-3 font-medium">Deadline</th>
                    <th className="px-4 py-3 text-right font-medium">CO₂ Saved</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.04]">
                  {schedule.jobs.map((job) => (
                    <tr key={job.id} className="hover:bg-white/[0.02]">
                      <td className="px-4 py-2.5 font-medium text-slate-200">
                        {job.name}
                      </td>
                      <td className="px-4 py-2.5 font-mono text-slate-400">
                        {job.rackId}
                      </td>
                      <td className="px-4 py-2.5 font-mono text-slate-300">
                        {job.powerDrawKw} kW • {job.durationHours}h
                      </td>
                      <td className="px-4 py-2.5 font-mono">
                        <span className="text-slate-400">
                          {formatHour(job.baselineStart)}
                        </span>
                        <ArrowRight className="mx-1.5 inline h-3 w-3 text-emerald-400" />
                        <span className="font-semibold text-emerald-400">
                          {formatHour(job.optimalStart)}
                        </span>
                      </td>
                      <td className="px-4 py-2.5 font-mono text-slate-400">
                        {formatHour(job.deadline)}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono font-semibold text-emerald-400">
                        -{job.co2SavedKg.toFixed(2)} kg
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {tab === "jobs" && (
            <form
              onSubmit={handleSubmit}
              className="mx-auto max-w-xl space-y-4 rounded-xl border border-white/[0.06] bg-[#111317] p-5"
            >
              <div>
                <h3 className="text-sm font-semibold text-white">
                  Queue New Deferrable Batch Job
                </h3>
                <p className="mt-0.5 text-xs text-slate-400">
                  CarbonShift will automatically assign this job to the lowest-carbon
                  contiguous window before its deadline.
                </p>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs text-slate-400">
                    Job Identifier
                  </label>
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    required
                    className="w-full rounded-lg border border-white/10 bg-[#181B20] px-3 py-2 text-xs text-white outline-none focus:border-blue-500"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs text-slate-400">
                    Target Rack
                  </label>
                  <select
                    value={rackId}
                    onChange={(e) => setRackId(e.target.value)}
                    className="w-full rounded-lg border border-white/10 bg-[#181B20] px-3 py-2 text-xs text-white outline-none focus:border-blue-500"
                  >
                    {RACK_SPECS.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.label} ({r.cluster})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-xs text-slate-400">
                    Power Draw (kW)
                  </label>
                  <input
                    type="number"
                    min={0.5}
                    max={5.0}
                    step={0.1}
                    value={powerDrawKw}
                    onChange={(e) => setPowerDrawKw(parseFloat(e.target.value) || 1)}
                    className="w-full rounded-lg border border-white/10 bg-[#181B20] px-3 py-2 text-xs text-white outline-none focus:border-blue-500"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs text-slate-400">
                    Duration (Hours)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={6}
                    value={durationHours}
                    onChange={(e) => setDurationHours(parseInt(e.target.value, 10) || 1)}
                    className="w-full rounded-lg border border-white/10 bg-[#181B20] px-3 py-2 text-xs text-white outline-none focus:border-blue-500"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs text-slate-400">
                    Submitted Hour (0–22)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={22}
                    value={submittedAt}
                    onChange={(e) => setSubmittedAt(parseInt(e.target.value, 10) || 0)}
                    className="w-full rounded-lg border border-white/10 bg-[#181B20] px-3 py-2 text-xs text-white outline-none focus:border-blue-500"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs text-slate-400">
                    Completion Deadline Hour (1–24)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={24}
                    value={deadline}
                    onChange={(e) => setDeadline(parseInt(e.target.value, 10) || 18)}
                    className="w-full rounded-lg border border-white/10 bg-[#181B20] px-3 py-2 text-xs text-white outline-none focus:border-blue-500"
                  />
                </div>
              </div>

              <button
                type="submit"
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 to-emerald-500 py-2.5 text-xs font-semibold text-white shadow-lg transition hover:opacity-95"
              >
                <Plus className="h-4 w-4" />
                <span>Add Job &amp; Optimize Schedule</span>
              </button>
            </form>
          )}

          {tab === "forecast" && (
            <div className="rounded-xl border border-white/[0.06] bg-[#111317] p-5">
              <div className="mb-4 flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-semibold text-white">
                    24-Hour Grid Carbon Intensity ({region.name})
                  </h3>
                  <p className="text-xs text-slate-400">
                    Green bars indicate optimal low-carbon dispatch windows
                  </p>
                </div>
                <span className="font-mono text-xs text-emerald-400">
                  Avg: {region.avgIntensity} gCO₂/kWh
                </span>
              </div>

              <div className="flex h-44 items-end gap-1.5 pt-4">
                {region.hourlyCarbon.map((val, hour) => {
                  const pct = Math.max(8, Math.round((val / maxCarbon) * 100));
                  const isLow = val <= region.avgIntensity * 0.9;
                  return (
                    <div
                      key={hour}
                      className="group relative flex flex-1 flex-col items-center gap-1"
                    >
                      <div
                        className={`w-full rounded-t transition-all ${
                          isLow
                            ? "bg-emerald-500/80 group-hover:bg-emerald-400"
                            : "bg-amber-500/70 group-hover:bg-amber-400"
                        }`}
                        style={{ height: `${pct}%` }}
                        title={`${formatHour(hour)}: ${val} gCO₂/kWh`}
                      />
                      <span className="font-mono text-[9px] text-slate-500">
                        {hour % 3 === 0 ? hour.toString().padStart(2, "0") : ""}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
