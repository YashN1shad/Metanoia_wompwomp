# CarbonShift — API Documentation

Base URL: `http://127.0.0.1:8000` (OpenAPI/Swagger available at `/docs`).

## Legacy Routes (`/api`)
- `GET /api/health` — Service & OR-Tools status.
- `GET /api/racks` — 8 physical rack specifications.
- `GET /api/carbon/scenarios?region=ap-south` — 24h carbon & PUE curves.
- `GET /api/workloads` / `POST /api/workloads/upload` — List & upload workloads.
- `POST /api/simulate` / `POST /api/benchmark` — CP-SAT simulation & 4-algorithm benchmark.

## Versioned Routes (`/api/v1`)
- **Workloads:** `GET/POST /api/v1/workloads`, `GET/PUT/DELETE /api/v1/workloads/{id}`, `POST /api/v1/workloads/bulk`, `POST /api/v1/workloads/validate`, `GET /api/v1/workloads/{id}/history`
- **Carbon Intelligence:** `GET /api/v1/carbon/current`, `/forecast`, `/history`, `/regions`, `/sources`, `/health`
- **Optimizer & Schedules:** `POST /api/v1/optimizer/run`, `/preview`, `/validate`, `/scenarios`, `GET /api/v1/optimizer/results/{id}`, `/explanation`, `/history`, `GET /api/v1/schedules`
- **Digital Twin:** `GET /api/v1/digital-twin/overview`, `/racks`, `/racks/{id}`, `/servers`, `/telemetry`, `/workload-allocation`
- **Document Intelligence:** `POST /api/v1/documents/upload`, `GET/PUT /api/v1/documents/{id}/preview`, `POST /api/v1/documents/{id}/confirm`, `DELETE /api/v1/documents/{id}`
- **AI Command Centre:** `POST /api/v1/ai/chat`, `GET /api/v1/ai/conversations`, `POST /api/v1/ai/actions/preview`, `/confirm`
- **Analytics & Reports:** `GET /api/v1/analytics/overview`, `/emissions`, `/energy`, `/workloads`, `/optimization`, `POST /api/v1/reports/generate`, `GET /api/v1/reports/{id}/download`
- **Help, Notifications & Audit:** `GET /api/v1/help/categories`, `/articles`, `/search`, `GET /api/v1/notifications`, `GET /api/v1/audit-logs`
