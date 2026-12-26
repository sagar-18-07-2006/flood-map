import type { BasinData, FloodGeoJsonCollection, FloodGeoJsonFeature, LogEntry, ScenarioId } from '../types';

export type HazardTier = 'Dry' | 'Low' | 'Moderate' | 'High' | 'Severe';

export const HAZARD_COLORS: Record<HazardTier, string> = {
  Dry: 'transparent',
  Low: '#38BDF8',      // sky-400
  Moderate: '#0284C7', // sky-600
  High: '#D97706',     // amber-600
  Severe: '#DC2626',   // red-600
};

export function classifyHazard(depthM: number): HazardTier {
  if (depthM <= 0.05) return 'Dry';
  if (depthM < 0.8) return 'Low';
  if (depthM < 2.0) return 'Moderate';
  if (depthM < 3.5) return 'High';
  return 'Severe';
}

export function getAttenuationFactor(scenario: ScenarioId): number {
  if (scenario === '25yr') return 0.82;
  if (scenario === '100yr') return 0.72;
  if (scenario === 'extreme') return 0.65;
  return 0.72;
}

export function computeCellDepth(handM: number, stageRiseM: number, scenario: ScenarioId): number {
  if (stageRiseM <= 0.01) return 0;
  const k = getAttenuationFactor(scenario);
  return Math.max(0, Math.round((stageRiseM - handM * k) * 100) / 100);
}

export interface ComputedScenarioMetrics {
  inundatedAreaKm2: number;
  totalAreaKm2: number;
  percentInundated: number;
  peakDepthM: number;
  meanFloodDepthM: number;
  floodedCells: number;
  totalCells: number;
  exposedPopulation: number;
  tierCounts: Record<HazardTier, number>;
}

export function computeScenarioMetrics(
  geojson: FloodGeoJsonCollection | null,
  basin: BasinData,
  stageRiseM: number,
  scenario: ScenarioId
): ComputedScenarioMetrics {
  const tierCounts: Record<HazardTier, number> = {
    Dry: 0,
    Low: 0,
    Moderate: 0,
    High: 0,
    Severe: 0,
  };

  if (!geojson || geojson.features.length === 0) {
    return {
      inundatedAreaKm2: 0,
      totalAreaKm2: basin.stats.totalStudyAreaKm2,
      percentInundated: 0,
      peakDepthM: 0,
      meanFloodDepthM: 0,
      floodedCells: 0,
      totalCells: 0,
      exposedPopulation: 0,
      tierCounts,
    };
  }

  let totalAreaKm2 = 0;
  let inundatedAreaKm2 = 0;
  let peakDepthM = 0;
  let depthSum = 0;
  let floodedCells = 0;

  for (const feature of geojson.features) {
    const area = feature.properties.area_km2 || 0;
    totalAreaKm2 += area;
    const depth = computeCellDepth(feature.properties.hand_m, stageRiseM, scenario);
    const tier = classifyHazard(depth);
    tierCounts[tier] += 1;

    if (depth > 0.05) {
      inundatedAreaKm2 += area;
      depthSum += depth;
      floodedCells += 1;
      if (depth > peakDepthM) peakDepthM = depth;
    }
  }

  const percentInundated = totalAreaKm2 > 0 ? (inundatedAreaKm2 / totalAreaKm2) * 100 : 0;
  const exposedPopulation = Math.round(inundatedAreaKm2 * basin.popDensityPerKm2 * 0.42);

  return {
    inundatedAreaKm2: Math.round(inundatedAreaKm2 * 100) / 100,
    totalAreaKm2: Math.round(totalAreaKm2 * 100) / 100,
    percentInundated: Math.round(percentInundated * 10) / 10,
    peakDepthM: Math.round(peakDepthM * 100) / 100,
    meanFloodDepthM: floodedCells > 0 ? Math.round((depthSum / floodedCells) * 100) / 100 : 0,
    floodedCells,
    totalCells: geojson.features.length,
    exposedPopulation,
    tierCounts,
  };
}

export function buildComputedScenarioGeoJson(
  geojson: FloodGeoJsonCollection,
  stageRiseM: number,
  scenario: ScenarioId
) {
  return {
    type: 'FeatureCollection',
    name: `${geojson.name}_${scenario}_${stageRiseM.toFixed(1)}m`,
    properties: {
      stage_rise_m: stageRiseM,
      scenario,
      generated_at: new Date().toISOString(),
    },
    features: geojson.features.map((f: FloodGeoJsonFeature) => {
      const depth = computeCellDepth(f.properties.hand_m, stageRiseM, scenario);
      return {
        ...f,
        properties: {
          ...f.properties,
          simulated_stage_m: stageRiseM,
          simulated_depth_m: depth,
          simulated_hazard: classifyHazard(depth),
        },
      };
    }),
  };
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function formatNumber(n: number): string {
  return new Intl.NumberFormat('en-US').format(n);
}

export function triggerTextDownload(filename: string, content: string, mime = 'text/plain;charset=utf-8') {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export function formatLogsAsText(logs: LogEntry[]): string {
  return logs
    .slice()
    .reverse()
    .map((l) => `[${l.timestamp}] [${l.level.padEnd(7)}] [${l.stage.padEnd(10)}] ${l.message}`)
    .join('\n') + '\n';
}

export function parseCsvRows(csvText: string): { headers: string[]; rows: string[][] } {
  const lines = csvText.trim().split(/\r?\n/).filter(Boolean);
  if (lines.length === 0) return { headers: [], rows: [] };

  const parseLine = (line: string): string[] => {
    const out: string[] = [];
    let cur = '';
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') {
        if (inQuotes && line[i + 1] === '"') {
          cur += '"';
          i++;
        } else {
          inQuotes = !inQuotes;
        }
      } else if (ch === ',' && !inQuotes) {
        out.push(cur);
        cur = '';
      } else {
        cur += ch;
      }
    }
    out.push(cur);
    return out;
  };

  return {
    headers: parseLine(lines[0]),
    rows: lines.slice(1).map(parseLine),
  };
}
