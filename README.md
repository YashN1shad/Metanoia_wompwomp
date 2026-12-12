# Metanoia_wompwomp

Welcome to **Metanoia_wompwomp**!

> This `README.md` is automatically updated on every push via GitHub Actions. Any content outside the `<!-- AUTO-...:START/END -->` markers is preserved.

## About

### CarbonShift — Autonomous Carbon-Aware Computing & Workload Optimization Platform

CarbonShift is an AI-assisted, carbon-aware workload scheduling and infrastructure intelligence platform. It connects electricity grid carbon-intensity intelligence, document-based workload ingestion, mathematical optimization (OR-Tools CP-SAT + heuristics), facility thermal/PUE modeling, and a 3D Data Centre Digital Twin to minimize compute emissions while respecting workload deadlines and capacity constraints.

#### Problem Statement

Data centres and compute clusters consume massive amounts of electricity, yet most batch and AI workloads run immediately regardless of grid carbon intensity. Because renewable generation (solar, wind) fluctuates throughout the day and varies across regions, shifting deferrable workloads to low-carbon windows and cleaner regions can significantly cut Scope 2 emissions without sacrificing SLAs.

#### Key Features

- **Autonomous Control Loop:** Continuous monitoring, carbon-aware re-optimization, deadline risk detection, and human-in-the-loop approval controls.
- **Mathematical & Heuristic Optimization:** Exact **OR-Tools CP-SAT** solver alongside Greedy, Earliest-Deadline-First (EDF), and Immediate baselines, plus multi-region joint optimization and discrete-event simulation.
- **Real-World & Scenario Carbon Intelligence:** Supports Electricity Maps, WattTime, and open grid data providers with provenance tracking, alongside deterministic scenarios (`default`, `solar_peak`, `windy_night`, `high_carbon`).
- **Document Intelligence & Workload Ingestion:** Upload CSV, JSON, PDF, DOCX, XLSX, PPTX, XML, Markdown, or image files to automatically parse, classify, deduplicate, validate, and import workloads.
- **Explainable Scheduling & AI Assistant:** Per-job scheduling rationale, immediate-vs-optimized emissions comparison, and an interactive AI Assistant panel.
- **3D Data Centre Digital Twin:** Interactive Three.js 3D visualization of server racks, thermal/PUE dynamics, and real-time workload placement, plus Light/Dark themes.
- **Scenario Lab, Benchmarking & Reporting:** Side-by-side algorithm benchmarking, SCI (Software Carbon Intensity) accounting, and downloadable PDF/JSON reports.

#### Technology Stack

- **Backend:** Python 3.11+, FastAPI, Uvicorn, Pydantic, Google OR-Tools (CP-SAT), scikit-learn, NumPy, SQLAlchemy (SQLite), HTTPX, `python-docx`, `openpyxl`, `python-pptx`, `pypdf`, `Pillow`.
- **Frontend:** React 18, Vite, Tailwind CSS, Three.js, Recharts, Lucide Icons, jsPDF & jsPDF-AutoTable.
- **Containers:** Docker & Docker Compose (`docker-compose.yml`, `backend/Dockerfile`).

#### Installation & Setup

- **Prerequisites:** Python 3.10+ (tested with Python 3.11), Node.js 18+, and `npm`.
- **Environment (Optional):** Copy `.env.example` to `.env` to connect live external grid APIs (falls back to deterministic scenarios when unconfigured).
- **Backend:** `cd backend`, create/activate a `.venv`, `pip install -r requirements.txt`, and run `.\.venv\Scripts\uvicorn app.main:app --reload --port 8000`.
- **Frontend:** `cd frontend`, `npm install`, and run `npm run dev` (serves on `http://127.0.0.1:5173`).
- **Tests:** `cd backend` and run `.\.venv\Scripts\python.exe -m unittest discover -s tests -v`.

#### Limitations & Future Roadmap

- **Limitations:** Live Electricity Maps / WattTime feeds require `.env` credentials (otherwise deterministic profiles are used); image OCR degrades gracefully without native OCR binaries; Kubernetes integration generates job manifests/adapters unless connected to a live cluster.
- **Roadmap:** Live Prometheus/Kubernetes telemetry feedback, expanded regional grid connectors (EIA, ENTSO-E, National Grid ESO), and RBAC with multi-tenant workspaces.

## Repository Status

<!-- AUTO-STATUS:START -->
- **Last Updated:** 2026-12-12 06:40 UTC
- **Total Commits:** 8
- **Tracked Files:** 50
- **Latest Commit:** c7f73dd — Merge branch 'main' of https://github.com/YashN1shad/Metanoia_wompwomp (Progmetalisking, 2026-12-12)
- **Top File Types:** `.py` (19), `.pyc` (17), `.js` (5), `.csv` (2), `.yml` (1)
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
│   ├── grid_carbon_intensity.csv
│   └── simulated_datacenter_workloads-v2.csv
├── js/
│   ├── chart.js
│   ├── data.js
│   ├── main.js
│   ├── scene3d.js
│   └── scheduler.js
├── index.html
├── README.md
└── styles.css
```
<!-- AUTO-TREE:END -->

## Recent Changes

<!-- AUTO-COMMITS:START -->
| Commit | Date | Author | Message |
| --- | --- | --- | --- |
| `c7f73dd` | 2026-12-12 | Progmetalisking | Merge branch 'main' of https://github.com/YashN1shad/Metanoia_wompwomp |
| `745e831` | 2026-12-12 | Progmetalisking | stage 2 |
| `77913e9` | 2026-12-12 | github-actions[bot] | docs: auto-update README.md [skip ci] |
| `467c5b9` | 2026-12-12 | Yash N1shad | feat: add 3D carbon-aware data center workload scheduler prototype |
| `559b057` | 2026-12-12 | github-actions[bot] | docs: auto-update README.md [skip ci] |
| `960ae8c` | 2026-12-12 | Progmetalisking | docs: add CarbonShift context to README |
| `7dc28cc` | 2026-12-12 | github-actions[bot] | docs: auto-update README.md [skip ci] |
| `61ef048` | 2026-12-12 | Yash N1shad | feat: add auto-updating README and GitHub Actions workflow |
<!-- AUTO-COMMITS:END -->
