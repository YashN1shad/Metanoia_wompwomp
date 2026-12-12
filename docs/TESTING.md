# CarbonShift — Testing & Verification

## Backend Tests
Run from `backend/`:
```powershell
.\.venv\Scripts\python.exe -m unittest discover -s tests -v
```
Covers CP-SAT constraints, baseline savings, maintenance overrides, 4-algorithm benchmarking, `/api/*` endpoints, and `/api/v1/*` module endpoints.

## Frontend Checks
Run from repo root:
```powershell
npm run lint
npm run build
```
