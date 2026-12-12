import { loadGridData, loadServerWorkloads, SERVERS } from "./data.js";
import { buildSimulationSchedule, getServerSnapshot } from "./scheduler.js";
import { DataCenterScene } from "./scene3d.js";
import { ScheduleChart } from "./chart.js";

let grid = loadGridData();
const workloads = loadServerWorkloads();
let { scheduledJobs, totals } = buildSimulationSchedule(workloads, grid);

const API_BASE = "http://127.0.0.1:8000/api";

async function hydrateFromBackend() {
  try {
    const res = await fetch(`${API_BASE}/simulate`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ mode: "carbon_aware", scenario: "default", region: "ap-south" }),
    });
    if (!res.ok) return;
    const data = await res.json();

    if (Array.isArray(data.hourly_timeline) && data.hourly_timeline.length === 24) {
      grid = data.hourly_timeline.map((pt) => ({
        hour: pt.hour,
        carbonIntensity: pt.carbon_intensity_g_kwh,
        carbonFreeShare: Math.max(0.05, Math.min(0.95, 1 - pt.carbon_intensity_g_kwh / 700)),
        priceUsdPerMwh: pt.marginal_price_usd_mwh,
        pue: pt.facility_pue,
      }));
    }

    if (Array.isArray(data.scheduled_jobs)) {
      scheduledJobs = data.scheduled_jobs.map((j) => {
        const baselineStart = j.arrival_hour;
        const baselineEnd = Math.min(23, baselineStart + j.duration_hours - 1);
        const awareStart = j.scheduled_start_hour;
        const awareEnd = Math.min(23, j.scheduled_end_hour - 1);
        const baselineCo2Kg = j.baseline_co2_grams / 1000;
        const awareCo2Kg = j.optimized_co2_grams / 1000;
        const savedCo2Kg = Math.max(0, j.co2_saved_grams / 1000);
        return {
          id: j.id,
          name: j.name,
          target_server_id: j.assigned_server_id,
          rawPriority: j.priority,
          priority: j.priority,
          power_kw: j.power_kw,
          duration_hours: j.duration_hours,
          total_energy_kwh: j.power_kw * j.duration_hours,
          arrival_hour: j.arrival_hour,
          deadline_hour: j.deadline_hour,
          is_interruptible: j.preemptible,
          activeHours: j.active_hours,
          baselineStart,
          baselineEnd,
          baselineCo2Kg,
          awareStart,
          awareEnd,
          awareCo2Kg,
          savedCo2Kg,
          savedPct: baselineCo2Kg > 0 ? (savedCo2Kg / baselineCo2Kg) * 100 : 0,
          shiftHours: awareStart - baselineStart,
        };
      });
    }

    if (data.summary) {
      totals = {
        baselineCo2Kg: data.summary.baseline_co2_kg,
        awareCo2Kg: data.summary.total_co2_kg,
        savedCo2Kg: data.summary.co2_saved_kg,
        savedPct: data.summary.co2_saved_percent,
      };
    }

    renderAll();
  } catch {
    // Backend offline: keep local fallback simulation
  }
}

const state = {
  mode: "carbon-aware", // 'baseline' | 'carbon-aware'
  selectedServerId: 1,
  currentHour: 0,
  isPlaying: false,
  speedMs: 450,
  filter: "all",
  timerId: null,
};

// DOM Elements
const els = {
  threeContainer: document.getElementById("three-container"),
  modelStatus: document.getElementById("model-status"),
  resetCameraBtn: document.getElementById("reset-camera-btn"),
  serverSelectorBar: document.getElementById("server-selector-bar"),
  hudHour: document.getElementById("hud-hour"),
  hudIntensityDot: document.getElementById("hud-intensity-dot"),
  hudIntensityText: document.getElementById("hud-intensity-text"),
  modeBaselineBtn: document.getElementById("mode-baseline-btn"),
  modeAwareBtn: document.getElementById("mode-aware-btn"),
  playPauseBtn: document.getElementById("play-pause-btn"),
  speedSelect: document.getElementById("speed-select"),
  resetSimBtn: document.getElementById("reset-sim-btn"),
  hourScrubber: document.getElementById("hour-scrubber"),
  scrubberTimeLabel: document.getElementById("scrubber-time-label"),
  kpiModeTag: document.getElementById("kpi-mode-tag"),
  kpiCo2SavedKg: document.getElementById("kpi-co2-saved-kg"),
  kpiCo2SavedPct: document.getElementById("kpi-co2-saved-pct"),
  kpiCo2Sub: document.getElementById("kpi-co2-sub"),
  kpiServerName: document.getElementById("kpi-server-name"),
  kpiServerStatus: document.getElementById("kpi-server-status"),
  kpiServerPower: document.getElementById("kpi-server-power"),
  kpiServerSaved: document.getElementById("kpi-server-saved"),
  kpiServerSub: document.getElementById("kpi-server-sub"),
  kpiGridTier: document.getElementById("kpi-grid-tier"),
  kpiGridIntensity: document.getElementById("kpi-grid-intensity"),
  kpiGridSub: document.getElementById("kpi-grid-sub"),
  chartSubtitle: document.getElementById("chart-subtitle"),
  scheduleChart: document.getElementById("schedule-chart"),
  chartTooltip: document.getElementById("chart-tooltip"),
  tableTitle: document.getElementById("table-title"),
  csvUploadInput: document.getElementById("csv-upload-input"),
  csvUploadBtn: document.getElementById("csv-upload-btn"),
  uploadStatus: document.getElementById("upload-status"),
  jobFilterPills: document.getElementById("job-filter-pills"),
  workloadTbody: document.getElementById("workload-tbody"),
};

const chart = new ScheduleChart(els.scheduleChart, els.chartTooltip);

const scene3d = new DataCenterScene(els.threeContainer, {
  onSelectServer: (serverId) => selectServer(serverId, { from3D: true }),
  onModelStatus: (msg) => {
    els.modelStatus.textContent = msg;
  },
});

function formatHour(h) {
  return `${String(h).padStart(2, "0")}:00`;
}

function getCarbonTier(intensity) {
  if (intensity <= 305) return { label: "Clean Renewable", badge: "badge-emerald", color: "#10b981" };
  if (intensity <= 415) return { label: "Moderate Carbon", badge: "badge-amber", color: "#f59e0b" };
  return { label: "High Carbon", badge: "badge-coral", color: "#f43f5e" };
}

function selectServer(serverId, { from3D = false } = {}) {
  state.selectedServerId = serverId;
  if (!from3D) {
    scene3d.setSelectedServer(serverId, { focusCamera: true });
  }
  renderAll();
}

function setMode(mode) {
  state.mode = mode;
  els.modeBaselineBtn.classList.toggle("active", mode === "baseline");
  els.modeAwareBtn.classList.toggle("active", mode === "carbon-aware");
  renderAll();
}

function setHour(hour) {
  state.currentHour = Math.max(0, Math.min(23, Number(hour)));
  els.hourScrubber.value = String(state.currentHour);
  renderAll();
}

function togglePlayback() {
  state.isPlaying = !state.isPlaying;
  els.playPauseBtn.textContent = state.isPlaying ? "⏸ Pause" : "▶ Play 24h";

  if (state.timerId) {
    clearInterval(state.timerId);
    state.timerId = null;
  }

  if (state.isPlaying) {
    state.timerId = setInterval(() => {
      const next = state.currentHour >= 23 ? 0 : state.currentHour + 1;
      setHour(next);
    }, state.speedMs);
  }
}

function renderServerSelector(snapshots) {
  els.serverSelectorBar.innerHTML = snapshots
    .map((snap) => {
      const meta = SERVERS.find((s) => s.id === snap.serverId);
      const isSelected = snap.serverId === state.selectedServerId;
      const subText =
        snap.totalJobs === 0
          ? "Blank · Idle"
          : `${snap.runningJobs.length} run · ${snap.queuedJobs.length} queue`;
      return `
        <button
          type="button"
          class="server-chip ${isSelected ? "active" : ""}"
          data-server-id="${snap.serverId}"
          role="tab"
          aria-selected="${isSelected}"
        >
          <span class="server-chip-top">
            <span>${meta.name.replace("Server ", "")}</span>
            <span class="chip-led ${snap.status}"></span>
          </span>
          <span class="server-chip-sub">${subText}</span>
        </button>
      `;
    })
    .join("");

  els.serverSelectorBar.querySelectorAll(".server-chip").forEach((btn) => {
    btn.addEventListener("click", () => {
      selectServer(Number(btn.dataset.serverId));
    });
  });
}

function renderKpis(snapshots) {
  const hourPt = grid[state.currentHour];
  const tier = getCarbonTier(hourPt.carbonIntensity);
  const selectedSnap = snapshots.find((s) => s.serverId === state.selectedServerId);
  const selectedMeta = SERVERS.find((s) => s.id === state.selectedServerId);

  // HUD
  els.hudHour.textContent = `${formatHour(state.currentHour)} UTC`;
  els.hudIntensityText.textContent = `${hourPt.carbonIntensity} gCO₂/kWh`;
  els.hudIntensityDot.style.background = tier.color;
  els.scrubberTimeLabel.textContent = `${formatHour(state.currentHour)} UTC (Hour ${state.currentHour} / 23)`;

  // KPI 1: Total CO2 Saved
  const isAware = state.mode === "carbon-aware";
  const savedKg = isAware ? totals.savedCo2Kg : 0;
  const savedPct = isAware ? totals.savedPct : 0;

  els.kpiModeTag.textContent = isAware ? "Carbon-Aware" : "Baseline";
  els.kpiModeTag.className = `badge ${isAware ? "badge-emerald" : "badge-coral"}`;
  els.kpiCo2SavedKg.textContent = `${savedKg.toFixed(1)} kg`;
  els.kpiCo2SavedPct.textContent = `${savedPct.toFixed(1)}%`;
  els.kpiCo2Sub.textContent = `Baseline: ${totals.baselineCo2Kg.toFixed(1)} kg → Carbon-Aware: ${totals.awareCo2Kg.toFixed(1)} kg CO₂e`;

  // KPI 2: Active Server Details
  els.kpiServerName.textContent = selectedMeta.name;
  const statusMap = {
    running: { label: "Running Low-Carbon", cls: "badge-emerald" },
    queued: { label: "Holding Queue", cls: "badge-amber" },
    idle: { label: selectedSnap.totalJobs === 0 ? "Blank / Idle" : "Idle", cls: "badge-idle" },
  };
  const st = statusMap[selectedSnap.status];
  els.kpiServerStatus.textContent = st.label;
  els.kpiServerStatus.className = `badge ${st.cls}`;
  els.kpiServerPower.textContent = `${selectedSnap.powerKw.toFixed(1)} kW`;
  els.kpiServerSaved.textContent = `${selectedSnap.savedCo2Kg.toFixed(1)} kg saved (${selectedSnap.savedPct.toFixed(1)}%)`;
  els.kpiServerSub.textContent =
    selectedSnap.totalJobs === 0
      ? "No workloads assigned to this rack"
      : `Running: ${selectedSnap.runningJobs.length} · Queued: ${selectedSnap.queuedJobs.length} · Completed: ${selectedSnap.completedJobs.length}`;

  // KPI 3: Grid Carbon Intensity
  els.kpiGridTier.textContent = tier.label;
  els.kpiGridTier.className = `badge ${tier.badge}`;
  els.kpiGridIntensity.textContent = `${hourPt.carbonIntensity}`;
  els.kpiGridSub.textContent = `Carbon-Free Share: ${Math.round(hourPt.carbonFreeShare * 100)}% · Price: $${hourPt.priceUsdPerMwh.toFixed(2)}/MWh`;
}

function renderWorkloadTable() {
  const serverJobs = scheduledJobs.filter((j) => j.target_server_id === state.selectedServerId);
  const selectedMeta = SERVERS.find((s) => s.id === state.selectedServerId);

  if (els.csvUploadBtn) {
    els.csvUploadBtn.textContent = `Upload CSV → Rack ${String(state.selectedServerId).padStart(2, "0")}`;
  }
  els.tableTitle.textContent = `${selectedMeta.name} — Workload Queue (${serverJobs.length} Jobs)`;
  els.chartSubtitle.textContent =
    serverJobs.length === 0
      ? `${selectedMeta.name} has no assigned workloads · Select Server Rack 01 to inspect the 40 simulated jobs`
      : `Showing ${selectedMeta.name} · ${state.mode === "carbon-aware" ? "Flexible jobs shift into the clean midday renewable dip" : "Baseline Mode executes all jobs immediately at arrival"}`;

  if (serverJobs.length === 0) {
    els.workloadTbody.innerHTML = `
      <tr>
        <td colspan="9" style="text-align:center; color: var(--text-muted); padding: 2rem;">
          ${selectedMeta.name} is intentionally blank. Click <strong>Server Rack 01</strong> in the 3D scene or selector bar to inspect the 40 CSV workloads.
        </td>
      </tr>
    `;
    return;
  }

  const rows = serverJobs
    .map((job) => {
      const start = state.mode === "carbon-aware" ? job.awareStart : job.baselineStart;
      const end = state.mode === "carbon-aware" ? job.awareEnd : job.baselineEnd;
      let status = "Upcoming";
      let statusCls = "badge-idle";

      if (state.currentHour >= start && state.currentHour <= end) {
        status = "Running";
        statusCls = "badge-emerald";
      } else if (state.currentHour >= job.arrival_hour && state.currentHour < start) {
        status = "Queued";
        statusCls = "badge-amber";
      } else if (state.currentHour > end) {
        status = "Completed";
        statusCls = "badge-idle";
      }

      return { job, start, end, status, statusCls };
    })
    .filter(({ job, status }) => {
      if (state.filter === "running") return status === "Running";
      if (state.filter === "queued") return status === "Queued";
      if (state.filter === "shifted") return job.shiftHours > 0;
      if (state.filter === "urgent") return job.priority === "urgent";
      return true;
    });

  if (rows.length === 0) {
    els.workloadTbody.innerHTML = `
      <tr>
        <td colspan="9" style="text-align:center; color: var(--text-muted); padding: 1.5rem;">
          No jobs match the "${state.filter}" filter at ${formatHour(state.currentHour)} UTC.
        </td>
      </tr>
    `;
    return;
  }

  els.workloadTbody.innerHTML = rows
    .map(({ job, start, end, status, statusCls }) => {
      const priorityBadge =
        job.priority === "urgent"
          ? `<span class="badge badge-coral">urgent</span>`
          : `<span class="badge badge-idle">${job.rawPriority} (flex)</span>`;
      const shiftBadge =
        state.mode === "carbon-aware" && job.shiftHours > 0
          ? `<span class="shift-tag">+${job.shiftHours}h shifted</span>`
          : "";
      const savedText =
        state.mode === "carbon-aware"
          ? `${job.savedCo2Kg.toFixed(2)} kg (${job.savedPct.toFixed(0)}%)`
          : "0.00 kg";

      return `
        <tr>
          <td class="mono">${job.id}</td>
          <td>${job.name}</td>
          <td>${priorityBadge}</td>
          <td class="mono">${job.power_kw.toFixed(2)} kW</td>
          <td class="mono">${job.duration_hours}h</td>
          <td class="mono">${formatHour(job.arrival_hour)} → ${formatHour(job.deadline_hour)}</td>
          <td class="mono">${formatHour(start)}–${String(end).padStart(2, "0")}:59${shiftBadge}</td>
          <td class="mono">${savedText}</td>
          <td><span class="badge ${statusCls}">${status}</span></td>
        </tr>
      `;
    })
    .join("");
}

function renderAll() {
  const snapshots = SERVERS.map((s) =>
    getServerSnapshot(s.id, state.currentHour, state.mode, scheduledJobs, grid)
  );

  scene3d.updateRackStates(snapshots);
  renderServerSelector(snapshots);
  renderKpis(snapshots);
  chart.update({
    grid,
    jobs: scheduledJobs,
    mode: state.mode,
    currentHour: state.currentHour,
    serverId: state.selectedServerId,
  });
  renderWorkloadTable();
}

// Event Listeners
els.modeBaselineBtn.addEventListener("click", () => setMode("baseline"));
els.modeAwareBtn.addEventListener("click", () => setMode("carbon-aware"));
els.playPauseBtn.addEventListener("click", togglePlayback);
els.hourScrubber.addEventListener("input", (e) => setHour(e.target.value));
els.speedSelect.addEventListener("change", (e) => {
  state.speedMs = Number(e.target.value);
  if (state.isPlaying) {
    togglePlayback();
    togglePlayback();
  }
});
els.resetSimBtn.addEventListener("click", () => {
  if (state.isPlaying) togglePlayback();
  setHour(0);
});
els.resetCameraBtn.addEventListener("click", () => scene3d.resetCamera());

els.csvUploadBtn?.addEventListener("click", () => {
  els.csvUploadInput?.click();
});

els.csvUploadInput?.addEventListener("change", async (e) => {
  const file = e.target.files?.[0];
  if (!file) return;

  const rackId = state.selectedServerId;
  const formData = new FormData();
  formData.append("file", file);

  if (els.uploadStatus) {
    els.uploadStatus.textContent = `Uploading to Rack ${String(rackId).padStart(2, "0")}...`;
  }

  try {
    const res = await fetch(`${API_BASE}/workloads/upload?target_server_id=${rackId}`, {
      method: "POST",
      body: formData,
    });
    const payload = await res.json();
    if (!res.ok) {
      throw new Error(payload.detail || "Upload failed");
    }
    if (els.uploadStatus) {
      els.uploadStatus.textContent = `Imported ${payload.imported_count} job(s) to Rack ${String(rackId).padStart(2, "0")}${
        payload.skipped_duplicates ? ` (${payload.skipped_duplicates} dup skipped)` : ""
      }`;
    }
    await hydrateFromBackend();
  } catch (err) {
    if (els.uploadStatus) {
      els.uploadStatus.textContent = `Upload error: ${err.message}`;
    }
  } finally {
    e.target.value = "";
  }
});

els.jobFilterPills.querySelectorAll(".filter-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    state.filter = btn.dataset.filter;
    els.jobFilterPills.querySelectorAll(".filter-btn").forEach((b) => b.classList.remove("active"));
    btn.classList.add("active");
    renderWorkloadTable();
  });
});

// Initial render
renderAll();
hydrateFromBackend();
