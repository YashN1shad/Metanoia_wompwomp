"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import AppShell, { showToast } from "@/components/AppShell";
import { api } from "@/lib/api";
import {
  Check,
  CheckCircle2,
  Copy,
  FileUp,
  History,
  Play,
  Plus,
  RefreshCw,
  Sparkles,
  Trash2,
} from "lucide-react";

interface StagedItem {
  id: string;
  name: string;
  target_server_id: number | null;
  arrival_hour: number;
  duration_hours: number | null;
  deadline_hour: number | null;
  power_kw: number | null;
  cpu_cores: number;
  gpu_count: number;
  memory_gb: number;
  priority: "urgent" | "flexible";
  preemptible: boolean;
  include: boolean;
  is_duplicate: boolean;
  confidence: number;
  status: string;
  source_location?: string;
  source_excerpt?: string;
  warnings?: string[];
}

interface DocHistoryItem {
  id: string;
  filename: string;
  file_type: string;
  status: string;
  extracted_count: number;
  imported_count: number;
  created_at: string;
}

const STEPS = [
  "1. Upload Document",
  "2. Generate AI Prompt",
  "3. External AI",
  "4. Paste JSON",
  "5. Validate & Review",
  "6. Confirm Import",
  "7. Optimize",
];

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export default function DocumentsPage() {
  const [docId, setDocId] = useState<string | null>(null);
  const [fileMeta, setFileMeta] = useState<{
    filename: string;
    fileType: string;
    sizeBytes: number;
    status: string;
  } | null>(null);
  const [activeStep, setActiveStep] = useState<number>(1);
  const [dragOver, setDragOver] = useState(false);
  const [uploading, setUploading] = useState(false);

  const [pastedText, setPastedText] = useState("");
  const [generatedPrompt, setGeneratedPrompt] = useState("");
  const [copied, setCopied] = useState(false);
  const [externalJson, setExternalJson] = useState("");

  const [items, setItems] = useState<StagedItem[]>([]);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [importResult, setImportResult] = useState<{
    imported_count: number;
    skipped_duplicates: number;
    rejected_count: number;
  } | null>(null);
  const [optSummary, setOptSummary] = useState<{
    baseline_co2_kg: number;
    total_co2_kg: number;
    co2_saved_kg: number;
    co2_saved_percent: number;
  } | null>(null);
  const [history, setHistory] = useState<DocHistoryItem[]>([]);
  const [error, setError] = useState<string | null>(null);

  const refreshHistory = () => {
    api
      .get<DocHistoryItem[]>("/api/v1/documents/history")
      .then(setHistory)
      .catch(() => {});
  };

  useEffect(() => {
    let active = true;
    api
      .get<DocHistoryItem[]>("/api/v1/documents/history")
      .then((rows) => {
        if (active) setHistory(rows);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const handleFileUpload = async (file: File) => {
    setError(null);
    setImportResult(null);
    setOptSummary(null);
    setUploading(true);
    try {
      const res = await api.upload<{
        id: string;
        filename: string;
        file_type: string;
        file_size_bytes: number;
        raw_text_excerpt?: string;
      }>("/api/v1/documents/upload", file);
      setDocId(res.id);
      setFileMeta({
        filename: res.filename,
        fileType: res.file_type.toUpperCase(),
        sizeBytes: res.file_size_bytes ?? file.size,
        status: "Uploaded & Ready",
      });
      setPastedText(res.raw_text_excerpt ?? "");
      setActiveStep(2);
      refreshHistory();
      showToast(`Uploaded ${res.filename}`, "success");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Upload failed");
    } finally {
      setUploading(false);
    }
  };

  const handleGeneratePrompt = async () => {
    setError(null);
    try {
      const targetId = docId ?? "paste";
      const res = await api.post<{ prompt: string }>(
        `/api/v1/documents/${targetId}/generate-external-prompt`,
        { pasted_text: pastedText }
      );
      setGeneratedPrompt(res.prompt);
      setActiveStep(3);
      showToast("Generated schema-aware AI conversion prompt", "success");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to generate prompt");
    }
  };

  const handleCopyPrompt = async () => {
    if (!generatedPrompt) return;
    await navigator.clipboard.writeText(generatedPrompt);
    setCopied(true);
    setActiveStep((s) => Math.max(s, 4));
    showToast("Prompt copied to clipboard", "success");
    setTimeout(() => setCopied(false), 2000);
  };

  const handleValidateJson = async () => {
    if (!externalJson.trim()) {
      setError("Paste external AI JSON output first.");
      return;
    }
    setError(null);
    setImportResult(null);
    setOptSummary(null);
    try {
      const targetId = docId ?? "paste";
      const res = await api.post<{
        id: string;
        filename: string;
        warnings: string[];
        items: StagedItem[];
      }>(`/api/v1/documents/${targetId}/import-json`, { raw_json: externalJson });
      setDocId(res.id);
      if (!fileMeta) {
        setFileMeta({
          filename: res.filename,
          fileType: "JSON",
          sizeBytes: externalJson.length,
          status: "Validated",
        });
      }
      setWarnings(res.warnings);
      setItems(res.items);
      setActiveStep(5);
      refreshHistory();
      showToast(`Validated ${res.items.length} workloads`, "success");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Invalid JSON format");
    }
  };

  const handleUploadJsonFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f) return;
    const text = await f.text();
    setExternalJson(text);
    setActiveStep(4);
  };

  const handleConfirmImport = async () => {
    if (!docId) return;
    setError(null);
    try {
      await api.put(`/api/v1/documents/${docId}/preview`, items);
      const res = await api.post<{
        imported_count: number;
        skipped_duplicates: number;
        rejected_count: number;
      }>(`/api/v1/documents/${docId}/confirm`);
      setImportResult(res);
      setActiveStep(6);
      refreshHistory();
      showToast(`Imported ${res.imported_count} workloads into CarbonShift`, "success");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Confirm import failed");
    }
  };

  const handleOptimizeImported = async () => {
    if (!docId) return;
    setError(null);
    try {
      const res = await api.post<{
        summary: {
          baseline_co2_kg: number;
          total_co2_kg: number;
          co2_saved_kg: number;
          co2_saved_percent: number;
        };
      }>(`/api/v1/documents/${docId}/optimize?region=ap-south`);
      setOptSummary(res.summary);
      setActiveStep(7);
      showToast(
        `Optimized! Saved ${res.summary.co2_saved_kg.toFixed(1)} kg CO2e`,
        "success"
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Optimization failed");
    }
  };

  const handleReopenDoc = async (id: string) => {
    try {
      const res = await api.get<{
        id: string;
        filename: string;
        file_type: string;
        raw_text_excerpt?: string;
        warnings: string[];
        items: StagedItem[];
      }>(`/api/v1/documents/${id}/preview`);
      setDocId(res.id);
      setFileMeta({
        filename: res.filename,
        fileType: res.file_type.toUpperCase(),
        sizeBytes: (res.raw_text_excerpt ?? "").length,
        status: "Reopened",
      });
      setPastedText(res.raw_text_excerpt ?? "");
      setWarnings(res.warnings);
      setItems(res.items);
      setActiveStep(res.items.length > 0 ? 5 : 2);
      setImportResult(null);
      setOptSummary(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not reopen document");
    }
  };

  const handleDeleteDoc = async (id: string) => {
    await api.del(`/api/v1/documents/${id}`).catch(() => {});
    if (docId === id) {
      setDocId(null);
      setFileMeta(null);
      setItems([]);
      setGeneratedPrompt("");
      setActiveStep(1);
    }
    refreshHistory();
  };

  const updateItemField = <K extends keyof StagedItem>(
    idx: number,
    key: K,
    value: StagedItem[K]
  ) => {
    setItems((prev) => prev.map((row, i) => (i === idx ? { ...row, [key]: value } : row)));
  };

  const addManualRow = () => {
    setItems((prev) => [
      ...prev,
      {
        id: `man-${Date.now().toString().slice(-4)}`,
        name: "Manual Compute Job",
        target_server_id: 1,
        arrival_hour: 9,
        duration_hours: 2,
        deadline_hour: 16,
        power_kw: 15,
        cpu_cores: 8,
        gpu_count: 1,
        memory_gb: 32,
        priority: "flexible",
        preemptible: true,
        include: true,
        is_duplicate: false,
        confidence: 1.0,
        status: "valid",
        source_location: "Manual entry",
      },
    ]);
  };

  const validCount = items.filter((i) => i.status === "valid").length;
  const reviewCount = items.filter((i) => i.status !== "valid" && i.include).length;
  const excludedCount = items.filter((i) => !i.include).length;
  const dupCount = items.filter((i) => i.is_duplicate).length;

  return (
    <AppShell
      title="Doc Intelligence — External AI Prompt Generator"
      subtitle="Upload Document → Generate AI Prompt → Convert via External AI → Paste JSON → Review → Confirm Import → Optimize"
    >
      <div className="mx-auto max-w-6xl space-y-5 animate-fade-slide">
        {/* 7-Step Progress Bar */}
        <div className="flex flex-wrap items-center gap-1.5 rounded-2xl border border-white/[0.06] bg-[#161A20] p-3 text-[11px]">
          {STEPS.map((label, idx) => {
            const stepNum = idx + 1;
            const current = activeStep === stepNum;
            const done = activeStep > stepNum;
            return (
              <span
                key={label}
                className={`rounded-full px-2.5 py-1 font-medium transition ${
                  current
                    ? "border border-emerald-400/40 bg-emerald-500/20 text-emerald-300"
                    : done
                    ? "bg-emerald-500/10 text-emerald-400/80"
                    : "text-slate-500"
                }`}
              >
                {label}
              </span>
            );
          })}
        </div>

        {error && (
          <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-300">
            {error}
          </div>
        )}

        {/* STEP 1 — UPLOAD DOCUMENT */}
        <section className="rounded-2xl border border-white/[0.06] bg-[#161A20] p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-white">
              Step 1 — Upload Workload Document
            </h2>
            {fileMeta && (
              <button
                type="button"
                onClick={() => {
                  setDocId(null);
                  setFileMeta(null);
                  setPastedText("");
                  setGeneratedPrompt("");
                  setActiveStep(1);
                }}
                className="text-xs text-slate-400 hover:text-rose-300"
              >
                Remove File
              </button>
            )}
          </div>

          <label
            onDragOver={(e) => {
              e.preventDefault();
              setDragOver(true);
            }}
            onDragLeave={() => setDragOver(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragOver(false);
              const f = e.dataTransfer.files?.[0];
              if (f) handleFileUpload(f);
            }}
            className={`flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed p-6 text-center transition ${
              dragOver
                ? "border-emerald-400 bg-emerald-500/10"
                : "border-emerald-400/30 bg-[#111317] hover:border-emerald-400/60"
            }`}
          >
            <FileUp className="mb-2 h-7 w-7 text-emerald-400" />
            <span className="text-xs font-semibold text-white">
              {uploading ? "Uploading & extracting text..." : "Drag & drop document or click to browse"}
            </span>
            <span className="mt-1 text-[11px] text-slate-400">
              Supports PDF, DOCX, XLSX, CSV, PPTX, TXT, JSON, XML, Markdown (max 10 MB)
            </span>
            <input
              type="file"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) handleFileUpload(f);
              }}
            />
          </label>

          {fileMeta && (
            <div className="flex flex-wrap items-center gap-4 rounded-xl border border-emerald-400/20 bg-emerald-500/5 px-4 py-2 text-xs">
              <span className="font-semibold text-white">{fileMeta.filename}</span>
              <span className="font-mono text-slate-400">Type: {fileMeta.fileType}</span>
              <span className="font-mono text-slate-400">Size: {formatBytes(fileMeta.sizeBytes)}</span>
              <span className="rounded-full bg-emerald-500/20 px-2 py-0.5 text-[10px] font-semibold text-emerald-300">
                {fileMeta.status}
              </span>
            </div>
          )}
        </section>

        {/* STEP 2 & 3 — GENERATE AI PROMPT + EXTERNAL AI INSTRUCTIONS */}
        <section className="grid gap-4 lg:grid-cols-3">
          <div className="lg:col-span-2 space-y-3 rounded-2xl border border-cyan-400/25 bg-[#161A20] p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="flex items-center gap-2 text-sm font-semibold text-white">
                <Sparkles className="h-4 w-4 text-cyan-400" />
                <span>Step 2 — Generate AI Conversion Prompt</span>
              </h2>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={handleGeneratePrompt}
                  className="flex items-center gap-1.5 rounded-xl bg-cyan-500 px-3.5 py-1.5 text-xs font-semibold text-slate-950 hover:bg-cyan-400"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  <span>{generatedPrompt ? "Regenerate Prompt" : "Generate AI Conversion Prompt"}</span>
                </button>
                {generatedPrompt && (
                  <button
                    type="button"
                    onClick={handleCopyPrompt}
                    className="flex items-center gap-1.5 rounded-xl border border-emerald-400/30 bg-emerald-500/15 px-3 py-1.5 text-xs font-semibold text-emerald-300 hover:bg-emerald-500/25"
                  >
                    {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                    <span>{copied ? "Copied!" : "Copy Prompt"}</span>
                  </button>
                )}
              </div>
            </div>

            <textarea
              rows={7}
              value={generatedPrompt}
              onChange={(e) => setGeneratedPrompt(e.target.value)}
              placeholder="Click 'Generate AI Conversion Prompt' above (you can also edit the generated prompt directly before copying)..."
              className="w-full rounded-xl border border-white/10 bg-[#0d1117] p-3 font-mono text-[11px] text-cyan-100"
            />
          </div>

          <div className="rounded-2xl border border-white/[0.06] bg-[#161A20] p-5">
            <h2 className="text-sm font-semibold text-white">
              Step 3 — External AI Instructions
            </h2>
            <ol className="mt-3 space-y-2 text-xs text-slate-300 list-decimal list-inside">
              <li>Click <strong>Generate AI Conversion Prompt</strong> &amp; <strong>Copy Prompt</strong>.</li>
              <li>Open ChatGPT, Gemini, Claude, or your preferred AI chatbot.</li>
              <li>Upload your original document to that chatbot.</li>
              <li>Paste the copied CarbonShift prompt.</li>
              <li>Run the prompt to convert the document.</li>
              <li>Copy the JSON output returned by the AI.</li>
              <li>Return here and paste the JSON in Step 4 below.</li>
            </ol>
          </div>
        </section>

        {/* STEP 4 — IMPORT AI-GENERATED JSON */}
        <section className="rounded-2xl border border-white/[0.06] bg-[#161A20] p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-white">
              Step 4 — Paste or Upload AI-Generated JSON
            </h2>
            <div className="flex flex-wrap gap-2">
              <label className="cursor-pointer rounded-xl border border-white/10 bg-[#111317] px-3 py-1.5 text-xs text-slate-200 hover:bg-white/5">
                Upload JSON File
                <input
                  type="file"
                  accept=".json,.txt"
                  className="hidden"
                  onChange={handleUploadJsonFile}
                />
              </label>
              <button
                type="button"
                onClick={() => setExternalJson("")}
                className="rounded-xl border border-white/10 px-3 py-1.5 text-xs text-slate-300 hover:bg-white/5"
              >
                Clear
              </button>
              <button
                type="button"
                onClick={handleValidateJson}
                className="rounded-xl bg-emerald-500 px-3.5 py-1.5 text-xs font-semibold text-slate-950 hover:bg-emerald-400"
              >
                Validate JSON
              </button>
            </div>
          </div>

          <textarea
            rows={7}
            value={externalJson}
            onChange={(e) => setExternalJson(e.target.value)}
            placeholder='Paste the JSON returned by ChatGPT / Gemini / Claude here (markdown code fences and surrounding notes are handled safely)...'
            className="w-full rounded-xl border border-white/10 bg-[#111317] p-3 font-mono text-[11px] text-slate-200"
          />
        </section>

        {warnings.length > 0 && (
          <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-200">
            <strong>Validation Warnings:</strong> {warnings.join(" · ")}
          </div>
        )}

        {/* STEP 5 & 6 — PREVIEW, EDIT & CONFIRM IMPORT */}
        {items.length > 0 && (
          <section className="rounded-2xl border border-white/[0.06] bg-[#161A20] p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-semibold text-white">
                  Step 5 &amp; 6 — Preview, Edit &amp; Confirm Import
                </h2>
                <p className="text-xs text-slate-400">
                  Total: {items.length} · Valid: {validCount} · Needs Review: {reviewCount} · Excluded: {excludedCount} · Duplicates: {dupCount}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={addManualRow}
                  className="flex items-center gap-1 rounded-xl border border-white/10 px-3 py-1.5 text-xs text-slate-200 hover:bg-white/5"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Add Workload</span>
                </button>
                <button
                  type="button"
                  onClick={handleConfirmImport}
                  className="flex items-center gap-1.5 rounded-xl bg-emerald-500 px-4 py-1.5 text-xs font-semibold text-slate-950 hover:bg-emerald-400"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  <span>Confirm &amp; Import Workloads</span>
                </button>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-white/[0.06] text-[11px] uppercase text-slate-400">
                  <tr>
                    <th className="px-2 py-2">Use</th>
                    <th className="px-2 py-2">Name</th>
                    <th className="px-2 py-2">Arr</th>
                    <th className="px-2 py-2">Dur</th>
                    <th className="px-2 py-2">Due</th>
                    <th className="px-2 py-2">kW</th>
                    <th className="px-2 py-2">CPU</th>
                    <th className="px-2 py-2">GPU</th>
                    <th className="px-2 py-2">Mem</th>
                    <th className="px-2 py-2">Priority</th>
                    <th className="px-2 py-2">Defer</th>
                    <th className="px-2 py-2">Status &amp; Source</th>
                    <th className="px-2 py-2"></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.04]">
                  {items.map((row, idx) => (
                    <tr key={`${row.id}-${idx}`} className="align-top">
                      <td className="px-2 py-2">
                        <input
                          type="checkbox"
                          checked={row.include}
                          onChange={(e) => updateItemField(idx, "include", e.target.checked)}
                        />
                      </td>
                      <td className="px-2 py-2">
                        <input
                          value={row.name}
                          onChange={(e) => updateItemField(idx, "name", e.target.value)}
                          className="w-36 rounded border border-white/10 bg-[#111317] px-2 py-1 text-xs text-white"
                        />
                      </td>
                      <td className="px-2 py-2">
                        <input
                          type="number"
                          min={0}
                          max={23}
                          value={row.arrival_hour}
                          onChange={(e) => updateItemField(idx, "arrival_hour", Number(e.target.value))}
                          className="w-12 rounded border border-white/10 bg-[#111317] px-1.5 py-1 font-mono text-xs text-white"
                        />
                      </td>
                      <td className="px-2 py-2">
                        <input
                          type="number"
                          min={1}
                          max={24}
                          value={row.duration_hours ?? ""}
                          placeholder="null"
                          onChange={(e) =>
                            updateItemField(
                              idx,
                              "duration_hours",
                              e.target.value === "" ? null : Number(e.target.value)
                            )
                          }
                          className={`w-12 rounded border px-1.5 py-1 font-mono text-xs text-white ${
                            row.duration_hours === null
                              ? "border-amber-400/60 bg-amber-500/10"
                              : "border-white/10 bg-[#111317]"
                          }`}
                        />
                      </td>
                      <td className="px-2 py-2">
                        <input
                          type="number"
                          min={1}
                          max={24}
                          value={row.deadline_hour ?? ""}
                          placeholder="null"
                          onChange={(e) =>
                            updateItemField(
                              idx,
                              "deadline_hour",
                              e.target.value === "" ? null : Number(e.target.value)
                            )
                          }
                          className={`w-12 rounded border px-1.5 py-1 font-mono text-xs text-white ${
                            row.deadline_hour === null
                              ? "border-amber-400/60 bg-amber-500/10"
                              : "border-white/10 bg-[#111317]"
                          }`}
                        />
                      </td>
                      <td className="px-2 py-2">
                        <input
                          type="number"
                          step="0.5"
                          min={0.5}
                          value={row.power_kw ?? ""}
                          placeholder="null"
                          onChange={(e) =>
                            updateItemField(
                              idx,
                              "power_kw",
                              e.target.value === "" ? null : Number(e.target.value)
                            )
                          }
                          className={`w-14 rounded border px-1.5 py-1 font-mono text-xs text-emerald-300 ${
                            row.power_kw === null
                              ? "border-amber-400/60 bg-amber-500/10"
                              : "border-white/10 bg-[#111317]"
                          }`}
                        />
                      </td>
                      <td className="px-2 py-2">
                        <input
                          type="number"
                          min={1}
                          value={row.cpu_cores}
                          onChange={(e) => updateItemField(idx, "cpu_cores", Number(e.target.value))}
                          className="w-12 rounded border border-white/10 bg-[#111317] px-1.5 py-1 font-mono text-xs text-white"
                        />
                      </td>
                      <td className="px-2 py-2">
                        <input
                          type="number"
                          min={0}
                          value={row.gpu_count}
                          onChange={(e) => updateItemField(idx, "gpu_count", Number(e.target.value))}
                          className="w-11 rounded border border-white/10 bg-[#111317] px-1.5 py-1 font-mono text-xs text-white"
                        />
                      </td>
                      <td className="px-2 py-2">
                        <input
                          type="number"
                          min={1}
                          value={row.memory_gb}
                          onChange={(e) => updateItemField(idx, "memory_gb", Number(e.target.value))}
                          className="w-14 rounded border border-white/10 bg-[#111317] px-1.5 py-1 font-mono text-xs text-white"
                        />
                      </td>
                      <td className="px-2 py-2">
                        <select
                          value={row.priority}
                          onChange={(e) =>
                            updateItemField(idx, "priority", e.target.value as "urgent" | "flexible")
                          }
                          className="rounded border border-white/10 bg-[#111317] px-1.5 py-1 text-xs text-white"
                        >
                          <option value="flexible">flexible</option>
                          <option value="urgent">urgent</option>
                        </select>
                      </td>
                      <td className="px-2 py-2">
                        <input
                          type="checkbox"
                          checked={row.preemptible}
                          onChange={(e) => updateItemField(idx, "preemptible", e.target.checked)}
                        />
                      </td>
                      <td className="px-2 py-2">
                        <span
                          className={`inline-block rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase ${
                            row.status === "valid"
                              ? "bg-emerald-500/20 text-emerald-300"
                              : row.status === "invalid" || row.status === "conflict"
                              ? "bg-rose-500/20 text-rose-300"
                              : "bg-amber-500/20 text-amber-300"
                          }`}
                        >
                          {row.status}
                        </span>
                        {row.source_location && (
                          <div className="mt-0.5 text-[10px] text-slate-400">
                            {row.source_location}
                          </div>
                        )}
                        {row.warnings && row.warnings.length > 0 && (
                          <div className="mt-0.5 text-[10px] text-amber-300">
                            {row.warnings.join("; ")}
                          </div>
                        )}
                      </td>
                      <td className="px-2 py-2">
                        <button
                          type="button"
                          onClick={() => setItems((prev) => prev.filter((_, i) => i !== idx))}
                          className="rounded p-1 text-slate-400 hover:bg-rose-500/20 hover:text-rose-300"
                          aria-label={`Remove ${row.name}`}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {/* STEP 7 — OPTIMIZE */}
        {importResult && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-400/30 bg-emerald-500/10 p-4">
            <div className="text-xs text-emerald-100">
              <strong>Imported:</strong> {importResult.imported_count} workloads saved ·{" "}
              {importResult.skipped_duplicates} duplicates skipped · {importResult.rejected_count} rejected.
            </div>
            <button
              type="button"
              onClick={handleOptimizeImported}
              className="flex items-center gap-1.5 rounded-xl bg-emerald-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-emerald-400"
            >
              <Play className="h-3.5 w-3.5" />
              <span>Optimize Imported Workloads</span>
            </button>
          </div>
        )}

        {optSummary && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-cyan-400/30 bg-[#161A20] p-4 text-xs">
            <div>
              <span className="font-semibold text-white">CP-SAT Result:</span>{" "}
              Baseline {optSummary.baseline_co2_kg.toFixed(1)} kg → Optimized{" "}
              {optSummary.total_co2_kg.toFixed(1)} kg CO₂e (
              <strong className="text-emerald-300">
                saved {optSummary.co2_saved_kg.toFixed(1)} kg / {optSummary.co2_saved_percent.toFixed(1)}%
              </strong>
              )
            </div>
            <Link
              href="/optimizer"
              className="rounded-xl border border-cyan-400/30 bg-cyan-500/10 px-3 py-1.5 font-semibold text-cyan-300"
            >
              View Schedule Timeline →
            </Link>
          </div>
        )}

        {/* DOCUMENT HISTORY */}
        <section className="rounded-2xl border border-white/[0.06] bg-[#161A20] p-5">
          <div className="mb-3 flex items-center gap-2">
            <History className="h-4 w-4 text-slate-400" />
            <h2 className="text-sm font-semibold text-white">Document History</h2>
          </div>
          {history.length === 0 ? (
            <p className="text-xs text-slate-400">No documents uploaded yet.</p>
          ) : (
            <div className="space-y-2 text-xs">
              {history.map((h) => (
                <div
                  key={h.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/[0.05] bg-[#111317] px-3.5 py-2.5"
                >
                  <div>
                    <span className="font-semibold text-white">{h.filename}</span>{" "}
                    <span className="font-mono text-[10px] text-slate-400">
                      ({h.file_type} · {h.status} · extracted {h.extracted_count} · imported {h.imported_count})
                    </span>
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => handleReopenDoc(h.id)}
                      className="rounded-lg border border-white/10 px-2.5 py-1 text-[11px] text-slate-200 hover:bg-white/5"
                    >
                      Reopen
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteDoc(h.id)}
                      className="rounded-lg p-1 text-slate-400 hover:bg-rose-500/20 hover:text-rose-300"
                      aria-label={`Delete ${h.filename}`}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </AppShell>
  );
}
