"use client";

import React, { useState } from "react";
import AppShell from "@/components/AppShell";
import { api } from "@/lib/api";
import { CheckCircle2, FileUp, Trash2 } from "lucide-react";

interface StagedItem {
  id: string;
  name: string;
  arrival_hour: number;
  duration_hours: number;
  deadline_hour: number;
  power_kw: number;
  priority: string;
  include: boolean;
  is_duplicate: boolean;
  confidence: number;
}

export default function DocumentsPage() {
  const [docId, setDocId] = useState<string | null>(null);
  const [filename, setFilename] = useState<string>("");
  const [items, setItems] = useState<StagedItem[]>([]);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    setStatusMsg(null);
    try {
      const res = await api.upload<{
        id: string;
        filename: string;
        warnings: string[];
        items: StagedItem[];
      }>("/api/v1/documents/upload", file);
      setDocId(res.id);
      setFilename(res.filename);
      setWarnings(res.warnings);
      setItems(res.items);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Upload failed");
    }
  };

  const handleConfirm = async () => {
    if (!docId) return;
    try {
      await api.put(`/api/v1/documents/${docId}/preview`, items);
      const res = await api.post<{ imported_count: number; skipped_duplicates: number }>(
        `/api/v1/documents/${docId}/confirm`
      );
      setStatusMsg(
        `Imported ${res.imported_count} workloads (${res.skipped_duplicates} duplicates skipped).`
      );
      setDocId(null);
      setItems([]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Confirm failed");
    }
  };

  const handleDiscard = async () => {
    if (!docId) return;
    await api.del(`/api/v1/documents/${docId}`).catch(() => {});
    setDocId(null);
    setItems([]);
    setWarnings([]);
  };

  return (
    <AppShell
      title="Document Intelligence"
      subtitle="Upload CSV, JSON, XLSX, DOCX, PDF, or Markdown — review, edit, and confirm before import"
    >
      <div className="mx-auto max-w-5xl space-y-5">
        <label className="flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed border-emerald-400/30 bg-[#161A20] p-8 text-center hover:border-emerald-400/60">
          <FileUp className="mb-2 h-8 w-8 text-emerald-400" />
          <span className="text-sm font-semibold text-white">
            Click to upload workload document
          </span>
          <span className="mt-1 text-xs text-slate-400">
            Supports CSV, JSON, XLSX, DOCX, PDF, TXT, Markdown
          </span>
          <input type="file" className="hidden" onChange={handleUpload} />
        </label>

        {error && (
          <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-300">
            {error}
          </div>
        )}
        {statusMsg && (
          <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs text-emerald-300">
            {statusMsg}
          </div>
        )}

        {warnings.length > 0 && (
          <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-200">
            <strong>Warnings:</strong> {warnings.join(" · ")}
          </div>
        )}

        {items.length > 0 && (
          <div className="rounded-2xl border border-white/[0.06] bg-[#161A20] p-4 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-white">
                Preview: {filename} ({items.length} extracted rows)
              </h2>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={handleDiscard}
                  className="flex items-center gap-1 rounded-xl border border-white/10 px-3 py-1.5 text-xs text-slate-300"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>Discard</span>
                </button>
                <button
                  type="button"
                  onClick={handleConfirm}
                  className="flex items-center gap-1 rounded-xl bg-emerald-500 px-3.5 py-1.5 text-xs font-semibold text-slate-950"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  <span>Confirm &amp; Import</span>
                </button>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-white/[0.06] text-slate-400">
                  <tr>
                    <th className="px-3 py-2">Include</th>
                    <th className="px-3 py-2">Name</th>
                    <th className="px-3 py-2">Window</th>
                    <th className="px-3 py-2">Power</th>
                    <th className="px-3 py-2">Confidence</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.04]">
                  {items.map((row, idx) => (
                    <tr key={`${row.id}-${idx}`}>
                      <td className="px-3 py-2">
                        <input
                          type="checkbox"
                          checked={row.include}
                          onChange={(e) => {
                            const checked = e.target.checked;
                            setItems((prev) =>
                              prev.map((it, i) =>
                                i === idx ? { ...it, include: checked } : it
                              )
                            );
                          }}
                        />
                      </td>
                      <td className="px-3 py-2 text-white">{row.name}</td>
                      <td className="px-3 py-2 font-mono text-slate-300">
                        {row.arrival_hour}:00–{row.deadline_hour}:00 ({row.duration_hours}h)
                      </td>
                      <td className="px-3 py-2 font-mono text-emerald-300">
                        {row.power_kw} kW
                      </td>
                      <td className="px-3 py-2 font-mono text-slate-400">
                        {Math.round(row.confidence * 100)}%
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </AppShell>
  );
}
