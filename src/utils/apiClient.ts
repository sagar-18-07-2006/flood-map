import type { BasinData, DataFileRecord, FloodGeoJsonCollection, HydrologyPoint } from '../types';

async function fetchJsonWithFallback<T>(primaryUrl: string, fallbackUrl: string): Promise<T> {
  try {
    const res = await fetch(primaryUrl);
    if (res.ok) {
      const ct = res.headers.get('content-type') || '';
      if (ct.includes('json')) {
        return (await res.json()) as T;
      }
    }
  } catch {
    // Fall through to static asset
  }
  const fallback = await fetch(fallbackUrl);
  if (!fallback.ok) throw new Error(`HTTP ${fallback.status}`);
  return (await fallback.json()) as T;
}

export async function loadBasinsSummary(): Promise<{ generatedAt: string; basins: BasinData[] }> {
  return fetchJsonWithFallback('/api/basins', '/data/basins_summary.json');
}

export async function loadBasinGeoJson(basinId: string): Promise<FloodGeoJsonCollection> {
  return fetchJsonWithFallback(`/api/geojson/${basinId}`, `/data/${basinId}_flood_zones.geojson`);
}

export async function loadFilesManifest(): Promise<{
  generatedAt: string;
  totalFiles: number;
  totalBytes: number;
  files: DataFileRecord[];
}> {
  return fetchJsonWithFallback('/api/files', '/files_manifest.json');
}

export async function loadProjectFileContent(relPath: string): Promise<string> {
  try {
    const res = await fetch(`/api/files/content?path=${encodeURIComponent(relPath)}`);
    if (res.ok) {
      const ct = res.headers.get('content-type') || '';
      if (ct.includes('json')) {
        const data = await res.json();
        if (typeof data.content === 'string') return data.content;
      }
    }
  } catch {
    // Fall through to static asset
  }
  const safeRel = relPath.replace(/^\/+/, '');
  const fallback = await fetch(`/${safeRel}`);
  if (!fallback.ok) throw new Error(`HTTP ${fallback.status}`);
  return fallback.text();
}

export async function downloadProjectFile(relPath: string, filename: string): Promise<void> {
  const safeRel = relPath.replace(/^\/+/, '');
  const isBinary = filename.endsWith('.pptx');
  if (isBinary) {
    let res: Response | null = null;
    try {
      const apiRes = await fetch(`/api/files/download?path=${encodeURIComponent(safeRel)}`);
      if (apiRes.ok) res = apiRes;
    } catch {
      // Fall through to static asset
    }
    if (!res) {
      const staticRes = await fetch(`/${safeRel}`);
      if (!staticRes.ok) throw new Error(`HTTP ${staticRes.status}`);
      res = staticRes;
    }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    return;
  }

  const content = await loadProjectFileContent(safeRel);
  const mime = filename.endsWith('.geojson')
    ? 'application/geo+json;charset=utf-8'
    : filename.endsWith('.json')
    ? 'application/json;charset=utf-8'
    : filename.endsWith('.csv')
    ? 'text/csv;charset=utf-8'
    : 'text/plain;charset=utf-8';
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

export async function fetchLiveHydrology(basin: BasinData): Promise<{
  fetchedAt: string;
  latestDischargeM3s: number;
  peak21dDischargeM3s: number;
  totalPrecipitation21dMm: number;
  timeseries: HydrologyPoint[];
}> {
  // Try Express proxy first; if unavailable (static Vercel deploy), query Open-Meteo directly (CORS-enabled & keyless)
  try {
    const res = await fetch(`/api/live-hydrology/${basin.id}`);
    if (res.ok && (res.headers.get('content-type') || '').includes('json')) {
      return await res.json();
    }
  } catch {
    // Fall through to direct browser fetch
  }

  const [lat, lng] = basin.center;
  const [gLat, gLng] = basin.glofasPoint || basin.center;
  const weatherUrl = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lng}&daily=precipitation_sum,rain_sum,precipitation_probability_max&past_days=14&forecast_days=7&timezone=UTC`;
  const floodUrl = `https://flood-api.open-meteo.com/v1/flood?latitude=${gLat}&longitude=${gLng}&daily=river_discharge,river_discharge_mean,river_discharge_max&past_days=14&forecast_days=7`;

  const [weatherRes, floodRes] = await Promise.all([fetch(weatherUrl), fetch(floodUrl)]);
  if (!weatherRes.ok) throw new Error(`Weather API HTTP ${weatherRes.status}`);
  const weatherData = await weatherRes.json();
  const floodData = floodRes.ok ? await floodRes.json() : null;

  const timeseries: HydrologyPoint[] = weatherData.daily.time.map((date: string, idx: number) => ({
    basin_id: basin.id,
    date,
    precipitation_mm: Math.round((weatherData.daily.precipitation_sum[idx] ?? 0) * 100) / 100,
    rain_prob_pct: weatherData.daily.precipitation_probability_max[idx] ?? 0,
    river_discharge_m3s:
      floodData?.daily?.river_discharge?.[idx] != null
        ? Math.round(floodData.daily.river_discharge[idx] * 100) / 100
        : null,
    discharge_mean_m3s:
      floodData?.daily?.river_discharge_mean?.[idx] != null
        ? Math.round(floodData.daily.river_discharge_mean[idx] * 100) / 100
        : null,
    discharge_max_m3s:
      floodData?.daily?.river_discharge_max?.[idx] != null
        ? Math.round(floodData.daily.river_discharge_max[idx] * 100) / 100
        : null,
    data_source: floodData ? 'Live Open-Meteo GloFAS + Forecast' : 'Live Open-Meteo Forecast',
  }));

  const latest = [...timeseries].reverse().find((d) => d.river_discharge_m3s != null)?.river_discharge_m3s ?? 0;
  const peak = Math.max(...timeseries.map((d) => d.river_discharge_m3s ?? 0));
  const precipTotal = Math.round(timeseries.reduce((s, d) => s + d.precipitation_mm, 0) * 10) / 10;

  return {
    fetchedAt: new Date().toISOString(),
    latestDischargeM3s: latest,
    peak21dDischargeM3s: peak,
    totalPrecipitation21dMm: precipTotal,
    timeseries,
  };
}
