"use client";

import React, { useState } from "react";
import AppShell from "@/components/AppShell";
import { api } from "@/lib/api";
import { Bot, Send, Sparkles } from "lucide-react";

interface ChatMsg {
  role: "user" | "assistant";
  content: string;
}

export default function AICommandCentrePage() {
  const [messages, setMessages] = useState<ChatMsg[]>([
    {
      role: "assistant",
      content:
        "CarbonShift AI Command Centre ready. Ask about grid carbon intensity (energymap.in), flexible workloads, or CP-SAT optimization results.",
    },
  ]);
  const [input, setInput] = useState("");
  const [convId, setConvId] = useState<string | null>(null);
  const [previewMsg, setPreviewMsg] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const sendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!input.trim() || loading) return;
    const text = input.trim();
    setInput("");
    setMessages((prev) => [...prev, { role: "user", content: text }]);
    setLoading(true);
    try {
      const res = await api.post<{
        conversation_id: string;
        reply: string;
        data_provenance: string;
      }>("/api/v1/ai/chat", {
        message: text,
        conversation_id: convId,
        region: "ap-south",
      });
      setConvId(res.conversation_id);
      setMessages((prev) => [
        ...prev,
        { role: "assistant", content: `${res.reply}\n\n[Source: ${res.data_provenance}]` },
      ]);
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          role: "assistant",
          content:
            "Backend unavailable. Start FastAPI on port 8000 for live deterministic workload & carbon analysis.",
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  const previewOptimization = async () => {
    try {
      const res = await api.post<{
        summary: { co2_saved_kg: number; co2_saved_percent: number };
      }>("/api/v1/ai/actions/preview", {
        mode: "carbon_aware",
        scenario: "default",
        region: "ap-south",
        rack_maintenance: {},
      });
      setPreviewMsg(
        `Preview: Carbon-Aware CP-SAT would save ${res.summary.co2_saved_kg.toFixed(
          1
        )} kg CO2e (${res.summary.co2_saved_percent.toFixed(1)}%).`
      );
    } catch {
      setPreviewMsg("Backend unavailable for optimization preview.");
    }
  };

  const confirmOptimization = async () => {
    try {
      const res = await api.post<{ run_id: number; summary: { co2_saved_kg: number } }>(
        "/api/v1/ai/actions/confirm",
        {
          mode: "carbon_aware",
          scenario: "default",
          region: "ap-south",
          rack_maintenance: {},
        }
      );
      setPreviewMsg(
        `Applied optimization run #${res.run_id} (saved ${res.summary.co2_saved_kg.toFixed(1)} kg CO2e).`
      );
    } catch {
      setPreviewMsg("Failed to apply optimization.");
    }
  };

  return (
    <AppShell
      title="AI Command Centre"
      subtitle="Backend-grounded assistant with explicit action preview & confirmation"
    >
      <div className="mx-auto flex max-w-4xl flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-white/[0.06] bg-[#161A20] p-3.5">
          <div className="flex items-center gap-2 text-xs text-slate-300">
            <Bot className="h-4 w-4 text-emerald-400" />
            <span>Deterministic backend tools · Zero fabricated metrics</span>
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={previewOptimization}
              className="flex items-center gap-1 rounded-xl border border-cyan-400/30 bg-cyan-500/10 px-3 py-1.5 text-xs font-semibold text-cyan-300"
            >
              <Sparkles className="h-3.5 w-3.5" />
              <span>Preview Optimization</span>
            </button>
            {previewMsg && (
              <button
                type="button"
                onClick={confirmOptimization}
                className="rounded-xl bg-emerald-500 px-3 py-1.5 text-xs font-semibold text-slate-950"
              >
                Confirm &amp; Apply
              </button>
            )}
          </div>
        </div>

        {previewMsg && (
          <div className="rounded-xl border border-emerald-400/30 bg-emerald-500/10 p-3 text-xs text-emerald-200">
            {previewMsg}
          </div>
        )}

        <div className="flex h-[420px] flex-col gap-3 overflow-y-auto rounded-2xl border border-white/[0.06] bg-[#161A20] p-4">
          {messages.map((m, idx) => (
            <div
              key={idx}
              className={`max-w-[82%] whitespace-pre-wrap rounded-2xl px-4 py-2.5 text-xs leading-relaxed ${
                m.role === "user"
                  ? "ml-auto bg-emerald-500/20 text-emerald-100 border border-emerald-400/30"
                  : "bg-[#111317] text-slate-200 border border-white/[0.06]"
              }`}
            >
              {m.content}
            </div>
          ))}
        </div>

        <form onSubmit={sendMessage} className="flex gap-2">
          <input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask about energymap.in carbon intensity, flexible jobs, or CP-SAT savings..."
            className="flex-1 rounded-xl border border-white/10 bg-[#161A20] px-4 py-2.5 text-xs text-white"
          />
          <button
            type="submit"
            disabled={loading}
            className="flex items-center gap-1.5 rounded-xl bg-emerald-500 px-4 py-2.5 text-xs font-semibold text-slate-950 disabled:opacity-50"
          >
            <Send className="h-3.5 w-3.5" />
            <span>Send</span>
          </button>
        </form>
      </div>
    </AppShell>
  );
}
