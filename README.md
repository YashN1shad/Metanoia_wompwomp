# Metanoia_wompwomp

Welcome to **Metanoia_wompwomp**!

> This `README.md` is automatically updated on every push via GitHub Actions. Any content outside the `<!-- AUTO-...:START/END -->` markers is preserved.

## About

### CarbonShift — Carbon-Aware Data Center Workload Scheduler

An interactive 3D web platform for carbon-aware data center workload scheduling built with **Next.js 16, React 19, TypeScript, Tailwind CSS, and React Three Fiber / Three.js**, paired with a **FastAPI** optimization backend (`backend/`).

#### Key Features

- **Interactive 3D Data Center Viewport (`src/components/DataCenterCanvas.tsx`):**
  - Renders a 3D data center with selectable server racks, camera controls, and live workload/carbon status indicators.
- **Carbon-Aware Scheduling & Telemetry (`src/lib/carbonScheduler.ts`, `src/components/CarbonShiftDashboard.tsx`):**
  - Top navigation (`TopNav.tsx`), left telemetry column (`LeftTelemetryColumn.tsx`), right rack inspector (`RightInspectorColumn.tsx`), bottom rack selector strip (`BottomRackStrip.tsx`), and emissions comparison modal (`EmissionsModal.tsx`).
- **FastAPI Optimization Backend (`backend/`):**
  - Python 3.11+ FastAPI service with OR-Tools CP-SAT & heuristic scheduling, grid carbon intelligence, thermal/PUE modeling, and CSV workload ingestion.

#### Running Locally

**Frontend (Next.js at repo root):**

```bash
npm install
npm run dev
```

Open `http://localhost:3000` in your browser. To create a production build, run `npm run build`.

**Backend (FastAPI):**

```bash
cd backend
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```

## Repository Status

<!-- AUTO-STATUS:START -->
- **Last Updated:** 2026-12-12 11:20 UTC
- **Total Commits:** 26
- **Tracked Files:** 93
- **Latest Commit:** e9e9421 — Merge remote-tracking branch 'origin/main' (Yash N1shad, 2026-12-12)
- **Top File Types:** `.py` (20), `.tsx` (19), `.pyc` (17), `.md` (10), `.json` (5)
<!-- AUTO-STATUS:END -->

## Project Structure

<!-- AUTO-TREE:START -->
```text
.
├── .github/
│   ├── scripts/
│   │   └── update_readme.py
│   └── workflows/
│       └── update-readme.yml
├── .vscode/
│   └── settings.json
├── backend/
│   ├── app/
│   │   ├── api/
│   │   ├── data/
│   │   ├── models/
│   │   ├── schemas/
│   │   ├── services/
│   │   ├── __init__.py
│   │   ├── config.py
│   │   └── main.py
│   ├── tests/
│   │   ├── __init__.py
│   │   └── test_scheduler_and_api.py
│   ├── .env.example
│   ├── carbonshift.db
│   └── requirements.txt
├── data/
│   ├── workload_batch_10.csv
│   ├── workload_batch_35.csv
│   ├── workload_manifest.csv
│   └── workload_manifest.md
├── docs/
│   ├── API_DOCUMENTATION.md
│   ├── ARCHITECTURE.md
│   ├── DATA_SOURCES.md
│   ├── DATABASE_SCHEMA.md
│   ├── OPTIMIZATION_ALGORITHM.md
│   ├── TEAM_HANDOVER.md
│   └── TESTING.md
├── public/
│   ├── file.svg
│   ├── globe.svg
│   ├── next.svg
│   ├── vercel.svg
│   └── window.svg
├── src/
│   ├── app/
│   │   ├── analytics/
│   │   ├── carbon-intelligence/
│   │   ├── documents/
│   │   ├── help/
│   │   ├── optimizer/
│   │   ├── reports/
│   │   ├── settings/
│   │   ├── workloads/
│   │   ├── favicon.ico
│   │   ├── globals.css
│   │   ├── layout.tsx
│   │   └── page.tsx
│   ├── components/
│   │   ├── AppShell.tsx
│   │   ├── BottomRackStrip.tsx
│   │   ├── CarbonShiftDashboard.tsx
│   │   ├── DataCenterCanvas.tsx
│   │   ├── EmissionsModal.tsx
│   │   ├── LeftTelemetryColumn.tsx
│   │   ├── MotionPrimitives.tsx
│   │   ├── RightInspectorColumn.tsx
│   │   └── TopNav.tsx
│   └── lib/
│       ├── api.ts
│       └── carbonScheduler.ts
├── .env.example
├── .gitignore
├── .vercelignore
├── AGENTS.md
├── eslint.config.mjs
├── next.config.ts
├── package-lock.json
├── package.json
├── README.md
├── sample_workloads_36.csv
├── tsconfig.json
└── vercel.json
```
<!-- AUTO-TREE:END -->

## Recent Changes

<!-- AUTO-COMMITS:START -->
| Commit | Date | Author | Message |
| --- | --- | --- | --- |
| `e9e9421` | 2026-12-12 | Yash N1shad | Merge remote-tracking branch 'origin/main' |
| `d9eca3c` | 2026-12-12 | Yash N1shad | docs: sync README |
| `448f79f` | 2026-12-12 | Yash N1shad | feat: CarbonShift Vercel-ready Next.js frontend, Report Generator, and Doc Intelligence 2.0 |
| `48196e5` | 2026-12-12 | Yash N1shad | commitnew |
| `389cf35` | 2026-12-12 | github-actions[bot] | docs: auto-update README.md [skip ci] |
| `17b5a63` | 2026-12-12 | Yash N1shad | Merge branch 'main' of https://github.com/YashN1shad/Metanoia_wompwomp |
| `9d79187` | 2026-12-12 | Yash N1shad | change1met |
| `a2f2362` | 2026-12-12 | github-actions[bot] | docs: auto-update README.md [skip ci] |
| `8b9d013` | 2026-12-12 | Yash N1shad | frontend backend link |
| `ff69507` | 2026-12-12 | github-actions[bot] | docs: auto-update README.md [skip ci] |
<!-- AUTO-COMMITS:END -->
