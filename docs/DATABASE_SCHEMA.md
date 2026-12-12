# CarbonShift — Database Schema

SQLite database (`backend/carbonshift.db`) managed via SQLAlchemy (`backend/app/models/db.py`).

- **`workloads`**: `id` (PK), `name`, `target_server_id`, `arrival_hour`, `duration_hours`, `deadline_hour`, `power_kw`, `cpu_cores`, `gpu_count`, `memory_gb`, `priority`, `preemptible`, `created_at`
- **`optimization_runs`**: `id` (PK), `mode`, `scenario`, `region`, `total_co2_kg`, `baseline_co2_kg`, `co2_saved_kg`, `co2_saved_percent`, `average_pue`, `solver_time_ms`, `created_at`
- **`telemetry_snapshots`**: `id` (PK), `run_id` (indexed), `payload_json`, `created_at`
- **`document_stagings`**: `id` (PK), `filename`, `file_type`, `status`, `extracted_json`, `warnings_json`, `created_at`
- **`ai_conversations`**: `id` (PK), `title`, `messages_json`, `created_at`, `updated_at`
- **`reports`**: `id` (PK), `title`, `period`, `payload_json`, `created_at`
- **`notifications`**: `id` (PK), `title`, `message`, `level`, `is_read`, `created_at`
- **`audit_logs`**: `id` (PK), `action`, `actor`, `entity_type`, `entity_id`, `details`, `created_at`
