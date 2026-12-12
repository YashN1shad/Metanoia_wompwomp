"""Mathematical (OR-Tools CP-SAT) and Heuristic Workload Schedulers (8-Rack, Multi-Resource & Thermal)."""

import time
from dataclasses import dataclass
from typing import Literal

from ortools.sat.python import cp_model

from app.schemas.workload import (
    BenchmarkResultItem,
    HourlyRackState,
    HourlyTimelinePoint,
    RackSummary,
    RegionType,
    ScenarioType,
    ScheduledJobOut,
    SimulateResponse,
    SimulationMode,
    SimulationSummary,
    WorkloadOut,
)
from app.services.carbon import CarbonProfile, get_carbon_profile
from app.services.thermal import (
    RACK_MAP,
    RACK_SPECS,
    TOTAL_FACILITY_CAPACITY_KW,
    classify_rack_status,
    compute_hourly_pue,
    compute_rack_temperatures,
    compute_thermal_power_cap_kw,
    get_ambient_temp_curve,
    get_baseline_pue_curve,
)

AlgorithmType = Literal["immediate", "edf", "greedy_carbon", "cp_sat"]


@dataclass
class _Placement:
    job: WorkloadOut
    rack_id: int
    active_hours: list[int]
    rationale: str

    @property
    def start_hour(self) -> int:
        return min(self.active_hours)

    @property
    def end_hour(self) -> int:
        return max(self.active_hours) + 1


def is_ortools_available() -> bool:
    """Verify OR-Tools CP-SAT solver is importable and functional."""
    try:
        model = cp_model.CpModel()
        x = model.NewBoolVar("x")
        model.Add(x == 1)
        solver = cp_model.CpSolver()
        status = solver.Solve(model)
        return status == cp_model.OPTIMAL
    except Exception:
        return False


def _job_co2_grams(
    job: WorkloadOut,
    active_hours: list[int],
    carbon_profile: CarbonProfile,
    pue_curve: list[float],
) -> float:
    """Compute Scope 2 CO2 emissions in grams for a job's active hours."""
    total_grams = 0.0
    for h in active_hours:
        ci = carbon_profile.carbon_intensity_g_kwh[h]
        pue = pue_curve[h]
        total_grams += job.power_kw * pue * ci
    return round(total_grams, 2)


def _get_maintenance_map(
    rack_maintenance: dict[int, list[int]] | None = None,
) -> dict[int, set[int]]:
    maint = {r.id: set(r.maintenance_hours) for r in RACK_SPECS}
    if rack_maintenance:
        for r_id, hours in rack_maintenance.items():
            if r_id in maint:
                maint[r_id] = {h for h in hours if 0 <= h <= 23}
    return maint


def _get_thermal_caps(ambient_curve: list[float]) -> dict[int, list[tuple[float, bool]]]:
    return {
        r.id: [compute_thermal_power_cap_kw(r, h, ambient_curve) for h in range(24)]
        for r in RACK_SPECS
    }


def _rack_supports_hardware(rack_id: int, job: WorkloadOut) -> bool:
    r = RACK_MAP[rack_id]
    return (
        job.cpu_cores <= r.max_cpu_cores
        and job.gpu_count <= r.max_gpu_count
        and job.memory_gb <= r.max_memory_gb
        and job.power_kw <= r.max_power_kw
    )


def _candidate_racks_for_job(job: WorkloadOut) -> list[int]:
    if job.target_server_id is not None:
        return [job.target_server_id]
    eligible = [r.id for r in RACK_SPECS if _rack_supports_hardware(r.id, job)]
    return eligible if eligible else [r.id for r in RACK_SPECS]


def _can_fit_hour(
    rack_kw: dict[int, list[float]],
    rack_cpu: dict[int, list[int]],
    rack_gpu: dict[int, list[int]],
    rack_mem: dict[int, list[int]],
    thermal_caps: dict[int, list[tuple[float, bool]]],
    maint_map: dict[int, set[int]],
    rack_id: int,
    h: int,
    job: WorkloadOut,
) -> bool:
    if h in maint_map[rack_id]:
        return False
    r = RACK_MAP[rack_id]
    cap_kw, _ = thermal_caps[rack_id][h]
    return (
        rack_kw[rack_id][h] + job.power_kw <= cap_kw + 1e-6
        and rack_cpu[rack_id][h] + job.cpu_cores <= r.max_cpu_cores
        and rack_gpu[rack_id][h] + job.gpu_count <= r.max_gpu_count
        and rack_mem[rack_id][h] + job.memory_gb <= r.max_memory_gb
    )


def _commit_hour(
    rack_kw: dict[int, list[float]],
    rack_cpu: dict[int, list[int]],
    rack_gpu: dict[int, list[int]],
    rack_mem: dict[int, list[int]],
    rack_id: int,
    h: int,
    job: WorkloadOut,
) -> None:
    rack_kw[rack_id][h] += job.power_kw
    rack_cpu[rack_id][h] += job.cpu_cores
    rack_gpu[rack_id][h] += job.gpu_count
    rack_mem[rack_id][h] += job.memory_gb


def _schedule_immediate(workloads: list[WorkloadOut]) -> list[_Placement]:
    """Baseline Mode: run every job immediately at arrival_hour on its target rack."""
    placements: list[_Placement] = []
    num_racks = len(RACK_SPECS)
    for idx, job in enumerate(workloads):
        rack_id = job.target_server_id if job.target_server_id is not None else (idx % num_racks) + 1
        hours = list(range(job.arrival_hour, job.arrival_hour + job.duration_hours))
        placements.append(
            _Placement(
                job=job,
                rack_id=rack_id,
                active_hours=hours,
                rationale=(
                    f"Baseline immediate execution at {job.arrival_hour:02d}:00 "
                    f"on Server Rack {rack_id:02d} without carbon-aware shifting."
                ),
            )
        )
    return placements


def _schedule_edf(
    workloads: list[WorkloadOut],
    thermal_caps: dict[int, list[tuple[float, bool]]],
    maint_map: dict[int, set[int]],
) -> list[_Placement]:
    """Earliest-Deadline-First greedy scheduler respecting multi-resource, thermal & maintenance caps."""
    rack_kw = {r.id: [0.0] * 24 for r in RACK_SPECS}
    rack_cpu = {r.id: [0] * 24 for r in RACK_SPECS}
    rack_gpu = {r.id: [0] * 24 for r in RACK_SPECS}
    rack_mem = {r.id: [0] * 24 for r in RACK_SPECS}

    ordered = sorted(
        workloads,
        key=lambda j: (0 if j.priority == "urgent" else 1, j.deadline_hour, j.arrival_hour),
    )
    placements: list[_Placement] = []
    for job in ordered:
        candidates = _candidate_racks_for_job(job)
        max_start = (
            job.arrival_hour
            if job.priority == "urgent"
            else job.deadline_hour - job.duration_hours
        )
        chosen: tuple[int, list[int]] | None = None
        for t in range(job.arrival_hour, max_start + 1):
            hrs = list(range(t, t + job.duration_hours))
            for r in candidates:
                if all(
                    _can_fit_hour(
                        rack_kw, rack_cpu, rack_gpu, rack_mem, thermal_caps, maint_map, r, h, job
                    )
                    for h in hrs
                ):
                    chosen = (r, hrs)
                    break
            if chosen is not None:
                break

        if chosen is None:
            r = candidates[0]
            hrs = list(range(job.arrival_hour, job.arrival_hour + job.duration_hours))
        else:
            r, hrs = chosen

        for h in hrs:
            _commit_hour(rack_kw, rack_cpu, rack_gpu, rack_mem, r, h, job)

        placements.append(
            _Placement(
                job=job,
                rack_id=r,
                active_hours=hrs,
                rationale=(
                    f"EDF scheduled at {hrs[0]:02d}:00 on Server Rack {r:02d} "
                    f"(deadline {job.deadline_hour:02d}:00)."
                ),
            )
        )
    return placements


def _schedule_greedy_carbon(
    workloads: list[WorkloadOut],
    carbon_profile: CarbonProfile,
    pue_curve: list[float],
    thermal_caps: dict[int, list[tuple[float, bool]]],
    maint_map: dict[int, set[int]],
) -> list[_Placement]:
    """Greedy Carbon: places each flexible job into its lowest-carbon valid window."""
    rack_kw = {r.id: [0.0] * 24 for r in RACK_SPECS}
    rack_cpu = {r.id: [0] * 24 for r in RACK_SPECS}
    rack_gpu = {r.id: [0] * 24 for r in RACK_SPECS}
    rack_mem = {r.id: [0] * 24 for r in RACK_SPECS}

    ordered = sorted(
        workloads,
        key=lambda j: (0 if j.priority == "urgent" else 1, -j.power_kw * j.duration_hours),
    )
    placements: list[_Placement] = []
    for job in ordered:
        candidates = _candidate_racks_for_job(job)
        best_choice: tuple[float, int, list[int]] | None = None

        if job.preemptible and job.priority == "flexible":
            # Pick lowest-carbon individual hours per rack
            for r in candidates:
                valid_hrs = [
                    h
                    for h in range(job.arrival_hour, job.deadline_hour)
                    if _can_fit_hour(
                        rack_kw, rack_cpu, rack_gpu, rack_mem, thermal_caps, maint_map, r, h, job
                    )
                ]
                if len(valid_hrs) >= job.duration_hours:
                    valid_hrs.sort(
                        key=lambda h: (
                            carbon_profile.carbon_intensity_g_kwh[h] * pue_curve[h],
                            h,
                        )
                    )
                    picked = sorted(valid_hrs[: job.duration_hours])
                    co2 = _job_co2_grams(job, picked, carbon_profile, pue_curve)
                    if best_choice is None or co2 < best_choice[0]:
                        best_choice = (co2, r, picked)
        else:
            max_start = (
                job.arrival_hour
                if job.priority == "urgent"
                else job.deadline_hour - job.duration_hours
            )
            for t in range(job.arrival_hour, max_start + 1):
                hrs = list(range(t, t + job.duration_hours))
                co2 = _job_co2_grams(job, hrs, carbon_profile, pue_curve)
                for r in candidates:
                    if all(
                        _can_fit_hour(
                            rack_kw, rack_cpu, rack_gpu, rack_mem, thermal_caps, maint_map, r, h, job
                        )
                        for h in hrs
                    ):
                        if best_choice is None or co2 < best_choice[0]:
                            best_choice = (co2, r, hrs)

        if best_choice is None:
            r = candidates[0]
            hrs = list(range(job.arrival_hour, job.arrival_hour + job.duration_hours))
        else:
            _, r, hrs = best_choice

        for h in hrs:
            _commit_hour(rack_kw, rack_cpu, rack_gpu, rack_mem, r, h, job)

        placements.append(
            _Placement(
                job=job,
                rack_id=r,
                active_hours=hrs,
                rationale=(
                    f"Greedy Carbon placed on Server Rack {r:02d} "
                    f"at hours {','.join(f'{h:02d}' for h in hrs)}."
                ),
            )
        )
    return placements


def _schedule_cp_sat(
    workloads: list[WorkloadOut],
    carbon_profile: CarbonProfile,
    pue_curve: list[float],
    thermal_caps: dict[int, list[tuple[float, bool]]],
    maint_map: dict[int, set[int]],
) -> list[_Placement]:
    """Exact Google OR-Tools CP-SAT global 8-rack, multi-resource, thermal & preemptible optimizer."""
    model = cp_model.CpModel()
    SCALE_KW = 10

    # Track per-(rack, hour) resource terms: (kw_scaled, cpu, gpu, mem, var)
    active_at_hour: dict[
        tuple[int, int], list[tuple[int, int, int, int, cp_model.IntVar]]
    ] = {(r.id, h): [] for r in RACK_SPECS for h in range(24)}

    contig_vars: dict[tuple[int, int, int], cp_model.IntVar] = {}
    preempt_rack_vars: dict[tuple[int, int], cp_model.IntVar] = {}
    preempt_hour_vars: dict[tuple[int, int, int], cp_model.IntVar] = {}
    objective_terms: list[cp_model.LinearExpr] = []

    for j_idx, job in enumerate(workloads):
        candidates = _candidate_racks_for_job(job)
        kw_scaled = max(1, int(round(job.power_kw * SCALE_KW)))

        if job.preemptible and job.priority == "flexible":
            # Preemptible flexible job: choose 1 rack and any `duration_hours` non-maintenance hours
            rack_choices: list[cp_model.IntVar] = []
            for r in candidates:
                r_var = model.NewBoolVar(f"rack_{j_idx}_r{r}")
                preempt_rack_vars[(j_idx, r)] = r_var
                rack_choices.append(r_var)

                valid_hour_vars: list[cp_model.IntVar] = []
                for h in range(job.arrival_hour, job.deadline_hour):
                    if h in maint_map[r]:
                        continue
                    h_var = model.NewBoolVar(f"y_{j_idx}_r{r}_h{h}")
                    preempt_hour_vars[(j_idx, r, h)] = h_var
                    valid_hour_vars.append(h_var)
                    model.Add(h_var <= r_var)
                    active_at_hour[(r, h)].append(
                        (kw_scaled, job.cpu_cores, job.gpu_count, job.memory_gb, h_var)
                    )

                    ci = carbon_profile.carbon_intensity_g_kwh[h]
                    price = carbon_profile.marginal_price_usd_mwh[h]
                    pue = pue_curve[h]
                    # Deterministic tie-breaker (+ 0.001 * h) prefers earlier hours on exact ties
                    hour_cost = (
                        job.power_kw * pue * ci
                        + 0.05 * job.power_kw * price
                        + 0.001 * h
                    )
                    objective_terms.append(int(round(hour_cost * 100)) * h_var)

                model.Add(sum(valid_hour_vars) == job.duration_hours * r_var)

            if not rack_choices:
                return _schedule_greedy_carbon(
                    workloads, carbon_profile, pue_curve, thermal_caps, maint_map
                )
            model.AddExactlyOne(rack_choices)
        else:
            # Contiguous job (urgent or non-preemptible flexible)
            max_start = (
                job.arrival_hour
                if job.priority == "urgent"
                else job.deadline_hour - job.duration_hours
            )
            job_choices: list[cp_model.IntVar] = []
            for r in candidates:
                for t in range(job.arrival_hour, max_start + 1):
                    hrs = range(t, t + job.duration_hours)
                    if any(h in maint_map[r] for h in hrs):
                        continue
                    var = model.NewBoolVar(f"x_{j_idx}_r{r}_t{t}")
                    contig_vars[(j_idx, r, t)] = var
                    job_choices.append(var)

                    window_cost = 0.0
                    for h in hrs:
                        active_at_hour[(r, h)].append(
                            (kw_scaled, job.cpu_cores, job.gpu_count, job.memory_gb, var)
                        )
                        ci = carbon_profile.carbon_intensity_g_kwh[h]
                        price = carbon_profile.marginal_price_usd_mwh[h]
                        pue = pue_curve[h]
                        window_cost += (
                            job.power_kw * pue * ci
                            + 0.05 * job.power_kw * price
                            + 0.001 * h
                        )
                    objective_terms.append(int(round(window_cost * 100)) * var)

            if not job_choices:
                return _schedule_greedy_carbon(
                    workloads, carbon_profile, pue_curve, thermal_caps, maint_map
                )
            model.AddExactlyOne(job_choices)

    # Hard multi-resource & thermal throttling capacity constraints across 8 racks x 24 hours
    for r in RACK_SPECS:
        for h in range(24):
            terms = active_at_hour[(r.id, h)]
            if not terms:
                continue
            cap_kw, _ = thermal_caps[r.id][h]
            cap_kw_scaled = int(round(cap_kw * SCALE_KW))
            model.Add(sum(kw * var for kw, _, _, _, var in terms) <= cap_kw_scaled)
            model.Add(sum(cpu * var for _, cpu, _, _, var in terms) <= r.max_cpu_cores)
            model.Add(sum(gpu * var for _, _, gpu, _, var in terms) <= r.max_gpu_count)
            model.Add(sum(mem * var for _, _, _, mem, var in terms) <= r.max_memory_gb)

    model.Minimize(sum(objective_terms))

    solver = cp_model.CpSolver()
    solver.parameters.max_time_in_seconds = 5.0
    status = solver.Solve(model)

    if status not in (cp_model.OPTIMAL, cp_model.FEASIBLE):
        return _schedule_greedy_carbon(
            workloads, carbon_profile, pue_curve, thermal_caps, maint_map
        )

    placements: list[_Placement] = []
    for j_idx, job in enumerate(workloads):
        chosen_r = job.target_server_id or 1
        active_hrs: list[int] = []

        if job.preemptible and job.priority == "flexible":
            for (idx, r), r_var in preempt_rack_vars.items():
                if idx == j_idx and solver.Value(r_var) == 1:
                    chosen_r = r
                    break
            active_hrs = sorted(
                h
                for (idx, r, h), h_var in preempt_hour_vars.items()
                if idx == j_idx and r == chosen_r and solver.Value(h_var) == 1
            )
            is_split = active_hrs != list(range(active_hrs[0], active_hrs[-1] + 1))
            if is_split:
                rationale = (
                    f"Preemptible job split across cleanest hours "
                    f"[{', '.join(f'{h:02d}:00' for h in active_hrs)}] on Server Rack {chosen_r:02d}."
                )
            else:
                rationale = (
                    f"Preemptible job placed at {active_hrs[0]:02d}:00–{active_hrs[-1] + 1:02d}:00 "
                    f"on Server Rack {chosen_r:02d} in lowest-carbon window."
                )
        else:
            chosen_t = job.arrival_hour
            for (idx, r, t), var in contig_vars.items():
                if idx == j_idx and solver.Value(var) == 1:
                    chosen_r = r
                    chosen_t = t
                    break
            active_hrs = list(range(chosen_t, chosen_t + job.duration_hours))
            if job.priority == "urgent":
                rationale = (
                    f"Urgent SLA job locked at arrival ({chosen_t:02d}:00) "
                    f"on Server Rack {chosen_r:02d}."
                )
            elif chosen_t > job.arrival_hour:
                rationale = (
                    f"Shifted +{chosen_t - job.arrival_hour}h from {job.arrival_hour:02d}:00 "
                    f"to {chosen_t:02d}:00 on Server Rack {chosen_r:02d} to capture lower grid carbon."
                )
            else:
                rationale = (
                    f"Scheduled at {chosen_t:02d}:00 on Server Rack {chosen_r:02d} "
                    f"(optimal within [{job.arrival_hour:02d}:00, {job.deadline_hour:02d}:00])."
                )

        placements.append(
            _Placement(
                job=job,
                rack_id=chosen_r,
                active_hours=active_hrs,
                rationale=rationale,
            )
        )
    return placements


def run_simulation(
    workloads: list[WorkloadOut],
    mode: SimulationMode = "carbon_aware",
    scenario: ScenarioType = "default",
    region: RegionType = "ap-south",
    algorithm: AlgorithmType | None = None,
    rack_maintenance: dict[int, list[int]] | None = None,
) -> SimulateResponse:
    """Run a full 24-hour, 8-rack simulation and return telemetry + KPIs."""
    carbon_profile = get_carbon_profile(scenario=scenario, region=region)
    ambient_curve, ambient_source = get_ambient_temp_curve()
    ref_pue = get_baseline_pue_curve()
    thermal_caps = _get_thermal_caps(ambient_curve)
    maint_map = _get_maintenance_map(rack_maintenance)

    baseline_placements = _schedule_immediate(workloads)
    baseline_by_id = {p.job.id: p for p in baseline_placements}

    chosen_algo: AlgorithmType = algorithm or ("immediate" if mode == "baseline" else "cp_sat")

    t0 = time.perf_counter()
    if chosen_algo == "immediate":
        placements = baseline_placements
    elif chosen_algo == "edf":
        placements = _schedule_edf(workloads, thermal_caps, maint_map)
    elif chosen_algo == "greedy_carbon":
        placements = _schedule_greedy_carbon(
            workloads, carbon_profile, ref_pue, thermal_caps, maint_map
        )
    else:
        placements = _schedule_cp_sat(
            workloads, carbon_profile, ref_pue, thermal_caps, maint_map
        )
    solver_time_ms = round((time.perf_counter() - t0) * 1000.0, 2)

    hourly_rack_kw = {r.id: [0.0] * 24 for r in RACK_SPECS}
    hourly_rack_cpu = {r.id: [0] * 24 for r in RACK_SPECS}
    hourly_rack_gpu = {r.id: [0] * 24 for r in RACK_SPECS}
    hourly_rack_mem = {r.id: [0] * 24 for r in RACK_SPECS}
    hourly_rack_jobs: dict[int, list[list[str]]] = {
        r.id: [[] for _ in range(24)] for r in RACK_SPECS
    }
    hourly_queued_racks: dict[int, set[int]] = {h: set() for h in range(24)}

    for p in placements:
        for h in p.active_hours:
            hourly_rack_kw[p.rack_id][h] += p.job.power_kw
            hourly_rack_cpu[p.rack_id][h] += p.job.cpu_cores
            hourly_rack_gpu[p.rack_id][h] += p.job.gpu_count
            hourly_rack_mem[p.rack_id][h] += p.job.memory_gb
            hourly_rack_jobs[p.rack_id][h].append(p.job.id)
        for h in range(p.job.arrival_hour, p.start_hour):
            hourly_queued_racks[h].add(p.rack_id)

    hourly_pue: list[float] = []
    hourly_timeline: list[HourlyTimelinePoint] = []
    for h in range(24):
        total_it_kw = sum(hourly_rack_kw[r.id][h] for r in RACK_SPECS)
        facility_util = total_it_kw / TOTAL_FACILITY_CAPACITY_KW
        pue = compute_hourly_pue(h, facility_util, ambient_curve)
        hourly_pue.append(pue)

        rack_states: list[HourlyRackState] = []
        for r in RACK_SPECS:
            p_kw = round(hourly_rack_kw[r.id][h], 2)
            eff_cap_kw, throttled = thermal_caps[r.id][h]
            in_maint = h in maint_map[r.id]
            util = min(1.0, p_kw / max(1.0, eff_cap_kw))
            inlet, exhaust = compute_rack_temperatures(h, util, ambient_curve)
            status = classify_rack_status(
                p_kw,
                eff_cap_kw,
                has_queued_jobs=(r.id in hourly_queued_racks[h]),
                in_maintenance=in_maint,
            )
            rack_states.append(
                HourlyRackState(
                    rack_id=r.id,
                    rack_name=r.name,
                    status=status,
                    power_kw=p_kw,
                    effective_max_power_kw=eff_cap_kw,
                    total_facility_kw=round(p_kw * pue, 2),
                    utilization_percent=round(util * 100.0, 1),
                    cpu_cores_used=hourly_rack_cpu[r.id][h],
                    gpu_count_used=hourly_rack_gpu[r.id][h],
                    memory_gb_used=hourly_rack_mem[r.id][h],
                    inlet_temp_c=inlet,
                    exhaust_temp_c=exhaust,
                    thermal_throttled=throttled,
                    in_maintenance=in_maint,
                    active_job_ids=hourly_rack_jobs[r.id][h],
                )
            )

        hourly_timeline.append(
            HourlyTimelinePoint(
                hour=h,
                carbon_intensity_g_kwh=carbon_profile.carbon_intensity_g_kwh[h],
                marginal_price_usd_mwh=carbon_profile.marginal_price_usd_mwh[h],
                facility_pue=pue,
                ambient_temp_c=ambient_curve[h],
                total_it_kw=round(total_it_kw, 2),
                total_facility_kw=round(total_it_kw * pue, 2),
                racks=rack_states,
            )
        )

    base_hourly_kw = {r.id: [0.0] * 24 for r in RACK_SPECS}
    for bp in baseline_placements:
        for h in bp.active_hours:
            base_hourly_kw[bp.rack_id][h] += bp.job.power_kw
    base_hourly_pue = [
        compute_hourly_pue(
            h,
            sum(base_hourly_kw[r.id][h] for r in RACK_SPECS) / TOTAL_FACILITY_CAPACITY_KW,
            ambient_curve,
        )
        for h in range(24)
    ]

    scheduled_jobs: list[ScheduledJobOut] = []
    rack_co2_grams = {r.id: 0.0 for r in RACK_SPECS}
    rack_base_grams = {r.id: 0.0 for r in RACK_SPECS}
    rack_active_counts = {r.id: 0 for r in RACK_SPECS}
    rack_queued_counts = {r.id: 0 for r in RACK_SPECS}

    sla_met = 0
    for p in placements:
        bp = baseline_by_id[p.job.id]
        base_g = _job_co2_grams(p.job, bp.active_hours, carbon_profile, base_hourly_pue)
        opt_g = _job_co2_grams(p.job, p.active_hours, carbon_profile, hourly_pue)
        saved_g = round(base_g - opt_g, 2)

        rack_co2_grams[p.rack_id] += opt_g
        rack_base_grams[bp.rack_id] += base_g
        rack_active_counts[p.rack_id] += 1
        if p.start_hour > p.job.arrival_hour:
            rack_queued_counts[p.rack_id] += 1
        if p.end_hour <= p.job.deadline_hour:
            sla_met += 1

        scheduled_jobs.append(
            ScheduledJobOut(
                id=p.job.id,
                name=p.job.name,
                priority=p.job.priority,
                preemptible=p.job.preemptible,
                power_kw=p.job.power_kw,
                cpu_cores=p.job.cpu_cores,
                gpu_count=p.job.gpu_count,
                memory_gb=p.job.memory_gb,
                arrival_hour=p.job.arrival_hour,
                duration_hours=p.job.duration_hours,
                deadline_hour=p.job.deadline_hour,
                target_server_id=p.job.target_server_id,
                assigned_server_id=p.rack_id,
                scheduled_start_hour=p.start_hour,
                scheduled_end_hour=p.end_hour,
                active_hours=p.active_hours,
                baseline_co2_grams=base_g,
                optimized_co2_grams=opt_g,
                co2_saved_grams=saved_g,
                rationale=p.rationale,
            )
        )

    total_co2_kg = round(sum(j.optimized_co2_grams for j in scheduled_jobs) / 1000.0, 3)
    baseline_co2_kg = round(sum(j.baseline_co2_grams for j in scheduled_jobs) / 1000.0, 3)
    co2_saved_kg = round(baseline_co2_kg - total_co2_kg, 3)
    co2_saved_pct = (
        round((co2_saved_kg / baseline_co2_kg) * 100.0, 2) if baseline_co2_kg > 0 else 0.0
    )
    avg_pue = round(sum(hourly_pue) / 24.0, 4)
    sla_pct = round((sla_met / len(workloads)) * 100.0, 2) if workloads else 100.0

    per_rack_summary = [
        RackSummary(
            rack_id=r.id,
            rack_name=r.name,
            max_power_kw=r.max_power_kw,
            peak_kw=round(max(hourly_rack_kw[r.id]), 2),
            total_co2_kg=round(rack_co2_grams[r.id] / 1000.0, 3),
            baseline_co2_kg=round(rack_base_grams[r.id] / 1000.0, 3),
            co2_saved_kg=round((rack_base_grams[r.id] - rack_co2_grams[r.id]) / 1000.0, 3),
            active_job_count=rack_active_counts[r.id],
            queued_job_count=rack_queued_counts[r.id],
        )
        for r in RACK_SPECS
    ]

    summary = SimulationSummary(
        mode=mode,
        scenario=scenario,
        region=region,
        carbon_source=carbon_profile.source,
        ambient_source=ambient_source,
        total_co2_kg=total_co2_kg,
        baseline_co2_kg=baseline_co2_kg,
        co2_saved_kg=co2_saved_kg,
        co2_saved_percent=co2_saved_pct,
        average_pue=avg_pue,
        sla_compliance_percent=sla_pct,
        total_jobs=len(workloads),
        solver_time_ms=solver_time_ms,
    )

    return SimulateResponse(
        summary=summary,
        per_rack_summary=per_rack_summary,
        hourly_timeline=hourly_timeline,
        scheduled_jobs=scheduled_jobs,
    )


def run_benchmark(
    workloads: list[WorkloadOut],
    scenario: ScenarioType = "default",
    region: RegionType = "ap-south",
) -> list[BenchmarkResultItem]:
    """Compare Immediate, EDF, Greedy Carbon, and OR-Tools CP-SAT side-by-side."""
    algos: list[tuple[str, AlgorithmType, SimulationMode]] = [
        ("Immediate (Baseline)", "immediate", "baseline"),
        ("Earliest-Deadline-First (EDF)", "edf", "carbon_aware"),
        ("Greedy Carbon", "greedy_carbon", "carbon_aware"),
        ("OR-Tools CP-SAT", "cp_sat", "carbon_aware"),
    ]
    results: list[BenchmarkResultItem] = []
    for label, algo, mode in algos:
        sim = run_simulation(
            workloads=workloads,
            mode=mode,
            scenario=scenario,
            region=region,
            algorithm=algo,
        )
        results.append(
            BenchmarkResultItem(
                algorithm=label,
                total_co2_kg=sim.summary.total_co2_kg,
                co2_saved_kg=sim.summary.co2_saved_kg,
                co2_saved_percent=sim.summary.co2_saved_percent,
                average_pue=sim.summary.average_pue,
                sla_compliance_percent=sim.summary.sla_compliance_percent,
                solver_time_ms=sim.summary.solver_time_ms,
            )
        )
    return results
