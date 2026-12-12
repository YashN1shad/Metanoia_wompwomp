"""Tests for 8-rack OR-Tools CP-SAT, resource/thermal/maintenance limits, and API routes."""

import unittest
from fastapi.testclient import TestClient

from app.data.seed_workloads import SEED_WORKLOADS
from app.main import app
from app.schemas.workload import WorkloadOut
from app.services.scheduler import run_benchmark, run_simulation
from app.services.thermal import RACK_MAP


class TestCarbonShiftScheduler(unittest.TestCase):
    def test_cp_sat_respects_8_rack_resource_thermal_and_deadlines(self) -> None:
        result = run_simulation(SEED_WORKLOADS, mode="carbon_aware", scenario="default", region="ap-south")
        self.assertEqual(len(result.per_rack_summary), 8)
        self.assertEqual(len(result.scheduled_jobs), len(SEED_WORKLOADS))
        self.assertEqual(result.summary.sla_compliance_percent, 100.0)

        for job in result.scheduled_jobs:
            self.assertEqual(len(job.active_hours), job.duration_hours)
            if job.priority == "urgent":
                self.assertEqual(job.scheduled_start_hour, job.arrival_hour)
            else:
                self.assertGreaterEqual(min(job.active_hours), job.arrival_hour)
                self.assertLess(max(job.active_hours), job.deadline_hour)

        for hour_point in result.hourly_timeline:
            for rack_state in hour_point.racks:
                spec = RACK_MAP[rack_state.rack_id]
                self.assertLessEqual(rack_state.power_kw, rack_state.effective_max_power_kw + 1e-6)
                self.assertLessEqual(rack_state.cpu_cores_used, spec.max_cpu_cores)
                self.assertLessEqual(rack_state.gpu_count_used, spec.max_gpu_count)
                self.assertLessEqual(rack_state.memory_gb_used, spec.max_memory_gb)
                if rack_state.in_maintenance:
                    self.assertEqual(rack_state.power_kw, 0.0)

    def test_maintenance_override_blocks_rack_hours(self) -> None:
        jobs = [
            WorkloadOut(
                id="m-1",
                name="Maintenance Avoid Job",
                target_server_id=1,
                arrival_hour=10,
                duration_hours=2,
                deadline_hour=15,
                power_kw=20.0,
                cpu_cores=16,
                gpu_count=1,
                memory_gb=64,
                priority="flexible",
                preemptible=False,
            )
        ]
        result = run_simulation(
            jobs,
            mode="carbon_aware",
            scenario="default",
            region="ap-south",
            rack_maintenance={1: [10, 11, 12]},
        )
        placed = result.scheduled_jobs[0]
        self.assertTrue(all(h not in {10, 11, 12} for h in placed.active_hours))

    def test_cp_sat_saves_co2_over_baseline(self) -> None:
        for scenario in ("default", "solar_peak", "windy_night"):
            result = run_simulation(SEED_WORKLOADS, mode="carbon_aware", scenario=scenario, region="ap-south")
            self.assertGreater(result.summary.co2_saved_kg, 0.0)
            self.assertLess(result.summary.total_co2_kg, result.summary.baseline_co2_kg)

    def test_benchmark_returns_all_four_algorithms(self) -> None:
        results = run_benchmark(SEED_WORKLOADS, scenario="solar_peak", region="ap-south")
        self.assertEqual(len(results), 4)


class TestCarbonShiftAPI(unittest.TestCase):
    def setUp(self) -> None:
        self.client = TestClient(app)

    def test_health_racks_scenarios_and_workloads(self) -> None:
        with self.client as client:
            h = client.get("/api/health")
            self.assertEqual(h.status_code, 200)
            self.assertEqual(h.json()["racks"], 8)
            self.assertTrue(h.json()["ortools_available"])

            racks = client.get("/api/racks")
            self.assertEqual(racks.status_code, 200)
            self.assertEqual(len(racks.json()), 8)

            scenarios = client.get("/api/carbon/scenarios?region=ap-south")
            self.assertEqual(scenarios.status_code, 200)
            self.assertEqual(len(scenarios.json()["scenarios"]), 4)

            workloads = client.get("/api/workloads")
            self.assertEqual(workloads.status_code, 200)
            self.assertGreaterEqual(len(workloads.json()), 30)

    def test_simulate_and_benchmark_endpoints(self) -> None:
        with self.client as client:
            sim = client.post(
                "/api/simulate",
                json={"mode": "carbon_aware", "scenario": "default", "region": "ap-south"},
            )
            self.assertEqual(sim.status_code, 200)
            body = sim.json()
            self.assertEqual(len(body["per_rack_summary"]), 8)
            self.assertEqual(len(body["hourly_timeline"]), 24)
            self.assertGreater(body["summary"]["co2_saved_kg"], 0.0)

            bench = client.post(
                "/api/benchmark",
                json={"scenario": "solar_peak", "region": "ap-south"},
            )
            self.assertEqual(bench.status_code, 200)
            self.assertEqual(len(bench.json()["results"]), 4)

    def test_csv_upload_assigns_selected_rack(self) -> None:
        import uuid

        unique_name = f"Custom CSV Rack7 Job {uuid.uuid4().hex[:6]}"
        csv_content = (
            "name,arrival_hour,duration_hours,deadline_hour,power_kw,priority,preemptible\n"
            f"{unique_name},10,2,18,15.0,flexible,true\n"
        ).encode("utf-8")
        with self.client as client:
            res = client.post(
                "/api/workloads/upload?target_server_id=7",
                files={"file": ("rack7_jobs.csv", csv_content, "text/csv")},
            )
            self.assertEqual(res.status_code, 200)
            data = res.json()
            self.assertEqual(data["imported_count"], 1)
            self.assertEqual(data["workloads"][0]["target_server_id"], 7)

    def test_v1_modules_endpoints(self) -> None:
        with self.client as client:
            c_cur = client.get("/api/v1/carbon/current?region=ap-south")
            self.assertEqual(c_cur.status_code, 200)
            self.assertIn("data_type", c_cur.json())

            w_val = client.post(
                "/api/v1/workloads/validate",
                json=[{"id": "v1-test", "name": "Test", "arrival_hour": 2, "duration_hours": 2, "deadline_hour": 8, "power_kw": 12.0}],
            )
            self.assertEqual(w_val.status_code, 200)
            self.assertEqual(w_val.json()["valid_count"], 1)

            ai_removed = client.post("/api/v1/ai/chat", json={"message": "hello", "region": "ap-south"})
            self.assertEqual(ai_removed.status_code, 404)

            help_res = client.get("/api/v1/help/search?q=energymap")
            self.assertEqual(help_res.status_code, 200)
            self.assertGreaterEqual(len(help_res.json()), 1)

            tpls = client.get("/api/v1/reports/templates")
            self.assertEqual(tpls.status_code, 200)
            self.assertEqual(len(tpls.json()), 5)

            rep = client.post(
                "/api/v1/reports/generate",
                json={"title": "Test Report", "report_type": "complete_sustainability", "period": "daily", "region": "ap-south"},
            )
            self.assertEqual(rep.status_code, 200)
            rep_id = rep.json()["id"]
            self.assertIn("summary", rep.json())
            self.assertIn("methodology", rep.json())

            csv_dl = client.get(f"/api/v1/reports/{rep_id}/download?format=csv")
            self.assertEqual(csv_dl.status_code, 200)
            self.assertIn("Baseline CO2", csv_dl.text)

            xlsx_dl = client.get(f"/api/v1/reports/{rep_id}/download?format=xlsx")
            self.assertEqual(xlsx_dl.status_code, 200)
            self.assertGreater(len(xlsx_dl.content), 1000)

            del_rep = client.delete(f"/api/v1/reports/{rep_id}")
            self.assertEqual(del_rep.status_code, 200)

    def test_doc_intelligence_2_workflow(self) -> None:
        import uuid

        unique_name = f"NL ML Training {uuid.uuid4().hex[:6]}"
        md_bytes = (
            f"# Schedule\n"
            f"Run {unique_name} for 4 hours with 2 GPUs before 18:00.\n"
            f"id=WL-C1, name=ConflictJob, arrival_hour=2, duration_hours=2, deadline_hour=10, power_kw=12.0\n"
            f"id=WL-C2, name=ConflictJob, arrival_hour=2, duration_hours=2, deadline_hour=14, power_kw=12.0\n"
        ).encode("utf-8")

        with self.client as client:
            empty_res = client.post(
                "/api/v1/documents/upload",
                files={"file": ("empty.txt", b"", "text/plain")},
            )
            self.assertEqual(empty_res.status_code, 400)

            bad_ext = client.post(
                "/api/v1/documents/upload",
                files={"file": ("bad.exe", b"MZ", "application/octet-stream")},
            )
            self.assertEqual(bad_ext.status_code, 400)

            up = client.post(
                "/api/v1/documents/upload",
                files={"file": ("notes.md", md_bytes, "text/markdown")},
            )
            self.assertEqual(up.status_code, 200)
            body = up.json()
            doc_id = body["id"]
            self.assertEqual(body["extracted_count"], 3)
            self.assertEqual(body["items"][0]["status"], "missing_info")
            self.assertIn("power_kw", body["items"][0]["missing_fields"])
            self.assertTrue(any("Conflict" in w for w in body["warnings"]))

            prompt_res = client.post(f"/api/v1/documents/{doc_id}/generate-external-prompt")
            self.assertEqual(prompt_res.status_code, 200)
            self.assertIn("WorkloadIn", prompt_res.json()["prompt"])

            ext_json = client.post(
                f"/api/v1/documents/{doc_id}/import-json",
                json={
                    "raw_json": f'Here is the extracted JSON:\n```json\n{{"workloads": [{{"id": "ext-{uuid.uuid4().hex[:6]}", "name": "{unique_name}", "arrival_hour": 6, "duration_hours": 3, "deadline_hour": 16, "power_kw": 24.0, "gpu_count": 2, "priority": "flexible"}}]}}\n```\nHope this helps!'
                },
            )
            self.assertEqual(ext_json.status_code, 200)
            self.assertEqual(ext_json.json()["items"][0]["status"], "valid")

            bad_json = client.post(
                f"/api/v1/documents/{doc_id}/import-json",
                json={"raw_json": "not valid json at all"},
            )
            self.assertEqual(bad_json.status_code, 400)

            conf = client.post(f"/api/v1/documents/{doc_id}/confirm")
            self.assertEqual(conf.status_code, 200)
            self.assertEqual(conf.json()["imported_count"], 1)

            opt = client.post(f"/api/v1/documents/{doc_id}/optimize?region=ap-south")
            self.assertEqual(opt.status_code, 200)
            self.assertGreater(opt.json()["summary"]["co2_saved_kg"], 0.0)

            hist = client.get("/api/v1/documents/history")
            self.assertEqual(hist.status_code, 200)
            self.assertTrue(any(h["id"] == doc_id for h in hist.json()))


if __name__ == "__main__":
    unittest.main()
