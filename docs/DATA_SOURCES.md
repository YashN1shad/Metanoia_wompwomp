# CarbonShift — Data Sources & Provenance

- **India Energy Atlas (`https://www.energymap.in/`):** Configured via `ENERGYMAP_API_KEY` (and optional `ENERGYMAP_STATE`) in `backend/.env`. Returns `data_type: "measured"` when live; cached for `3600s`.
- **Electricity Maps (`https://api.electricitymaps.com/`):** Optional via `ELECTRICITY_MAPS_API_KEY` and `ELECTRICITY_MAPS_ZONE=IN-SO`.
- **Open-Meteo (`https://api.open-meteo.com/`):** Free live Bengaluru ambient temperature for hourly PUE calculation (`OPEN_METEO_ENABLED=true`).
- **Deterministic Fallbacks:** Clearly labelled `simulated` / `simulated_fallback` in API responses and UI badges when live credentials are absent or offline.
