export class ScheduleChart {
  constructor(canvas, tooltipEl) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    this.tooltipEl = tooltipEl;

    this.grid = [];
    this.jobs = [];
    this.mode = "carbon-aware";
    this.currentHour = 0;
    this.serverId = 1;
    this.hitRects = [];

    const ro = new ResizeObserver(() => this.draw());
    ro.observe(this.canvas.parentElement);

    this.canvas.addEventListener("mousemove", (e) => this.handleHover(e));
    this.canvas.addEventListener("mouseleave", () => {
      this.tooltipEl.classList.add("hidden");
    });
  }

  update({ grid, jobs, mode, currentHour, serverId }) {
    this.grid = grid;
    this.jobs = jobs;
    this.mode = mode;
    this.currentHour = currentHour;
    this.serverId = serverId;
    this.draw();
  }

  assignLanes(serverJobs) {
    const laneEnds = [];
    const placed = [];

    const sorted = [...serverJobs].sort((a, b) => {
      const aStart = this.mode === "carbon-aware" ? a.awareStart : a.baselineStart;
      const bStart = this.mode === "carbon-aware" ? b.awareStart : b.baselineStart;
      return aStart - bStart || b.duration_hours - a.duration_hours;
    });

    for (const job of sorted) {
      const start = this.mode === "carbon-aware" ? job.awareStart : job.baselineStart;
      const end = this.mode === "carbon-aware" ? job.awareEnd : job.baselineEnd;
      let lane = laneEnds.findIndex((lastEnd) => lastEnd < start);
      if (lane === -1) {
        lane = laneEnds.length;
        laneEnds.push(end);
      } else {
        laneEnds[lane] = end;
      }
      placed.push({ job, start, end, lane });
    }

    return { placed, laneCount: Math.max(1, laneEnds.length) };
  }

  draw() {
    const parent = this.canvas.parentElement;
    if (!parent || !this.grid.length) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const width = parent.clientWidth;
    const height = parent.clientHeight;
    this.canvas.width = width * dpr;
    this.canvas.height = height * dpr;

    const ctx = this.ctx;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);

    const pad = { top: 22, right: 24, bottom: 34, left: 54 };
    const plotW = Math.max(100, width - pad.left - pad.right);
    const plotH = Math.max(80, height - pad.top - pad.bottom);
    const colW = plotW / 24;
    const maxIntensity = 550;

    this.plotMeta = { pad, plotW, plotH, colW, maxIntensity };
    this.hitRects = [];

    const xOfHour = (h) => pad.left + h * colW;
    const yOfIntensity = (val) => pad.top + plotH - (val / maxIntensity) * plotH;

    // 1. Clean midday renewable dip band
    ctx.fillStyle = "rgba(16, 185, 129, 0.06)";
    ctx.fillRect(xOfHour(8), pad.top, colW * 6, plotH);

    // 2. Horizontal grid lines & Y labels
    ctx.font = "11px Inter, sans-serif";
    ctx.textAlign = "right";
    ctx.textBaseline = "middle";
    [0, 150, 300, 450, 550].forEach((val) => {
      const y = yOfIntensity(val);
      ctx.strokeStyle = "rgba(148, 163, 184, 0.12)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(pad.left, y);
      ctx.lineTo(pad.left + plotW, y);
      ctx.stroke();

      ctx.fillStyle = "#94a3b8";
      ctx.fillText(`${val}`, pad.left - 8, y);
    });

    // 3. Scheduled workload blocks for selected server
    const serverJobs = this.jobs.filter((j) => j.target_server_id === this.serverId);
    if (serverJobs.length === 0) {
      ctx.save();
      ctx.fillStyle = "rgba(148, 163, 184, 0.45)";
      ctx.font = "600 13px Inter, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(
        `Server Rack 0${this.serverId} has no assigned workloads (Blank / Idle)`,
        pad.left + plotW / 2,
        pad.top + plotH * 0.62
      );
      ctx.restore();
    } else {
      const { placed, laneCount } = this.assignLanes(serverJobs);
      const blockZoneTop = pad.top + plotH * 0.24;
      const blockZoneH = plotH * 0.72;
      const rowStep = blockZoneH / laneCount;
      const barH = Math.max(4, Math.min(14, rowStep - 3));

      for (const item of placed) {
        const { job, start, end, lane } = item;
        const y = blockZoneTop + lane * rowStep;
        const x = xOfHour(start) + 1;
        const w = Math.max(6, (end - start + 1) * colW - 2);

        // Draw faint baseline ghost if shifted in carbon-aware mode
        if (this.mode === "carbon-aware" && job.shiftHours > 0) {
          const bx = xOfHour(job.baselineStart) + 1;
          const bw = Math.max(6, (job.baselineEnd - job.baselineStart + 1) * colW - 2);
          ctx.save();
          ctx.setLineDash([3, 3]);
          ctx.strokeStyle = "rgba(245, 158, 11, 0.45)";
          ctx.lineWidth = 1;
          ctx.strokeRect(bx, y, bw, barH);
          ctx.restore();
        }

        const isUrgent = job.priority === "urgent";
        ctx.fillStyle = isUrgent ? "rgba(244, 63, 94, 0.72)" : "rgba(0, 239, 200, 0.62)";
        ctx.strokeStyle = isUrgent ? "#fb7185" : "#2dd4bf";
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.roundRect(x, y, w, barH, 3);
        ctx.fill();
        ctx.stroke();

        this.hitRects.push({ x, y, w, h: barH, job, start, end });
      }
    }

    // 4. Grid carbon intensity area + curve
    const grad = ctx.createLinearGradient(pad.left, 0, pad.left + plotW, 0);
    grad.addColorStop(0.0, "#f59e0b");
    grad.addColorStop(0.45, "#10b981");
    grad.addColorStop(0.75, "#f59e0b");
    grad.addColorStop(1.0, "#f43f5e");

    ctx.save();
    ctx.beginPath();
    this.grid.forEach((pt, i) => {
      const cx = xOfHour(pt.hour) + colW / 2;
      const cy = yOfIntensity(pt.carbonIntensity);
      if (i === 0) ctx.moveTo(cx, cy);
      else ctx.lineTo(cx, cy);
    });
    ctx.strokeStyle = grad;
    ctx.lineWidth = 2.6;
    ctx.stroke();

    // Soft area fill under curve
    ctx.lineTo(xOfHour(23) + colW / 2, pad.top + plotH);
    ctx.lineTo(xOfHour(0) + colW / 2, pad.top + plotH);
    ctx.closePath();
    ctx.fillStyle = "rgba(16, 185, 129, 0.08)";
    ctx.fill();
    ctx.restore();

    // Curve points
    this.grid.forEach((pt) => {
      const cx = xOfHour(pt.hour) + colW / 2;
      const cy = yOfIntensity(pt.carbonIntensity);
      ctx.beginPath();
      ctx.arc(cx, cy, pt.hour === this.currentHour ? 4.8 : 2.5, 0, Math.PI * 2);
      ctx.fillStyle = pt.hour === this.currentHour ? "#38bdf8" : "#e2e8f0";
      ctx.fill();
    });

    // 5. Current Hour Playhead
    const playX = xOfHour(this.currentHour) + colW / 2;
    ctx.save();
    ctx.strokeStyle = "#38bdf8";
    ctx.lineWidth = 2;
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(playX, pad.top);
    ctx.lineTo(playX, pad.top + plotH);
    ctx.stroke();
    ctx.restore();

    // 6. X-axis hour labels
    ctx.fillStyle = "#94a3b8";
    ctx.font = "11px JetBrains Mono, monospace";
    ctx.textAlign = "center";
    ctx.textBaseline = "top";
    for (let h = 0; h < 24; h += 2) {
      const label = `${String(h).padStart(2, "0")}:00`;
      ctx.fillText(label, xOfHour(h) + colW / 2, pad.top + plotH + 10);
    }
  }

  handleHover(e) {
    if (!this.plotMeta) return;
    const rect = this.canvas.getBoundingClientRect();
    const mx = e.clientX - rect.left;
    const my = e.clientY - rect.top;

    // Check workload block hit first
    const hit = this.hitRects.find(
      (r) => mx >= r.x && mx <= r.x + r.w && my >= r.y && my <= r.y + r.h
    );

    if (hit) {
      const { job, start, end } = hit;
      const shiftText =
        this.mode === "carbon-aware" && job.shiftHours > 0
          ? `<br/>Shifted: <strong>+${job.shiftHours}h</strong> (from ${String(job.baselineStart).padStart(2, "0")}:00)`
          : "";
      const savedText =
        this.mode === "carbon-aware"
          ? `<br/>CO₂ Saved: <strong>${job.savedCo2Kg.toFixed(2)} kg</strong> (${job.savedPct.toFixed(1)}%)`
          : "";
      this.showTooltip(
        mx,
        my,
        `<strong>${job.id} · ${job.name}</strong><br/>
        Priority: ${job.rawPriority} · ${job.power_kw.toFixed(1)} kW<br/>
        Window: ${String(start).padStart(2, "0")}:00–${String(end).padStart(2, "0")}:59${shiftText}${savedText}`
      );
      return;
    }

    // Otherwise show hourly grid carbon intensity
    const { pad, plotW, plotH, colW } = this.plotMeta;
    if (mx >= pad.left && mx <= pad.left + plotW && my >= pad.top && my <= pad.top + plotH) {
      const hour = Math.max(0, Math.min(23, Math.floor((mx - pad.left) / colW)));
      const pt = this.grid[hour];
      if (pt) {
        this.showTooltip(
          mx,
          my,
          `<strong>${String(hour).padStart(2, "0")}:00 UTC</strong><br/>
          Carbon Intensity: <strong>${pt.carbonIntensity} gCO₂/kWh</strong><br/>
          Carbon-Free Energy: ${Math.round(pt.carbonFreeShare * 100)}%<br/>
          Price: $${pt.priceUsdPerMwh.toFixed(2)}/MWh`
        );
        return;
      }
    }

    this.tooltipEl.classList.add("hidden");
  }

  showTooltip(mx, my, html) {
    this.tooltipEl.innerHTML = html;
    this.tooltipEl.classList.remove("hidden");
    const left = Math.min(this.canvas.parentElement.clientWidth - 230, mx + 14);
    const top = Math.max(8, my - 18);
    this.tooltipEl.style.left = `${Math.max(8, left)}px`;
    this.tooltipEl.style.top = `${top}px`;
  }
}
