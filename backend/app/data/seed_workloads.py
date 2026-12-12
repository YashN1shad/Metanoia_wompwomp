"""Default 30-job workload queue distributed across Server Rack 01 through Server Rack 08."""

from app.schemas.workload import WorkloadOut

SEED_WORKLOADS: list[WorkloadOut] = [
    # Rack 1: Low-Latency API & Real-Time Inference
    WorkloadOut(id="job-01", name="Realtime Fraud Inference API", target_server_id=1, arrival_hour=8, duration_hours=3, deadline_hour=11, power_kw=28.0, cpu_cores=32, gpu_count=2, memory_gb=128, priority="urgent", preemptible=False),
    WorkloadOut(id="job-02", name="Checkout Search Ranking", target_server_id=1, arrival_hour=17, duration_hours=3, deadline_hour=20, power_kw=32.0, cpu_cores=40, gpu_count=1, memory_gb=128, priority="urgent", preemptible=False),
    WorkloadOut(id="job-03", name="Embedding Index Refresh", target_server_id=1, arrival_hour=6, duration_hours=2, deadline_hour=16, power_kw=24.0, cpu_cores=24, gpu_count=1, memory_gb=96, priority="flexible", preemptible=True),
    WorkloadOut(id="job-04", name="Voice Stream ASR Gateway", target_server_id=1, arrival_hour=18, duration_hours=2, deadline_hour=20, power_kw=22.0, cpu_cores=24, gpu_count=1, memory_gb=64, priority="urgent", preemptible=False),

    # Rack 2: LLM Training & Distributed GPU Compute
    WorkloadOut(id="job-05", name="LLM Fine-Tune LoRA Epoch", target_server_id=2, arrival_hour=6, duration_hours=4, deadline_hour=18, power_kw=52.0, cpu_cores=32, gpu_count=8, memory_gb=384, priority="flexible", preemptible=True),
    WorkloadOut(id="job-06", name="Vision Transformer Eval", target_server_id=2, arrival_hour=7, duration_hours=3, deadline_hour=17, power_kw=36.0, cpu_cores=24, gpu_count=4, memory_gb=256, priority="flexible", preemptible=False),
    WorkloadOut(id="job-07", name="RLHF Reward Model Scoring", target_server_id=2, arrival_hour=16, duration_hours=3, deadline_hour=23, power_kw=40.0, cpu_cores=24, gpu_count=4, memory_gb=256, priority="flexible", preemptible=True),
    WorkloadOut(id="job-08", name="Copilot Inference Burst", target_server_id=2, arrival_hour=9, duration_hours=2, deadline_hour=11, power_kw=30.0, cpu_cores=16, gpu_count=4, memory_gb=128, priority="urgent", preemptible=False),

    # Rack 3: Batch ETL & Data Warehouse Pipelines (maintenance at 03:00)
    WorkloadOut(id="job-09", name="Clickstream Daily ETL", target_server_id=3, arrival_hour=5, duration_hours=3, deadline_hour=16, power_kw=26.0, cpu_cores=48, gpu_count=0, memory_gb=192, priority="flexible", preemptible=True),
    WorkloadOut(id="job-10", name="Billing Ledger Reconciliation", target_server_id=3, arrival_hour=7, duration_hours=2, deadline_hour=9, power_kw=20.0, cpu_cores=32, gpu_count=0, memory_gb=128, priority="urgent", preemptible=False),
    WorkloadOut(id="job-11", name="Snowflake Parquet Compaction", target_server_id=3, arrival_hour=8, duration_hours=3, deadline_hour=18, power_kw=24.0, cpu_cores=40, gpu_count=0, memory_gb=192, priority="flexible", preemptible=True),
    WorkloadOut(id="job-12", name="Feature Store Backfill", target_server_id=3, arrival_hour=15, duration_hours=3, deadline_hour=24, power_kw=28.0, cpu_cores=48, gpu_count=0, memory_gb=256, priority="flexible", preemptible=False),

    # Rack 4: 3D Rendering & Media Transcoding
    WorkloadOut(id="job-13", name="4K HDR Video Transcode", target_server_id=4, arrival_hour=6, duration_hours=3, deadline_hour=16, power_kw=34.0, cpu_cores=48, gpu_count=4, memory_gb=192, priority="flexible", preemptible=True),
    WorkloadOut(id="job-14", name="Digital Twin Raytrace Bake", target_server_id=4, arrival_hour=7, duration_hours=4, deadline_hour=18, power_kw=38.0, cpu_cores=48, gpu_count=4, memory_gb=256, priority="flexible", preemptible=False),
    WorkloadOut(id="job-15", name="Live Event HLS Packaging", target_server_id=4, arrival_hour=19, duration_hours=2, deadline_hour=21, power_kw=25.0, cpu_cores=32, gpu_count=2, memory_gb=128, priority="urgent", preemptible=False),
    WorkloadOut(id="job-16", name="Thumbnail Sprite Generation", target_server_id=4, arrival_hour=9, duration_hours=2, deadline_hour=17, power_kw=18.0, cpu_cores=24, gpu_count=1, memory_gb=64, priority="flexible", preemptible=True),

    # Rack 5: Scientific Simulation & Monte Carlo
    WorkloadOut(id="job-17", name="Grid Weather Ensemble Sim", target_server_id=5, arrival_hour=5, duration_hours=4, deadline_hour=17, power_kw=42.0, cpu_cores=64, gpu_count=2, memory_gb=384, priority="flexible", preemptible=False),
    WorkloadOut(id="job-18", name="CFD Rack Airflow Solve", target_server_id=5, arrival_hour=8, duration_hours=3, deadline_hour=18, power_kw=36.0, cpu_cores=64, gpu_count=2, memory_gb=256, priority="flexible", preemptible=True),
    WorkloadOut(id="job-19", name="Portfolio VaR Monte Carlo", target_server_id=5, arrival_hour=17, duration_hours=2, deadline_hour=19, power_kw=30.0, cpu_cores=48, gpu_count=1, memory_gb=192, priority="urgent", preemptible=False),
    WorkloadOut(id="job-20", name="Molecular Docking Batch", target_server_id=5, arrival_hour=10, duration_hours=3, deadline_hour=20, power_kw=32.0, cpu_cores=48, gpu_count=2, memory_gb=256, priority="flexible", preemptible=True),

    # Rack 6: Snapshots, Backups & Cold-Tier Compaction (maintenance at 04:00)
    WorkloadOut(id="job-21", name="DB Incremental Snapshot", target_server_id=6, arrival_hour=6, duration_hours=2, deadline_hour=16, power_kw=16.0, cpu_cores=16, gpu_count=0, memory_gb=64, priority="flexible", preemptible=True),
    WorkloadOut(id="job-22", name="Geo-Redundant Archive Sync", target_server_id=6, arrival_hour=7, duration_hours=3, deadline_hour=18, power_kw=22.0, cpu_cores=24, gpu_count=0, memory_gb=96, priority="flexible", preemptible=True),
    WorkloadOut(id="job-23", name="Audit Log WORM Seal", target_server_id=6, arrival_hour=20, duration_hours=1, deadline_hour=21, power_kw=14.0, cpu_cores=16, gpu_count=0, memory_gb=64, priority="urgent", preemptible=False),
    WorkloadOut(id="job-24", name="Object Store Dedup Sweep", target_server_id=6, arrival_hour=9, duration_hours=3, deadline_hour=19, power_kw=20.0, cpu_cores=20, gpu_count=0, memory_gb=96, priority="flexible", preemptible=False),

    # Rack 7: Distributed Stream Processing & Vector Indexing
    WorkloadOut(id="job-25", name="Kafka Telemetry Stream Aggregator", target_server_id=7, arrival_hour=8, duration_hours=3, deadline_hour=11, power_kw=26.0, cpu_cores=32, gpu_count=1, memory_gb=128, priority="urgent", preemptible=False),
    WorkloadOut(id="job-26", name="HNSW Vector Index Rebuild", target_server_id=7, arrival_hour=6, duration_hours=4, deadline_hour=18, power_kw=38.0, cpu_cores=48, gpu_count=4, memory_gb=384, priority="flexible", preemptible=True),

    # Rack 8: CI/CD Runners & Canary Verification (maintenance at 02:00)
    WorkloadOut(id="job-27", name="Nightly Integration Test Matrix", target_server_id=8, arrival_hour=5, duration_hours=3, deadline_hour=16, power_kw=24.0, cpu_cores=32, gpu_count=0, memory_gb=128, priority="flexible", preemptible=True),
    WorkloadOut(id="job-28", name="Canary Model Rollout Check", target_server_id=8, arrival_hour=18, duration_hours=2, deadline_hour=20, power_kw=22.0, cpu_cores=24, gpu_count=2, memory_gb=96, priority="urgent", preemptible=False),

    # Auto-assigned cross-rack flexible workloads (target_server_id = None)
    WorkloadOut(id="job-29", name="Synthetic Data Augmentation", target_server_id=None, arrival_hour=7, duration_hours=3, deadline_hour=17, power_kw=30.0, cpu_cores=32, gpu_count=2, memory_gb=128, priority="flexible", preemptible=True),
    WorkloadOut(id="job-30", name="Nightly CI Container Build", target_server_id=None, arrival_hour=16, duration_hours=2, deadline_hour=24, power_kw=24.0, cpu_cores=24, gpu_count=0, memory_gb=96, priority="flexible", preemptible=False),
]
