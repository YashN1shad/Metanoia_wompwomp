# CarbonShift — Optimization Algorithm

Implemented in `backend/app/services/scheduler.py` using **Google OR-Tools CP-SAT** alongside `immediate`, `edf`, and `greedy_carbon` baselines.

## Objective & Emissions Formula
$$\text{CO}_2\text{ (kg)} = \frac{\sum_{h \in \text{active}} P_{\text{kW}} \times \text{PUE}_h \times \text{CI}_h}{1000}$$

## Hard Constraints
- **Arrival & Deadline:** Each job starts at or after `arrival_hour` and finishes by `deadline_hour`.
- **Priority / Non-Deferrable:** `urgent` jobs run immediately at `arrival_hour`.
- **Rack Capacity & Thermal:** Per-hour `power_kw`, `cpu_cores`, `gpu_count`, `memory_gb`, thermal power caps, and maintenance windows (`rack_maintenance`) are enforced across all 8 racks.
