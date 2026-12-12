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
- **Last Updated:** 2026-12-12 10:23 UTC
- **Total Commits:** 21
- **Tracked Files:** 85
- **Latest Commit:** 17b5a63 — Merge branch 'main' of https://github.com/YashN1shad/Metanoia_wompwomp (Yash N1shad, 2026-12-12)
- **Top File Types:** `.py` (20), `.tsx` (18), `.pyc` (17), `.md` (9), `.svg` (5)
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
│   │   ├── ai/
│   │   ├── analytics/
│   │   ├── carbon-intelligence/
│   │   ├── documents/
│   │   ├── help/
│   │   ├── optimizer/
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
│   │   ├── RightInspectorColumn.tsx
│   │   └── TopNav.tsx
│   └── lib/
│       ├── api.ts
│       └── carbonScheduler.ts
├── .gitignore
├── AGENTS.md
├── eslint.config.mjs
├── next.config.ts
├── package-lock.json
├── package.json
├── README.md
├── sample_workloads_36.csv
└── tsconfig.json
```
<!-- AUTO-TREE:END -->

## Recent Changes

<!-- AUTO-COMMITS:START -->
| Commit | Date | Author | Message |
| --- | --- | --- | --- |
| `17b5a63` | 2026-12-12 | Yash N1shad | Merge branch 'main' of https://github.com/YashN1shad/Metanoia_wompwomp |
| `9d79187` | 2026-12-12 | Yash N1shad | change1met |
| `a2f2362` | 2026-12-12 | github-actions[bot] | docs: auto-update README.md [skip ci] |
| `8b9d013` | 2026-12-12 | Yash N1shad | frontend backend link |
| `ff69507` | 2026-12-12 | github-actions[bot] | docs: auto-update README.md [skip ci] |
| `d66ae81` | 2026-12-12 | Progmetalisking | feat: 8-rack backend, CSV upload to selected rack, and Stage 1 wiring |
| `9a17bac` | 2026-12-12 | github-actions[bot] | docs: auto-update README.md [skip ci] |
| `63b1495` | 2026-12-12 | Progmetalisking | feat: 8-rack backend, live India grid/weather feeds, and Stage 1 wiring |
| `1278dbf` | 2026-12-12 | Progmetalisking | feat: expand Stage 1 to 8 racks and remove mock CSV files |
| `fbbacbc` | 2026-12-12 | github-actions[bot] | docs: auto-update README.md [skip ci] |
<!-- AUTO-COMMITS:END -->
