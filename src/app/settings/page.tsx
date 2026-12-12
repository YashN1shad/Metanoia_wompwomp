"use client";

import React, { useEffect, useState } from "react";
import AppShell from "@/components/AppShell";
import { api } from "@/lib/api";

export default function SettingsPage() {
  const [health, setHealth] = useState<{
    energymap_configured: boolean;
    active_source_ap_south: string;
    data_type: string;
  } | null>(null);
  const [logs, setLogs] = useState<
    Array<{ id: number; action: string; entity_type: string; details: string; created_at: string }>
  >([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([
      api.get<NonNullable<typeof health>>("/api/v1/carbon/health"),
      api.get<typeof logs>("/api/v1/audit-logs"),
    ])
      .then(([h, l]) => {
        setHealth(h);
        setLogs(l);
      })
      .catch((e) => setError(e instanceof Error ? e.message : "Backend unreachable"));
  }, []);

  return (
    <AppShell
      title="Settings, System Status & Audit Logs"
      subtitle="Data-provider configuration status and persisted audit trail"
    >
      <div className="mx-auto max-w-5xl space-y-5">
        {error && (
          <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-300">
            {error}
          </div>
        )}

        {health && (
          <div className="rounded-2xl border border-white/[0.06] bg-[#161A20] p-5">
            <h2 className="text-sm font-semibold text-white">
              External Provider Status
            </h2>
            <div className="mt-3 grid gap-3 md:grid-cols-3 text-xs">
              <div className="rounded-xl border border-white/[0.05] bg-[#111317] p-3">
                <span className="text-slate-400">energymap.in API Key</span>
                <p className="mt-1 font-semibold text-white">
                  {health.energymap_configured ? "Configured" : "Not Set (backend/.env)"}
                </p>
              </div>
              <div className="rounded-xl border border-white/[0.05] bg-[#111317] p-3">
                <span className="text-slate-400">Active Source (ap-south)</span>
                <p className="mt-1 font-mono text-emerald-300">
                  {health.active_source_ap_south}
                </p>
              </div>
              <div className="rounded-xl border border-white/[0.05] bg-[#111317] p-3">
                <span className="text-slate-400">Data Classification</span>
                <p className="mt-1 font-mono text-white">{health.data_type}</p>
              </div>
            </div>
          </div>
        )}

        <div className="rounded-2xl border border-white/[0.06] bg-[#161A20] p-5">
          <h2 className="mb-3 text-sm font-semibold text-white">Audit Logs</h2>
          <div className="space-y-2 text-xs">
            {logs.length === 0 ? (
              <p className="text-slate-400">No audit events recorded yet.</p>
            ) : (
              logs.map((l) => (
                <div
                  key={l.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/[0.05] bg-[#111317] px-3.5 py-2"
                >
                  <span className="font-mono text-cyan-300">{l.action}</span>
                  <span className="text-slate-300">{l.details}</span>
                  <span className="font-mono text-[10px] text-slate-500">
                    {l.created_at}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </AppShell>
  );
}
