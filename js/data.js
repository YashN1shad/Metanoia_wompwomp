export const GRID_CARBON_CSV = `timestamp_utc,hour_index,region_id,carbon_intensity_gco2eq_per_kwh,carbon_free_energy_share,electricity_price_usd_per_mwh
2026-12-12T00:00:00Z,0,IN-SO,486,0.32,59.18
2026-12-12T01:00:00Z,1,IN-SO,467,0.33,48.81
2026-12-12T02:00:00Z,2,IN-SO,499,0.34,46.37
2026-12-12T03:00:00Z,3,IN-SO,473,0.31,49.3
2026-12-12T04:00:00Z,4,IN-SO,483,0.28,53.78
2026-12-12T05:00:00Z,5,IN-SO,490,0.29,48.51
2026-12-12T06:00:00Z,6,IN-SO,407,0.41,54.21
2026-12-12T07:00:00Z,7,IN-SO,352,0.56,39.26
2026-12-12T08:00:00Z,8,IN-SO,304,0.64,40.94
2026-12-12T09:00:00Z,9,IN-SO,265,0.73,31.76
2026-12-12T10:00:00Z,10,IN-SO,241,0.79,32.2
2026-12-12T11:00:00Z,11,IN-SO,234,0.77,46.37
2026-12-12T12:00:00Z,12,IN-SO,258,0.73,35.61
2026-12-12T13:00:00Z,13,IN-SO,305,0.73,33.33
2026-12-12T14:00:00Z,14,IN-SO,319,0.64,31.59
2026-12-12T15:00:00Z,15,IN-SO,348,0.51,34.88
2026-12-12T16:00:00Z,16,IN-SO,412,0.46,51.06
2026-12-12T17:00:00Z,17,IN-SO,466,0.32,116.04
2026-12-12T18:00:00Z,18,IN-SO,472,0.33,100.11
2026-12-12T19:00:00Z,19,IN-SO,487,0.34,114.58
2026-12-12T20:00:00Z,20,IN-SO,470,0.31,117.26
2026-12-12T21:00:00Z,21,IN-SO,462,0.34,101.27
2026-12-12T22:00:00Z,22,IN-SO,467,0.3,59.13
2026-12-12T23:00:00Z,23,IN-SO,490,0.33,54.5`;

export const WORKLOADS_V2_CSV = `workload_id,workload_type,priority,power_demand_kw,duration_hours,total_energy_kwh,earliest_start_utc,deadline_utc,is_interruptible
WL-001,AI Training,medium,15.95,7,111.65,2026-12-12T02:00:00Z,2026-12-12T10:59:00Z,True
WL-002,Database Backup,high,4.03,3,12.09,2026-12-12T13:00:00Z,2026-12-12T23:59:00Z,False
WL-003,Video Transcoding,medium,11.32,2,22.64,2026-12-12T09:00:00Z,2026-12-12T23:59:00Z,True
WL-004,AI Training,medium,18.66,8,149.28,2026-12-12T00:00:00Z,2026-12-12T12:59:00Z,True
WL-005,Database Backup,high,3.79,2,7.58,2026-12-12T04:00:00Z,2026-12-12T13:59:00Z,False
WL-006,Video Transcoding,low,11.56,5,57.8,2026-12-12T03:00:00Z,2026-12-12T21:59:00Z,True
WL-007,AI Training,low,31.76,4,127.04,2026-12-12T05:00:00Z,2026-12-12T21:59:00Z,True
WL-008,Database Backup,medium,4.31,2,8.62,2026-12-12T08:00:00Z,2026-12-12T15:59:00Z,False
WL-009,Video Transcoding,low,10.39,4,41.56,2026-12-12T11:00:00Z,2026-12-12T19:59:00Z,True
WL-010,AI Training,medium,41.15,3,123.45,2026-12-12T06:00:00Z,2026-12-12T21:59:00Z,True
WL-011,Database Backup,high,2.93,1,2.93,2026-12-12T00:00:00Z,2026-12-12T21:59:00Z,False
WL-012,Video Transcoding,medium,16.05,3,48.15,2026-12-12T08:00:00Z,2026-12-12T16:59:00Z,True
WL-013,AI Training,low,15.96,5,79.8,2026-12-12T07:00:00Z,2026-12-12T23:59:00Z,True
WL-014,Database Backup,medium,2.48,1,2.48,2026-12-12T03:00:00Z,2026-12-12T21:59:00Z,False
WL-015,Video Transcoding,low,17.6,4,70.4,2026-12-12T11:00:00Z,2026-12-12T22:59:00Z,True
WL-016,AI Training,medium,35.5,6,213.0,2026-12-12T00:00:00Z,2026-12-12T23:59:00Z,True
WL-017,Database Backup,high,4.24,2,8.48,2026-12-12T11:00:00Z,2026-12-12T19:59:00Z,False
WL-018,Video Transcoding,low,7.9,1,7.9,2026-12-12T00:00:00Z,2026-12-12T20:59:00Z,True
WL-019,AI Training,low,16.78,5,83.9,2026-12-12T09:00:00Z,2026-12-12T20:59:00Z,True
WL-020,Database Backup,high,4.17,3,12.51,2026-12-12T10:00:00Z,2026-12-12T21:59:00Z,False
WL-021,Video Transcoding,low,7.39,5,36.95,2026-12-12T03:00:00Z,2026-12-12T10:59:00Z,True
WL-022,AI Training,low,25.16,8,201.28,2026-12-12T15:00:00Z,2026-12-12T23:59:00Z,True
WL-023,Database Backup,high,5.26,3,15.78,2026-12-12T05:00:00Z,2026-12-12T23:59:00Z,False
WL-024,Video Transcoding,medium,16.02,4,64.08,2026-12-12T10:00:00Z,2026-12-12T18:59:00Z,True
WL-025,AI Training,low,35.47,8,283.76,2026-12-12T02:00:00Z,2026-12-12T14:59:00Z,True
WL-026,Database Backup,medium,1.93,1,1.93,2026-12-12T00:00:00Z,2026-12-12T09:59:00Z,False
WL-027,Video Transcoding,medium,11.25,1,11.25,2026-12-12T10:00:00Z,2026-12-12T23:59:00Z,True
WL-028,AI Training,low,15.74,8,125.92,2026-12-12T14:00:00Z,2026-12-12T23:59:00Z,True
WL-029,Database Backup,medium,2.66,2,5.32,2026-12-12T15:00:00Z,2026-12-12T18:59:00Z,False
WL-030,Video Transcoding,low,11.42,2,22.84,2026-12-12T00:00:00Z,2026-12-12T18:59:00Z,True
WL-031,AI Training,medium,41.61,6,249.66,2026-12-12T15:00:00Z,2026-12-12T23:59:00Z,True
WL-032,Database Backup,medium,3.03,3,9.09,2026-12-12T02:00:00Z,2026-12-12T21:59:00Z,False
WL-033,Video Transcoding,medium,16.56,1,16.56,2026-12-12T07:00:00Z,2026-12-12T12:59:00Z,True
WL-034,AI Training,low,42.88,5,214.4,2026-12-12T05:00:00Z,2026-12-12T18:59:00Z,True
WL-035,Database Backup,high,4.11,2,8.22,2026-12-12T08:00:00Z,2026-12-12T13:59:00Z,False
WL-036,Database Backup,urgent,1.52,2,3.04,2026-12-12T17:00:00Z,2026-12-12T19:59:00Z,False
WL-037,AI Training,urgent,28.03,3,84.09,2026-12-12T15:00:00Z,2026-12-12T18:59:00Z,False
WL-038,Video Transcoding,urgent,17.92,4,71.68,2026-12-12T00:00:00Z,2026-12-12T04:59:00Z,False
WL-039,Database Backup,urgent,1.58,2,3.16,2026-12-12T15:00:00Z,2026-12-12T17:59:00Z,False
WL-040,AI Training,urgent,36.63,4,146.52,2026-12-12T07:00:00Z,2026-12-12T11:59:00Z,False`;

function parseCsvRows(csvText) {
  const [headerLine, ...lines] = csvText.trim().split(/\r?\n/);
  const headers = headerLine.split(",");
  return lines.map((line) => {
    const values = line.split(",");
    const row = {};
    headers.forEach((h, idx) => {
      row[h.trim()] = (values[idx] ?? "").trim();
    });
    return row;
  });
}

function parseUtcHour(isoString) {
  const match = isoString.match(/T(\d{2}):/);
  return match ? Number(match[1]) : 0;
}

export function loadGridData() {
  return parseCsvRows(GRID_CARBON_CSV).map((row) => ({
    hour: Number(row.hour_index),
    timestampUtc: row.timestamp_utc,
    regionId: row.region_id,
    carbonIntensity: Number(row.carbon_intensity_gco2eq_per_kwh),
    carbonFreeShare: Number(row.carbon_free_energy_share),
    priceUsdPerMwh: Number(row.electricity_price_usd_per_mwh),
  }));
}

export function loadServerWorkloads() {
  // Per specification: simulated_datacenter_workloads-v2.csv is assigned ONLY to Server 1;
  // Servers 2 through 6 are left blank.
  return parseCsvRows(WORKLOADS_V2_CSV).map((row) => ({
    id: row.workload_id,
    name: row.workload_type,
    target_server_id: 1,
    rawPriority: row.priority,
    priority: row.priority === "urgent" ? "urgent" : "flexible",
    power_kw: Number(row.power_demand_kw),
    duration_hours: Number(row.duration_hours),
    total_energy_kwh: Number(row.total_energy_kwh),
    arrival_hour: parseUtcHour(row.earliest_start_utc),
    deadline_hour: parseUtcHour(row.deadline_utc),
    is_interruptible: row.is_interruptible === "True",
  }));
}

export const SERVERS = [
  { id: 1, name: "Server Rack 01", role: "Primary Compute & AI Cluster" },
  { id: 2, name: "Server Rack 02", role: "Standby Rack (Unassigned)" },
  { id: 3, name: "Server Rack 03", role: "Standby Rack (Unassigned)" },
  { id: 4, name: "Server Rack 04", role: "Standby Rack (Unassigned)" },
  { id: 5, name: "Server Rack 05", role: "Standby Rack (Unassigned)" },
  { id: 6, name: "Server Rack 06", role: "Standby Rack (Unassigned)" },
  { id: 7, name: "Server Rack 07", role: "Standby Rack (Unassigned)" },
  { id: 8, name: "Server Rack 08", role: "Standby Rack (Unassigned)" },
];
