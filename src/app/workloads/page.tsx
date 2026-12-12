"use client";

import React, { useEffect, useState } from "react";
import AppShell from "@/components/AppShell";
import { api } from "@/lib/api";
import { Plus, Search, Trash2 } from "lucide-react";

interface WorkloadItem {
  id: string;
  name: string;
  target_server_id: number | null;
  arrival_hour: number;
  duration_hours: number;
  deadline_hour: number;
  power_kw: number;
  priority: "urgent" | "flexible";
  preemptible: boolean;
}

export default function WorkloadsPage() {
  const [items, setItems] = useState<WorkloadItem[]>([]);
  const [search, setSearch] = useState("");
  const [priorityFilter, setPriorityFilter] = useState("all");
  const [error, setError] = useState<string | null>(null);

  const [name, setName] = useState("LLM Finetune Job");
  const [powerKw, setPowerKw] = useState(24);
  const [duration, setDuration] = useState(3);
  const [arrival, setArrival] = useState(8);
  const [deadline, setDeadline] = useState(18);
  const [priority, setPriority] = useState<"flexible" | "urgent">("flexible");

  const load = async () => {
    try {
      const data = await api.get<WorkloadItem[]>("/api/v1/workloads");
      setItems(data);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Backend unreachable");
    }
  };

  useEffect(() => {
    let active = true;
    api
      .get<WorkloadItem[]>("/api/v1/workloads")
      .then((data) => {
        if (!active) return;
        setItems(data);
        setError(null);
      })
      .catch((e) => {
        if (active) setError(e instanceof Error ? e.message : "Backend unreachable");
      });
    return () => {
      active = false;
    };
  }, []);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.post("/api/v1/workloads", {
        id: `wl-${Date.now()}`,
        name,
        target_server_id: 1,
        arrival_hour: arrival,
        duration_hours: duration,
        deadline_hour: Math.max(arrival + duration, deadline),
        power_kw: powerKw,
        priority,
        preemptible: priority === "flexible",
      });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Create failed");
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await api.del(`/api/v1/workloads/${id}`);
      setItems((prev) => prev.filter((x) => x.id !== id));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Delete failed");
    }
  };

  const filtered = items.filter((w) => {
    if (priorityFilter !== "all" && w.priority !== priorityFilter) return false;
    if (search && !w.name.toLowerCase().includes(search.toLowerCase()) && !w.id.toLowerCase().includes(search.toLowerCase())) {
      return false;
    }
    return true;
  });

  return (
    <AppShell
      title="Workload Management"
      subtitle="Create, filter, validate, and manage compute workloads in SQLite"
    >
      <div className="mx-auto max-w-6xl space-y-5">
        {error && (
          <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-300">
            {error}
          </div>
        )}

        {/* Create Form */}
        <form
          onSubmit={handleCreate}
          className="grid gap-3 rounded-2xl border border-white/[0.06] bg-[#161A20] p-4 md:grid-cols-7"
        >
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Workload name"
            className="rounded-xl border border-white/10 bg-[#111317] px-3 py-2 text-xs text-white md:col-span-2"
            required
          />
          <input
            type="number"
            step="0.5"
            min="1"
            value={powerKw}
            onChange={(e) => setPowerKw(Number(e.target.value))}
            className="rounded-xl border border-white/10 bg-[#111317] px-3 py-2 text-xs text-white"
            title="Power (kW)"
          />
          <input
            type="number"
            min="1"
            max="12"
            value={duration}
            onChange={(e) => setDuration(Number(e.target.value))}
            className="rounded-xl border border-white/10 bg-[#111317] px-3 py-2 text-xs text-white"
            title="Duration (h)"
          />
          <input
            type="number"
            min="0"
            max="23"
            value={arrival}
            onChange={(e) => setArrival(Number(e.target.value))}
            className="rounded-xl border border-white/10 bg-[#111317] px-3 py-2 text-xs text-white"
            title="Arrival Hour"
          />
          <input
            type="number"
            min="1"
            max="24"
            value={deadline}
            onChange={(e) => setDeadline(Number(e.target.value))}
            className="rounded-xl border border-white/10 bg-[#111317] px-3 py-2 text-xs text-white"
            title="Deadline Hour"
          />
          <div className="flex gap-2">
            <select
              value={priority}
              onChange={(e) => setPriority(e.target.value as "flexible" | "urgent")}
              className="rounded-xl border border-white/10 bg-[#111317] px-2 py-2 text-xs text-white"
            >
              <option value="flexible">flexible</option>
              <option value="urgent">urgent</option>
            </select>
            <button
              type="submit"
              className="flex items-center gap-1 rounded-xl bg-emerald-500 px-3 py-2 text-xs font-semibold text-slate-950 hover:bg-emerald-400"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Add</span>
            </button>
          </div>
        </form>

        {/* Search & Filter */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="relative flex-1 min-w-[220px]">
            <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-500" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by ID or name..."
              className="w-full rounded-xl border border-white/10 bg-[#161A20] py-2 pl-9 pr-3 text-xs text-white"
            />
          </div>
          <div className="flex gap-2">
            {["all", "flexible", "urgent"].map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => setPriorityFilter(p)}
                className={`rounded-xl px-3 py-1.5 text-xs font-medium capitalize ${
                  priorityFilter === p
                    ? "bg-emerald-500/20 text-emerald-300 border border-emerald-400/30"
                    : "bg-[#161A20] text-slate-400 border border-white/[0.06]"
                }`}
              >
                {p}
              </button>
            ))}
          </div>
        </div>

        {/* Table */}
        <div className="overflow-x-auto rounded-2xl border border-white/[0.06] bg-[#161A20]">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-white/[0.06] text-[11px] uppercase text-slate-400">
              <tr>
                <th className="px-4 py-3">ID</th>
                <th className="px-4 py-3">Name</th>
                <th className="px-4 py-3">Rack</th>
                <th className="px-4 py-3">Window</th>
                <th className="px-4 py-3">Power</th>
                <th className="px-4 py-3">Priority</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.04]">
              {filtered.map((w) => (
                <tr key={w.id} className="hover:bg-white/[0.02]">
                  <td className="px-4 py-2.5 font-mono text-slate-400">{w.id}</td>
                  <td className="px-4 py-2.5 font-medium text-white">{w.name}</td>
                  <td className="px-4 py-2.5 font-mono text-slate-300">
                    {w.target_server_id ? `Rack 0${w.target_server_id}` : "Auto"}
                  </td>
                  <td className="px-4 py-2.5 font-mono text-slate-300">
                    {w.arrival_hour}:00 → {w.deadline_hour}:00 ({w.duration_hours}h)
                  </td>
                  <td className="px-4 py-2.5 font-mono text-emerald-300">
                    {w.power_kw} kW
                  </td>
                  <td className="px-4 py-2.5">
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                        w.priority === "urgent"
                          ? "bg-rose-500/20 text-rose-300"
                          : "bg-cyan-500/20 text-cyan-300"
                      }`}
                    >
                      {w.priority}
                    </span>
                  </td>
                  <td className="px-4 py-2.5 text-right">
                    <button
                      type="button"
                      onClick={() => handleDelete(w.id)}
                      className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-500/20 hover:text-rose-300"
                      aria-label={`Delete ${w.name}`}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </AppShell>
  );
}
