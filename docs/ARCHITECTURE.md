# CarbonShift — System Architecture

## Overview
CarbonShift is a modular monolith composed of a **Next.js 16 + React Three Fiber** frontend at the repository root (`src/`) and a **FastAPI + SQLAlchemy + Google OR-Tools** backend (`backend/`).

## Frontend–Backend Relationship
- **Centralized API Client:** `src/lib/api.ts` communicates with FastAPI (`NEXT_PUBLIC_API_URL`, default `http://127.0.0.1:8000`).
- **3D Digital Twin:** `src/components/DataCenterCanvas.tsx` + `CarbonShiftDashboard.tsx` render the interactive 3D facility and fetch live `energymap.in` forecasts for `ap-south` (`dc-blr`).
- **Module Pages (`src/app/`):** `/workloads`, `/carbon-intelligence`, `/optimizer`, `/documents`, `/ai`, `/analytics`, `/help`, `/settings` all share `AppShell.tsx` (sidebar, Light/Dark theme, Guided Demo).

## External Integrations
- **India Energy Atlas (`energymap.in`):** Hourly consumption carbon intensity (`backend/app/services/carbon.py`) with 1-hour in-memory caching.
- **Electricity Maps & Open-Meteo:** Optional live grid zone & Bengaluru ambient weather for hourly PUE modeling (`backend/app/services/thermal.py`).
