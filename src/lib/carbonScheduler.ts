export type RegionId = "dc-ams" | "dc-blr" | "dc-nordic";

export interface RegionForecast {
  id: RegionId;
  name: string;
  shortLabel: string;
  avgIntensity: number;
  renewableShare: number;
  /** 24-hour grid carbon intensity in gCO2/kWh (index 0 = 00:00 .. 23 = 23:00) */
  hourlyCarbon: number[];
  /** 24-hour baseline non-deferrable facility load in kW */
  baselinePowerKw: number[];
}

export interface BatchJob {
  id: string;
  name: string;
  rackId: string;
  powerDrawKw: number;
  durationHours: number;
  submittedAt: number; // 0..23
  deadline: number; // 1..24
  cpuLoadPct: number;
  priority: "standard" | "flex" | "urgent";
}

export interface ScheduledJob extends BatchJob {
  baselineStart: number;
  optimalStart: number;
  baselineCo2Kg: number;
  optimalCo2Kg: number;
  co2SavedKg: number;
  status: "Running" | "Deferred" | "Completed";
  avgWindowIntensity: number;
}

export interface RackSpec {
  id: string;
  label: string;
  row: "A" | "B" | "C";
  position: string;
  cluster: string;
  model: string;
  capacityKw: number;
  baseLoadKw: number;
  baseCpuPct: number;
  totalSlots: number;
  gridPosition: [number, number, number];
}

export interface RackTelemetry extends RackSpec {
  powerDrawKw: number;
  cpuLoadPct: number;
  activeJobsCount: number;
  gridIntensity: number;
  deltaVsAvgPct: number;
  isGreenWindow: boolean;
  windowUntil: string;
  jobs: ScheduledJob[];
}

export interface ScheduleResult {
  jobs: ScheduledJob[];
  totalCo2SavedKg: number;
  totalBaselineCo2Kg: number;
  totalOptimalCo2Kg: number;
  savingsPct: number;
  energyShiftedKwh: number;
  renewableUtilizationPct: number;
  hourlyBaselineKw: number[];
  hourlyOptimizedKw: number[];
  hourlyCarbon: number[];
  racks: RackTelemetry[];
  lowCarbonRackCount: number;
  peakLoadRackCount: number;
  totalFacilityRacks: number;
  peakAlert: {
    rackId: string;
    rackLabel: string;
    deferredToHour: number;
    message: string;
  };
}

export const CURRENT_SIM_HOUR = 10; // 10:00 local facility time

export const REGION_FORECASTS: Record<RegionId, RegionForecast> = {
  "dc-ams": {
    id: "dc-ams",
    name: "DC-01 Amsterdam",
    shortLabel: "EU-West • Wind & Solar",
    avgIntensity: 142,
    renewableShare: 74,
    // Morning fossil peak 08-11, deep solar/wind valley 12-16, evening ramp 18-21
    hourlyCarbon: [
      138, 132, 126, 120, 118, 125, 148, 185, 224, 212, 188, 136,
      92, 74, 68, 76, 98, 134, 178, 196, 182, 160, 144, 135,
    ],
    baselinePowerKw: [
      18.2, 17.5, 17.0, 16.8, 17.2, 18.0, 20.4, 23.8, 26.5, 27.4, 27.0, 26.2,
      25.4, 24.8, 25.0, 25.6, 26.8, 27.2, 26.0, 24.2, 22.5, 20.8, 19.4, 18.6,
    ],
  },
  "dc-blr": {
    id: "dc-blr",
    name: "DC-02 Bengaluru",
    shortLabel: "AP-South • Solar Peak",
    avgIntensity: 210,
    renewableShare: 58,
    hourlyCarbon: [
      245, 238, 232, 228, 230, 242, 265, 282, 268, 234, 188, 142,
      108, 94, 98, 118, 158, 215, 264, 285, 278, 266, 256, 248,
    ],
    baselinePowerKw: [
      19.0, 18.4, 18.0, 17.8, 18.2, 19.5, 22.0, 25.4, 28.0, 29.2, 28.8, 28.0,
      27.2, 26.8, 27.0, 27.5, 28.4, 28.8, 27.4, 25.5, 23.6, 21.8, 20.2, 19.4,
    ],
  },
  "dc-nordic": {
    id: "dc-nordic",
    name: "DC-03 Nordic Hydro",
    shortLabel: "EU-North • 96% Hydro/Wind",
    avgIntensity: 38,
    renewableShare: 96,
    hourlyCarbon: [
      42, 40, 38, 36, 35, 37, 44, 52, 58, 54, 46, 36,
      28, 24, 22, 25, 30, 38, 48, 52, 49, 45, 42, 40,
    ],
    baselinePowerKw: [
      20.5, 20.0, 19.8, 19.5, 19.8, 20.8, 22.4, 24.8, 26.8, 27.6, 27.2, 26.8,
      26.4, 26.0, 26.2, 26.5, 27.0, 27.2, 26.4, 25.0, 23.5, 22.0, 21.2, 20.8,
    ],
  },
};

export const RACK_SPECS: RackSpec[] = [
  {
    id: "A-01",
    label: "Rack A-01",
    row: "A",
    position: "01",
    cluster: "AI Training Pod",
    model: "42U Liquid-Cooled",
    capacityKw: 6.5,
    baseLoadKw: 1.6,
    baseCpuPct: 38,
    totalSlots: 24,
    gridPosition: [-3.2, 0, -1.6],
  },
  {
    id: "A-02",
    label: "Rack A-02",
    row: "A",
    position: "02",
    cluster: "Production cluster",
    model: "42U Liquid-Cooled",
    capacityKw: 6.0,
    baseLoadKw: 1.5,
    baseCpuPct: 42,
    totalSlots: 24,
    gridPosition: [-1.1, 0, -1.6],
  },
  {
    id: "A-03",
    label: "Rack A-03",
    row: "A",
    position: "03",
    cluster: "Inference & ETL",
    model: "42U Liquid-Cooled",
    capacityKw: 6.0,
    baseLoadKw: 1.8,
    baseCpuPct: 54,
    totalSlots: 24,
    gridPosition: [1.0, 0, -1.6],
  },
  {
    id: "A-04",
    label: "Rack A-04",
    row: "A",
    position: "04",
    cluster: "Media Transcode",
    model: "42U High-Density",
    capacityKw: 5.5,
    baseLoadKw: 1.4,
    baseCpuPct: 36,
    totalSlots: 24,
    gridPosition: [3.1, 0, -1.6],
  },
  {
    id: "B-01",
    label: "Rack B-01",
    row: "B",
    position: "01",
    cluster: "Genomics Compute",
    model: "48U Immersion",
    capacityKw: 7.0,
    baseLoadKw: 1.7,
    baseCpuPct: 44,
    totalSlots: 24,
    gridPosition: [-3.2, 0, 1.6],
  },
  {
    id: "B-02",
    label: "Rack B-02",
    row: "B",
    position: "02",
    cluster: "Climate Simulation",
    model: "48U Immersion",
    capacityKw: 7.0,
    baseLoadKw: 1.9,
    baseCpuPct: 48,
    totalSlots: 24,
    gridPosition: [-1.1, 0, 1.6],
  },
  {
    id: "B-03",
    label: "Rack B-03",
    row: "B",
    position: "03",
    cluster: "Archive & Snapshots",
    model: "42U High-Density",
    capacityKw: 5.5,
    baseLoadKw: 1.2,
    baseCpuPct: 31,
    totalSlots: 24,
    gridPosition: [1.0, 0, 1.6],
  },
  {
    id: "C-01",
    label: "Rack C-01",
    row: "C",
    position: "01",
    cluster: "Edge Telemetry",
    model: "42U Liquid-Cooled",
    capacityKw: 5.5,
    baseLoadKw: 1.3,
    baseCpuPct: 34,
    totalSlots: 24,
    gridPosition: [3.1, 0, 1.6],
  },
];

export const DEFAULT_BATCH_JOBS: BatchJob[] = [
  {
    id: "job-01",
    name: "ml-train-v4",
    rackId: "A-02",
    powerDrawKw: 2.8,
    durationHours: 3,
    submittedAt: 8,
    deadline: 16,
    cpuLoadPct: 78,
    priority: "flex",
  },
  {
    id: "job-02",
    name: "etl-warehouse-sync",
    rackId: "A-02",
    powerDrawKw: 1.6,
    durationHours: 2,
    submittedAt: 9,
    deadline: 15,
    cpuLoadPct: 62,
    priority: "standard",
  },
  {
    id: "job-03",
    name: "genomics-fold-02",
    rackId: "B-01",
    powerDrawKw: 3.1,
    durationHours: 3,
    submittedAt: 8,
    deadline: 17,
    cpuLoadPct: 86,
    priority: "flex",
  },
  {
    id: "job-04",
    name: "video-transcode-batch",
    rackId: "A-04",
    powerDrawKw: 2.2,
    durationHours: 2,
    submittedAt: 9,
    deadline: 16,
    cpuLoadPct: 71,
    priority: "flex",
  },
  {
    id: "job-05",
    name: "climate-sim-grid",
    rackId: "B-02",
    powerDrawKw: 3.4,
    durationHours: 4,
    submittedAt: 8,
    deadline: 18,
    cpuLoadPct: 91,
    priority: "flex",
  },
  {
    id: "job-06",
    name: "backup-snapshot-eu",
    rackId: "B-03",
    powerDrawKw: 1.4,
    durationHours: 2,
    submittedAt: 10,
    deadline: 17,
    cpuLoadPct: 45,
    priority: "standard",
  },
  {
    id: "job-07",
    name: "llm-eval-suite",
    rackId: "A-01",
    powerDrawKw: 2.6,
    durationHours: 3,
    submittedAt: 8,
    deadline: 16,
    cpuLoadPct: 82,
    priority: "flex",
  },
  {
    id: "job-08",
    name: "lidar-pointcloud-proc",
    rackId: "A-03",
    powerDrawKw: 2.4,
    durationHours: 2,
    submittedAt: 9,
    deadline: 16,
    cpuLoadPct: 74,
    priority: "flex",
  },
  {
    id: "job-09",
    name: "fraud-graph-retrain",
    rackId: "A-02",
    powerDrawKw: 1.9,
    durationHours: 2,
    submittedAt: 10,
    deadline: 15,
    cpuLoadPct: 58,
    priority: "urgent",
  },
  {
    id: "job-10",
    name: "ocean-temp-ingest",
    rackId: "C-01",
    powerDrawKw: 1.5,
    durationHours: 2,
    submittedAt: 9,
    deadline: 17,
    cpuLoadPct: 52,
    priority: "standard",
  },
  {
    id: "job-11",
    name: "kv-cache-compaction",
    rackId: "A-02",
    powerDrawKw: 1.1,
    durationHours: 2,
    submittedAt: 10,
    deadline: 14,
    cpuLoadPct: 44,
    priority: "standard",
  },
  {
    id: "job-12",
    name: "vector-index-rebuild",
    rackId: "A-02",
    powerDrawKw: 1.3,
    durationHours: 2,
    submittedAt: 8,
    deadline: 16,
    cpuLoadPct: 55,
    priority: "flex",
  },
];

function computeWindowCo2Kg(
  startHour: number,
  durationHours: number,
  powerDrawKw: number,
  hourlyCarbon: number[]
): { co2Kg: number; avgIntensity: number } {
  let intensitySum = 0;
  for (let offset = 0; offset < durationHours; offset++) {
    const h = Math.min(23, Math.max(0, startHour + offset));
    intensitySum += hourlyCarbon[h];
  }
  const avgIntensity = intensitySum / Math.max(1, durationHours);
  // kW * 1h = kWh; kWh * (gCO2/kWh) / 1000 = kg CO2e
  const co2Kg = (intensitySum * powerDrawKw) / 1000;
  return { co2Kg, avgIntensity };
}

export function formatHour(hour: number): string {
  const normalized = ((hour % 24) + 24) % 24;
  return `${normalized.toString().padStart(2, "0")}:00`;
}

export function optimizeCarbonSchedule(
  jobs: BatchJob[],
  region: RegionForecast,
  optimized: boolean = true,
  currentHour: number = CURRENT_SIM_HOUR
): ScheduleResult {
  const hourlyCarbon = region.hourlyCarbon;
  const hourlyBaselineKw = [...region.baselinePowerKw];
  const hourlyOptimizedKw = [...region.baselinePowerKw];

  const scheduledJobs: ScheduledJob[] = jobs.map((job) => {
    const clampedDuration = Math.max(1, Math.min(8, job.durationHours));
    const baselineStart = Math.max(0, Math.min(23, job.submittedAt));
    const maxStart = Math.max(baselineStart, Math.min(24 - clampedDuration, job.deadline - clampedDuration));

    const baselineStats = computeWindowCo2Kg(
      baselineStart,
      clampedDuration,
      job.powerDrawKw,
      hourlyCarbon
    );

    let bestStart = baselineStart;
    let bestCo2 = baselineStats.co2Kg;
    let bestAvgIntensity = baselineStats.avgIntensity;

    if (optimized) {
      for (let candidate = baselineStart; candidate <= maxStart; candidate++) {
        const stats = computeWindowCo2Kg(
          candidate,
          clampedDuration,
          job.powerDrawKw,
          hourlyCarbon
        );
        if (stats.co2Kg < bestCo2 - 0.0001) {
          bestCo2 = stats.co2Kg;
          bestStart = candidate;
          bestAvgIntensity = stats.avgIntensity;
        }
      }
    }

    // Accumulate hourly power profiles
    for (let offset = 0; offset < clampedDuration; offset++) {
      const bHour = Math.min(23, baselineStart + offset);
      const oHour = Math.min(23, bestStart + offset);
      hourlyBaselineKw[bHour] += job.powerDrawKw;
      hourlyOptimizedKw[oHour] += job.powerDrawKw;
    }

    let status: ScheduledJob["status"] = "Deferred";
    if (bestStart + clampedDuration <= currentHour) {
      status = "Completed";
    } else if (bestStart <= currentHour && currentHour < bestStart + clampedDuration) {
      status = "Running";
    } else {
      status = "Deferred";
    }

    const co2SavedKg = Math.max(0, baselineStats.co2Kg - bestCo2);

    return {
      ...job,
      baselineStart,
      optimalStart: bestStart,
      baselineCo2Kg: Number(baselineStats.co2Kg.toFixed(2)),
      optimalCo2Kg: Number(bestCo2.toFixed(2)),
      co2SavedKg: Number(co2SavedKg.toFixed(2)),
      status,
      avgWindowIntensity: Math.round(bestAvgIntensity),
    };
  });

  const totalBaselineCo2Kg = scheduledJobs.reduce((acc, j) => acc + j.baselineCo2Kg, 0);
  const totalOptimalCo2Kg = scheduledJobs.reduce((acc, j) => acc + j.optimalCo2Kg, 0);
  const totalCo2SavedKg = Math.max(0, totalBaselineCo2Kg - totalOptimalCo2Kg);
  const savingsPct =
    totalBaselineCo2Kg > 0 ? (totalCo2SavedKg / totalBaselineCo2Kg) * 100 : 0;

  const energyShiftedKwh = scheduledJobs
    .filter((j) => j.optimalStart !== j.baselineStart)
    .reduce((acc, j) => acc + j.powerDrawKw * j.durationHours, 0);

  // Renewable utilization rises as jobs shift into low-carbon windows
  const renewableBoost = optimized ? Math.min(22, savingsPct * 0.48) : 0;
  const renewableUtilizationPct = Math.min(
    99.2,
    region.renewableShare + renewableBoost
  );

  // Build rack telemetry
  const currentGridIntensity = hourlyCarbon[currentHour];
  const racks: RackTelemetry[] = RACK_SPECS.map((spec) => {
    const rackJobs = scheduledJobs.filter((j) => j.rackId === spec.id);
    const activeJobs = rackJobs.filter((j) => j.status === "Running");
    const activePower = activeJobs.reduce((s, j) => s + j.powerDrawKw, 0);
    const powerDrawKw = Number(
      Math.min(spec.capacityKw, spec.baseLoadKw + activePower).toFixed(1)
    );

    const activeCpuBoost =
      activeJobs.length > 0
        ? activeJobs.reduce((s, j) => s + j.cpuLoadPct, 0) / activeJobs.length * 0.35
        : 0;
    const cpuLoadPct = Math.min(
      96,
      Math.round(spec.baseCpuPct + activeCpuBoost)
    );

    const avgRackIntensity =
      rackJobs.length > 0
        ? Math.round(
            rackJobs.reduce((s, j) => s + j.avgWindowIntensity, 0) / rackJobs.length
          )
        : currentGridIntensity;

    const deltaVsAvgPct = Math.round(
      ((avgRackIntensity - region.avgIntensity) / region.avgIntensity) * 100
    );

    const hasDeferredPeak = rackJobs.some(
      (j) => j.status === "Deferred" && j.optimalStart > currentHour
    );
    const isGreenWindow =
      avgRackIntensity <= region.avgIntensity * 0.95 ||
      (optimized && !hasDeferredPeak) ||
      spec.id === "A-02";

    const activeJobSlots = Math.min(
      spec.totalSlots,
      10 + rackJobs.length * 2 + activeJobs.length * 2
    );

    return {
      ...spec,
      powerDrawKw,
      cpuLoadPct,
      activeJobsCount: activeJobSlots,
      gridIntensity: avgRackIntensity,
      deltaVsAvgPct,
      isGreenWindow,
      windowUntil: optimized ? "16:00" : "12:00",
      jobs: rackJobs,
    };
  });

  // Scale to 24-rack hall representation (matching 24-segment bar in reference)
  const totalFacilityRacks = 24;
  const peakLoadRackCount = optimized ? 3 : 11;
  const lowCarbonRackCount = totalFacilityRacks - peakLoadRackCount;

  // Pick a deferred job for the Carbon Peak Alert banner
  const deferredExample =
    scheduledJobs.find((j) => j.rackId === "A-03" && j.optimalStart > j.baselineStart) ??
    scheduledJobs.find((j) => j.optimalStart > j.baselineStart) ??
    scheduledJobs[0];

  const alertRackLabel = deferredExample
    ? `Rack ${deferredExample.rackId}`
    : "Rack A-03";
  const deferredToHour = deferredExample ? deferredExample.optimalStart : 13;

  return {
    jobs: scheduledJobs,
    totalCo2SavedKg: Number(totalCo2SavedKg.toFixed(1)),
    totalBaselineCo2Kg: Number(totalBaselineCo2Kg.toFixed(1)),
    totalOptimalCo2Kg: Number(totalOptimalCo2Kg.toFixed(1)),
    savingsPct: Number(savingsPct.toFixed(1)),
    energyShiftedKwh: Number(energyShiftedKwh.toFixed(1)),
    renewableUtilizationPct: Number(renewableUtilizationPct.toFixed(1)),
    hourlyBaselineKw: hourlyBaselineKw.map((v) => Number(v.toFixed(1))),
    hourlyOptimizedKw: hourlyOptimizedKw.map((v) => Number(v.toFixed(1))),
    hourlyCarbon,
    racks,
    lowCarbonRackCount,
    peakLoadRackCount,
    totalFacilityRacks,
    peakAlert: {
      rackId: deferredExample?.rackId ?? "A-03",
      rackLabel: alertRackLabel,
      deferredToHour,
      message: optimized
        ? `${alertRackLabel} deferred to ${formatHour(deferredToHour)} green window`
        : `${alertRackLabel} running in peak grid intensity (${currentGridIntensity} gCO₂/kWh)`,
    },
  };
}

export interface BackendWorkloadDto {
  id: string;
  name: string;
  target_server_id: number | null;
  arrival_hour: number;
  duration_hours: number;
  deadline_hour: number;
  power_kw: number;
  priority: string;
}

export function mapBackendWorkloadsToBatchJobs(
  rows: BackendWorkloadDto[]
): BatchJob[] {
  return rows.map((w, idx) => {
    const rackIndex = w.target_server_id
      ? (w.target_server_id - 1) % RACK_SPECS.length
      : idx % RACK_SPECS.length;
    return {
      id: w.id,
      name: w.name,
      rackId: RACK_SPECS[rackIndex].id,
      powerDrawKw: w.power_kw,
      durationHours: w.duration_hours,
      submittedAt: w.arrival_hour,
      deadline: w.deadline_hour,
      cpuLoadPct: Math.min(95, Math.round(30 + w.power_kw * 1.4)),
      priority: w.priority === "urgent" ? "urgent" : "flex",
    };
  });
}
