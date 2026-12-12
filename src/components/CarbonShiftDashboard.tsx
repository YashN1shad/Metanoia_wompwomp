"use client";

import React, { useEffect, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import TopNav, { type NavTab } from "@/components/TopNav";
import LeftTelemetryColumn from "@/components/LeftTelemetryColumn";
import RightInspectorColumn from "@/components/RightInspectorColumn";
import BottomRackStrip from "@/components/BottomRackStrip";
import EmissionsModal, { type ModalTab } from "@/components/EmissionsModal";
import AppShell from "@/components/AppShell";
import {
  DEFAULT_BATCH_JOBS,
  REGION_FORECASTS,
  optimizeCarbonSchedule,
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
  const [activeTab, setActiveTab] = useState<NavTab>("overview");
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

    return () => controller.abort();
  }, []);

  const region = regionForecasts[selectedRegionId];

  const schedule = useMemo(
    () => optimizeCarbonSchedule(jobs, region, isOptimized),
    [jobs, region, isOptimized]
  );

  const selectedRack = useMemo(
    () =>
      schedule.racks.find((r) => r.id === selectedRackId) ?? schedule.racks[0],
    [schedule.racks, selectedRackId]
  );

  const handleRunOptimization = () => {
    setIsOptimizing(true);
    setTimeout(() => {
      setIsOptimized((prev) => !prev || true);
      setIsOptimizing(false);
    }, 450);
  };

  const handleSelectTab = (tab: NavTab) => {
    setActiveTab(tab);
    if (tab === "job-queue") {
      setModalTab("jobs");
      setModalOpen(true);
    } else if (tab === "grid-forecast") {
      setModalTab("forecast");
      setModalOpen(true);
    }
  };

  const handleAddJob = (newJob: Omit<BatchJob, "id">) => {
    const id = `job-${Date.now()}`;
    setJobs((prev) => [{ ...newJob, id }, ...prev]);
    setIsOptimized(true);
  };

  return (
    <AppShell>
      <div className="flex min-h-screen flex-col bg-[#111317] text-slate-100">
      <TopNav
        activeTab={activeTab}
        onSelectTab={handleSelectTab}
        selectedRegion={selectedRegionId}
        onChangeRegion={setSelectedRegionId}
        jobCount={jobs.length}
        isOptimized={isOptimized}
        isOptimizing={isOptimizing}
        onOptimize={handleRunOptimization}
      />

      {/* Main 3-Column Command Center Grid */}
      <main className="mx-auto flex w-full max-w-[1680px] flex-1 flex-col gap-3.5 p-4">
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
              cameraMode={activeTab === "server-room" ? "aisle" : "overview"}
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
      </main>

      <EmissionsModal
        key={`${modalTab}-${selectedRack.id}-${modalOpen ? "open" : "closed"}`}
        isOpen={modalOpen}
        initialTab={modalTab}
        onClose={() => {
          setModalOpen(false);
          if (activeTab === "job-queue" || activeTab === "grid-forecast") {
            setActiveTab("overview");
          }
        }}
        schedule={schedule}
        region={region}
        selectedRack={selectedRack}
        onAddJob={handleAddJob}
      />
      </div>
    </AppShell>
  );
}
