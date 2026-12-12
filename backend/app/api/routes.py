"""REST API endpoints for CarbonShift."""

import json
from typing import Optional

from fastapi import APIRouter, Depends, File, HTTPException, Query, Request, UploadFile
from sqlalchemy.orm import Session

from app.models.db import (
    OptimizationRunORM,
    TelemetrySnapshotORM,
    WorkloadORM,
    get_db,
    load_all_workloads,
)
from app.schemas.workload import (
    BenchmarkRequest,
    BenchmarkResponse,
    CarbonScenarioOut,
    CarbonScenariosResponse,
    RackSpec,
    RegionType,
    ScenarioType,
    SimulateRequest,
    SimulateResponse,
    UploadWorkloadsResponse,
    WorkloadIn,
    WorkloadOut,
)
from app.services.carbon import get_carbon_profile
from app.services.ingestion import deduplicate_workloads, parse_workload_bytes
from app.services.scheduler import is_ortools_available, run_benchmark, run_simulation
from app.services.thermal import RACK_SPECS, get_baseline_pue_curve

router = APIRouter(prefix="/api", tags=["CarbonShift"])


@router.get("/health", summary="Health check and OR-Tools solver status")
def health_check() -> dict[str, object]:
    """Return service health and Google OR-Tools CP-SAT availability."""
    return {
        "status": "ok",
        "service": "CarbonShift Backend",
        "racks": len(RACK_SPECS),
        "ortools_available": is_ortools_available(),
    }


@router.get("/racks", response_model=list[RackSpec], summary="List 8 physical server racks")
def get_racks() -> list[RackSpec]:
    """Return metadata, hardware caps, thermal thresholds, and maintenance windows for Racks 01–08."""
    return RACK_SPECS


@router.get(
    "/carbon/scenarios",
    response_model=CarbonScenariosResponse,
    summary="24-hour carbon intensity and PUE curves by scenario",
)
def get_carbon_scenarios(
    region: RegionType = Query(default="ap-south", description="Grid region"),
) -> CarbonScenariosResponse:
    """Return 24-hour carbon intensity (gCO2/kWh), marginal price, and reference PUE curves."""
    scenarios: list[ScenarioType] = ["default", "solar_peak", "windy_night", "high_carbon"]
    pue_curve = get_baseline_pue_curve()
    items = []
    for sc in scenarios:
        profile = get_carbon_profile(scenario=sc, region=region)
        items.append(
            CarbonScenarioOut(
                scenario=sc,
                region=region,
                source=profile.source,
                carbon_intensity_g_kwh=profile.carbon_intensity_g_kwh,
                marginal_price_usd_mwh=profile.marginal_price_usd_mwh,
                baseline_pue_curve=pue_curve,
            )
        )
    return CarbonScenariosResponse(region=region, scenarios=items)


@router.get("/workloads", response_model=list[WorkloadOut], summary="List active workload queue")
def list_workloads(db: Session = Depends(get_db)) -> list[WorkloadOut]:
    """Return all workloads currently persisted in SQLite (auto-seeded on first startup)."""
    return load_all_workloads(db)


@router.post(
    "/workloads/upload",
    response_model=UploadWorkloadsResponse,
    summary="Upload CSV/JSON/document files or JSON workload arrays",
)
async def upload_workloads(
    request: Request,
    file: Optional[UploadFile] = File(default=None),
    target_server_id: Optional[int] = Query(
        default=None,
        ge=1,
        le=8,
        description="Optional rack ID (1-8) to assign all uploaded workloads to",
    ),
    db: Session = Depends(get_db),
) -> UploadWorkloadsResponse:
    """Parse, validate, deduplicate, and persist uploaded workloads into SQLite."""
    incoming: list[WorkloadIn] = []

    if file is not None:
        content = await file.read()
        try:
            incoming = parse_workload_bytes(file.filename or "upload.txt", content)
        except Exception as exc:
            raise HTTPException(status_code=400, detail=f"Failed to parse file: {exc}") from exc
    else:
        content_type = request.headers.get("content-type", "")
        if "application/json" not in content_type:
            raise HTTPException(
                status_code=400,
                detail="Provide either a multipart 'file' upload or an 'application/json' body.",
            )
        try:
            body = await request.json()
            items = body if isinstance(body, list) else body.get("workloads", [body])
            incoming = [WorkloadIn(**item) for item in items]
        except Exception as exc:
            raise HTTPException(status_code=400, detail=f"Invalid JSON workload payload: {exc}") from exc

    if target_server_id is not None:
        for item in incoming:
            item.target_server_id = target_server_id

    existing = load_all_workloads(db)
    accepted, skipped = deduplicate_workloads(incoming, existing)

    for w in accepted:
        db.add(WorkloadORM(**w.model_dump()))
    db.commit()

    return UploadWorkloadsResponse(
        imported_count=len(accepted),
        skipped_duplicates=skipped,
        workloads=accepted,
    )


@router.post(
    "/simulate",
    response_model=SimulateResponse,
    summary="Run Baseline or Carbon-Aware (OR-Tools CP-SAT) 24-hour simulation",
)
def simulate(
    payload: SimulateRequest,
    db: Session = Depends(get_db),
) -> SimulateResponse:
    """Execute 24-hour scheduling across Server Rack 01-08 and persist telemetry snapshot."""
    workloads = load_all_workloads(db)
    result = run_simulation(
        workloads=workloads,
        mode=payload.mode,
        scenario=payload.scenario,
        region=payload.region,
        rack_maintenance=payload.rack_maintenance,
    )

    run_row = OptimizationRunORM(
        mode=result.summary.mode,
        scenario=result.summary.scenario,
        region=result.summary.region,
        total_co2_kg=result.summary.total_co2_kg,
        baseline_co2_kg=result.summary.baseline_co2_kg,
        co2_saved_kg=result.summary.co2_saved_kg,
        co2_saved_percent=result.summary.co2_saved_percent,
        average_pue=result.summary.average_pue,
        solver_time_ms=result.summary.solver_time_ms,
    )
    db.add(run_row)
    db.flush()

    snapshot = TelemetrySnapshotORM(
        run_id=run_row.id,
        payload_json=json.dumps(result.model_dump()),
    )
    db.add(snapshot)
    db.commit()

    return result


@router.post(
    "/benchmark",
    response_model=BenchmarkResponse,
    summary="Compare Immediate, EDF, Greedy Carbon, and OR-Tools CP-SAT side-by-side",
)
def benchmark(
    payload: BenchmarkRequest,
    db: Session = Depends(get_db),
) -> BenchmarkResponse:
    """Run all 4 scheduling algorithms on the active workload queue and compare KPIs."""
    workloads = load_all_workloads(db)
    results = run_benchmark(
        workloads=workloads,
        scenario=payload.scenario,
        region=payload.region,
    )
    return BenchmarkResponse(
        scenario=payload.scenario,
        region=payload.region,
        results=results,
    )
