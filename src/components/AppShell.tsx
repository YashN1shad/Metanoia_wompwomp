"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Activity,
  BarChart3,
  Bot,
  Cpu,
  FileText,
  HelpCircle,
  Layers,
  LayoutDashboard,
  Menu,
  Moon,
  PlayCircle,
  Settings,
  Sun,
  X,
} from "lucide-react";

const NAV_ITEMS = [
  { href: "/", label: "Overview & Twin", icon: LayoutDashboard },
  { href: "/workloads", label: "Workloads", icon: Layers },
  { href: "/carbon-intelligence", label: "Carbon Intelligence", icon: Activity },
  { href: "/optimizer", label: "Optimizer & Timeline", icon: Cpu },
  { href: "/documents", label: "Document Intelligence", icon: FileText },
  { href: "/ai", label: "AI Command Centre", icon: Bot },
  { href: "/analytics", label: "Analytics & Reports", icon: BarChart3 },
  { href: "/help", label: "Help Centre", icon: HelpCircle },
  { href: "/settings", label: "Settings & Audit", icon: Settings },
];

const DEMO_STEPS = [
  {
    title: "1. Problem: Peak Grid Emissions",
    body: "Data centers normally run batch and AI workloads immediately at arrival, often hitting high-carbon fossil peaks.",
  },
  {
    title: "2. Live Carbon Intelligence (energymap.in)",
    body: "CarbonShift ingests hourly grid carbon intensity (gCO2/kWh) from India Energy Atlas (energymap.in) or regional profiles with explicit provenance.",
  },
  {
    title: "3. OR-Tools CP-SAT Optimization",
    body: "Urgent jobs run immediately, while flexible jobs shift into the cleanest contiguous window before their deadline without exceeding rack thermal/power caps.",
  },
  {
    title: "4. 3D Digital Twin & Document Pipeline",
    body: "Inspect rack telemetry in the 3D twin, import workloads from CSV/XLSX/DOCX/PDF with confirmation, and audit every run in Analytics.",
  },
];

export default function AppShell({
  children,
  title,
  subtitle,
}: {
  children: React.ReactNode;
  title?: string;
  subtitle?: string;
}) {
  const pathname = usePathname();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [theme, setTheme] = useState<"dark" | "light">("dark");
  const [demoStep, setDemoStep] = useState<number | null>(null);

  const toggleTheme = () => {
    const next = theme === "dark" ? "light" : "dark";
    setTheme(next);
    document.documentElement.setAttribute("data-theme", next);
  };

  return (
    <div className="flex min-h-screen bg-[#111317] text-slate-100">
      {/* Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 flex w-60 flex-col border-r border-white/[0.06] bg-[#13161B] transition-transform lg:static lg:translate-x-0 ${
          sidebarOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="flex items-center justify-between border-b border-white/[0.06] px-4 py-3.5">
          <Link href="/" className="flex items-center gap-2.5">
            <span className="h-3 w-3 rounded-full bg-emerald-400 shadow-[0_0_12px_#10b981]" />
            <div>
              <span className="block text-sm font-semibold tracking-tight text-white">
                CarbonShift
              </span>
              <span className="block text-[10px] uppercase tracking-wider text-emerald-400">
                PS14 • Twin OS
              </span>
            </div>
          </Link>
          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            className="rounded-lg p-1 text-slate-400 hover:text-white lg:hidden"
            aria-label="Close sidebar"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <nav className="flex-1 space-y-1 overflow-y-auto p-3">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setSidebarOpen(false)}
                className={`flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium transition ${
                  active
                    ? "border border-emerald-400/30 bg-emerald-500/15 text-emerald-300 shadow-[0_0_14px_rgba(16,185,129,0.12)]"
                    : "text-slate-400 hover:bg-white/[0.04] hover:text-slate-100"
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="space-y-2 border-t border-white/[0.06] p-3">
          <button
            type="button"
            onClick={() => setDemoStep(0)}
            className="flex w-full items-center justify-center gap-2 rounded-xl border border-cyan-400/30 bg-cyan-500/10 px-3 py-2 text-xs font-semibold text-cyan-300 hover:bg-cyan-500/20"
          >
            <PlayCircle className="h-3.5 w-3.5" />
            <span>Guided Demo</span>
          </button>
          <button
            type="button"
            onClick={toggleTheme}
            className="flex w-full items-center justify-center gap-2 rounded-xl border border-white/[0.08] bg-white/[0.03] px-3 py-2 text-xs font-medium text-slate-300 hover:bg-white/[0.08]"
          >
            {theme === "dark" ? (
              <>
                <Sun className="h-3.5 w-3.5 text-amber-300" />
                <span>Light Mode</span>
              </>
            ) : (
              <>
                <Moon className="h-3.5 w-3.5 text-sky-400" />
                <span>Dark Mode</span>
              </>
            )}
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col">
        {title && (
          <header className="flex items-center justify-between border-b border-white/[0.06] bg-[#13161B]/80 px-5 py-3.5 backdrop-blur">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setSidebarOpen(true)}
                className="rounded-lg border border-white/[0.08] p-1.5 text-slate-300 lg:hidden"
                aria-label="Open menu"
              >
                <Menu className="h-4 w-4" />
              </button>
              <div>
                <h1 className="text-base font-semibold text-white">{title}</h1>
                {subtitle && (
                  <p className="text-xs text-slate-400">{subtitle}</p>
                )}
              </div>
            </div>
            <Link
              href="/"
              className="rounded-lg border border-emerald-400/30 bg-emerald-500/10 px-3 py-1.5 text-xs font-medium text-emerald-300 hover:bg-emerald-500/20"
            >
              3D Digital Twin →
            </Link>
          </header>
        )}

        <main className="flex-1 p-5">{children}</main>
      </div>

      {/* Guided Demo Overlay */}
      {demoStep !== null && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl border border-emerald-400/30 bg-[#151921] p-6 shadow-2xl">
            <div className="mb-2 flex items-center justify-between">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-emerald-400">
                Guided Demo • Step {demoStep + 1} of {DEMO_STEPS.length}
              </span>
              <button
                type="button"
                onClick={() => setDemoStep(null)}
                className="text-slate-400 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <h2 className="text-base font-semibold text-white">
              {DEMO_STEPS[demoStep].title}
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-slate-300">
              {DEMO_STEPS[demoStep].body}
            </p>
            <div className="mt-5 flex items-center justify-between">
              <button
                type="button"
                disabled={demoStep === 0}
                onClick={() => setDemoStep((s) => (s ? s - 1 : 0))}
                className="rounded-lg border border-white/10 px-3 py-1.5 text-xs text-slate-300 disabled:opacity-40"
              >
                Previous
              </button>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setDemoStep(null)}
                  className="rounded-lg px-3 py-1.5 text-xs text-slate-400 hover:text-white"
                >
                  Skip
                </button>
                {demoStep < DEMO_STEPS.length - 1 ? (
                  <button
                    type="button"
                    onClick={() => setDemoStep((s) => (s ?? 0) + 1)}
                    className="rounded-lg bg-emerald-500 px-3.5 py-1.5 text-xs font-semibold text-slate-950"
                  >
                    Next
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setDemoStep(null)}
                    className="rounded-lg bg-emerald-500 px-3.5 py-1.5 text-xs font-semibold text-slate-950"
                  >
                    Finish
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
