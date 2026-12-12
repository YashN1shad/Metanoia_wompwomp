"""Versioned REST API (/api/v1) for CarbonShift modules."""

from __future__ import annotations

import csv
import io
import json
import uuid
from datetime import datetime, timezone
from typing import Any, Literal, Optional

from fastapi import APIRouter, Depends, File, HTTPException, Query, UploadFile
from fastapi.responses import JSONResponse, Response
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.config import get_settings
from app.models.db import (
    AuditLogORM,
    DocumentStagingORM,
    NotificationORM,
    OptimizationRunORM,
    ReportORM,
    TelemetrySnapshotORM,
    WorkloadORM,
    create_notification,
    get_db,
    log_audit,
    load_all_workloads,
)
from app.schemas.workload import (
    RegionType,
    ScenarioType,
    SimulateRequest,
    WorkloadIn,
    WorkloadOut,
)
from app.services.carbon import get_carbon_profile
from app.services.ingestion import (
    build_external_ai_prompt,
    deduplicate_workloads,
    extract_document_package,
    parse_external_ai_json,
    validate_staged_items,
)
from app.services.scheduler import is_ortools_available, run_benchmark, run_simulation
from app.services.thermal import RACK_SPECS, get_ambient_temp_curve, get_baseline_pue_curve

v1_router = APIRouter(prefix="/api/v1", tags=["CarbonShift v1"])


# ---------------------------------------------------------------------------
# A. Workload APIs
# ---------------------------------------------------------------------------


@v1_router.get("/workloads", response_model=list[WorkloadOut])
def v1_list_workloads(
    priority: Optional[str] = Query(default=None),
    rack_id: Optional[int] = Query(default=None, ge=1, le=8),
    search: Optional[str] = Query(default=None),
    db: Session = Depends(get_db),
) -> list[WorkloadOut]:
    items = load_all_workloads(db)
    if priority:
        items = [w for w in items if w.priority == priority]
    if rack_id is not None:
        items = [w for w in items if w.target_server_id == rack_id]
    if search:
        q = search.strip().lower()
        items = [w for w in items if q in w.name.lower() or q in w.id.lower()]
    return items


@v1_router.post("/workloads", response_model=WorkloadOut, status_code=201)
def v1_create_workload(payload: WorkloadIn, db: Session = Depends(get_db)) -> WorkloadOut:
    existing = db.query(WorkloadORM).filter(WorkloadORM.id == payload.id).first()
    if existing:
        raise HTTPException(status_code=409, detail=f"Workload '{payload.id}' already exists.")
    row = WorkloadORM(**payload.model_dump())
    db.add(row)
    log_audit(db, "create_workload", "workload", payload.id, f"Created {payload.name}")
    db.commit()
    return WorkloadOut(**payload.model_dump())


@v1_router.get("/workloads/{workload_id}", response_model=WorkloadOut)
def v1_get_workload(workload_id: str, db: Session = Depends(get_db)) -> WorkloadOut:
    row = db.query(WorkloadORM).filter(WorkloadORM.id == workload_id).first()
    if not row:
        raise HTTPException(status_code=404, detail="Workload not found.")
    return WorkloadOut(
        id=row.id,
        name=row.name,
        target_server_id=row.target_server_id,
        arrival_hour=row.arrival_hour,
        duration_hours=row.duration_hours,
        deadline_hour=row.deadline_hour,
        power_kw=row.power_kw,
        cpu_cores=row.cpu_cores,
        gpu_count=row.gpu_count,
        memory_gb=row.memory_gb,
        priority=row.priority,
        preemptible=bool(row.preemptible),
    )


@v1_router.put("/workloads/{workload_id}", response_model=WorkloadOut)
def v1_update_workload(
    workload_id: str,
    payload: WorkloadIn,
    db: Session = Depends(get_db),
) -> WorkloadOut:
    row = db.query(WorkloadORM).filter(WorkloadORM.id == workload_id).first()
    if not row:
        raise HTTPException(status_code=404, detail="Workload not found.")
    for k, v in payload.model_dump().items():
        if k != "id":
            setattr(row, k, v)
    log_audit(db, "update_workload", "workload", workload_id, f"Updated {payload.name}")
    db.commit()
    return WorkloadOut(**{**payload.model_dump(), "id": workload_id})


@v1_router.delete("/workloads/{workload_id}")
def v1_delete_workload(workload_id: str, db: Session = Depends(get_db)) -> dict[str, Any]:
    row = db.query(WorkloadORM).filter(WorkloadORM.id == workload_id).first()
    if not row:
        raise HTTPException(status_code=404, detail="Workload not found.")
    db.delete(row)
    log_audit(db, "delete_workload", "workload", workload_id, f"Deleted {row.name}")
    db.commit()
    return {"deleted": True, "id": workload_id}


@v1_router.post("/workloads/bulk")
def v1_bulk_create_workloads(
    workloads: list[WorkloadIn],
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    existing = load_all_workloads(db)
    accepted, skipped = deduplicate_workloads(workloads, existing)
    for w in accepted:
        db.add(WorkloadORM(**w.model_dump()))
    log_audit(db, "bulk_import", "workload", None, f"Imported {len(accepted)}, skipped {skipped}")
    db.commit()
    return {"imported_count": len(accepted), "skipped_duplicates": skipped, "workloads": accepted}


@v1_router.post("/workloads/validate")
def v1_validate_workloads(workloads: list[dict[str, Any]]) -> dict[str, Any]:
    valid: list[WorkloadIn] = []
    errors: list[dict[str, Any]] = []
    for idx, raw in enumerate(workloads):
        try:
            valid.append(WorkloadIn(**raw))
        except Exception as exc:
            errors.append({"index": idx, "error": str(exc)})
    return {"valid_count": len(valid), "error_count": len(errors), "errors": errors}


@v1_router.get("/workloads/{workload_id}/history")
def v1_workload_history(workload_id: str, db: Session = Depends(get_db)) -> list[dict[str, Any]]:
    logs = (
        db.query(AuditLogORM)
        .filter(AuditLogORM.entity_type == "workload", AuditLogORM.entity_id == workload_id)
        .order_by(AuditLogORM.created_at.desc())
        .all()
    )
    return [
        {
            "id": l.id,
            "action": l.action,
            "actor": l.actor,
            "details": l.details,
            "created_at": l.created_at.isoformat() if l.created_at else None,
        }
        for l in logs
    ]


# ---------------------------------------------------------------------------
# B. Carbon Intelligence APIs
# ---------------------------------------------------------------------------


def _carbon_data_type(source: str) -> str:
    if source.startswith("energymap_live") or source.startswith("electricity_maps_live"):
        return "measured"
    if "fallback" in source:
        return "simulated_fallback"
    return "simulated"


@v1_router.get("/carbon/current")
def v1_carbon_current(
    region: RegionType = Query(default="ap-south"),
    scenario: ScenarioType = Query(default="default"),
) -> dict[str, Any]:
    profile = get_carbon_profile(scenario=scenario, region=region)
    hour = datetime.now(timezone.utc).hour
    current_val = profile.carbon_intensity_g_kwh[hour]
    return {
        "region": region,
        "scenario": scenario,
        "hour_utc": hour,
        "carbon_intensity_g_kwh": current_val,
        "marginal_price_usd_mwh": profile.marginal_price_usd_mwh[hour],
        "unit": "gCO2eq/kWh",
        "source": profile.source,
        "data_type": _carbon_data_type(profile.source),
        "fallback_active": not profile.source.endswith("_live") and "live" not in profile.source,
        "retrieved_at_utc": datetime.now(timezone.utc).isoformat(),
    }


@v1_router.get("/carbon/forecast")
def v1_carbon_forecast(
    region: RegionType = Query(default="ap-south"),
    scenario: ScenarioType = Query(default="default"),
) -> dict[str, Any]:
    profile = get_carbon_profile(scenario=scenario, region=region)
    pue_curve = get_baseline_pue_curve()
    return {
        "region": region,
        "scenario": scenario,
        "unit": "gCO2eq/kWh",
        "source": profile.source,
        "data_type": _carbon_data_type(profile.source),
        "fallback_active": "live" not in profile.source,
        "retrieved_at_utc": datetime.now(timezone.utc).isoformat(),
        "hourly": [
            {
                "hour": h,
                "carbon_intensity_g_kwh": profile.carbon_intensity_g_kwh[h],
                "marginal_price_usd_mwh": profile.marginal_price_usd_mwh[h],
                "baseline_pue": pue_curve[h],
            }
            for h in range(24)
        ],
    }


@v1_router.get("/carbon/history")
def v1_carbon_history(region: RegionType = Query(default="ap-south")) -> dict[str, Any]:
    profile = get_carbon_profile(scenario="default", region=region)
    return {
        "region": region,
        "unit": "gCO2eq/kWh",
        "source": profile.source,
        "data_type": _carbon_data_type(profile.source),
        "hours": [
            {"hour": h, "carbon_intensity_g_kwh": profile.carbon_intensity_g_kwh[h]}
            for h in range(24)
        ],
    }


@v1_router.get("/carbon/regions")
def v1_carbon_regions() -> list[dict[str, Any]]:
    regions: list[tuple[RegionType, str, str]] = [
        ("ap-south", "India Southern Grid / Bengaluru (IN-SO)", "energymap.in / IN-SO"),
        ("us-west", "US West (Oregon)", "Regional Profile"),
        ("eu-north", "EU North (Nordics)", "Regional Profile"),
    ]
    out = []
    for code, name, provider in regions:
        prof = get_carbon_profile(scenario="default", region=code)
        vals = prof.carbon_intensity_g_kwh
        out.append(
            {
                "region": code,
                "name": name,
                "provider_hint": provider,
                "source": prof.source,
                "data_type": _carbon_data_type(prof.source),
                "avg_intensity_g_kwh": round(sum(vals) / len(vals), 1),
                "min_intensity_g_kwh": min(vals),
                "max_intensity_g_kwh": max(vals),
            }
        )
    return out


@v1_router.get("/carbon/sources")
def v1_carbon_sources() -> dict[str, Any]:
    settings = get_settings()
    return {
        "providers": [
            {
                "id": "energymap",
                "name": "India Energy Atlas (energymap.in)",
                "configured": bool(settings.energymap_api_key),
                "state_filter": settings.energymap_state or "all-india",
                "cache_ttl_seconds": settings.live_cache_ttl_seconds,
            },
            {
                "id": "electricity_maps",
                "name": "Electricity Maps",
                "configured": bool(settings.electricity_maps_api_key),
                "zone": settings.electricity_maps_zone,
            },
            {
                "id": "open_meteo",
                "name": "Open-Meteo Ambient Weather (PUE)",
                "configured": settings.open_meteo_enabled,
                "coordinates": {"lat": settings.open_meteo_lat, "lon": settings.open_meteo_lon},
            },
        ]
    }


@v1_router.get("/carbon/health")
def v1_carbon_health() -> dict[str, Any]:
    settings = get_settings()
    prof = get_carbon_profile(scenario="default", region="ap-south")
    return {
        "status": "ok",
        "energymap_configured": bool(settings.energymap_api_key),
        "active_source_ap_south": prof.source,
        "data_type": _carbon_data_type(prof.source),
        "checked_at_utc": datetime.now(timezone.utc).isoformat(),
    }


# ---------------------------------------------------------------------------
# C & D. Optimizer & Schedule APIs
# ---------------------------------------------------------------------------


@v1_router.post("/optimizer/run")
def v1_optimizer_run(payload: SimulateRequest, db: Session = Depends(get_db)) -> dict[str, Any]:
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
    db.add(TelemetrySnapshotORM(run_id=run_row.id, payload_json=json.dumps(result.model_dump())))
    log_audit(
        db,
        "run_optimization",
        "optimization_run",
        str(run_row.id),
        f"Mode={payload.mode}, saved={result.summary.co2_saved_kg}kg",
    )
    create_notification(
        db,
        "Optimization Completed",
        f"{payload.mode} run saved {result.summary.co2_saved_kg} kg CO2e ({result.summary.co2_saved_percent}%).",
        "success",
    )
    db.commit()
    return {"run_id": run_row.id, **result.model_dump()}


@v1_router.post("/optimizer/preview")
def v1_optimizer_preview(payload: SimulateRequest, db: Session = Depends(get_db)) -> dict[str, Any]:
    workloads = load_all_workloads(db)
    result = run_simulation(
        workloads=workloads,
        mode=payload.mode,
        scenario=payload.scenario,
        region=payload.region,
        rack_maintenance=payload.rack_maintenance,
    )
    return {"preview": True, **result.model_dump()}


@v1_router.get("/optimizer/results/{run_id}")
def v1_optimizer_result(run_id: int, db: Session = Depends(get_db)) -> dict[str, Any]:
    snap = db.query(TelemetrySnapshotORM).filter(TelemetrySnapshotORM.run_id == run_id).first()
    if not snap:
        raise HTTPException(status_code=404, detail="Optimization result not found.")
    return {"run_id": run_id, **json.loads(snap.payload_json)}


@v1_router.get("/optimizer/results/{run_id}/explanation")
def v1_optimizer_explanation(run_id: int, db: Session = Depends(get_db)) -> dict[str, Any]:
    snap = db.query(TelemetrySnapshotORM).filter(TelemetrySnapshotORM.run_id == run_id).first()
    if not snap:
        raise HTTPException(status_code=404, detail="Optimization result not found.")
    data = json.loads(snap.payload_json)
    return {
        "run_id": run_id,
        "summary": data.get("summary"),
        "explanations": [
            {
                "id": j["id"],
                "name": j["name"],
                "rack_id": j["assigned_server_id"],
                "start_hour": j["scheduled_start_hour"],
                "end_hour": j["scheduled_end_hour"],
                "co2_saved_kg": round(j.get("co2_saved_grams", 0.0) / 1000.0, 3),
                "rationale": j["rationale"],
            }
            for j in data.get("scheduled_jobs", [])
        ],
    }


@v1_router.post("/optimizer/validate")
def v1_optimizer_validate(db: Session = Depends(get_db)) -> dict[str, Any]:
    workloads = load_all_workloads(db)
    invalid = [
        {"id": w.id, "reason": "deadline_hour < arrival_hour + duration_hours"}
        for w in workloads
        if w.deadline_hour < w.arrival_hour + w.duration_hours
    ]
    return {
        "ortools_available": is_ortools_available(),
        "total_workloads": len(workloads),
        "infeasible_count": len(invalid),
        "infeasible": invalid,
    }


@v1_router.get("/optimizer/history")
def v1_optimizer_history(db: Session = Depends(get_db)) -> list[dict[str, Any]]:
    runs = db.query(OptimizationRunORM).order_by(OptimizationRunORM.created_at.desc()).limit(30).all()
    return [
        {
            "id": r.id,
            "mode": r.mode,
            "scenario": r.scenario,
            "region": r.region,
            "total_co2_kg": r.total_co2_kg,
            "baseline_co2_kg": r.baseline_co2_kg,
            "co2_saved_kg": r.co2_saved_kg,
            "co2_saved_percent": r.co2_saved_percent,
            "average_pue": r.average_pue,
            "solver_time_ms": r.solver_time_ms,
            "created_at": r.created_at.isoformat() if r.created_at else None,
        }
        for r in runs
    ]


@v1_router.post("/optimizer/scenarios")
def v1_optimizer_scenarios(
    scenario: ScenarioType = Query(default="default"),
    region: RegionType = Query(default="ap-south"),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    workloads = load_all_workloads(db)
    results = run_benchmark(workloads=workloads, scenario=scenario, region=region)
    return {"scenario": scenario, "region": region, "results": [r.model_dump() for r in results]}


@v1_router.get("/schedules")
def v1_list_schedules(db: Session = Depends(get_db)) -> list[dict[str, Any]]:
    return v1_optimizer_history(db)


@v1_router.get("/schedules/{run_id}")
def v1_get_schedule(run_id: int, db: Session = Depends(get_db)) -> dict[str, Any]:
    return v1_optimizer_result(run_id, db)


@v1_router.get("/schedules/{run_id}/timeline")
def v1_get_schedule_timeline(run_id: int, db: Session = Depends(get_db)) -> list[dict[str, Any]]:
    data = v1_optimizer_result(run_id, db)
    return data.get("hourly_timeline", [])


@v1_router.get("/schedules/{run_id}/baseline")
def v1_get_schedule_baseline(run_id: int, db: Session = Depends(get_db)) -> dict[str, Any]:
    data = v1_optimizer_result(run_id, db)
    return {"run_id": run_id, "baseline_co2_kg": data["summary"]["baseline_co2_kg"]}


@v1_router.get("/schedules/{run_id}/optimized")
def v1_get_schedule_optimized(run_id: int, db: Session = Depends(get_db)) -> dict[str, Any]:
    data = v1_optimizer_result(run_id, db)
    return {
        "run_id": run_id,
        "total_co2_kg": data["summary"]["total_co2_kg"],
        "co2_saved_kg": data["summary"]["co2_saved_kg"],
        "scheduled_jobs": data.get("scheduled_jobs", []),
    }


# ---------------------------------------------------------------------------
# E. Digital Twin APIs
# ---------------------------------------------------------------------------


@v1_router.get("/digital-twin/overview")
def v1_twin_overview(
    region: RegionType = Query(default="ap-south"),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    workloads = load_all_workloads(db)
    sim = run_simulation(workloads=workloads, mode="carbon_aware", scenario="default", region=region)
    ambient, weather_src = get_ambient_temp_curve()
    return {
        "simulated_facility": True,
        "summary": sim.summary.model_dump(),
        "racks": [r.model_dump() for r in sim.per_rack_summary],
        "weather_source": weather_src,
        "ambient_temp_c_24h": ambient,
    }


@v1_router.get("/digital-twin/racks")
def v1_twin_racks() -> list[dict[str, Any]]:
    return [r.model_dump() for r in RACK_SPECS]


@v1_router.get("/digital-twin/racks/{rack_id}")
def v1_twin_rack_detail(rack_id: int, db: Session = Depends(get_db)) -> dict[str, Any]:
    rack = next((r for r in RACK_SPECS if r.id == rack_id), None)
    if not rack:
        raise HTTPException(status_code=404, detail="Rack not found.")
    workloads = [w for w in load_all_workloads(db) if w.target_server_id == rack_id]
    return {"rack": rack.model_dump(), "assigned_workloads": [w.model_dump() for w in workloads]}


@v1_router.get("/digital-twin/servers")
def v1_twin_servers() -> list[dict[str, Any]]:
    return [r.model_dump() for r in RACK_SPECS]


@v1_router.get("/digital-twin/telemetry")
def v1_twin_telemetry(db: Session = Depends(get_db)) -> list[dict[str, Any]]:
    workloads = load_all_workloads(db)
    sim = run_simulation(workloads=workloads, mode="carbon_aware", scenario="default", region="ap-south")
    return [t.model_dump() for t in sim.hourly_timeline]


@v1_router.get("/digital-twin/workload-allocation")
def v1_twin_allocation(db: Session = Depends(get_db)) -> list[dict[str, Any]]:
    workloads = load_all_workloads(db)
    sim = run_simulation(workloads=workloads, mode="carbon_aware", scenario="default", region="ap-south")
    return [j.model_dump() for j in sim.scheduled_jobs]


# ---------------------------------------------------------------------------
# F. Document Intelligence APIs (Staged Preview -> Edit -> Confirm)
# ---------------------------------------------------------------------------


@v1_router.get("/documents/history")
def v1_document_history(db: Session = Depends(get_db)) -> list[dict[str, Any]]:
    rows = db.query(DocumentStagingORM).order_by(DocumentStagingORM.created_at.desc()).limit(30).all()
    return [
        {
            "id": r.id,
            "filename": r.filename,
            "file_type": r.file_type,
            "status": r.status,
            "extraction_method": r.extraction_method,
            "extracted_count": len(json.loads(r.extracted_json or "[]")),
            "imported_count": r.imported_count,
            "warnings": json.loads(r.warnings_json or "[]"),
            "created_at": r.created_at.isoformat() if r.created_at else None,
        }
        for r in rows
    ]


@v1_router.post("/documents/upload")
async def v1_document_upload(
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    filename = file.filename or "upload.txt"
    ext = filename.rsplit(".", 1)[-1].lower() if "." in filename else "txt"
    if ext not in {"csv", "json", "xml", "md", "markdown", "txt", "xlsx", "docx", "pdf", "pptx"}:
        raise HTTPException(status_code=400, detail=f"Unsupported file extension '.{ext}'.")

    content = await file.read()
    max_upload_bytes = 10 * 1024 * 1024
    if len(content) > max_upload_bytes:
        raise HTTPException(status_code=413, detail="Uploaded file exceeds 10 MB limit.")
    try:
        pkg = extract_document_package(filename, content)
    except Exception as exc:
        raise HTTPException(status_code=400, detail=f"Extraction failed: {exc}") from exc

    existing = load_all_workloads(db)
    staged_items, doc_warnings = validate_staged_items(pkg["items"], existing)

    doc_id = f"doc-{uuid.uuid4().hex[:8]}"
    row = DocumentStagingORM(
        id=doc_id,
        filename=filename,
        file_type=ext,
        status="preview_ready",
        extraction_method="structured_and_nl_parser",
        imported_count=0,
        raw_text=pkg["raw_text"],
        extracted_json=json.dumps(staged_items),
        warnings_json=json.dumps(doc_warnings),
    )
    db.add(row)
    log_audit(db, "upload_document", "document", doc_id, f"Uploaded {filename} ({len(staged_items)} rows)")
    db.commit()

    return {
        "id": doc_id,
        "filename": filename,
        "file_type": ext,
        "file_size_bytes": len(content),
        "status": "preview_ready",
        "extracted_count": len(staged_items),
        "raw_text_excerpt": pkg["raw_text"][:2000],
        "warnings": doc_warnings,
        "items": staged_items,
    }


@v1_router.get("/documents/{doc_id}/status")
def v1_document_status(doc_id: str, db: Session = Depends(get_db)) -> dict[str, Any]:
    row = db.query(DocumentStagingORM).filter(DocumentStagingORM.id == doc_id).first()
    if not row:
        raise HTTPException(status_code=404, detail="Document not found.")
    return {"id": row.id, "filename": row.filename, "status": row.status}


@v1_router.post("/documents/{doc_id}/extract")
def v1_document_extract(doc_id: str, db: Session = Depends(get_db)) -> dict[str, Any]:
    return v1_document_preview(doc_id, db)


@v1_router.get("/documents/{doc_id}/preview")
def v1_document_preview(doc_id: str, db: Session = Depends(get_db)) -> dict[str, Any]:
    row = db.query(DocumentStagingORM).filter(DocumentStagingORM.id == doc_id).first()
    if not row:
        raise HTTPException(status_code=404, detail="Document not found.")
    return {
        "id": row.id,
        "filename": row.filename,
        "file_type": row.file_type,
        "status": row.status,
        "extraction_method": row.extraction_method,
        "raw_text_excerpt": (row.raw_text or "")[:2000],
        "warnings": json.loads(row.warnings_json),
        "items": json.loads(row.extracted_json),
    }


@v1_router.put("/documents/{doc_id}/preview")
def v1_document_update_preview(
    doc_id: str,
    items: list[dict[str, Any]],
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    row = db.query(DocumentStagingORM).filter(DocumentStagingORM.id == doc_id).first()
    if not row:
        raise HTTPException(status_code=404, detail="Document not found.")
    validated, doc_warnings = validate_staged_items(items, load_all_workloads(db))
    row.extracted_json = json.dumps(validated)
    row.warnings_json = json.dumps(doc_warnings)
    db.commit()
    return {"id": row.id, "updated_count": len(validated), "warnings": doc_warnings, "items": validated}


@v1_router.post("/documents/{doc_id}/validate")
def v1_document_validate(
    doc_id: str,
    items: list[dict[str, Any]],
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    return v1_document_update_preview(doc_id, items, db)


class ExternalPromptRequest(BaseModel):
    pasted_text: Optional[str] = None


@v1_router.post("/documents/{doc_id}/generate-external-prompt")
def v1_document_external_prompt(
    doc_id: str,
    payload: Optional[ExternalPromptRequest] = None,
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    if doc_id == "paste":
        text = (payload.pasted_text if payload else "") or ""
        return {
            "id": "paste",
            "filename": "pasted-document.txt",
            "prompt": build_external_ai_prompt("pasted-document.txt", text),
        }
    row = db.query(DocumentStagingORM).filter(DocumentStagingORM.id == doc_id).first()
    if not row:
        raise HTTPException(status_code=404, detail="Document not found.")
    text = (payload.pasted_text if payload and payload.pasted_text else row.raw_text) or ""
    return {
        "id": row.id,
        "filename": row.filename,
        "prompt": build_external_ai_prompt(row.filename, text),
    }


class ImportJsonRequest(BaseModel):
    raw_json: str = Field(..., min_length=2)


@v1_router.post("/documents/{doc_id}/import-json")
def v1_document_import_json(
    doc_id: str,
    payload: ImportJsonRequest,
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    try:
        parsed_items, ai_warnings = parse_external_ai_json(payload.raw_json)
    except Exception as exc:
        raise HTTPException(status_code=400, detail=f"Invalid external AI JSON: {exc}") from exc

    validated, doc_warnings = validate_staged_items(parsed_items, load_all_workloads(db))
    all_warnings = sorted(set([*ai_warnings, *doc_warnings]))

    if doc_id == "paste":
        doc_id = f"doc-{uuid.uuid4().hex[:8]}"
        row = DocumentStagingORM(
            id=doc_id,
            filename="external-ai-json.json",
            file_type="json",
            status="preview_ready",
            extraction_method="external_ai_json",
            imported_count=0,
            raw_text=payload.raw_json[:25000],
            extracted_json=json.dumps(validated),
            warnings_json=json.dumps(all_warnings),
        )
        db.add(row)
    else:
        row = db.query(DocumentStagingORM).filter(DocumentStagingORM.id == doc_id).first()
        if not row:
            raise HTTPException(status_code=404, detail="Document not found.")
        row.extraction_method = "external_ai_json"
        row.extracted_json = json.dumps(validated)
        row.warnings_json = json.dumps(all_warnings)

    db.commit()
    return {
        "id": doc_id,
        "filename": row.filename,
        "status": row.status,
        "warnings": all_warnings,
        "items": validated,
    }


@v1_router.post("/documents/{doc_id}/confirm")
def v1_document_confirm(doc_id: str, db: Session = Depends(get_db)) -> dict[str, Any]:
    row = db.query(DocumentStagingORM).filter(DocumentStagingORM.id == doc_id).first()
    if not row:
        raise HTTPException(status_code=404, detail="Document not found.")
    items = json.loads(row.extracted_json)
    included_raw = [item for item in items if item.get("include", True)]

    valid_models: list[WorkloadIn] = []
    rejected: list[dict[str, Any]] = []
    for item in included_raw:
        try:
            valid_models.append(WorkloadIn(**{k: v for k, v in item.items() if k in WorkloadIn.model_fields}))
        except Exception as exc:
            rejected.append({"name": item.get("name"), "reason": str(exc)})

    existing = load_all_workloads(db)
    accepted, skipped = deduplicate_workloads(valid_models, existing)
    for w in accepted:
        db.add(WorkloadORM(**w.model_dump()))
    row.status = "imported"
    row.imported_count = (row.imported_count or 0) + len(accepted)
    log_audit(db, "confirm_document", "document", doc_id, f"Imported {len(accepted)} workloads from {row.filename}")
    create_notification(
        db,
        "Document Workloads Imported",
        f"Imported {len(accepted)} workloads from {row.filename}.",
        "success",
    )
    db.commit()
    return {
        "id": doc_id,
        "status": "imported",
        "imported_count": len(accepted),
        "skipped_duplicates": skipped,
        "rejected_count": len(rejected),
        "rejected": rejected,
        "created_ids": [w.id for w in accepted],
    }


@v1_router.post("/documents/{doc_id}/optimize")
def v1_document_optimize(
    doc_id: str,
    region: RegionType = Query(default="ap-south"),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    row = db.query(DocumentStagingORM).filter(DocumentStagingORM.id == doc_id).first()
    if not row:
        raise HTTPException(status_code=404, detail="Document not found.")
    workloads = load_all_workloads(db)
    result = run_simulation(workloads=workloads, mode="carbon_aware", scenario="default", region=region)
    log_audit(db, "optimize_document", "document", doc_id, f"Saved {result.summary.co2_saved_kg} kg CO2e")
    db.commit()
    return {"document_id": doc_id, **result.model_dump()}


@v1_router.delete("/documents/{doc_id}")
def v1_document_delete(doc_id: str, db: Session = Depends(get_db)) -> dict[str, Any]:
    row = db.query(DocumentStagingORM).filter(DocumentStagingORM.id == doc_id).first()
    if not row:
        raise HTTPException(status_code=404, detail="Document not found.")
    db.delete(row)
    db.commit()
    return {"deleted": True, "id": doc_id}


# ---------------------------------------------------------------------------
# G. Analytics & Report Generator APIs
# ---------------------------------------------------------------------------


@v1_router.get("/analytics/overview")
def v1_analytics_overview(db: Session = Depends(get_db)) -> dict[str, Any]:
    workloads = load_all_workloads(db)
    sim = run_simulation(workloads=workloads, mode="carbon_aware", scenario="default", region="ap-south")
    runs = db.query(OptimizationRunORM).order_by(OptimizationRunORM.created_at.desc()).limit(10).all()
    return {
        "summary": sim.summary.model_dump(),
        "total_workloads": len(workloads),
        "total_energy_kwh": round(sum(w.power_kw * w.duration_hours for w in workloads), 2),
        "recent_runs": [
            {
                "id": r.id,
                "mode": r.mode,
                "co2_saved_kg": r.co2_saved_kg,
                "co2_saved_percent": r.co2_saved_percent,
                "created_at": r.created_at.isoformat() if r.created_at else None,
            }
            for r in runs
        ],
    }


@v1_router.get("/analytics/emissions")
def v1_analytics_emissions(db: Session = Depends(get_db)) -> dict[str, Any]:
    workloads = load_all_workloads(db)
    sim = run_simulation(workloads=workloads, mode="carbon_aware", scenario="default", region="ap-south")
    return {
        "baseline_co2_kg": sim.summary.baseline_co2_kg,
        "optimized_co2_kg": sim.summary.total_co2_kg,
        "co2_saved_kg": sim.summary.co2_saved_kg,
        "hourly_timeline": [h.model_dump() for h in sim.hourly_timeline],
    }


@v1_router.get("/analytics/energy")
def v1_analytics_energy(db: Session = Depends(get_db)) -> dict[str, Any]:
    workloads = load_all_workloads(db)
    return {
        "total_energy_kwh": round(sum(w.power_kw * w.duration_hours for w in workloads), 2),
        "by_priority": {
            "urgent_kwh": round(sum(w.power_kw * w.duration_hours for w in workloads if w.priority == "urgent"), 2),
            "flexible_kwh": round(sum(w.power_kw * w.duration_hours for w in workloads if w.priority == "flexible"), 2),
        },
    }


@v1_router.get("/analytics/workloads")
def v1_analytics_workloads(db: Session = Depends(get_db)) -> dict[str, Any]:
    workloads = load_all_workloads(db)
    return {
        "total": len(workloads),
        "urgent": sum(1 for w in workloads if w.priority == "urgent"),
        "flexible": sum(1 for w in workloads if w.priority == "flexible"),
        "preemptible": sum(1 for w in workloads if w.preemptible),
    }


@v1_router.get("/analytics/optimization")
def v1_analytics_optimization(db: Session = Depends(get_db)) -> dict[str, Any]:
    workloads = load_all_workloads(db)
    bench = run_benchmark(workloads=workloads, scenario="default", region="ap-south")
    return {"benchmark": [b.model_dump() for b in bench]}


ReportCategory = Literal[
    "carbon_impact",
    "workload_scheduling",
    "optimization_performance",
    "energy_consumption",
    "complete_sustainability",
]

_REPORT_TEMPLATES = [
    {
        "id": "carbon_impact",
        "name": "Carbon Impact Report",
        "description": "Estimated Scope 2 baseline vs. optimized CO2e, avoided emissions, carbon intensity trend, and provenance.",
    },
    {
        "id": "workload_scheduling",
        "name": "Workload Scheduling Report",
        "description": "Scheduled, deferred, urgent, and infeasible workloads, deadline compliance, and decision rationales.",
    },
    {
        "id": "optimization_performance",
        "name": "Optimization Performance Report",
        "description": "4-algorithm benchmark (Immediate, EDF, Greedy Carbon, OR-Tools CP-SAT), runtime, and savings.",
    },
    {
        "id": "energy_consumption",
        "name": "Energy Consumption Report",
        "description": "Total IT & facility energy (kWh), hourly load profile, PUE impact, and regional breakdown.",
    },
    {
        "id": "complete_sustainability",
        "name": "Complete Sustainability Report",
        "description": "Executive summary, all carbon/workload/energy/benchmark sections, and technical methodology appendix.",
    },
]


class GenerateReportRequest(BaseModel):
    title: str = "CarbonShift Sustainability Report"
    report_type: ReportCategory = "complete_sustainability"
    period: str = "24h-simulation"
    start_date: Optional[str] = None
    end_date: Optional[str] = None
    region: RegionType = "ap-south"
    include_charts: bool = True
    include_tables: bool = True
    include_explanations: bool = True
    include_methodology: bool = True
    include_executive_summary: bool = True


@v1_router.get("/reports/templates")
def v1_report_templates() -> list[dict[str, str]]:
    return _REPORT_TEMPLATES


@v1_router.get("/reports")
def v1_list_reports(db: Session = Depends(get_db)) -> list[dict[str, Any]]:
    rows = db.query(ReportORM).order_by(ReportORM.created_at.desc()).limit(30).all()
    out = []
    for r in rows:
        payload = json.loads(r.payload_json or "{}")
        out.append(
            {
                "id": r.id,
                "title": r.title,
                "period": r.period,
                "report_type": payload.get("report_type", "complete_sustainability"),
                "region": payload.get("region", "ap-south"),
                "status": "completed",
                "created_at": r.created_at.isoformat() if r.created_at else None,
            }
        )
    return out


@v1_router.post("/reports/generate")
def v1_generate_report(payload: GenerateReportRequest, db: Session = Depends(get_db)) -> dict[str, Any]:
    workloads = load_all_workloads(db)
    profile = get_carbon_profile(scenario="default", region=payload.region)
    sim = run_simulation(workloads=workloads, mode="carbon_aware", scenario="default", region=payload.region)
    bench = run_benchmark(workloads=workloads, scenario="default", region=payload.region)

    total_energy_kwh = round(sum(w.power_kw * w.duration_hours for w in workloads), 2)
    deferred_count = sum(1 for j in sim.scheduled_jobs if j.scheduled_start_hour != j.arrival_hour)
    urgent_count = sum(1 for w in workloads if w.priority == "urgent")
    flexible_count = sum(1 for w in workloads if w.priority == "flexible")
    infeasible_count = sum(1 for w in workloads if w.deadline_hour < w.arrival_hour + w.duration_hours)

    report_id = f"rep-{uuid.uuid4().hex[:8]}"
    data_type = _carbon_data_type(profile.source)
    body: dict[str, Any] = {
        "id": report_id,
        "title": payload.title,
        "report_type": payload.report_type,
        "period": payload.period,
        "start_date": payload.start_date,
        "end_date": payload.end_date,
        "region": payload.region,
        "status": "completed",
        "generated_at_utc": datetime.now(timezone.utc).isoformat(),
        "provenance": {
            "carbon_source": profile.source,
            "data_type": data_type,
            "ambient_source": sim.summary.ambient_source,
        },
        "executive_summary": (
            f"Under the {payload.region} grid profile ({profile.source}, classified as {data_type}), "
            f"CarbonShift scheduled {len(workloads)} workloads ({total_energy_kwh} kWh IT demand). "
            f"Estimated baseline emissions were {sim.summary.baseline_co2_kg:.2f} kg CO2e vs. "
            f"{sim.summary.total_co2_kg:.2f} kg CO2e optimized — an estimated {sim.summary.co2_saved_kg:.2f} kg CO2e "
            f"({sim.summary.co2_saved_percent:.1f}%) avoided under the selected baseline and scheduling assumptions."
        )
        if payload.include_executive_summary
        else None,
        "summary": sim.summary.model_dump(),
        "workload_stats": {
            "total": len(workloads),
            "urgent": urgent_count,
            "flexible": flexible_count,
            "deferred": deferred_count,
            "infeasible": infeasible_count,
            "total_energy_kwh": total_energy_kwh,
        },
        "per_rack_summary": [r.model_dump() for r in sim.per_rack_summary] if payload.include_tables else [],
        "scheduled_jobs": [j.model_dump() for j in sim.scheduled_jobs] if payload.include_tables else [],
        "hourly_timeline": [h.model_dump() for h in sim.hourly_timeline] if payload.include_charts else [],
        "benchmark": [b.model_dump() for b in bench] if payload.include_tables else [],
        "methodology": (
            "Scope 2 CO2e (kg) = sum(power_kw * PUE_h * carbon_intensity_g_kwh) / 1000. "
            "Urgent workloads execute immediately at arrival_hour; flexible workloads are shifted via OR-Tools CP-SAT "
            "subject to deadlines, rack power/CPU/GPU/memory caps, thermal limits, and maintenance windows."
        )
        if payload.include_methodology
        else None,
        "limitations": [
            "Avoided emissions represent estimated reductions under the selected baseline and scheduling assumptions, not certified carbon offsets or carbon neutrality.",
            f"Carbon data classification for this run: {data_type}. Multi-day historical records are limited to the active 24h profile unless persisted runs accumulate.",
        ],
    }
    db.add(ReportORM(id=report_id, title=payload.title, period=payload.period, payload_json=json.dumps(body)))
    log_audit(db, "generate_report", "report", report_id, f"Generated {payload.report_type} report")
    db.commit()
    return body


@v1_router.get("/reports/{report_id}")
def v1_get_report(report_id: str, db: Session = Depends(get_db)) -> dict[str, Any]:
    row = db.query(ReportORM).filter(ReportORM.id == report_id).first()
    if not row:
        raise HTTPException(status_code=404, detail="Report not found.")
    return json.loads(row.payload_json)


@v1_router.get("/reports/{report_id}/preview")
def v1_preview_report(report_id: str, db: Session = Depends(get_db)) -> dict[str, Any]:
    return v1_get_report(report_id, db)


@v1_router.get("/reports/{report_id}/download")
def v1_download_report(
    report_id: str,
    format: Literal["json", "csv", "xlsx"] = Query(default="json"),
    db: Session = Depends(get_db),
) -> Response:
    data = v1_get_report(report_id, db)
    if format == "csv":
        buf = io.StringIO()
        writer = csv.writer(buf)
        writer.writerow(["ID", "Name", "Rack", "Start Hour", "End Hour", "Power (kW)", "Baseline CO2 (g)", "Optimized CO2 (g)", "CO2 Saved (g)", "Rationale"])
        for j in data.get("scheduled_jobs", []):
            writer.writerow([
                j["id"],
                j["name"],
                f"Rack {j['assigned_server_id']:02d}",
                j["scheduled_start_hour"],
                j["scheduled_end_hour"],
                j["power_kw"],
                j["baseline_co2_grams"],
                j["optimized_co2_grams"],
                j["co2_saved_grams"],
                j["rationale"],
            ])
        return Response(
            content=buf.getvalue(),
            media_type="text/csv",
            headers={"Content-Disposition": f'attachment; filename="{report_id}.csv"'},
        )

    if format == "xlsx":
        import openpyxl

        wb = openpyxl.Workbook()
        ws_sum = wb.active
        ws_sum.title = "Executive Summary"
        ws_sum.append(["Metric", "Value"])
        ws_sum.append(["Title", data.get("title")])
        ws_sum.append(["Report Type", data.get("report_type")])
        ws_sum.append(["Region", data.get("region")])
        ws_sum.append(["Carbon Source", data.get("provenance", {}).get("carbon_source")])
        ws_sum.append(["Data Type", data.get("provenance", {}).get("data_type")])
        s = data.get("summary", {})
        ws_sum.append(["Baseline CO2 (kg)", s.get("baseline_co2_kg")])
        ws_sum.append(["Optimized CO2 (kg)", s.get("total_co2_kg")])
        ws_sum.append(["CO2 Avoided (kg)", s.get("co2_saved_kg")])
        ws_sum.append(["Reduction (%)", s.get("co2_saved_percent")])

        ws_jobs = wb.create_sheet("Workloads")
        ws_jobs.append(["ID", "Name", "Rack", "Start", "End", "Power (kW)", "CO2 Saved (g)", "Rationale"])
        for j in data.get("scheduled_jobs", []):
            ws_jobs.append([
                j["id"],
                j["name"],
                j["assigned_server_id"],
                j["scheduled_start_hour"],
                j["scheduled_end_hour"],
                j["power_kw"],
                j["co2_saved_grams"],
                j["rationale"],
            ])

        ws_carbon = wb.create_sheet("Carbon & Energy 24h")
        ws_carbon.append(["Hour", "Carbon Intensity (gCO2/kWh)", "Price ($/MWh)", "PUE", "Total IT (kW)"])
        for h in data.get("hourly_timeline", []):
            ws_carbon.append([h["hour"], h["carbon_intensity_g_kwh"], h["marginal_price_usd_mwh"], h["facility_pue"], h["total_it_kw"]])

        out_bytes = io.BytesIO()
        wb.save(out_bytes)
        return Response(
            content=out_bytes.getvalue(),
            media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            headers={"Content-Disposition": f'attachment; filename="{report_id}.xlsx"'},
        )

    return JSONResponse(
        content=data,
        headers={"Content-Disposition": f'attachment; filename="{report_id}.json"'},
    )


@v1_router.delete("/reports/{report_id}")
def v1_delete_report(report_id: str, db: Session = Depends(get_db)) -> dict[str, Any]:
    row = db.query(ReportORM).filter(ReportORM.id == report_id).first()
    if not row:
        raise HTTPException(status_code=404, detail="Report not found.")
    db.delete(row)
    db.commit()
    return {"deleted": True, "id": report_id}


# ---------------------------------------------------------------------------
# I. Help Centre APIs
# ---------------------------------------------------------------------------

_HELP_ARTICLES = [
    {
        "slug": "carbon-aware-scheduling-overview",
        "category": "Getting Started",
        "title": "How CarbonShift Schedules Flexible Workloads",
        "summary": "Understand how OR-Tools CP-SAT shifts deferrable jobs into low-carbon grid windows.",
        "content": (
            "CarbonShift separates urgent workloads (executed immediately) from flexible workloads. "
            "For flexible jobs, the CP-SAT solver minimizes sum(power_kw * PUE * carbon_intensity) "
            "subject to arrival_hour, deadline_hour, rack power/CPU/GPU/memory caps, and thermal limits."
        ),
    },
    {
        "slug": "energymap-in-live-integration",
        "category": "Carbon Intelligence",
        "title": "Connecting Live India Grid Data from energymap.in",
        "summary": "Configure ENERGYMAP_API_KEY in backend/.env for live Indian grid carbon intensity.",
        "content": (
            "Set ENERGYMAP_API_KEY in backend/.env. On Free tier, leave ENERGYMAP_STATE blank for All-India "
            "intensity; on Institutional+ tiers, set ENERGYMAP_STATE=karnataka. Responses are cached hourly."
        ),
    },
    {
        "slug": "document-intelligence-pipeline",
        "category": "Document Intelligence",
        "title": "Importing Workloads from CSV, XLSX, DOCX, or PDF",
        "summary": "Upload workload sheets, review extracted rows and warnings, and confirm import.",
        "content": (
            "Uploaded files are parsed into a staging preview first. CarbonShift flags missing fields and "
            "potential duplicates without auto-importing until you explicitly confirm."
        ),
    },
]


@v1_router.get("/help/categories")
def v1_help_categories() -> list[str]:
    return sorted({a["category"] for a in _HELP_ARTICLES})


@v1_router.get("/help/articles")
def v1_help_articles(category: Optional[str] = Query(default=None)) -> list[dict[str, str]]:
    if category:
        return [a for a in _HELP_ARTICLES if a["category"].lower() == category.lower()]
    return _HELP_ARTICLES


@v1_router.get("/help/articles/{slug}")
def v1_help_article_detail(slug: str) -> dict[str, str]:
    art = next((a for a in _HELP_ARTICLES if a["slug"] == slug), None)
    if not art:
        raise HTTPException(status_code=404, detail="Article not found.")
    return art


@v1_router.get("/help/search")
def v1_help_search(q: str = Query(default="")) -> list[dict[str, str]]:
    needle = q.strip().lower()
    if not needle:
        return _HELP_ARTICLES
    return [
        a
        for a in _HELP_ARTICLES
        if needle in a["title"].lower() or needle in a["summary"].lower() or needle in a["content"].lower()
    ]


@v1_router.post("/help/feedback")
def v1_help_feedback(payload: dict[str, Any]) -> dict[str, Any]:
    return {"received": True, "slug": payload.get("slug"), "helpful": bool(payload.get("helpful", True))}


# ---------------------------------------------------------------------------
# J. Notifications & Audit Logs
# ---------------------------------------------------------------------------


@v1_router.get("/notifications")
def v1_list_notifications(db: Session = Depends(get_db)) -> list[dict[str, Any]]:
    rows = db.query(NotificationORM).order_by(NotificationORM.created_at.desc()).limit(30).all()
    return [
        {
            "id": n.id,
            "title": n.title,
            "message": n.message,
            "level": n.level,
            "is_read": bool(n.is_read),
            "created_at": n.created_at.isoformat() if n.created_at else None,
        }
        for n in rows
    ]


@v1_router.post("/notifications/{notif_id}/read")
def v1_mark_notification_read(notif_id: int, db: Session = Depends(get_db)) -> dict[str, Any]:
    row = db.query(NotificationORM).filter(NotificationORM.id == notif_id).first()
    if not row:
        raise HTTPException(status_code=404, detail="Notification not found.")
    row.is_read = True
    db.commit()
    return {"id": notif_id, "is_read": True}


@v1_router.get("/audit-logs")
def v1_list_audit_logs(db: Session = Depends(get_db)) -> list[dict[str, Any]]:
    rows = db.query(AuditLogORM).order_by(AuditLogORM.created_at.desc()).limit(50).all()
    return [
        {
            "id": a.id,
            "action": a.action,
            "actor": a.actor,
            "entity_type": a.entity_type,
            "entity_id": a.entity_id,
            "details": a.details,
            "created_at": a.created_at.isoformat() if a.created_at else None,
        }
        for a in rows
    ]
