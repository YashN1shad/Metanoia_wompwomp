"""Document & Workload Ingestion Service (CSV, JSON, MD, TXT, XLSX, DOCX, PDF)."""

import csv
import io
import json
import re
import uuid
from typing import Any

from app.schemas.workload import WorkloadIn, WorkloadOut


def _parse_bool(val: Any) -> bool:
    if isinstance(val, bool):
        return val
    return str(val).strip().lower() in ("true", "1", "yes", "y")


def _extract_hour(val: Any, default: int) -> int:
    if val is None or str(val).strip() == "":
        return default
    s = str(val).strip()
    if "T" in s:
        m = re.search(r"T(\d{2}):", s)
        if m:
            return int(m.group(1))
    return int(float(s))


def _normalize_row(raw: dict[str, Any]) -> WorkloadIn:
    """Normalize a raw dictionary into a validated WorkloadIn."""
    lowered = {str(k).strip().lower(): v for k, v in raw.items() if k is not None}

    name = str(
        lowered.get("name") or lowered.get("job_name") or lowered.get("workload_type") or "Imported Workload"
    ).strip()
    target_raw = lowered.get("target_server_id") or lowered.get("rack_id")
    target_server_id = (
        int(target_raw) if target_raw not in (None, "", "null", "None", "auto") else None
    )
    arrival_hour = _extract_hour(lowered.get("arrival_hour") or lowered.get("earliest_start_utc"), 0)
    duration_hours = int(float(lowered.get("duration_hours", 1)))
    deadline_raw = lowered.get("deadline_hour") or lowered.get("deadline_utc")
    deadline_hour = (
        _extract_hour(deadline_raw, min(24, arrival_hour + duration_hours))
        if deadline_raw is not None
        else min(24, arrival_hour + duration_hours)
    )
    if deadline_hour <= arrival_hour and deadline_hour == 23:
        deadline_hour = 24
    power_kw = float(lowered.get("power_kw") or lowered.get("power_demand_kw") or 20.0)
    cpu_cores = int(lowered.get("cpu_cores", 4))
    gpu_count = int(lowered.get("gpu_count", 0))
    memory_gb = int(lowered.get("memory_gb", 16))
    priority_raw = str(lowered.get("priority", "flexible")).strip().lower()
    priority = "urgent" if priority_raw == "urgent" else "flexible"
    preemptible = _parse_bool(lowered.get("preemptible", lowered.get("is_interruptible", False)))
    raw_id = lowered.get("id") or lowered.get("workload_id")
    job_id = str(raw_id).strip() if raw_id else f"job-{uuid.uuid4().hex[:8]}"

    return WorkloadIn(
        id=job_id,
        name=name,
        target_server_id=target_server_id,
        arrival_hour=arrival_hour,
        duration_hours=duration_hours,
        deadline_hour=deadline_hour,
        power_kw=power_kw,
        cpu_cores=cpu_cores,
        gpu_count=gpu_count,
        memory_gb=memory_gb,
        priority=priority,
        preemptible=preemptible,
    )


def _parse_text_lines(text: str) -> list[WorkloadIn]:
    """Parse structured key=value or JSON lines from TXT/MD/DOCX/PDF."""
    workloads: list[WorkloadIn] = []
    for line in text.splitlines():
        line = line.strip()
        if not line or line.startswith("#") or line.startswith("---"):
            continue
        if line.startswith("{") and line.endswith("}"):
            try:
                workloads.append(_normalize_row(json.loads(line)))
                continue
            except Exception:
                pass
        kv_matches = re.findall(r"(\w+)\s*[:=]\s*([^,;|]+)", line)
        if len(kv_matches) >= 3:
            raw = {k.strip(): v.strip() for k, v in kv_matches}
            try:
                workloads.append(_normalize_row(raw))
            except Exception:
                continue
    return workloads


def parse_workload_bytes(filename: str, content: bytes) -> list[WorkloadIn]:
    """Parse uploaded file bytes into validated WorkloadIn objects."""
    ext = filename.lower().rsplit(".", 1)[-1] if "." in filename else "txt"

    if ext == "json":
        data = json.loads(content.decode("utf-8"))
        items = data if isinstance(data, list) else data.get("workloads", [data])
        return [_normalize_row(item) for item in items]

    if ext == "csv":
        text = content.decode("utf-8-sig")
        reader = csv.DictReader(io.StringIO(text))
        return [_normalize_row(row) for row in reader]

    if ext == "xlsx":
        import openpyxl

        wb = openpyxl.load_workbook(io.BytesIO(content), read_only=True, data_only=True)
        ws = wb.active
        rows = list(ws.iter_rows(values_only=True))
        if not rows:
            return []
        headers = [str(h).strip() if h is not None else f"col_{i}" for i, h in enumerate(rows[0])]
        return [
            _normalize_row(dict(zip(headers, row)))
            for row in rows[1:]
            if any(cell is not None for cell in row)
        ]

    if ext == "docx":
        from docx import Document

        doc = Document(io.BytesIO(content))
        text = "\n".join(p.text for p in doc.paragraphs)
        return _parse_text_lines(text)

    if ext == "pdf":
        from pypdf import PdfReader

        reader = PdfReader(io.BytesIO(content))
        text = "\n".join(page.extract_text() or "" for page in reader.pages)
        return _parse_text_lines(text)

    return _parse_text_lines(content.decode("utf-8", errors="ignore"))


def deduplicate_workloads(
    incoming: list[WorkloadIn], existing: list[WorkloadOut]
) -> tuple[list[WorkloadOut], int]:
    """Deduplicate incoming workloads against existing ones by (name, arrival, duration)."""
    seen = {(w.name.lower(), w.arrival_hour, w.duration_hours) for w in existing}
    accepted: list[WorkloadOut] = []
    skipped = 0
    for item in incoming:
        key = (item.name.lower(), item.arrival_hour, item.duration_hours)
        if key in seen:
            skipped += 1
            continue
        seen.add(key)
        job_id = item.id or f"job-{uuid.uuid4().hex[:8]}"
        accepted.append(WorkloadOut(**item.model_dump(exclude={"id"}), id=job_id))
    return accepted, skipped
