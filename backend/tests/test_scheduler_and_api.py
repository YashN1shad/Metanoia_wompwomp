"""Tests for OR-Tools CP-SAT rack capacity, deadline rules, CO2 savings, and API routes."""

import unittest
from fastapi.testclient import TestClient

from app.data.seed_workloads import SEED_WORKLOADS
from app.main import app
from app.services.scheduler import run_benchmark, run_simulation
from app.services.thermal import RACK_MAP


class TestCarbonShiftScheduler(unittest.TestCase):
    def test_cp_sat_respects_rack_capacity_and_deadlines(self) -> None:
        result = run_simulation(SEED_WORKLOADS, mode="carbon_aware", scenario="default")
        self.assertEqual(len(result.scheduled_jobs), len(SEED_WORKLOADS))
        self.assertEqual(result.summary.sla_compliance_percent, 100.0)

        # Verify urgent & flexible window constraints
        for job in result.scheduled_jobs:
            if job.priority == "urgent":
                self.assertEqual(
                    job.scheduled_start_hour,
                    job.arrival_hour,
                    f"Urgent job {job.id} must start at arrival_hour",
                )
            else:
                self.assertGreaterEqual(job.scheduled_start_hour, job.arrival_hour)
                self.assertLessEqual(job.scheduled_end_hour, job.deadline_hour)

        # Verify no rack exceeds max_power_kw in any hour 0..23
        for hour_point in result.hourly_timeline:
            for rack_state in hour_point.racks:
                max_kw = RACK_MAP[rack_state.rack_id].max_power_kw
                self.assertLessEqual(
                    rack_state.power_kw,
                    max_kw + 1e-6,
                    f"Rack {rack_state.rack_id} exceeded capacity at hour {hour_point.hour}",
                )

    def test_cp_sat_saves_co2_over_baseline(self) -> None:
        for scenario in ("default", "solar_peak", "windy_night"):
            result = run_simulation(SEED_WORKLOADS, mode="carbon_aware", scenario=scenario)
            self.assertGreater(
                result.summary.co2_saved_kg,
                0.0,
                f"Expected positive CO2 savings for scenario={scenario}",
            )
            self.assertLess(result.summary.total_co2_kg, result.summary.baseline_co2_kg)

    def test_benchmark_returns_all_four_algorithms(self) -> None:
        results = run_benchmark(SEED_WORKLOADS, scenario="solar_peak", region="us-west")
        self.assertEqual(len(results), 4)
        names = [r.algorithm for r in results]
        self.assertIn("OR-Tools CP-SAT", names)
        self.assertIn("Immediate (Baseline)", names)


class TestCarbonShiftAPI(unittest.TestCase):
    def setUp(self) -> None:
        self.client = TestClient(app)

    def test_health_racks_scenarios_and_workloads(self) -> None:
        with self.client as client:
            h = client.get("/api/health")
            self.assertEqual(h.status_code, 200)
            self.assertTrue(h.json()["ortools_available"])

            racks = client.get("/api/racks")
            self.assertEqual(racks.status_code, 200)
            self.assertEqual(len(racks.json()), 6)

            scenarios = client.get("/api/carbon/scenarios?region=us-west")
            self.assertEqual(scenarios.status_code, 200)
            self.assertEqual(len(scenarios.json()["scenarios"]), 4)

            workloads = client.get("/api/workloads")
            self.assertEqual(workloads.status_code, 200)
            self.assertGreaterEqual(len(workloads.json()), 24)

    def test_simulate_and_benchmark_endpoints(self) -> None:
        with self.client as client:
            sim = client.post(
                "/api/simulate",
                json={"mode": "carbon_aware", "scenario": "default", "region": "us-west"},
            )
            self.assertEqual(sim.status_code, 200)
            body = sim.json()
            self.assertEqual(len(body["per_rack_summary"]), 6)
            self.assertEqual(len(body["hourly_timeline"]), 24)
            self.assertGreater(body["summary"]["co2_saved_kg"], 0.0)

            bench = client.post(
                "/api/benchmark",
                json={"scenario": "solar_peak", "region": "us-west"},
            )
            self.assertEqual(bench.status_code, 200)
            self.assertEqual(len(bench.json()["results"]), 4)


if __name__ == "__main__":
    unittest.main()
