"""SQLite persistence with SQLAlchemy for workloads, optimization runs, and telemetry."""

from datetime import datetime, timezone
from typing import Generator

from sqlalchemy import Boolean, Column, DateTime, Float, Integer, String, Text, create_engine, inspect
from sqlalchemy.orm import Session, declarative_base, sessionmaker

from app.config import get_settings
from app.data.seed_workloads import SEED_WORKLOADS
from app.schemas.workload import WorkloadOut

settings = get_settings()

engine = create_engine(
    settings.database_url,
    connect_args={"check_same_thread": False} if settings.database_url.startswith("sqlite") else {},
)
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
Base = declarative_base()


class WorkloadORM(Base):
    __tablename__ = "workloads"

    id = Column(String, primary_key=True, index=True)
    name = Column(String, nullable=False)
    target_server_id = Column(Integer, nullable=True)
    arrival_hour = Column(Integer, nullable=False)
    duration_hours = Column(Integer, nullable=False)
    deadline_hour = Column(Integer, nullable=False)
    power_kw = Column(Float, nullable=False)
    cpu_cores = Column(Integer, nullable=False, default=4)
    gpu_count = Column(Integer, nullable=False, default=0)
    memory_gb = Column(Integer, nullable=False, default=16)
    priority = Column(String, nullable=False, default="flexible")
    preemptible = Column(Boolean, nullable=False, default=False)
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))


class OptimizationRunORM(Base):
    __tablename__ = "optimization_runs"

    id = Column(Integer, primary_key=True, autoincrement=True)
    mode = Column(String, nullable=False)
    scenario = Column(String, nullable=False)
    region = Column(String, nullable=False)
    total_co2_kg = Column(Float, nullable=False)
    baseline_co2_kg = Column(Float, nullable=False)
    co2_saved_kg = Column(Float, nullable=False)
    co2_saved_percent = Column(Float, nullable=False)
    average_pue = Column(Float, nullable=False)
    solver_time_ms = Column(Float, nullable=False)
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))


class TelemetrySnapshotORM(Base):
    __tablename__ = "telemetry_snapshots"

    id = Column(Integer, primary_key=True, autoincrement=True)
    run_id = Column(Integer, nullable=False, index=True)
    payload_json = Column(Text, nullable=False)
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))


class DocumentStagingORM(Base):
    __tablename__ = "document_stagings"

    id = Column(String, primary_key=True, index=True)
    filename = Column(String, nullable=False)
    file_type = Column(String, nullable=False)
    status = Column(String, nullable=False, default="preview_ready")
    extraction_method = Column(String, nullable=False, default="structured_parser")
    imported_count = Column(Integer, nullable=False, default=0)
    raw_text = Column(Text, nullable=False, default="")
    extracted_json = Column(Text, nullable=False, default="[]")
    warnings_json = Column(Text, nullable=False, default="[]")
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))


class AIConversationORM(Base):
    __tablename__ = "ai_conversations"

    id = Column(String, primary_key=True, index=True)
    title = Column(String, nullable=False)
    messages_json = Column(Text, nullable=False, default="[]")
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))
    updated_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))


class ReportORM(Base):
    __tablename__ = "reports"

    id = Column(String, primary_key=True, index=True)
    title = Column(String, nullable=False)
    period = Column(String, nullable=False, default="daily")
    payload_json = Column(Text, nullable=False, default="{}")
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))


class NotificationORM(Base):
    __tablename__ = "notifications"

    id = Column(Integer, primary_key=True, autoincrement=True)
    title = Column(String, nullable=False)
    message = Column(Text, nullable=False)
    level = Column(String, nullable=False, default="info")
    is_read = Column(Boolean, nullable=False, default=False)
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))


class AuditLogORM(Base):
    __tablename__ = "audit_logs"

    id = Column(Integer, primary_key=True, autoincrement=True)
    action = Column(String, nullable=False, index=True)
    actor = Column(String, nullable=False, default="operator")
    entity_type = Column(String, nullable=False)
    entity_id = Column(String, nullable=True)
    details = Column(Text, nullable=False, default="")
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))


def log_audit(
    db: Session,
    action: str,
    entity_type: str,
    entity_id: str | None = None,
    details: str = "",
    actor: str = "operator",
) -> None:
    db.add(
        AuditLogORM(
            action=action,
            actor=actor,
            entity_type=entity_type,
            entity_id=entity_id,
            details=details,
        )
    )


def create_notification(
    db: Session,
    title: str,
    message: str,
    level: str = "info",
) -> None:
    db.add(NotificationORM(title=title, message=message, level=level))


def init_db() -> None:
    """Create tables (migrating old schema if needed) and auto-seed the 8-rack queue."""
    inspector = inspect(engine)
    if "workloads" in inspector.get_table_names():
        existing_cols = {col["name"] for col in inspector.get_columns("workloads")}
        if "cpu_cores" not in existing_cols:
            Base.metadata.drop_all(bind=engine)

    Base.metadata.create_all(bind=engine)
    if "document_stagings" in inspector.get_table_names():
        doc_cols = {col["name"] for col in inspector.get_columns("document_stagings")}
        with engine.begin() as conn:
            if "extraction_method" not in doc_cols:
                conn.exec_driver_sql("ALTER TABLE document_stagings ADD COLUMN extraction_method VARCHAR NOT NULL DEFAULT 'structured_parser'")
            if "imported_count" not in doc_cols:
                conn.exec_driver_sql("ALTER TABLE document_stagings ADD COLUMN imported_count INTEGER NOT NULL DEFAULT 0")
            if "raw_text" not in doc_cols:
                conn.exec_driver_sql("ALTER TABLE document_stagings ADD COLUMN raw_text TEXT NOT NULL DEFAULT ''")
    with SessionLocal() as db:
        if db.query(WorkloadORM).count() == 0:
            for w in SEED_WORKLOADS:
                db.add(WorkloadORM(**w.model_dump()))
            db.commit()


def get_db() -> Generator[Session, None, None]:
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def load_all_workloads(db: Session) -> list[WorkloadOut]:
    rows = db.query(WorkloadORM).order_by(WorkloadORM.arrival_hour, WorkloadORM.id).all()
    return [
        WorkloadOut(
            id=r.id,
            name=r.name,
            target_server_id=r.target_server_id,
            arrival_hour=r.arrival_hour,
            duration_hours=r.duration_hours,
            deadline_hour=r.deadline_hour,
            power_kw=r.power_kw,
            cpu_cores=r.cpu_cores,
            gpu_count=r.gpu_count,
            memory_gb=r.memory_gb,
            priority=r.priority,
            preemptible=bool(r.preemptible),
        )
        for r in rows
    ]
