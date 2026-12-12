"use client";

import React, { useState } from "react";
import {
  Cpu,
  MapPin,
  Hash,
  Layers,
  Gauge,
  AlertTriangle,
  ChevronRight,
  Leaf,
} from "lucide-react";
import type { RackTelemetry, ScheduleResult } from "@/lib/carbonScheduler";

interface LeftTelemetryColumnProps {
  schedule: ScheduleResult;
  selectedRack: RackTelemetry;
  isOptimized: boolean;
  onSelectRack: (rackId: string) => void;
  onOpenDetails: () => void;
}

function buildSmoothPath(points: { x: number; y: number }[]): string {
  if (points.length === 0) return "";
  if (points.length === 1) return `M ${points[0].x} ${points[0].y}`;
  let d = `M ${points[0].x.toFixed(1)} ${points[0].y.toFixed(1)}`;
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[i];
    const p1 = points[i + 1];
    const cx = (p0.x + p1.x) / 2;
    d += ` C ${cx.toFixed(1)} ${p0.y.toFixed(1)}, ${cx.toFixed(1)} ${p1.y.toFixed(1)}, ${p1.x.toFixed(1)} ${p1.y.toFixed(1)}`;
  }
  return d;
}

export default function LeftTelemetryColumn({
  schedule,
  selectedRack,
  isOptimized,
  onSelectRack,
  onOpenDetails,
}: LeftTelemetryColumnProps) {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  // Window 08:00 to 19:00 (12 hours) for crisp dual-series chart
  const startHour = 8;
  const windowHours = 12;
  const chartHours = Array.from({ length: windowHours }, (_, i) => startHour + i);

  const powerSeries = chartHours.map((h) =>
    isOptimized ? schedule.hourlyOptimizedKw[h] : schedule.hourlyBaselineKw[h]
  );
  const carbonSeries = chartHours.map((h) => schedule.hourlyCarbon[h]);

  const maxPower = Math.max(...schedule.hourlyBaselineKw, ...schedule.hourlyOptimizedKw, 35);
  const minPower = Math.min(...schedule.hourlyBaselineKw, ...schedule.hourlyOptimizedKw, 15) * 0.85;

  const maxCarbon = Math.max(...schedule.hourlyCarbon, 240);
  const minCarbon = Math.min(...schedule.hourlyCarbon, 20) * 0.8;

  const width = 280;
  const height = 104;
  const padX = 8;
  const padY = 10;

  const powerPoints = powerSeries.map((val, i) => ({
    x: padX + (i / (windowHours - 1)) * (width - padX * 2),
    y:
      padY +
      (1 - (val - minPower) / Math.max(1, maxPower - minPower)) *
        (height - padY * 2),
  }));

  const carbonPoints = carbonSeries.map((val, i) => ({
    x: padX + (i / (windowHours - 1)) * (width - padX * 2),
    y:
      padY +
      (1 - (val - minCarbon) / Math.max(1, maxCarbon - minCarbon)) *
        (height - padY * 2),
  }));

  const powerPath = buildSmoothPath(powerPoints);
  const carbonPath = buildSmoothPath(carbonPoints);
  const carbonAreaPath = `${carbonPath} L ${carbonPoints[carbonPoints.length - 1].x.toFixed(1)} ${height} L ${carbonPoints[0].x.toFixed(1)} ${height} Z`;
  const powerAreaPath = `${powerPath} L ${powerPoints[powerPoints.length - 1].x.toFixed(1)} ${height} L ${powerPoints[0].x.toFixed(1)} ${height} Z`;

  const sparkValues = [42, 48, 45, 58, 63, 72, 69, 82, 88, 94];
  const sparkPts = sparkValues.map((v, i) => ({
    x: (i / (sparkValues.length - 1)) * 84,
    y: 26 - ((v - 35) / 65) * 22,
  }));
  const sparkPath = buildSmoothPath(sparkPts);

  return (
    <div className="flex flex-col gap-3.5">
      {/* Card 1: Carbon & Cluster Health */}
      <section className="rounded-2xl border border-white/[0.06] bg-[#181B20] p-4 shadow-lg">
        <div className="flex items-center justify-between">
          <h2 className="text-xs font-medium text-slate-300">
            Carbon &amp; Cluster Health
          </h2>
          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/10 px-2 py-0.5 text-[10px] font-medium text-emerald-400">
            <Leaf className="h-3 w-3" />
            Live
          </span>
        </div>

        <div className="mt-3 flex items-end justify-between gap-2">
          <div className="flex items-baseline gap-4">
            <div>
              <div className="text-2xl font-semibold tracking-tight text-white">
                {schedule.totalFacilityRacks}
              </div>
              <div className="text-[11px] text-slate-400">Total racks</div>
            </div>
            <div className="h-7 w-px bg-white/[0.08]" />
            <div>
              <div className="text-2xl font-semibold tracking-tight text-emerald-400">
                {isOptimized ? `${schedule.savingsPct}%` : "0.0%"}
              </div>
              <div className="text-[11px] text-slate-400">CO₂ Saved</div>
            </div>
          </div>

          {/* Glowing Cyan/Emerald Sparkline */}
          <svg width="86" height="28" viewBox="0 0 86 28" className="overflow-visible">
            <defs>
              <linearGradient id="sparkGrad" x1="0" y1="0" x2="1" y2="0">
                <stop offset="0%" stopColor="#06B6D4" />
                <stop offset="100%" stopColor="#10B981" />
              </linearGradient>
            </defs>
            <path
              d={sparkPath}
              fill="none"
              stroke="url(#sparkGrad)"
              strokeWidth="2"
              strokeLinecap="round"
            />
          </svg>
        </div>

        {/* 24-segment horizontal status bar */}
        <div className="mt-3.5 grid grid-cols-24 gap-1">
          {Array.from({ length: schedule.totalFacilityRacks }).map((_, idx) => {
            const isGreen = idx < schedule.lowCarbonRackCount;
            return (
              <div
                key={idx}
                className={`h-2.5 rounded-[2px] transition-colors duration-300 ${
                  isGreen
                    ? "bg-emerald-500/90 shadow-[0_0_6px_rgba(16,185,129,0.35)]"
                    : "bg-amber-500/85 shadow-[0_0_6px_rgba(245,158,11,0.3)]"
                }`}
              />
            );
          })}
        </div>

        <div className="mt-2.5 flex items-center justify-between text-[11px] text-slate-400">
          <div className="flex items-center gap-3">
            <span className="flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-emerald-400" />
              <span>{schedule.lowCarbonRackCount} Low-Carbon</span>
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-amber-400" />
              <span>{schedule.peakLoadRackCount} Peak-Load</span>
            </span>
          </div>
          <span className="font-mono text-[10px] text-cyan-400">
            {schedule.totalCo2SavedKg} kg saved
          </span>
        </div>
      </section>

      {/* Card 2: Grid Carbon & Power Forecast */}
      <section className="rounded-2xl border border-white/[0.06] bg-[#181B20] p-4 shadow-lg">
        <div className="flex items-center justify-between">
          <h2 className="text-xs font-medium text-slate-300">
            Grid Carbon &amp; Power Forecast
          </h2>
          <div className="flex items-center gap-2.5 text-[10px]">
            <span className="flex items-center gap-1 text-blue-400">
              <span className="h-1.5 w-1.5 rounded-full bg-blue-500" />
              kW
            </span>
            <span className="flex items-center gap-1 text-emerald-400">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
              gCO₂
            </span>
          </div>
        </div>

        {/* Dual-series Smooth Area Chart */}
        <div className="relative mt-2.5">
          <svg
            viewBox={`0 0 ${width} ${height}`}
            className="h-28 w-full overflow-visible"
            onMouseLeave={() => setHoverIdx(null)}
          >
            <defs>
              <linearGradient id="powerArea" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#3B82F6" stopOpacity="0.28" />
                <stop offset="100%" stopColor="#3B82F6" stopOpacity="0.0" />
              </linearGradient>
              <linearGradient id="carbonArea" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#10B981" stopOpacity="0.25" />
                <stop offset="100%" stopColor="#10B981" stopOpacity="0.0" />
              </linearGradient>
            </defs>

            {/* Horizontal subtle grid lines */}
            {[26, 54, 82].map((yLine) => (
              <line
                key={yLine}
                x1={padX}
                y1={yLine}
                x2={width - padX}
                y2={yLine}
                stroke="rgba(255,255,255,0.05)"
                strokeDasharray="3 3"
              />
            ))}

            {/* Areas */}
            <path d={carbonAreaPath} fill="url(#carbonArea)" />
            <path d={powerAreaPath} fill="url(#powerArea)" />

            {/* Lines */}
            <path
              d={carbonPath}
              fill="none"
              stroke="#10B981"
              strokeWidth="2"
              strokeLinecap="round"
            />
            <path
              d={powerPath}
              fill="none"
              stroke="#3B82F6"
              strokeWidth="2"
              strokeLinecap="round"
            />

            {/* Interactive Hover Targets */}
            {chartHours.map((h, i) => {
              const px = powerPoints[i].x;
              return (
                <g key={h}>
                  <rect
                    x={px - 10}
                    y={0}
                    width={20}
                    height={height}
                    fill="transparent"
                    onMouseEnter={() => setHoverIdx(i)}
                  />
                  {hoverIdx === i && (
                    <>
                      <line
                        x1={px}
                        y1={4}
                        x2={px}
                        y2={height}
                        stroke="rgba(255,255,255,0.2)"
                        strokeWidth="1"
                      />
                      <circle cx={px} cy={powerPoints[i].y} r={3.5} fill="#3B82F6" />
                      <circle cx={px} cy={carbonPoints[i].y} r={3.5} fill="#10B981" />
                    </>
                  )}
                </g>
              );
            })}
          </svg>

          {/* X-axis labels */}
          <div className="mt-1 flex justify-between px-1 font-mono text-[10px] text-slate-500">
            <span>08:00</span>
            <span>10:00</span>
            <span>12:00</span>
            <span>14:00</span>
            <span>16:00</span>
            <span>19:00</span>
          </div>

          {/* Hover Tooltip */}
          {hoverIdx !== null && (
            <div className="pointer-events-none absolute right-1 top-0 rounded-lg border border-white/10 bg-[#111317]/95 px-2.5 py-1.5 text-[10px] shadow-xl">
              <div className="font-mono font-semibold text-slate-200">
                {String(chartHours[hoverIdx]).padStart(2, "0")}:00
              </div>
              <div className="text-blue-400">
                Load: {powerSeries[hoverIdx]} kW
              </div>
              <div className="text-emerald-400">
                Grid: {carbonSeries[hoverIdx]} gCO₂/kWh
              </div>
            </div>
          )}
        </div>

        {/* Carbon Peak Alert Banner */}
        <button
          type="button"
          onClick={() => {
            onSelectRack(schedule.peakAlert.rackId);
            onOpenDetails();
          }}
          className="mt-3 flex w-full items-center justify-between rounded-xl border border-amber-500/20 bg-[#13161B] px-3 py-2.5 text-left transition hover:border-amber-400/40 hover:bg-[#161A21]"
        >
          <div className="flex items-center gap-2.5">
            <div
              className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${
                isOptimized
                  ? "bg-emerald-500/15 text-emerald-400"
                  : "bg-amber-500/15 text-amber-400"
              }`}
            >
              <AlertTriangle className="h-3.5 w-3.5" />
            </div>
            <div className="min-w-0">
              <div className="text-[11px] font-medium text-slate-200">
                Carbon Peak Alert
              </div>
              <div className="truncate text-[10px] text-slate-400">
                {schedule.peakAlert.message}
              </div>
            </div>
          </div>
          <ChevronRight className="h-4 w-4 shrink-0 text-slate-500" />
        </button>
      </section>

      {/* Card 3: Rack & Silicon Specifications */}
      <section className="rounded-2xl border border-white/[0.06] bg-[#181B20] p-4 shadow-lg">
        <h2 className="text-xs font-medium text-slate-300">
          Rack &amp; Silicon Specifications
        </h2>

        <div className="mt-3 space-y-2.5 text-xs">
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-2 text-slate-400">
              <Cpu className="h-3.5 w-3.5 text-slate-500" />
              Model
            </span>
            <span className="font-medium text-slate-200">{selectedRack.model}</span>
          </div>
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-2 text-slate-400">
              <MapPin className="h-3.5 w-3.5 text-slate-500" />
              Row
            </span>
            <span className="font-medium text-slate-200">{selectedRack.row}</span>
          </div>
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-2 text-slate-400">
              <Hash className="h-3.5 w-3.5 text-slate-500" />
              Position
            </span>
            <span className="font-mono font-medium text-slate-200">
              {selectedRack.position}
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-2 text-slate-400">
              <Layers className="h-3.5 w-3.5 text-slate-500" />
              Active jobs
            </span>
            <span className="font-mono font-medium text-sky-400">
              {selectedRack.activeJobsCount} / {selectedRack.totalSlots}
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-2 text-slate-400">
              <Gauge className="h-3.5 w-3.5 text-slate-500" />
              Grid Intensity
            </span>
            <span className="font-mono font-medium text-emerald-400">
              {selectedRack.gridIntensity} gCO₂/kWh
            </span>
          </div>
        </div>
      </section>
    </div>
  );
}
