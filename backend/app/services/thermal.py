"""8-Rack Data Center & Thermal / PUE Modeling Service."""

import time
import httpx

from app.config import get_settings
from app.schemas.workload import RackSpec, RackStatusType

RACK_SPECS: list[RackSpec] = [
    RackSpec(
        id=1,
        name="Server Rack 01",
        max_power_kw=100.0,
        max_cpu_cores=128,
        max_gpu_count=4,
        max_memory_gb=512,
        max_exhaust_temp_c=37.0,
        maintenance_hours=[],
        specialization="Low-Latency API & Real-Time Inference",
        cooling_zone="Cold Aisle A",
    ),
    RackSpec(
        id=2,
        name="Server Rack 02",
        max_power_kw=100.0,
        max_cpu_cores=96,
        max_gpu_count=16,
        max_memory_gb=1024,
        max_exhaust_temp_c=38.5,
        maintenance_hours=[],
        specialization="LLM Training & Distributed GPU Compute",
        cooling_zone="Cold Aisle A",
    ),
    RackSpec(
        id=3,
        name="Server Rack 03",
        max_power_kw=100.0,
        max_cpu_cores=160,
        max_gpu_count=0,
        max_memory_gb=768,
        max_exhaust_temp_c=36.5,
        maintenance_hours=[3],
        specialization="Batch ETL & Data Warehouse Pipelines",
        cooling_zone="Cold Aisle B",
    ),
    RackSpec(
        id=4,
        name="Server Rack 04",
        max_power_kw=100.0,
        max_cpu_cores=128,
        max_gpu_count=8,
        max_memory_gb=512,
        max_exhaust_temp_c=37.5,
        maintenance_hours=[],
        specialization="3D Rendering & Media Transcoding",
        cooling_zone="Cold Aisle B",
    ),
    RackSpec(
        id=5,
        name="Server Rack 05",
        max_power_kw=100.0,
        max_cpu_cores=192,
        max_gpu_count=4,
        max_memory_gb=1024,
        max_exhaust_temp_c=37.0,
        maintenance_hours=[],
        specialization="Scientific Simulation & Monte Carlo",
        cooling_zone="Cold Aisle C",
    ),
    RackSpec(
        id=6,
        name="Server Rack 06",
        max_power_kw=100.0,
        max_cpu_cores=64,
        max_gpu_count=0,
        max_memory_gb=256,
        max_exhaust_temp_c=35.5,
        maintenance_hours=[4],
        specialization="Snapshots, Backups & Cold-Tier Compaction",
        cooling_zone="Cold Aisle C",
    ),
    RackSpec(
        id=7,
        name="Server Rack 07",
        max_power_kw=100.0,
        max_cpu_cores=128,
        max_gpu_count=8,
        max_memory_gb=768,
        max_exhaust_temp_c=38.0,
        maintenance_hours=[],
        specialization="Distributed Stream Processing & Vector Indexing",
        cooling_zone="Cold Aisle D",
    ),
    RackSpec(
        id=8,
        name="Server Rack 08",
        max_power_kw=100.0,
        max_cpu_cores=96,
        max_gpu_count=4,
        max_memory_gb=512,
        max_exhaust_temp_c=36.5,
        maintenance_hours=[2],
        specialization="CI/CD Runners & Canary Verification",
        cooling_zone="Cold Aisle D",
    ),
]

RACK_MAP: dict[int, RackSpec] = {rack.id: rack for rack in RACK_SPECS}
TOTAL_FACILITY_CAPACITY_KW: float = sum(rack.max_power_kw for rack in RACK_SPECS)

# Fallback 24-hour ambient outside temperature curve (Bengaluru / Karnataka, Celsius)
DEFAULT_AMBIENT_TEMP_C: list[float] = [
    19.5, 19.0, 18.5, 18.2, 18.0, 18.5,
    19.8, 21.5, 23.5, 25.5, 27.2, 28.8,
    29.8, 30.5, 31.0, 30.6, 29.5, 28.0,
    26.0, 24.2, 22.8, 21.6, 20.8, 20.0,
]

_AMBIENT_CACHE: dict[str, object] = {
    "ts": 0.0,
    "temps": DEFAULT_AMBIENT_TEMP_C,
    "source": "deterministic_bengaluru_profile",
}


def get_ambient_temp_curve() -> tuple[list[float], str]:
    """Return 24-hour ambient temperature curve (°C) and source label.

    Uses Open-Meteo (free, no key) for Bengaluru/Karnataka when enabled,
    cached for live_cache_ttl_seconds (default 3600s = 1 hour).
    """
    settings = get_settings()
    if not settings.open_meteo_enabled:
        return DEFAULT_AMBIENT_TEMP_C, "deterministic_bengaluru_profile"

    now = time.time()
    if now - float(_AMBIENT_CACHE["ts"]) < settings.live_cache_ttl_seconds:
        return list(_AMBIENT_CACHE["temps"]), str(_AMBIENT_CACHE["source"])  # type: ignore[arg-type]

    try:
        url = (
            f"https://api.open-meteo.com/v1/forecast"
            f"?latitude={settings.open_meteo_lat}&longitude={settings.open_meteo_lon}"
            f"&hourly=temperature_2m&forecast_days=1&timezone=Asia%2FKolkata"
        )
        with httpx.Client(timeout=4.0) as client:
            resp = client.get(url)
            resp.raise_for_status()
            data = resp.json()
            temps = data.get("hourly", {}).get("temperature_2m", [])
            if isinstance(temps, list) and len(temps) >= 24:
                curve = [round(float(t), 1) for t in temps[:24]]
                _AMBIENT_CACHE["ts"] = now
                _AMBIENT_CACHE["temps"] = curve
                _AMBIENT_CACHE["source"] = "open_meteo_live (Karnataka)"
                return curve, str(_AMBIENT_CACHE["source"])
    except Exception:
        pass

    _AMBIENT_CACHE["ts"] = now
    _AMBIENT_CACHE["temps"] = DEFAULT_AMBIENT_TEMP_C
    _AMBIENT_CACHE["source"] = "deterministic_bengaluru_fallback"
    return DEFAULT_AMBIENT_TEMP_C, str(_AMBIENT_CACHE["source"])


def compute_hourly_pue(
    hour: int,
    utilization_ratio: float,
    ambient_curve: list[float] | None = None,
) -> float:
    """Compute Power Usage Effectiveness (PUE) in [1.12, 1.52]."""
    temps = ambient_curve or DEFAULT_AMBIENT_TEMP_C
    ambient = temps[hour % 24]
    ambient_norm = max(0.0, min(1.0, (ambient - 14.5) / (32.0 - 14.5)))
    util_norm = max(0.0, min(1.0, utilization_ratio))
    pue = 1.12 + 0.16 * ambient_norm + 0.24 * (util_norm ** 1.25)
    return round(min(1.52, max(1.12, pue)), 4)


def get_baseline_pue_curve(utilization_ratio: float = 0.45) -> list[float]:
    """Return a 24-hour reference PUE curve at a nominal utilization."""
    ambient_curve, _ = get_ambient_temp_curve()
    return [compute_hourly_pue(h, utilization_ratio, ambient_curve) for h in range(24)]


def compute_rack_temperatures(
    hour: int,
    utilization_ratio: float,
    ambient_curve: list[float] | None = None,
) -> tuple[float, float]:
    """Return (inlet_temp_c, exhaust_temp_c) for a rack at a given hour and load."""
    temps = ambient_curve or DEFAULT_AMBIENT_TEMP_C
    ambient = temps[hour % 24]
    inlet = round(18.5 + 0.12 * max(0.0, ambient - 15.0) + 1.5 * utilization_ratio, 2)
    exhaust = round(inlet + 4.0 + 14.5 * utilization_ratio, 2)
    return inlet, exhaust


def compute_thermal_power_cap_kw(
    rack: RackSpec,
    hour: int,
    ambient_curve: list[float] | None = None,
) -> tuple[float, bool]:
    """Return (effective_max_power_kw, is_thermally_throttled) for a rack at a given hour."""
    temps = ambient_curve or DEFAULT_AMBIENT_TEMP_C
    ambient = temps[hour % 24]
    base_temp = 18.5 + 0.12 * max(0.0, ambient - 15.0) + 4.0
    max_util = (rack.max_exhaust_temp_c - base_temp) / 16.0
    clamped_util = max(0.55, min(1.0, max_util))
    effective_kw = round(rack.max_power_kw * clamped_util, 2)
    return effective_kw, clamped_util < 0.999


def classify_rack_status(
    power_kw: float,
    effective_max_power_kw: float,
    has_queued_jobs: bool = False,
    in_maintenance: bool = False,
) -> RackStatusType:
    """Classify rack status for 3D Digital Twin status lights."""
    if in_maintenance:
        return "amber"
    if power_kw <= 0.01:
        return "amber" if has_queued_jobs else "idle"
    utilization = power_kw / max(1.0, effective_max_power_kw)
    if utilization >= 0.85 or has_queued_jobs:
        return "amber"
    return "green"
