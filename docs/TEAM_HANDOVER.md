# CarbonShift — Team Handover

## Running Locally
1. **Backend:** `cd backend; .\.venv\Scripts\uvicorn.exe app.main:app --reload --port 8000`
2. **Frontend:** `npm run dev` (opens `http://localhost:3000`)
3. **Live `energymap.in` Data:** Add `ENERGYMAP_API_KEY=<key>` to `backend/.env` and restart `uvicorn`.

## Notes
- `backend/.env` and `backend/.venv/` are gitignored; use `backend/.env.example` as template.
- All `/api/v1/*` routes and module pages (`/workloads`, `/carbon-intelligence`, `/optimizer`, `/documents`, `/ai`, `/analytics`, `/help`, `/settings`) are implemented and verified.
