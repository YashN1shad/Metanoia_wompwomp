"""6-Rack Data Center & Thermal / PUE Modeling Service."""

from app.schemas.workload import RackSpec, RackStatusType

RACK_SPECS: list[RackSpec] = [
    RackSpec(
        id=1,
        name="Server Rack 01",
        max_power_kw=100.0,
        specialization="Low-Latency API & Real-Time Inference",
        cooling_zone="Cold Aisle A",
    ),
    RackSpec(
        id=2,
        name="Server Rack 02",
        max_power_kw=100.0,
        specialization="LLM Training & Distributed GPU Compute",
        cooling_zone="Cold Aisle A",
    ),
    RackSpec(
        id=3,
        name="Server Rack 03",
        max_power_kw=100.0,
        specialization="Batch ETL & Data Warehouse Pipelines",
        cooling_zone="Cold Aisle B",
    ),
    RackSpec(
        id=4,
        name="Server Rack 04",
        max_power_kw=100.0,
        specialization="3D Rendering & Media Transcoding",
        cooling_zone="Cold Aisle B",
    ),
    RackSpec(
        id=5,
        name="Server Rack 05",
        max_power_kw=100.0,
        specialization="Scientific Simulation & Monte Carlo",
        cooling_zone="Cold Aisle C",
    ),
    RackSpec(
        id=6,
        name="Server Rack 06",
        max_power_kw=100.0,
        specialization="Snapshots, Backups & Cold-Tier Compaction",
        cooling_zone="Cold Aisle C",
    ),
]

RACK_MAP: dict[int, RackSpec] = {rack.id: rack for rack in RACK_SPECS}
TOTAL_FACILITY_CAPACITY_KW: float = sum(rack.max_power_kw for rack in RACK_SPECS)

# Realistic 24-hour ambient outside temperature curve (Celsius)
AMBIENT_TEMP_C: list[float] = [
    16.0, 15.5, 15.0, 14.8, 14.5, 15.0,
    16.2, 18.0, 20.5, 22.8, 25.0, 27.0,
    28.5, 29.5, 30.0, 29.8, 28.8, 27.2,
    25.0, 23.0, 21.0, 19.5, 18.0, 16.8,
]


def compute_hourly_pue(hour: int, utilization_ratio: float) -> float:
    """Compute Power Usage Effectiveness (PUE) in [1.12, 1.52].

    Scales with both outside ambient temperature and facility IT utilization.
    """
    ambient = AMBIENT_TEMP_C[hour % 24]
    # Normalize ambient from [14.5, 30.0] -> [0.0, 1.0]
    ambient_norm = max(0.0, min(1.0, (ambient - 14.5) / (30.0 - 14.5)))
    util_norm = max(0.0, min(1.0, utilization_ratio))
    pue = 1.12 + 0.16 * ambient_norm + 0.24 * (util_norm ** 1.25)
    return round(min(1.52, max(1.12, pue)), 4)


def get_baseline_pue_curve(utilization_ratio: float = 0.45) -> list[float]:
    """Return a 24-hour reference PUE curve at a nominal utilization."""
    return [compute_hourly_pue(h, utilization_ratio) for h in range(24)]


def compute_rack_temperatures(hour: int, utilization_ratio: float) -> tuple[float, float]:
    """Return (inlet_temp_c, exhaust_temp_c) for a rack at a given hour and load."""
    ambient = AMBIENT_TEMP_C[hour % 24]
    inlet = round(18.5 + 0.12 * max(0.0, ambient - 15.0) + 1.5 * utilization_ratio, 2)
    exhaust = round(inlet + 4.0 + 14.5 * utilization_ratio, 2)
    return inlet, exhaust


def classify_rack_status(
    power_kw: float,
    max_power_kw: float,
    has_queued_jobs: bool = False,
) -> RackStatusType:
    """Classify rack status for 3D Digital Twin status lights."""
    if power_kw <= 0.01:
        return "amber" if has_queued_jobs else "idle"
    utilization = power_kw / max_power_kw
    if utilization >= 0.85 or has_queued_jobs:
        return "amber"
    return "green"
