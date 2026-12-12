/**
 * Carbon-Aware Scheduling Simulation Engine
 * Evaluates both Baseline (immediate execution) and Carbon-Aware (queue & shift flexible jobs
 * to the lowest-carbon contiguous window before deadline_hour) schedules.
 */

export function computeWindowCarbonKg(powerKw, startHour, durationHours, grid) {
  let totalGrams = 0;
  for (let offset = 0; offset < durationHours; offset += 1) {
    const h = Math.min(23, startHour + offset);
    totalGrams += powerKw * grid[h].carbonIntensity;
  }
  return totalGrams / 1000;
}

export function findLowestCarbonWindow(job, grid) {
  const earliest = job.arrival_hour;
  const maxStart = Math.max(earliest, Math.min(23, job.deadline_hour) - job.duration_hours + 1);
  let bestStart = earliest;
  let bestCarbon = Infinity;

  for (let start = earliest; start <= maxStart; start += 1) {
    let sumIntensity = 0;
    for (let offset = 0; offset < job.duration_hours; offset += 1) {
      const h = Math.min(23, start + offset);
      sumIntensity += grid[h].carbonIntensity;
    }
    if (sumIntensity < bestCarbon) {
      bestCarbon = sumIntensity;
      bestStart = start;
    }
  }
  return bestStart;
}

export function buildSimulationSchedule(workloads, grid) {
  const scheduledJobs = workloads.map((job) => {
    const baselineStart = job.arrival_hour;
    const baselineEnd = Math.min(23, baselineStart + job.duration_hours - 1);
    const baselineCo2Kg = computeWindowCarbonKg(job.power_kw, baselineStart, job.duration_hours, grid);

    const awareStart =
      job.priority === "urgent" ? job.arrival_hour : findLowestCarbonWindow(job, grid);
    const awareEnd = Math.min(23, awareStart + job.duration_hours - 1);
    const awareCo2Kg = computeWindowCarbonKg(job.power_kw, awareStart, job.duration_hours, grid);

    const savedCo2Kg = Math.max(0, baselineCo2Kg - awareCo2Kg);
    const savedPct = baselineCo2Kg > 0 ? (savedCo2Kg / baselineCo2Kg) * 100 : 0;

    return {
      ...job,
      baselineStart,
      baselineEnd,
      baselineCo2Kg,
      awareStart,
      awareEnd,
      awareCo2Kg,
      savedCo2Kg,
      savedPct,
      shiftHours: awareStart - baselineStart,
    };
  });

  const totals = scheduledJobs.reduce(
    (acc, job) => {
      acc.baselineCo2Kg += job.baselineCo2Kg;
      acc.awareCo2Kg += job.awareCo2Kg;
      acc.savedCo2Kg += job.savedCo2Kg;
      return acc;
    },
    { baselineCo2Kg: 0, awareCo2Kg: 0, savedCo2Kg: 0 }
  );

  totals.savedPct =
    totals.baselineCo2Kg > 0 ? (totals.savedCo2Kg / totals.baselineCo2Kg) * 100 : 0;

  return { scheduledJobs, totals };
}

export function getServerSnapshot(serverId, hour, mode, scheduledJobs, grid) {
  const serverJobs = scheduledJobs.filter((j) => j.target_server_id === serverId);
  const runningJobs = [];
  const queuedJobs = [];
  const completedJobs = [];
  const upcomingJobs = [];

  for (const job of serverJobs) {
    const start = mode === "carbon-aware" ? job.awareStart : job.baselineStart;
    const end = mode === "carbon-aware" ? job.awareEnd : job.baselineEnd;

    if (hour >= start && hour <= end) {
      runningJobs.push({ ...job, activeStart: start, activeEnd: end });
    } else if (hour >= job.arrival_hour && hour < start) {
      queuedJobs.push({ ...job, activeStart: start, activeEnd: end });
    } else if (hour > end) {
      completedJobs.push({ ...job, activeStart: start, activeEnd: end });
    } else {
      upcomingJobs.push({ ...job, activeStart: start, activeEnd: end });
    }
  }

  const powerKw = runningJobs.reduce((sum, j) => sum + j.power_kw, 0);
  const baselineCo2Kg = serverJobs.reduce((sum, j) => sum + j.baselineCo2Kg, 0);
  const awareCo2Kg = serverJobs.reduce((sum, j) => sum + j.awareCo2Kg, 0);
  const savedCo2Kg = mode === "carbon-aware" ? Math.max(0, baselineCo2Kg - awareCo2Kg) : 0;
  const savedPct =
    mode === "carbon-aware" && baselineCo2Kg > 0 ? (savedCo2Kg / baselineCo2Kg) * 100 : 0;

  const currentIntensity = grid[hour]?.carbonIntensity ?? 0;
  let status = "idle";
  if (serverJobs.length === 0) {
    status = "idle";
  } else if (queuedJobs.length > 0 && (runningJobs.length === 0 || currentIntensity >= 380)) {
    status = "queued";
  } else if (runningJobs.length > 0) {
    status = "running";
  } else {
    status = "idle";
  }

  return {
    serverId,
    totalJobs: serverJobs.length,
    runningJobs,
    queuedJobs,
    completedJobs,
    upcomingJobs,
    powerKw,
    baselineCo2Kg,
    awareCo2Kg,
    savedCo2Kg,
    savedPct,
    status,
  };
}
