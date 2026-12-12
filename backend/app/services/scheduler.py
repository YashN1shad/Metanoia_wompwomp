"""Mathematical (OR-Tools CP-SAT) and Heuristic Workload Schedulers."""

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
    AMBIENT_TEMP_C,
    RACK_MAP,
    RACK_SPECS,
    TOTAL_FACILITY_CAPACITY_KW,
    classify_rack_status,
    compute_hourly_pue,
    compute_rack_temperatures,
    get_baseline_pue_curve,
)

AlgorithmType = Literal["immediate", "edf", "greedy_carbon", "cp_sat"]


@dataclass
class _Placement:
    job: WorkloadOut
    rack_id: int
    start_hour: int
    end_hour: int
    rationale: str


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
    start_hour: int,
    carbon_profile: CarbonProfile,
    pue_curve: list[float],
) -> float:
    """Compute Scope 2 CO2 emissions in grams for a job placement."""
    total_grams = 0.0
    for h in range(start_hour, start_hour + job.duration_hours):
        ci = carbon_profile.carbon_intensity_g_kwh[h]
        pue = pue_curve[h]
        total_grams += job.power_kw * pue * ci
    return round(total_grams, 2)


def _schedule_immediate(workloads: list[WorkloadOut]) -> list[_Placement]:
    """Baseline Mode: run every job immediately at arrival_hour on its target rack."""
    placements: list[_Placement] = []
    for idx, job in enumerate(workloads):
        rack_id = job.target_server_id if job.target_server_id is not None else (idx % 6) + 1
        placements.append(
            _Placement(
                job=job,
                rack_id=rack_id,
                start_hour=job.arrival_hour,
                end_hour=job.arrival_hour + job.duration_hours,
                rationale=(
                    f"Baseline immediate execution at {job.arrival_hour:02d}:00 "
                    f"on Server Rack {rack_id:02d} without carbon-aware shifting."
                ),
            )
        )
    return placements


def _can_fit(
    rack_load: dict[int, list[float]],
    rack_id: int,
    start_hour: int,
    duration_hours: int,
    power_kw: float,
) -> bool:
    max_kw = RACK_MAP[rack_id].max_power_kw
    return all(
        rack_load[rack_id][h] + power_kw <= max_kw + 1e-6
        for h in range(start_hour, start_hour + duration_hours)
    )


def _commit_load(
    rack_load: dict[int, list[float]],
    rack_id: int,
    start_hour: int,
    duration_hours: int,
    power_kw: float,
) -> None:
    for h in range(start_hour, start_hour + duration_hours):
        rack_load[rack_id][h] += power_kw


def _schedule_edf(workloads: list[WorkloadOut]) -> list[_Placement]:
    """Earliest-Deadline-First greedy scheduler respecting rack power caps."""
    rack_load = {r.id: [0.0] * 24 for r in RACK_SPECS}
    ordered = sorted(
        workloads,
        key=lambda j: (0 if j.priority == "urgent" else 1, j.deadline_hour, j.arrival_hour),
    )
    placements: list[_Placement] = []
    for idx, job in enumerate(ordered):
        candidate_racks = (
            [job.target_server_id] if job.target_server_id is not None else list(range(1, 7))
        )
        max_start = (
            job.arrival_hour
            if job.priority == "urgent"
            else job.deadline_hour - job.duration_hours
        )
        chosen: tuple[int, int] | None = None
        for t in range(job.arrival_hour, max_start + 1):
            for r in candidate_racks:
                if _can_fit(rack_load, r, t, job.duration_hours, job.power_kw):
                    chosen = (r, t)
                    break
            if chosen is not None:
                break

        if chosen is None:
            r = candidate_racks[0]
            t = job.arrival_hour
        else:
            r, t = chosen

        _commit_load(rack_load, r, t, job.duration_hours, job.power_kw)
        placements.append(
            _Placement(
                job=job,
                rack_id=r,
                start_hour=t,
                end_hour=t + job.duration_hours,
                rationale=(
                    f"EDF scheduled at {t:02d}:00 on Server Rack {r:02d} "
                    f"(deadline {job.deadline_hour:02d}:00)."
                ),
            )
        )
    return placements


def _schedule_greedy_carbon(
    workloads: list[WorkloadOut],
    carbon_profile: CarbonProfile,
    pue_curve: list[float],
) -> list[_Placement]:
    """Greedy Carbon: places each flexible job in its lowest-carbon valid window."""
    rack_load = {r.id: [0.0] * 24 for r in RACK_SPECS}
    ordered = sorted(
        workloads,
        key=lambda j: (0 if j.priority == "urgent" else 1, -j.power_kw * j.duration_hours),
    )
    placements: list[_Placement] = []
    for job in ordered:
        candidate_racks = (
            [job.target_server_id] if job.target_server_id is not None else list(range(1, 7))
        )
        max_start = (
            job.arrival_hour
            if job.priority == "urgent"
            else job.deadline_hour - job.duration_hours
        )

        best_choice: tuple[float, int, int] | None = None
        for t in range(job.arrival_hour, max_start + 1):
            co2 = _job_co2_grams(job, t, carbon_profile, pue_curve)
            for r in candidate_racks:
                if _can_fit(rack_load, r, t, job.duration_hours, job.power_kw):
                    if best_choice is None or co2 < best_choice[0]:
                        best_choice = (co2, r, t)

        if best_choice is None:
            r = candidate_racks[0]
            t = job.arrival_hour
        else:
            _, r, t = best_choice

        _commit_load(rack_load, r, t, job.duration_hours, job.power_kw)
        placements.append(
            _Placement(
                job=job,
                rack_id=r,
                start_hour=t,
                end_hour=t + job.duration_hours,
                rationale=(
                    f"Greedy Carbon placed at {t:02d}:00 on Server Rack {r:02d} "
                    f"to target low-carbon grid window."
                ),
            )
        )
    return placements


def _schedule_cp_sat(
    workloads: list[WorkloadOut],
    carbon_profile: CarbonProfile,
    pue_curve: list[float],
) -> list[_Placement]:
    """Exact Google OR-Tools CP-SAT global multi-rack carbon & cost optimizer."""
    model = cp_model.CpModel()

    # Scale kW to integer tenths (0.1 kW precision) for CP-SAT
    SCALE_KW = 10
    start_vars: dict[tuple[int, int, int], cp_model.IntVar] = {}
    active_at_hour: dict[tuple[int, int], list[tuple[int, cp_model.IntVar]]] = {
        (r.id, h): [] for r in RACK_SPECS for h in range(24)
    }

    objective_terms: list[cp_model.LinearExpr] = []

    for j_idx, job in enumerate(workloads):
        candidate_racks = (
            [job.target_server_id] if job.target_server_id is not None else list(range(1, 7))
        )
        max_start = (
            job.arrival_hour
            if job.priority == "urgent"
            else job.deadline_hour - job.duration_hours
        )
        job_choices: list[cp_model.IntVar] = []
        kw_scaled = max(1, int(round(job.power_kw * SCALE_KW)))

        for r in candidate_racks:
            for t in range(job.arrival_hour, max_start + 1):
                var = model.NewBoolVar(f"x_{j_idx}_r{r}_t{t}")
                start_vars[(j_idx, r, t)] = var
                job_choices.append(var)

                # Carbon + small electricity cost tie-breaker
                window_cost = 0.0
                for h in range(t, t + job.duration_hours):
                    active_at_hour[(r, h)].append((kw_scaled, var))
                    ci = carbon_profile.carbon_intensity_g_kwh[h]
                    price = carbon_profile.marginal_price_usd_mwh[h]
                    pue = pue_curve[h]
                    window_cost += job.power_kw * pue * ci + 0.05 * job.power_kw * price

                objective_terms.append(int(round(window_cost * 100)) * var)

        model.AddExactlyOne(job_choices)

    # Hard rack power capacity constraints across all 6 racks and 24 hours
    for r in RACK_SPECS:
        cap_scaled = int(round(r.max_power_kw * SCALE_KW))
        for h in range(24):
            terms = active_at_hour[(r.id, h)]
            if terms:
                model.Add(sum(kw * var for kw, var in terms) <= cap_scaled)

    model.Minimize(sum(objective_terms))

    solver = cp_model.CpSolver()
    solver.parameters.max_time_in_seconds = 5.0
    status = solver.Solve(model)

    if status not in (cp_model.OPTIMAL, cp_model.FEASIBLE):
        # Fallback to Greedy Carbon if an infeasible custom upload occurs
        return _schedule_greedy_carbon(workloads, carbon_profile, pue_curve)

    placements: list[_Placement] = []
    for j_idx, job in enumerate(workloads):
        chosen_r = job.target_server_id or 1
        chosen_t = job.arrival_hour
        for (idx, r, t), var in start_vars.items():
            if idx == j_idx and solver.Value(var) == 1:
                chosen_r = r
                chosen_t = t
                break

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
                f"(already optimal within [{job.arrival_hour:02d}:00, {job.deadline_hour:02d}:00])."
            )

        placements.append(
            _Placement(
                job=job,
                rack_id=chosen_r,
                start_hour=chosen_t,
                end_hour=chosen_t + job.duration_hours,
                rationale=rationale,
            )
        )
    return placements


def run_simulation(
    workloads: list[WorkloadOut],
    mode: SimulationMode = "carbon_aware",
    scenario: ScenarioType = "default",
    region: RegionType = "us-west",
    algorithm: AlgorithmType | None = None,
) -> SimulateResponse:
    """Run a full 24-hour, 6-rack simulation and return telemetry + KPIs."""
    carbon_profile = get_carbon_profile(scenario=scenario, region=region)
    ref_pue = get_baseline_pue_curve()

    baseline_placements = _schedule_immediate(workloads)
    baseline_by_id = {p.job.id: p for p in baseline_placements}

    chosen_algo: AlgorithmType = algorithm or ("immediate" if mode == "baseline" else "cp_sat")

    t0 = time.perf_counter()
    if chosen_algo == "immediate":
        placements = baseline_placements
    elif chosen_algo == "edf":
        placements = _schedule_edf(workloads)
    elif chosen_algo == "greedy_carbon":
        placements = _schedule_greedy_carbon(workloads, carbon_profile, ref_pue)
    else:
        placements = _schedule_cp_sat(workloads, carbon_profile, ref_pue)
    solver_time_ms = round((time.perf_counter() - t0) * 1000.0, 2)

    # Build hourly rack power & active job maps
    hourly_rack_kw: dict[int, list[float]] = {r.id: [0.0] * 24 for r in RACK_SPECS}
    hourly_rack_jobs: dict[int, list[list[str]]] = {
        r.id: [[] for _ in range(24)] for r in RACK_SPECS
    }
    hourly_queued_racks: dict[int, set[int]] = {h: set() for h in range(24)}

    for p in placements:
        for h in range(p.start_hour, p.end_hour):
            hourly_rack_kw[p.rack_id][h] += p.job.power_kw
            hourly_rack_jobs[p.rack_id][h].append(p.job.id)
        for h in range(p.job.arrival_hour, p.start_hour):
            hourly_queued_racks[h].add(p.rack_id)

    # Compute dynamic hourly facility PUE
    hourly_pue: list[float] = []
    hourly_timeline: list[HourlyTimelinePoint] = []
    for h in range(24):
        total_it_kw = sum(hourly_rack_kw[r.id][h] for r in RACK_SPECS)
        facility_util = total_it_kw / TOTAL_FACILITY_CAPACITY_KW
        pue = compute_hourly_pue(h, facility_util)
        hourly_pue.append(pue)

        rack_states: list[HourlyRackState] = []
        for r in RACK_SPECS:
            p_kw = round(hourly_rack_kw[r.id][h], 2)
            util = min(1.0, p_kw / r.max_power_kw)
            inlet, exhaust = compute_rack_temperatures(h, util)
            status = classify_rack_status(
                p_kw, r.max_power_kw, has_queued_jobs=(r.id in hourly_queued_racks[h])
            )
            rack_states.append(
                HourlyRackState(
                    rack_id=r.id,
                    rack_name=r.name,
                    status=status,
                    power_kw=p_kw,
                    total_facility_kw=round(p_kw * pue, 2),
                    utilization_percent=round(util * 100.0, 1),
                    inlet_temp_c=inlet,
                    exhaust_temp_c=exhaust,
                    active_job_ids=hourly_rack_jobs[r.id][h],
                )
            )

        hourly_timeline.append(
            HourlyTimelinePoint(
                hour=h,
                carbon_intensity_g_kwh=carbon_profile.carbon_intensity_g_kwh[h],
                marginal_price_usd_mwh=carbon_profile.marginal_price_usd_mwh[h],
                facility_pue=pue,
                ambient_temp_c=AMBIENT_TEMP_C[h],
                total_it_kw=round(total_it_kw, 2),
                total_facility_kw=round(total_it_kw * pue, 2),
                racks=rack_states,
            )
        )

    # Compute baseline hourly PUE for fair baseline CO2 comparison
    base_hourly_kw: dict[int, list[float]] = {r.id: [0.0] * 24 for r in RACK_SPECS}
    for bp in baseline_placements:
        for h in range(bp.start_hour, bp.end_hour):
            base_hourly_kw[bp.rack_id][h] += bp.job.power_kw
    base_hourly_pue = [
        compute_hourly_pue(
            h, sum(base_hourly_kw[r.id][h] for r in RACK_SPECS) / TOTAL_FACILITY_CAPACITY_KW
        )
        for h in range(24)
    ]

    # Per-job emissions & SLA compliance
    scheduled_jobs: list[ScheduledJobOut] = []
    rack_co2_grams: dict[int, float] = {r.id: 0.0 for r in RACK_SPECS}
    rack_base_grams: dict[int, float] = {r.id: 0.0 for r in RACK_SPECS}
    rack_active_counts: dict[int, int] = {r.id: 0 for r in RACK_SPECS}
    rack_queued_counts: dict[int, int] = {r.id: 0 for r in RACK_SPECS}

    sla_met = 0
    for p in placements:
        bp = baseline_by_id[p.job.id]
        base_g = _job_co2_grams(p.job, bp.start_hour, carbon_profile, base_hourly_pue)
        opt_g = _job_co2_grams(p.job, p.start_hour, carbon_profile, hourly_pue)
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
                power_kw=p.job.power_kw,
                arrival_hour=p.job.arrival_hour,
                duration_hours=p.job.duration_hours,
                deadline_hour=p.job.deadline_hour,
                target_server_id=p.job.target_server_id,
                assigned_server_id=p.rack_id,
                scheduled_start_hour=p.start_hour,
                scheduled_end_hour=p.end_hour,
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
    region: RegionType = "us-west",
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
