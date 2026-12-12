"""24-Hour Grid Carbon Intensity & Scenario Engine with Hourly Live Caching."""

import time
from dataclasses import dataclass

import httpx

from app.config import get_settings
from app.schemas.workload import RegionType, ScenarioType


@dataclass(frozen=True)
class CarbonProfile:
    scenario: ScenarioType
    region: RegionType
    source: str
    carbon_intensity_g_kwh: list[float]
    marginal_price_usd_mwh: list[float]


# Base 24-hour carbon intensity curves (gCO2/kWh)
_BASE_CARBON_CURVES: dict[ScenarioType, list[float]] = {
    "default": [
        310, 295, 285, 280, 285, 305,
        355, 410, 390, 320, 240, 175,
        145, 135, 140, 165, 225, 325,
        420, 455, 435, 390, 350, 325,
    ],
    "solar_peak": [
        330, 320, 315, 310, 315, 330,
        360, 340, 250, 155, 95, 70,
        65, 65, 72, 95, 165, 285,
        395, 430, 410, 375, 350, 335,
    ],
    "windy_night": [
        95, 85, 80, 78, 82, 95,
        145, 210, 255, 275, 285, 290,
        295, 305, 315, 325, 345, 365,
        350, 310, 245, 180, 135, 110,
    ],
    "high_carbon": [
        435, 425, 420, 418, 425, 445,
        475, 510, 525, 515, 495, 480,
        475, 480, 490, 510, 540, 575,
        595, 585, 555, 515, 475, 450,
    ],
}

_BASE_PRICE_CURVES: dict[ScenarioType, list[float]] = {
    "default": [
        42, 40, 38, 37, 38, 44,
        58, 74, 70, 55, 42, 32,
        28, 26, 28, 34, 48, 72,
        92, 98, 88, 72, 58, 48,
    ],
    "solar_peak": [
        46, 44, 42, 41, 42, 48,
        56, 52, 38, 26, 18, 14,
        12, 12, 15, 22, 38, 68,
        90, 96, 86, 70, 56, 48,
    ],
    "windy_night": [
        18, 16, 15, 15, 16, 20,
        34, 52, 62, 66, 68, 70,
        72, 74, 76, 78, 84, 88,
        82, 70, 54, 38, 28, 22,
    ],
    "high_carbon": [
        78, 75, 74, 73, 75, 82,
        92, 105, 112, 108, 102, 98,
        96, 98, 102, 108, 118, 132,
        142, 138, 126, 110, 94, 84,
    ],
}

_REGION_CARBON_MULTIPLIER: dict[RegionType, float] = {
    "us-west": 1.00,
    "eu-north": 0.62,
    "ap-south": 1.28,
}

_REGION_PRICE_MULTIPLIER: dict[RegionType, float] = {
    "us-west": 1.00,
    "eu-north": 1.12,
    "ap-south": 0.88,
}

# Hourly in-memory cache so external APIs are called at most once per TTL (default 3600s)
_LIVE_GRID_CACHE: dict[str, object] = {
    "ts": 0.0,
    "carbon": None,
    "source": None,
}


def _extract_24h_values(records: list[dict], fallback: list[float]) -> list[float] | None:
    """Extract up to 24 hourly gCO2/kWh values from an API response list."""
    vals: list[float] = []
    for item in records:
        for key in ("carbonIntensity", "carbon_intensity", "value", "gco2_kwh"):
            if key in item and item[key] is not None:
                try:
                    vals.append(round(float(item[key]), 2))
                    break
                except (TypeError, ValueError):
                    pass
    if len(vals) >= 24:
        return vals[:24]
    if len(vals) >= 1:
        # Scale fallback curve smoothly to match the latest live reading
        latest = vals[-1]
        avg_fb = sum(fallback) / len(fallback)
        ratio = latest / max(1.0, avg_fb)
        return [round(v * ratio, 2) for v in fallback]
    return None


def _fetch_live_india_carbon(fallback: list[float]) -> tuple[list[float], str] | None:
    """Fetch hourly live carbon intensity from India Energy Atlas or Electricity Maps."""
    settings = get_settings()
    now = time.time()
    if (
        _LIVE_GRID_CACHE["carbon"] is not None
        and now - float(_LIVE_GRID_CACHE["ts"]) < settings.live_cache_ttl_seconds
    ):
        return list(_LIVE_GRID_CACHE["carbon"]), str(_LIVE_GRID_CACHE["source"])  # type: ignore[arg-type]

    # 1. Try India Energy Atlas (energymap.in)
    if settings.energymap_api_key:
        try:
            params = {}
            if settings.energymap_state:
                params["state"] = settings.energymap_state
            headers = {"X-API-Key": settings.energymap_api_key}
            url = "https://api.energymap.in/developer/v1/intelligence/carbon-intensity/consumption"
            with httpx.Client(timeout=5.0) as client:
                resp = client.get(url, headers=headers, params=params)
                resp.raise_for_status()
                payload = resp.json()
                records = payload.get("data", payload) if isinstance(payload, dict) else payload
                if isinstance(records, dict):
                    records = [records]
                if isinstance(records, list):
                    parsed = _extract_24h_values(records, fallback)
                    if parsed:
                        label = (
                            f"energymap_live ({settings.energymap_state})"
                            if settings.energymap_state
                            else "energymap_live (all-india)"
                        )
                        _LIVE_GRID_CACHE.update({"ts": now, "carbon": parsed, "source": label})
                        return parsed, label
        except Exception:
            pass

    # 2. Try Electricity Maps (IN-SO Southern Grid covering Karnataka)
    if settings.electricity_maps_api_key:
        try:
            headers = {"auth-token": settings.electricity_maps_api_key}
            url = f"https://api.electricitymaps.com/v3/carbon-intensity/history?zone={settings.electricity_maps_zone}"
            with httpx.Client(timeout=5.0) as client:
                resp = client.get(url, headers=headers)
                resp.raise_for_status()
                payload = resp.json()
                records = payload.get("history", [])
                if isinstance(records, list):
                    parsed = _extract_24h_values(records, fallback)
                    if parsed:
                        label = f"electricity_maps_live ({settings.electricity_maps_zone})"
                        _LIVE_GRID_CACHE.update({"ts": now, "carbon": parsed, "source": label})
                        return parsed, label
        except Exception:
            pass

    return None


def get_carbon_profile(
    scenario: ScenarioType = "default",
    region: RegionType = "ap-south",
) -> CarbonProfile:
    """Return 24-hour carbon intensity and marginal price curves.

    Uses live India Energy Atlas / Electricity Maps data (cached hourly) for
    ap-south + default when API keys are configured, falling back gracefully
    to deterministic regional profiles.
    """
    settings = get_settings()
    c_mult = _REGION_CARBON_MULTIPLIER[region]
    p_mult = _REGION_PRICE_MULTIPLIER[region]

    carbon = [round(v * c_mult, 2) for v in _BASE_CARBON_CURVES[scenario]]
    prices = [round(v * p_mult, 2) for v in _BASE_PRICE_CURVES[scenario]]
    source = "deterministic_profile"

    if region == "ap-south" and scenario == "default":
        live = _fetch_live_india_carbon(carbon)
        if live is not None:
            carbon, source = live
        elif settings.energymap_api_key:
            source = "deterministic_fallback (energymap_unconfigured_or_offline)"
        elif settings.electricity_maps_api_key:
            source = "deterministic_fallback (electricity_maps_offline)"
        elif settings.watttime_username and settings.watttime_password:
            source = "deterministic_fallback (watttime_stub)"

    return CarbonProfile(
        scenario=scenario,
        region=region,
        source=source,
        carbon_intensity_g_kwh=carbon,
        marginal_price_usd_mwh=prices,
    )
