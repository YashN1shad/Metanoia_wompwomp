"""Pydantic schemas for workloads, racks, carbon scenarios, simulation, and benchmarking."""

from typing import Literal, Optional
from pydantic import BaseModel, Field, model_validator


PriorityType = Literal["urgent", "flexible"]
ScenarioType = Literal["default", "solar_peak", "windy_night", "high_carbon"]
RegionType = Literal["us-west", "eu-north", "ap-south"]
SimulationMode = Literal["baseline", "carbon_aware"]
RackStatusType = Literal["green", "amber", "idle"]


class RackSpec(BaseModel):
    id: int = Field(..., ge=1, le=8, description="Physical rack ID (1 to 8)")
    name: str = Field(..., description="Display name (Server Rack 01 .. Server Rack 08)")
    max_power_kw: float = Field(..., gt=0, description="Maximum IT power capacity in kW")
    max_cpu_cores: int = Field(..., gt=0, description="Total CPU cores available in rack")
    max_gpu_count: int = Field(..., ge=0, description="Total GPUs available in rack")
    max_memory_gb: int = Field(..., gt=0, description="Total RAM (GB) available in rack")
    max_exhaust_temp_c: float = Field(..., gt=20.0, description="Thermal throttling exhaust threshold (°C)")
    maintenance_hours: list[int] = Field(
        default_factory=list,
        description="Scheduled maintenance hours (0-23) when rack cannot accept jobs",
    )
    specialization: str = Field(..., description="Primary workload specialization")
    cooling_zone: str = Field(..., description="Data center cooling aisle/zone")


class WorkloadIn(BaseModel):
    id: Optional[str] = Field(default=None, description="Unique workload identifier")
    name: str = Field(..., min_length=1, description="Human-readable workload name")
    target_server_id: Optional[int] = Field(
        default=None,
        ge=1,
        le=8,
        description="Preferred rack ID (1-8), or null for auto-assignment",
    )
    arrival_hour: int = Field(..., ge=0, le=23, description="Earliest start hour (0-23)")
    duration_hours: int = Field(..., ge=1, le=24, description="Execution duration in hours")
    deadline_hour: int = Field(..., ge=1, le=24, description="Completion deadline hour (1-24)")
    power_kw: float = Field(..., gt=0, le=100, description="IT power draw in kW")
    cpu_cores: int = Field(default=4, ge=1, le=192, description="Required CPU cores")
    gpu_count: int = Field(default=0, ge=0, le=16, description="Required GPUs")
    memory_gb: int = Field(default=16, ge=1, le=1024, description="Required RAM in GB")
    priority: PriorityType = Field(default="flexible", description="'urgent' or 'flexible'")
    preemptible: bool = Field(
        default=False,
        description="Whether flexible job can be paused/resumed across non-contiguous hours",
    )

    @model_validator(mode="after")
    def validate_time_window(self) -> "WorkloadIn":
        if self.arrival_hour + self.duration_hours > 24:
            raise ValueError(
                f"Workload '{self.name}' exceeds 24-hour horizon: "
                f"arrival_hour ({self.arrival_hour}) + duration_hours ({self.duration_hours}) > 24"
            )
        if self.deadline_hour < self.arrival_hour + self.duration_hours:
            raise ValueError(
                f"Workload '{self.name}' has infeasible window: "
                f"deadline_hour ({self.deadline_hour}) < arrival_hour + duration_hours "
                f"({self.arrival_hour + self.duration_hours})"
            )
        return self


class WorkloadOut(WorkloadIn):
    id: str


class ScheduledJobOut(BaseModel):
    id: str
    name: str
    priority: PriorityType
    preemptible: bool
    power_kw: float
    cpu_cores: int
    gpu_count: int
    memory_gb: int
    arrival_hour: int
    duration_hours: int
    deadline_hour: int
    target_server_id: Optional[int]
    assigned_server_id: int = Field(..., ge=1, le=8)
    scheduled_start_hour: int = Field(..., ge=0, le=23)
    scheduled_end_hour: int = Field(..., ge=1, le=24)
    active_hours: list[int] = Field(default_factory=list)
    baseline_co2_grams: float
    optimized_co2_grams: float
    co2_saved_grams: float
    rationale: str


class SimulationSummary(BaseModel):
    mode: SimulationMode
    scenario: ScenarioType
    region: RegionType
    carbon_source: str
    ambient_source: str
    total_co2_kg: float
    baseline_co2_kg: float
    co2_saved_kg: float
    co2_saved_percent: float
    average_pue: float
    sla_compliance_percent: float
    total_jobs: int
    solver_time_ms: float


class RackSummary(BaseModel):
    rack_id: int
    rack_name: str
    max_power_kw: float
    peak_kw: float
    total_co2_kg: float
    baseline_co2_kg: float
    co2_saved_kg: float
    active_job_count: int
    queued_job_count: int


class HourlyRackState(BaseModel):
    rack_id: int
    rack_name: str
    status: RackStatusType
    power_kw: float
    effective_max_power_kw: float
    total_facility_kw: float
    utilization_percent: float
    cpu_cores_used: int
    gpu_count_used: int
    memory_gb_used: int
    inlet_temp_c: float
    exhaust_temp_c: float
    thermal_throttled: bool
    in_maintenance: bool
    active_job_ids: list[str]


class HourlyTimelinePoint(BaseModel):
    hour: int = Field(..., ge=0, le=23)
    carbon_intensity_g_kwh: float
    marginal_price_usd_mwh: float
    facility_pue: float
    ambient_temp_c: float
    total_it_kw: float
    total_facility_kw: float
    racks: list[HourlyRackState]


class SimulateRequest(BaseModel):
    mode: SimulationMode = Field(default="carbon_aware")
    scenario: ScenarioType = Field(default="default")
    region: RegionType = Field(default="ap-south")
    rack_maintenance: Optional[dict[int, list[int]]] = Field(
        default=None,
        description="Optional override of maintenance hours (0-23) keyed by rack ID (1-8)",
    )


class SimulateResponse(BaseModel):
    summary: SimulationSummary
    per_rack_summary: list[RackSummary]
    hourly_timeline: list[HourlyTimelinePoint]
    scheduled_jobs: list[ScheduledJobOut]


class BenchmarkRequest(BaseModel):
    scenario: ScenarioType = Field(default="default")
    region: RegionType = Field(default="ap-south")


class BenchmarkResultItem(BaseModel):
    algorithm: str
    total_co2_kg: float
    co2_saved_kg: float
    co2_saved_percent: float
    average_pue: float
    sla_compliance_percent: float
    solver_time_ms: float


class BenchmarkResponse(BaseModel):
    scenario: ScenarioType
    region: RegionType
    results: list[BenchmarkResultItem]


class CarbonScenarioOut(BaseModel):
    scenario: ScenarioType
    region: RegionType
    source: str
    carbon_intensity_g_kwh: list[float]
    marginal_price_usd_mwh: list[float]
    baseline_pue_curve: list[float]


class CarbonScenariosResponse(BaseModel):
    region: RegionType
    scenarios: list[CarbonScenarioOut]


class UploadWorkloadsResponse(BaseModel):
    imported_count: int
    skipped_duplicates: int
    workloads: list[WorkloadOut]
