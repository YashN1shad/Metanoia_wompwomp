# Metanoia_wompwomp

Welcome to **Metanoia_wompwomp**!

> This `README.md` is automatically updated on every push via GitHub Actions. Any content outside the `<!-- AUTO-...:START/END -->` markers is preserved.

## About

### CarbonGrid AI / CarbonShift — Carbon-Aware Data Center Workload Scheduler

An interactive 3D web prototype for carbon-aware data center workload scheduling built with **HTML, CSS, JavaScript (ESM), and Three.js**. It pairs a live 3D data center viewport with a 24-hour grid carbon intensity simulation engine to show how shifting flexible compute jobs into low-carbon renewable windows reduces Scope 2 emissions.

#### Key Features

- **Interactive 3D Data Center Viewport (`js/scene3d.js`):**
  - Loads `./assets/data-center.glb` via `GLTFLoader` with `OrbitControls` and soft studio lighting, and automatically falls back to a procedural low-poly 3D data center when no GLB file is present.
  - Configures 6 clickable server racks (`Server Rack 01`–`Server Rack 06`) synced with a 6-server selector bar.
  - Highlights the selected rack with a **bluish-green (`#00efc8`) aura, wireframe outline, floor ring, and point light**, and updates each rack's emissive status LEDs in real time (**green** when running low-carbon jobs, **amber** when holding queued jobs during high-carbon hours, **dim** when idle).
- **24-Hour Carbon-Aware Scheduling Engine (`js/scheduler.js`, `js/data.js`):**
  - Uses the `IN-SO` 24-hour grid carbon intensity curve (`data/grid_carbon_intensity.csv`, dipping to `234 gCO₂/kWh` at `11:00 UTC`) and assigns all 40 jobs from `data/simulated_datacenter_workloads-v2.csv` to **Server Rack 01** (leaving `Server Rack 02`–`06` blank).
  - **Baseline Mode:** Executes every job immediately at `arrival_hour` (`1,084.9 kg CO₂e`).
  - **Carbon-Aware Mode:** Runs `urgent` jobs immediately and shifts `flexible` jobs (`high`, `medium`, `low`) to the lowest-carbon contiguous window before `deadline_hour` (`885.3 kg CO₂e`, saving **`199.6 kg` / `18.4%` CO₂e**).
- **Simulation Dashboard & 24h Chart (`index.html`, `js/chart.js`, `js/main.js`):**
  - Mode toggle (`Baseline Mode` vs `Carbon-Aware Mode`), Play/Pause 24-hour simulation, speed selector (`1x`, `2x`, `4x`), and timeline scrubber (`00:00`–`23:00 UTC`).
  - Live KPI cards for **Total CO₂ Saved**, **Active Server Details** (power draw, job counts, per-rack CO₂ saved), and **Current Grid Carbon Intensity** (`gCO₂/kWh`, carbon-free share, electricity price).
  - Interactive HTML5 Canvas chart plotting the 24-hour carbon curve alongside scheduled workload blocks (with dashed baseline ghosts for shifted jobs and hover tooltips) plus a filterable workload queue table.

#### Running Locally

Serve the repository root with any static HTTP server (required for ES modules), for example:

```bash
npx serve .
```

Then open the local URL in your browser. Optionally place a custom model at `./assets/data-center.glb` to replace the procedural 3D racks.

## Repository Status

<!-- AUTO-STATUS:START -->
- **Last Updated:** 2026-12-12 09:28 UTC
- **Total Commits:** 16
- **Tracked Files:** 50
- **Latest Commit:** d66ae81 — feat: 8-rack backend, CSV upload to selected rack, and Stage 1 wiring (Progmetalisking, 2026-12-12)
- **Top File Types:** `.py` (19), `.pyc` (17), `.js` (5), `.yml` (1), `.json` (1)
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
├── js/
│   ├── chart.js
│   ├── data.js
│   ├── main.js
│   ├── scene3d.js
│   └── scheduler.js
├── index.html
├── README.md
├── sample_workloads_36.csv
└── styles.css
```
<!-- AUTO-TREE:END -->

## Recent Changes

<!-- AUTO-COMMITS:START -->
| Commit | Date | Author | Message |
| --- | --- | --- | --- |
| `d66ae81` | 2026-12-12 | Progmetalisking | feat: 8-rack backend, CSV upload to selected rack, and Stage 1 wiring |
| `9a17bac` | 2026-12-12 | github-actions[bot] | docs: auto-update README.md [skip ci] |
| `63b1495` | 2026-12-12 | Progmetalisking | feat: 8-rack backend, live India grid/weather feeds, and Stage 1 wiring |
| `1278dbf` | 2026-12-12 | Progmetalisking | feat: expand Stage 1 to 8 racks and remove mock CSV files |
| `fbbacbc` | 2026-12-12 | github-actions[bot] | docs: auto-update README.md [skip ci] |
| `e00fbd3` | 2026-12-12 | Yash N1shad | Merge branch 'main' of https://github.com/YashN1shad/Metanoia_wompwomp |
| `051ba16` | 2026-12-12 | Yash N1shad | read me update 1y |
| `9d1d2b6` | 2026-12-12 | github-actions[bot] | docs: auto-update README.md [skip ci] |
| `c7f73dd` | 2026-12-12 | Progmetalisking | Merge branch 'main' of https://github.com/YashN1shad/Metanoia_wompwomp |
| `745e831` | 2026-12-12 | Progmetalisking | stage 2 |
<!-- AUTO-COMMITS:END -->
