"use client";

import React, { useEffect, useState } from "react";
import AppShell from "@/components/AppShell";
import { api } from "@/lib/api";
import { Activity, Globe, RefreshCw, ShieldCheck } from "lucide-react";

interface ForecastHour {
  hour: number;
  carbon_intensity_g_kwh: number;
  marginal_price_usd_mwh: number;
  baseline_pue: number;
}

interface RegionRow {
  region: string;
  name: string;
  provider_hint: string;
  source: string;
  data_type: string;
  avg_intensity_g_kwh: number;
  min_intensity_g_kwh: number;
  max_intensity_g_kwh: number;
}

export default function CarbonIntelligencePage() {
  const [region, setRegion] = useState("ap-south");
  const [scenario, setScenario] = useState("default");
  const [forecast, setForecast] = useState<{
    source: string;
    data_type: string;
    fallback_active: boolean;
    retrieved_at_utc: string;
    hourly: ForecastHour[];
  } | null>(null);
  const [regions, setRegions] = useState<RegionRow[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [hoveredHour, setHoveredHour] = useState<number | null>(null);

  const loadData = async () => {
    setLoading(true);
    setError(null);
    try {
      const [fc, regs] = await Promise.all([
        api.get<{
          source: string;
          data_type: string;
          fallback_active: boolean;
          retrieved_at_utc: string;
          hourly: ForecastHour[];
        }>(`/api/v1/carbon/forecast?region=${region}&scenario=${scenario}`),
        api.get<RegionRow[]>("/api/v1/carbon/regions"),
      ]);
      setForecast(fc);
      setRegions(regs);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Backend unreachable");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let active = true;
    Promise.all([
      api.get<{
        source: string;
        data_type: string;
        fallback_active: boolean;
        retrieved_at_utc: string;
        hourly: ForecastHour[];
      }>(`/api/v1/carbon/forecast?region=${region}&scenario=${scenario}`),
      api.get<RegionRow[]>("/api/v1/carbon/regions"),
    ])
      .then(([fc, regs]) => {
        if (!active) return;
        setForecast(fc);
        setRegions(regs);
        setError(null);
      })
      .catch((e) => {
        if (!active) return;
        setError(e instanceof Error ? e.message : "Backend unreachable");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [region, scenario]);

  const maxVal = Math.max(
    1,
    ...(forecast?.hourly.map((h) => h.carbon_intensity_g_kwh) ?? [500])
  );

  return (
    <AppShell
      title="Carbon Intelligence"
      subtitle="Live energymap.in & regional grid carbon intensity with explicit provenance"
    >
      <div className="mx-auto max-w-6xl space-y-5">
        {/* Controls */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/[0.06] bg-[#161A20] p-4">
          <div className="flex flex-wrap items-center gap-3">
            <select
              value={region}
              onChange={(e) => setRegion(e.target.value)}
              className="rounded-xl border border-white/10 bg-[#111317] px-3 py-2 text-xs text-slate-200"
            >
              <option value="ap-south">India (ap-south / energymap.in)</option>
              <option value="us-west">US West</option>
              <option value="eu-north">EU North</option>
            </select>
            <select
              value={scenario}
              onChange={(e) => setScenario(e.target.value)}
              className="rounded-xl border border-white/10 bg-[#111317] px-3 py-2 text-xs text-slate-200"
            >
              <option value="default">Default (Live when configured)</option>
              <option value="solar_peak">Solar Peak</option>
              <option value="windy_night">Windy Night</option>
              <option value="high_carbon">High Carbon</option>
            </select>
          </div>
          <button
            type="button"
            onClick={loadData}
            className="flex items-center gap-2 rounded-xl border border-emerald-400/30 bg-emerald-500/15 px-3.5 py-2 text-xs font-semibold text-emerald-300 hover:bg-emerald-500/25"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>Refresh Feed</span>
          </button>
        </div>

        {error && (
          <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-4 text-xs text-rose-300">
            Could not reach FastAPI backend ({error}). Start uvicorn on port 8000 to view live energymap.in telemetry.
          </div>
        )}

        {/* Provenance Banner */}
        {forecast && (
          <div className="grid gap-4 md:grid-cols-3">
            <div className="rounded-2xl border border-white/[0.06] bg-[#161A20] p-4">
              <div className="flex items-center gap-2 text-xs text-slate-400">
                <ShieldCheck className="h-4 w-4 text-emerald-400" />
                <span>Data Source &amp; Provenance</span>
              </div>
              <p className="mt-2 font-mono text-sm font-semibold text-white">
                {forecast.source}
              </p>
              <span
                className={`mt-2 inline-block rounded-full px-2.5 py-0.5 text-[10px] font-semibold uppercase ${
                  forecast.data_type === "measured"
                    ? "bg-emerald-500/20 text-emerald-300"
                    : "bg-amber-500/20 text-amber-300"
                }`}
              >
                {forecast.data_type}
              </span>
            </div>

            <div className="rounded-2xl border border-white/[0.06] bg-[#161A20] p-4">
              <div className="flex items-center gap-2 text-xs text-slate-400">
                <Activity className="h-4 w-4 text-cyan-400" />
                <span>24h Range (gCO₂eq/kWh)</span>
              </div>
              <p className="mt-2 text-lg font-bold text-white">
                {Math.min(...forecast.hourly.map((h) => h.carbon_intensity_g_kwh))} –{" "}
                {Math.max(...forecast.hourly.map((h) => h.carbon_intensity_g_kwh))}
              </p>
              <p className="mt-1 text-xs text-slate-400">
                Retrieved: {new Date(forecast.retrieved_at_utc).toLocaleTimeString()}
              </p>
            </div>

            <div className="rounded-2xl border border-white/[0.06] bg-[#161A20] p-4">
              <div className="flex items-center gap-2 text-xs text-slate-400">
                <Globe className="h-4 w-4 text-blue-400" />
                <span>Fallback Status</span>
              </div>
              <p className="mt-2 text-sm font-semibold text-white">
                {forecast.fallback_active
                  ? "Fallback Active (Configure ENERGYMAP_API_KEY in backend/.env)"
                  : "Live energymap.in Feed Active"}
              </p>
            </div>
          </div>
        )}

        {/* 24h Dual-Axis SVG Curve */}
        <div className="rounded-2xl border border-white/[0.06] bg-[#161A20] p-5">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-white">
              24-Hour Grid Carbon Intensity &amp; Price Curve ({region})
            </h2>
            <div className="flex items-center gap-4 text-[11px] text-slate-400">
              <span className="flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-emerald-400" />
                Carbon (gCO₂/kWh)
              </span>
              <span className="flex items-center gap-1.5">
                <span className="h-0.5 w-3 bg-cyan-400" />
                Price ($/MWh)
              </span>
            </div>
          </div>
          {loading || !forecast ? (
            <p className="text-xs text-slate-400">Loading forecast...</p>
          ) : (
            (() => {
              const pts = forecast.hourly;
              const maxPrice = Math.max(1, ...pts.map((p) => p.marginal_price_usd_mwh));
              const w = 720;
              const h = 200;
              const padX = 28;
              const padY = 18;
              const plotW = w - padX * 2;
              const plotH = h - padY * 2;
              const xOf = (idx: number) => padX + (idx / 23) * plotW;
              const yC = (val: number) => padY + plotH - (val / maxVal) * plotH;
              const yP = (val: number) => padY + plotH - (val / maxPrice) * plotH;

              const carbonPath = pts
                .map((p, i) => `${i === 0 ? "M" : "L"}${xOf(i).toFixed(1)},${yC(p.carbon_intensity_g_kwh).toFixed(1)}`)
                .join(" ");
              const areaPath = `${carbonPath} L${xOf(23).toFixed(1)},${(padY + plotH).toFixed(1)} L${xOf(0).toFixed(1)},${(padY + plotH).toFixed(1)} Z`;
              const pricePath = pts
                .map((p, i) => `${i === 0 ? "M" : "L"}${xOf(i).toFixed(1)},${yP(p.marginal_price_usd_mwh).toFixed(1)}`)
                .join(" ");
              const activePt = hoveredHour !== null ? pts[hoveredHour] : null;

              return (
                <div>
                  <svg viewBox={`0 0 ${w} ${h}`} className="h-56 w-full overflow-visible">
                    <defs>
                      <linearGradient id="ciFill" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#10b981" stopOpacity="0.32" />
                        <stop offset="100%" stopColor="#10b981" stopOpacity="0.02" />
                      </linearGradient>
                    </defs>
                    <path d={areaPath} fill="url(#ciFill)" />
                    <path d={carbonPath} fill="none" stroke="#10b981" strokeWidth="2.5" />
                    <path d={pricePath} fill="none" stroke="#22d3ee" strokeWidth="1.8" strokeDasharray="4 4" />
                    {pts.map((p, i) => (
                      <g key={p.hour} onMouseEnter={() => setHoveredHour(i)} onMouseLeave={() => setHoveredHour(null)}>
                        <rect x={xOf(i) - plotW / 48} y={padY} width={plotW / 24} height={plotH} fill="transparent" />
                        <circle
                          cx={xOf(i)}
                          cy={yC(p.carbon_intensity_g_kwh)}
                          r={hoveredHour === i ? 5 : 2.5}
                          fill={hoveredHour === i ? "#34d399" : "#10b981"}
                        />
                      </g>
                    ))}
                    {[0, 6, 12, 18, 23].map((hr) => (
                      <text key={hr} x={xOf(hr)} y={h - 2} textAnchor="middle" fill="#64748b" fontSize="10">
                        {String(hr).padStart(2, "0")}:00
                      </text>
                    ))}
                  </svg>
                  <div className="mt-2 h-5 text-xs text-slate-300">
                    {activePt ? (
                      <span className="font-mono">
                        {String(activePt.hour).padStart(2, "0")}:00 UTC ·{" "}
                        <strong className="text-emerald-300">{activePt.carbon_intensity_g_kwh} gCO₂/kWh</strong> ·{" "}
                        <strong className="text-cyan-300">${activePt.marginal_price_usd_mwh}/MWh</strong> · PUE{" "}
                        {activePt.baseline_pue}
                      </span>
                    ) : (
                      <span className="text-slate-500">Hover over any hour point to inspect carbon intensity, price, and PUE.</span>
                    )}
                  </div>
                </div>
              );
            })()
          )}
        </div>

        {/* Regional Comparison */}
        <div className="rounded-2xl border border-white/[0.06] bg-[#161A20] p-5">
          <h2 className="mb-3 text-sm font-semibold text-white">
            Regional Grid Comparison
          </h2>
          <div className="grid gap-3 md:grid-cols-3">
            {regions.map((r) => (
              <div
                key={r.region}
                className="rounded-xl border border-white/[0.06] bg-[#111317] p-3.5"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-white">{r.name}</span>
                  <span className="font-mono text-[10px] text-emerald-400">
                    {r.data_type}
                  </span>
                </div>
                <p className="mt-1 text-[11px] text-slate-400">{r.provider_hint}</p>
                <p className="mt-2 font-mono text-sm text-slate-200">
                  Avg: {r.avg_intensity_g_kwh} gCO₂/kWh
                </p>
                <p className="text-[11px] text-slate-500">
                  Min {r.min_intensity_g_kwh} / Max {r.max_intensity_g_kwh}
                </p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </AppShell>
  );
}
