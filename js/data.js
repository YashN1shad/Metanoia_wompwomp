/**
 * Stage 1 Data Module (Mock CSV datasets removed — populated live from Stage 2 API).
 */

export function loadGridData() {
  return Array.from({ length: 24 }, (_, hour) => ({
    hour,
    carbonIntensity: 0,
    carbonFreeShare: 0,
    priceUsdPerMwh: 0,
  }));
}

export function loadServerWorkloads() {
  return [];
}

export const SERVERS = [
  { id: 1, name: "Server Rack 01", role: "Low-Latency API & Inference" },
  { id: 2, name: "Server Rack 02", role: "LLM Training & GPU Compute" },
  { id: 3, name: "Server Rack 03", role: "Batch ETL & Data Pipelines" },
  { id: 4, name: "Server Rack 04", role: "3D Rendering & Transcoding" },
  { id: 5, name: "Server Rack 05", role: "Scientific Sim & Monte Carlo" },
  { id: 6, name: "Server Rack 06", role: "Snapshots & Cold-Tier Storage" },
  { id: 7, name: "Server Rack 07", role: "Stream Processing & Vector Index" },
  { id: 8, name: "Server Rack 08", role: "CI/CD Runners & Canary Checks" },
];
