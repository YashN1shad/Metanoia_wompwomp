"""24-Hour Grid Carbon Intensity & Scenario Engine."""

from dataclasses import dataclass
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
    # Realistic morning & evening fossil peaks with a clean midday solar dip
    "default": [
        310, 295, 285, 280, 285, 305,
        355, 410, 390, 320, 240, 175,
        145, 135, 140, 165, 225, 325,
        420, 455, 435, 390, 350, 325,
    ],
    # Deep midday renewable drop down to ~65 gCO2/kWh
    "solar_peak": [
        330, 320, 315, 310, 315, 330,
        360, 340, 250, 155, 95, 70,
        65, 65, 72, 95, 165, 285,
        395, 430, 410, 375, 350, 335,
    ],
    # Low overnight wind carbon intensity
    "windy_night": [
        95, 85, 80, 78, 82, 95,
        145, 210, 255, 275, 285, 290,
        295, 305, 315, 325, 345, 365,
        350, 310, 245, 180, 135, 110,
    ],
    # Sustained grid stress above 400 gCO2/kWh
    "high_carbon": [
        435, 425, 420, 418, 425, 445,
        475, 510, 525, 515, 495, 480,
        475, 480, 490, 510, 540, 575,
        595, 585, 555, 515, 475, 450,
    ],
}

# Base 24-hour marginal electricity prices ($/MWh)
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

# Regional multipliers reflecting grid mix differences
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


def get_carbon_profile(
    scenario: ScenarioType = "default",
    region: RegionType = "us-west",
) -> CarbonProfile:
    """Return 24-hour carbon intensity and marginal price curves.

    If Electricity Maps or WattTime credentials are configured in .env,
    this adapter hook is ready to query live feeds; otherwise it falls back
    gracefully to deterministic regional profiles.
    """
    settings = get_settings()
    source = "deterministic_profile"
    if settings.electricity_maps_api_key:
        source = "deterministic_fallback (electricity_maps_stub)"
    elif settings.watttime_username and settings.watttime_password:
        source = "deterministic_fallback (watttime_stub)"

    c_mult = _REGION_CARBON_MULTIPLIER[region]
    p_mult = _REGION_PRICE_MULTIPLIER[region]

    carbon = [round(v * c_mult, 2) for v in _BASE_CARBON_CURVES[scenario]]
    prices = [round(v * p_mult, 2) for v in _BASE_PRICE_CURVES[scenario]]

    return CarbonProfile(
        scenario=scenario,
        region=region,
        source=source,
        carbon_intensity_g_kwh=carbon,
        marginal_price_usd_mwh=prices,
    )
