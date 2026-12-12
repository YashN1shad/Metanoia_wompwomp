"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Activity,
  BarChart3,
  Cpu,
  FileSpreadsheet,
  FileText,
  HelpCircle,
  Layers,
  LayoutDashboard,
  Moon,
  PlayCircle,
  Settings,
  Sun,
  X,
} from "lucide-react";

const NAV_ITEMS = [
  { href: "/", label: "Dashboard & Twin", icon: LayoutDashboard },
  { href: "/workloads", label: "Workloads", icon: Layers },
  { href: "/carbon-intelligence", label: "Carbon Intelligence", icon: Activity },
  { href: "/optimizer", label: "Optimizer & Timeline", icon: Cpu },
  { href: "/documents", label: "Doc Intelligence", icon: FileText },
  { href: "/reports", label: "Report Generator", icon: FileSpreadsheet },
  { href: "/analytics", label: "Analytics", icon: BarChart3 },
  { href: "/help", label: "Help Centre", icon: HelpCircle },
  { href: "/settings", label: "Settings", icon: Settings },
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

export function showToast(message: string, tone: "success" | "info" | "error" = "success") {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent("carbonshift:toast", { detail: { message, tone } }));
  }
}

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
  const [theme, setTheme] = useState<"dark" | "light">(() => {
    if (typeof window === "undefined") return "dark";
    return localStorage.getItem("carbonshift-theme") === "light" ? "light" : "dark";
  });
  const [demoStep, setDemoStep] = useState<number | null>(null);
  const [toast, setToast] = useState<{ message: string; tone: string } | null>(null);
  const navRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
  }, [theme]);

  useEffect(() => {
    const onToast = (e: Event) => {
      const detail = (e as CustomEvent<{ message: string; tone: string }>).detail;
      setToast(detail);
      setTimeout(() => setToast(null), 3200);
    };
    window.addEventListener("carbonshift:toast", onToast);
    return () => window.removeEventListener("carbonshift:toast", onToast);
  }, []);

  useEffect(() => {
    const activeEl = navRef.current?.querySelector<HTMLElement>(
      `[data-active="true"]`
    );
    activeEl?.scrollIntoView({
      behavior: "smooth",
      inline: "center",
      block: "nearest",
    });
  }, [pathname]);

  const toggleTheme = () => {
    const next = theme === "dark" ? "light" : "dark";
    setTheme(next);
    localStorage.setItem("carbonshift-theme", next);
    document.documentElement.setAttribute("data-theme", next);
  };

  return (
    <div className="flex min-h-screen flex-col bg-[#111317] text-slate-100">
      {/* Horizontal Top Navigation */}
      <header className="sticky top-0 z-40 flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.06] bg-[#13161B]/95 px-4 py-2.5 backdrop-blur">
        <Link href="/" className="flex shrink-0 items-center gap-2.5">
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

        <nav
          ref={navRef}
          onWheel={(e) => {
            if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
              e.currentTarget.scrollBy({ left: e.deltaY, behavior: "smooth" });
            }
          }}
          className="no-scrollbar flex flex-1 items-center gap-1 overflow-x-auto scroll-smooth py-0.5"
        >
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                data-active={active ? "true" : "false"}
                className={`flex shrink-0 items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs font-medium whitespace-nowrap transition ${
                  active
                    ? "border border-emerald-400/30 bg-emerald-500/15 text-emerald-300 shadow-[0_0_14px_rgba(16,185,129,0.12)]"
                    : "text-slate-400 hover:bg-white/[0.04] hover:text-slate-100"
                }`}
              >
                <Icon className="h-3.5 w-3.5 shrink-0" />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            onClick={() => setDemoStep(0)}
            className="flex items-center gap-1.5 rounded-xl border border-cyan-400/30 bg-cyan-500/10 px-3 py-1.5 text-xs font-semibold text-cyan-300 hover:bg-cyan-500/20"
          >
            <PlayCircle className="h-3.5 w-3.5" />
            <span>Guided Demo</span>
          </button>
          <button
            type="button"
            onClick={toggleTheme}
            className="flex items-center gap-1.5 rounded-xl border border-white/[0.08] bg-white/[0.03] px-3 py-1.5 text-xs font-medium text-slate-300 hover:bg-white/[0.08]"
            aria-label="Toggle theme"
          >
            {theme === "dark" ? (
              <>
                <Sun className="h-3.5 w-3.5 text-amber-300" />
                <span className="hidden sm:inline">Light</span>
              </>
            ) : (
              <>
                <Moon className="h-3.5 w-3.5 text-sky-400" />
                <span className="hidden sm:inline">Dark</span>
              </>
            )}
          </button>
        </div>
      </header>

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col">
        {title && (
          <div className="flex items-center justify-between border-b border-white/[0.06] bg-[#13161B]/60 px-5 py-3">
            <div>
              <h1 className="text-base font-semibold text-white">{title}</h1>
              {subtitle && (
                <p className="text-xs text-slate-400">{subtitle}</p>
              )}
            </div>
            <Link
              href="/"
              className="rounded-lg border border-emerald-400/30 bg-emerald-500/10 px-3 py-1.5 text-xs font-medium text-emerald-300 hover:bg-emerald-500/20"
            >
              3D Digital Twin →
            </Link>
          </div>
        )}

        <main className="flex-1 p-5">{children}</main>
      </div>

      {/* Toast Notification */}
      {toast && (
        <div
          className={`fixed bottom-5 right-5 z-50 rounded-xl border px-4 py-2.5 text-xs font-medium shadow-xl backdrop-blur-md ${
            toast.tone === "error"
              ? "border-rose-400/40 bg-rose-950/90 text-rose-200"
              : "border-emerald-400/40 bg-[#131A1D]/95 text-emerald-200"
          }`}
        >
          {toast.message}
        </div>
      )}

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
