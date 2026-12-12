"use client";

import React from "react";
import type { RackTelemetry } from "@/lib/carbonScheduler";

interface BottomRackStripProps {
  racks: RackTelemetry[];
  selectedRackId: string;
  onSelectRack: (rackId: string) => void;
}

export default function BottomRackStrip({
  racks,
  selectedRackId,
  onSelectRack,
}: BottomRackStripProps) {
  return (
    <section className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 lg:grid-cols-8">
      {racks.map((rack) => {
        const isSelected = rack.id === selectedRackId;
        return (
          <button
            key={rack.id}
            type="button"
            onClick={() => onSelectRack(rack.id)}
            className={`group relative flex items-center justify-between gap-2 rounded-xl border px-3 py-2.5 text-left transition-all ${
              isSelected
                ? "border-blue-500/70 bg-[#1E293B] shadow-[0_0_18px_rgba(59,130,246,0.22)]"
                : "border-white/[0.06] bg-[#181B20] hover:border-white/15 hover:bg-[#1D2128]"
            }`}
          >
            {/* Top-right green/amber status dot */}
            <span
              className={`absolute right-2.5 top-2.5 h-2 w-2 rounded-full ${
                rack.isGreenWindow
                  ? "bg-emerald-400 shadow-[0_0_6px_#10B981]"
                  : "bg-amber-400 shadow-[0_0_6px_#F59E0B]"
              }`}
            />

            {/* Mini Front Rack Graphic */}
            <div className="flex items-center gap-2.5">
              <div
                className={`flex h-10 w-7 flex-col justify-between rounded-[4px] border p-1 ${
                  isSelected
                    ? "border-blue-400/50 bg-[#0F172A]"
                    : "border-white/10 bg-[#111317]"
                }`}
              >
                {[0, 1, 2, 3].map((slot) => (
                  <div
                    key={slot}
                    className="flex items-center justify-between gap-0.5"
                  >
                    <span className="h-[2px] w-3 rounded-full bg-slate-600" />
                    <span
                      className={`h-[2px] w-1 rounded-full ${
                        rack.isGreenWindow ? "bg-emerald-400" : "bg-amber-400"
                      }`}
                    />
                  </div>
                ))}
              </div>

              <div className="min-w-0">
                <div
                  className={`text-xs font-semibold ${
                    isSelected ? "text-white" : "text-slate-200"
                  }`}
                >
                  {rack.label}
                </div>
                <div className="mt-0.5 font-mono text-[10px] text-slate-400">
                  {rack.powerDrawKw} kW • {rack.gridIntensity}g
                </div>
              </div>
            </div>
          </button>
        );
      })}
    </section>
  );
}
