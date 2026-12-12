"use client";

import React, { useEffect, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import LeftTelemetryColumn from "@/components/LeftTelemetryColumn";
import RightInspectorColumn from "@/components/RightInspectorColumn";
import BottomRackStrip from "@/components/BottomRackStrip";
import EmissionsModal, { type ModalTab } from "@/components/EmissionsModal";
import AppShell, { showToast } from "@/components/AppShell";
import { Pause, Play, Sparkles, Activity, Layers } from "lucide-react";
import {
  CURRENT_SIM_HOUR,
  DEFAULT_BATCH_JOBS,
  REGION_FORECASTS,
  formatHour,
  mapBackendWorkloadsToBatchJobs,
  optimizeCarbonSchedule,
  type BackendWorkloadDto,
  type BatchJob,
  type RegionForecast,
  type RegionId,
} from "@/lib/carbonScheduler";

const DataCenterCanvas = dynamic(
  () => import("@/components/DataCenterCanvas"),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-full w-full items-center justify-center rounded-2xl border border-white/[0.06] bg-[#13161B] text-xs text-slate-400">
        Initializing 3D Digital Twin...
      </div>
    ),
  }
);

export default function CarbonShiftDashboard() {
  const [selectedRegionId, setSelectedRegionId] = useState<RegionId>("dc-blr");
  const [regionForecasts, setRegionForecasts] =
    useState<Record<RegionId, RegionForecast>>(REGION_FORECASTS);
  const [selectedRackId, setSelectedRackId] = useState<string>("A-02");
  const [jobs, setJobs] = useState<BatchJob[]>(DEFAULT_BATCH_JOBS);
  const [isOptimized, setIsOptimized] = useState<boolean>(true);
  const [isOptimizing, setIsOptimizing] = useState<boolean>(false);
  const [simHour, setSimHour] = useState<number>(CURRENT_SIM_HOUR);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [modalOpen, setModalOpen] = useState<boolean>(false);
  const [modalTab, setModalTab] = useState<ModalTab>("emissions");

  useEffect(() => {
    const apiBase =
      process.env.NEXT_PUBLIC_API_URL ?? "http://127.0.0.1:8000";
    const controller = new AbortController();

    fetch(`${apiBase}/api/carbon/scenarios?region=ap-south`, {
      signal: controller.signal,
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        const defaultScenario = data?.scenarios?.find(
          (s: {
            scenario: string;
            source?: string;
            carbon_intensity_g_kwh?: number[];
          }) => s.scenario === "default"
        );
        const curve = defaultScenario?.carbon_intensity_g_kwh;
        if (!Array.isArray(curve) || curve.length !== 24) return;

        const rounded = curve.map((v: number) => Math.round(v));
        const avg = Math.round(
          rounded.reduce((sum: number, v: number) => sum + v, 0) / rounded.length
        );
        const source: string = defaultScenario.source ?? "backend";
        const isLive = source.startsWith("energymap_live");

        setRegionForecasts((prev) => ({
          ...prev,
          "dc-blr": {
            ...prev["dc-blr"],
            hourlyCarbon: rounded,
            avgIntensity: avg,
            shortLabel: isLive
              ? `AP-South • ${source}`
              : "AP-South • Backend Feed",
          },
        }));
      })
      .catch(() => {
        // Backend offline; keep built-in REGION_FORECASTS fallback
      });

    fetch(`${apiBase}/api/v1/workloads`, { signal: controller.signal })
      .then((res) => (res.ok ? res.json() : null))
      .then((rows: BackendWorkloadDto[] | null) => {
        if (Array.isArray(rows) && rows.length > 0) {
          setJobs(mapBackendWorkloadsToBatchJobs(rows));
        }
      })
      .catch(() => {
        // Backend offline; keep DEFAULT_BATCH_JOBS fallback
      });

    return () => controller.abort();
  }, []);

  useEffect(() => {
    if (!isPlaying) return;
    const id = setInterval(() => {
      setSimHour((h) => (h >= 23 ? 0 : h + 1));
    }, 650);
    return () => clearInterval(id);
  }, [isPlaying]);

  const region = regionForecasts[selectedRegionId];

  const schedule = useMemo(
    () => optimizeCarbonSchedule(jobs, region, isOptimized, simHour),
    [jobs, region, isOptimized, simHour]
  );

  const selectedRack = useMemo(
    () =>
      schedule.racks.find((r) => r.id === selectedRackId) ?? schedule.racks[0],
    [schedule.racks, selectedRackId]
  );

  const handleRunOptimization = () => {
    setIsOptimizing(true);
    setTimeout(() => {
      setIsOptimized((prev) => {
        const next = !prev;
        showToast(
          next
            ? "Carbon-Aware optimization enabled"
            : "Switched to Baseline immediate scheduling",
          "success"
        );
        return next;
      });
      setIsOptimizing(false);
    }, 350);
  };

  const handleAddJob = (newJob: Omit<BatchJob, "id">) => {
    const id = `job-${Date.now()}`;
    setJobs((prev) => [{ ...newJob, id }, ...prev]);
    setIsOptimized(true);
    showToast(`Added "${newJob.name}" to Rack ${newJob.rackId}`, "success");
  };

  return (
    <AppShell>
      <div className="flex flex-col text-slate-100">
        {/* Compact Unified Command Toolbar */}
        <div className="mx-auto mb-3 flex w-full max-w-[1680px] flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/[0.06] bg-[#161A20] px-4 py-2.5">
          <div className="flex flex-wrap items-center gap-2.5">
            <select
              value={selectedRegionId}
              onChange={(e) => setSelectedRegionId(e.target.value as RegionId)}
              className="rounded-xl border border-white/10 bg-[#111317] px-3 py-1.5 text-xs font-medium text-slate-200"
              aria-label="Select region"
            >
              {Object.values(regionForecasts).map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name} ({r.shortLabel})
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => {
                setModalTab("jobs");
                setModalOpen(true);
              }}
              className="flex items-center gap-1.5 rounded-xl border border-white/10 bg-[#111317] px-3 py-1.5 text-xs font-medium text-slate-300 hover:text-white"
            >
              <Layers className="h-3.5 w-3.5 text-blue-400" />
              <span>Jobs ({jobs.length})</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setModalTab("forecast");
                setModalOpen(true);
              }}
              className="flex items-center gap-1.5 rounded-xl border border-white/10 bg-[#111317] px-3 py-1.5 text-xs font-medium text-slate-300 hover:text-white"
            >
              <Activity className="h-3.5 w-3.5 text-emerald-400" />
              <span>24h Curve</span>
            </button>
          </div>

          {/* 24-Hour Play/Pause Scrubber */}
          <div className="flex flex-1 items-center gap-2.5 min-w-[220px] max-w-md">
            <button
              type="button"
              onClick={() => setIsPlaying((p) => !p)}
              className="flex items-center gap-1 rounded-xl border border-white/10 bg-[#111317] px-2.5 py-1.5 text-xs font-semibold text-emerald-300 hover:bg-white/5"
            >
              {isPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
              <span>{formatHour(simHour)}</span>
            </button>
            <input
              type="range"
              min={0}
              max={23}
              step={1}
              value={simHour}
              onChange={(e) => {
                setIsPlaying(false);
                setSimHour(Number(e.target.value));
              }}
              aria-label="24-hour simulation scrubber"
              className="h-1.5 flex-1 cursor-pointer accent-emerald-400"
            />
          </div>

          <button
            type="button"
            onClick={handleRunOptimization}
            disabled={isOptimizing}
            className={`flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-semibold transition ${
              isOptimized
                ? "border border-emerald-400/30 bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25"
                : "border border-amber-400/30 bg-amber-500/15 text-amber-300 hover:bg-amber-500/25"
            }`}
          >
            <Sparkles className="h-3.5 w-3.5" />
            <span>
              {isOptimizing
                ? "Optimizing..."
                : isOptimized
                ? "Carbon-Aware ON"
                : "Baseline Mode"}
            </span>
          </button>
        </div>

      {/* Main 3-Column Command Center Grid */}
      <div className="mx-auto flex w-full max-w-[1680px] flex-1 flex-col gap-3.5">
        <div className="grid flex-1 grid-cols-1 gap-3.5 lg:grid-cols-12">
          {/* Left Column: 3 Stacked Telemetry Cards */}
          <div className="lg:col-span-3">
            <LeftTelemetryColumn
              schedule={schedule}
              selectedRack={selectedRack}
              isOptimized={isOptimized}
              onSelectRack={setSelectedRackId}
              onOpenDetails={() => {
                setModalTab("emissions");
                setModalOpen(true);
              }}
            />
          </div>

          {/* Center Stage: Interactive Isometric 3D Data Center Canvas */}
          <div className="min-h-[420px] lg:col-span-6 lg:min-h-[540px]">
            <DataCenterCanvas
              racks={schedule.racks}
              selectedRackId={selectedRack.id}
              onSelectRack={setSelectedRackId}
              cameraMode="overview"
              isOptimized={isOptimized}
              isOptimizing={isOptimizing}
              onRunCarbonShift={handleRunOptimization}
            />
          </div>

          {/* Right Column: Selected Rack Inspector */}
          <div className="lg:col-span-3">
            <RightInspectorColumn
              selectedRack={selectedRack}
              allJobs={schedule.jobs}
              onOpenDetails={() => {
                setModalTab("emissions");
                setModalOpen(true);
              }}
            />
          </div>
        </div>

        {/* Bottom Horizontal Rack Carousel Strip */}
        <BottomRackStrip
          racks={schedule.racks}
          selectedRackId={selectedRack.id}
          onSelectRack={setSelectedRackId}
        />
      </div>

      <EmissionsModal
        key={`${modalTab}-${selectedRack.id}-${modalOpen ? "open" : "closed"}`}
        isOpen={modalOpen}
        initialTab={modalTab}
        onClose={() => setModalOpen(false)}
        schedule={schedule}
        region={region}
        selectedRack={selectedRack}
        onAddJob={handleAddJob}
      />
      </div>
    </AppShell>
  );
}
