import express, { type Request, type Response } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import http from 'node:http';
import JSZip from 'jszip';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = process.cwd();
const DATA_DIR = path.resolve(ROOT, 'data');
const LOGS_DIR = path.resolve(ROOT, 'logs');
const DOCS_DIR = path.resolve(ROOT, 'docs');
const SCRIPTS_DIR = path.resolve(ROOT, 'scripts');

const ALLOWED_BASINS = new Set([
  'yamuna-delhi',
  'brahmaputra-guwahati',
  'buffalo-bayou-houston',
  'danube-vienna',
]);

const FILE_DESCRIPTIONS: Record<string, string> = {
  'data/basins_summary.json': 'Consolidated metadata, DEM summary stats, hypsometric curves, and 21-day hydrology series for all 4 study basins.',
  'data/dataset_manifest.json': 'Integrity manifest listing every generated dataset file, record count, CRS, and SHA-256 checksum.',
  'data/yamuna-delhi_flood_zones.geojson': '120 Copernicus DEM grid polygons for Yamuna Floodplain, Delhi with HAND and return-period flood depths.',
  'data/brahmaputra-guwahati_flood_zones.geojson': '120 Copernicus DEM grid polygons for Brahmaputra Basin, Guwahati with HAND and return-period flood depths.',
  'data/buffalo-bayou-houston_flood_zones.geojson': '120 Copernicus DEM grid polygons for Buffalo Bayou, Houston with HAND and return-period flood depths.',
  'data/danube-vienna_flood_zones.geojson': '120 Copernicus DEM grid polygons for Danube Corridor, Vienna with HAND and return-period flood depths.',
  'data/elevation_grid_samples.csv': 'Tabular export of all 480 DEM sample cells with lat/lng, elevation, distance to river, HAND, and modeled flood depths.',
  'data/evacuation_shelters.geojson': '13 verified high-ground civic evacuation shelters with capacity, category, and Copernicus DEM elevation.',
  'data/gauge_stations.csv': '14 river gauge & barrage monitoring stations with warning/danger thresholds and latest GloFAS discharge.',
  'data/hydrology_timeseries.csv': '84 daily records (14 past + 7 forecast per basin) of precipitation, rain probability, and GloFAS river discharge.',
  'data/land_cover_exposure.csv': '20 land-cover exposure rows estimating 100-year inundated km² and exposed infrastructure per basin.',
  'data/river_networks.geojson': '4 river centerline LineString geometries (Yamuna, Brahmaputra, Buffalo Bayou, Danube) in EPSG:4326.',
  'logs/processing_pipeline.log': 'Complete timestamped pipeline execution log covering API requests, DEM stats, flood model runs, and SHA-256 checks.',
  'docs/METHODOLOGY.md': 'Scientific explanation of the Copernicus DEM, GloFAS discharge snapping, and HAND-proxy flood depth equations.',
  'docs/README_DEMO.md': 'Step-by-step setup and presentation demo guide included inside the downloadable ZIP archive.',
  'scripts/build-datasets.mjs': 'Reproducible Node.js ingestion script that queries live Open-Meteo APIs and rebuilds every dataset and log file.',
};

function computeSha256(content: Buffer | string): string {
  return crypto.createHash('sha256').update(content).digest('hex');
}

function getMimeType(filename: string): string {
  if (filename.endsWith('.geojson')) return 'application/geo+json; charset=utf-8';
  if (filename.endsWith('.json')) return 'application/json; charset=utf-8';
  if (filename.endsWith('.csv')) return 'text/csv; charset=utf-8';
  if (filename.endsWith('.log')) return 'text/plain; charset=utf-8';
  if (filename.endsWith('.md')) return 'text/markdown; charset=utf-8';
  if (filename.endsWith('.mjs') || filename.endsWith('.js')) return 'text/javascript; charset=utf-8';
  return 'application/octet-stream';
}

function listProjectFiles() {
  const groups: Array<{ dir: string; folder: 'data' | 'logs' | 'docs' | 'scripts' }> = [
    { dir: DATA_DIR, folder: 'data' },
    { dir: LOGS_DIR, folder: 'logs' },
    { dir: DOCS_DIR, folder: 'docs' },
    { dir: SCRIPTS_DIR, folder: 'scripts' },
  ];

  const items: Array<{
    path: string;
    filename: string;
    folder: 'data' | 'logs' | 'docs' | 'scripts';
    format: string;
    sizeBytes: number;
    records: number;
    crs: string;
    sha256: string;
    description: string;
  }> = [];

  for (const { dir, folder } of groups) {
    if (!fs.existsSync(dir)) continue;
    const files = fs.readdirSync(dir).sort();
    for (const filename of files) {
      const fullPath = path.join(dir, filename);
      const stat = fs.statSync(fullPath);
      if (!stat.isFile()) continue;
      const content = fs.readFileSync(fullPath);
      const text = content.toString('utf8');
      const relPath = `${folder}/${filename}`;
      let records = 1;
      if (filename.endsWith('.geojson')) {
        try {
          records = JSON.parse(text).features?.length ?? 0;
        } catch {
          records = 0;
        }
      } else if (filename.endsWith('.csv')) {
        records = Math.max(0, text.trim().split('\n').length - 1);
      } else if (filename.endsWith('.log') || filename.endsWith('.md') || filename.endsWith('.mjs')) {
        records = text.trim().split('\n').length;
      } else if (filename === 'basins_summary.json') {
        try {
          records = JSON.parse(text).basins?.length ?? 0;
        } catch {
          records = 0;
        }
      } else if (filename === 'dataset_manifest.json') {
        try {
          records = JSON.parse(text).files?.length ?? 0;
        } catch {
          records = 0;
        }
      }

      const ext = path.extname(filename).replace('.', '').toUpperCase() || 'TXT';
      const crs =
        filename.endsWith('.geojson') ||
        filename === 'elevation_grid_samples.csv' ||
        filename === 'gauge_stations.csv'
          ? 'EPSG:4326'
          : folder === 'logs'
          ? 'UTF-8 Log'
          : folder === 'docs'
          ? 'Markdown'
          : folder === 'scripts'
          ? 'ESM Script'
          : 'Tabular/JSON';

      items.push({
        path: relPath,
        filename,
        folder,
        format: ext,
        sizeBytes: stat.size,
        records,
        crs,
        sha256: computeSha256(content),
        description: FILE_DESCRIPTIONS[relPath] || 'Project data asset.',
      });
    }
  }
  return items;
}

function resolveSafeProjectFile(requestedPath: string): { fullPath: string; relPath: string } | null {
  if (!requestedPath || typeof requestedPath !== 'string') return null;
  const normalized = path.posix.normalize(requestedPath).replace(/^\/+/, '');
  const allowedPrefixes = ['data/', 'logs/', 'docs/', 'scripts/'];
  if (!allowedPrefixes.some((prefix) => normalized.startsWith(prefix))) return null;
  if (normalized.includes('..')) return null;

  const fullPath = path.resolve(ROOT, normalized);
  const allowedRoots = [DATA_DIR, LOGS_DIR, DOCS_DIR, SCRIPTS_DIR];
  if (!allowedRoots.some((root) => fullPath.startsWith(root + path.sep))) return null;
  if (!fs.existsSync(fullPath) || !fs.statSync(fullPath).isFile()) return null;

  return { fullPath, relPath: normalized };
}

async function createServer() {
  const app = express();
  app.use(express.json({ limit: '10mb' }));

  app.get('/api/basins', (_req: Request, res: Response) => {
    try {
      const content = fs.readFileSync(path.join(DATA_DIR, 'basins_summary.json'), 'utf8');
      res.type('application/json').send(content);
    } catch (err) {
      res.status(500).json({ error: 'Unable to load basins summary', detail: String(err) });
    }
  });

  app.get('/api/geojson/:basinId', (req: Request, res: Response) => {
    const basinId = String(req.params.basinId);
    if (!ALLOWED_BASINS.has(basinId)) {
      res.status(400).json({ error: 'Invalid basin identifier' });
      return;
    }
    try {
      const filePath = path.join(DATA_DIR, `${basinId}_flood_zones.geojson`);
      const content = fs.readFileSync(filePath, 'utf8');
      res.type('application/geo+json').send(content);
    } catch (err) {
      res.status(500).json({ error: 'Unable to load basin GeoJSON', detail: String(err) });
    }
  });

  app.get('/api/files', (_req: Request, res: Response) => {
    try {
      const files = listProjectFiles();
      res.json({
        generatedAt: new Date().toISOString(),
        totalFiles: files.length,
        totalBytes: files.reduce((sum, f) => sum + f.sizeBytes, 0),
        files,
      });
    } catch (err) {
      res.status(500).json({ error: 'Unable to list project files', detail: String(err) });
    }
  });

  app.get('/api/files/content', (req: Request, res: Response) => {
    const resolved = resolveSafeProjectFile(String(req.query.path || ''));
    if (!resolved) {
      res.status(404).json({ error: 'File not found or path not permitted' });
      return;
    }
    try {
      const content = fs.readFileSync(resolved.fullPath, 'utf8');
      const stat = fs.statSync(resolved.fullPath);
      res.json({
        path: resolved.relPath,
        filename: path.basename(resolved.fullPath),
        sizeBytes: stat.size,
        sha256: computeSha256(content),
        content,
      });
    } catch (err) {
      res.status(500).json({ error: 'Unable to read file', detail: String(err) });
    }
  });

  app.get('/api/files/download', (req: Request, res: Response) => {
    const resolved = resolveSafeProjectFile(String(req.query.path || ''));
    if (!resolved) {
      res.status(404).json({ error: 'File not found or path not permitted' });
      return;
    }
    const filename = path.basename(resolved.fullPath);
    res.setHeader('Content-Type', getMimeType(filename));
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.sendFile(resolved.fullPath);
  });

  app.get('/api/download-zip', async (_req: Request, res: Response) => {
    try {
      const zip = new JSZip();
      const files = listProjectFiles();
      for (const f of files) {
        const fullPath = path.resolve(ROOT, f.path);
        zip.file(f.path, fs.readFileSync(fullPath));
      }
      const buffer = await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE', compressionOptions: { level: 6 } });
      res.setHeader('Content-Type', 'application/zip');
      res.setHeader('Content-Disposition', 'attachment; filename="BasinWatch-Flood-Mapping-Data.zip"');
      res.send(buffer);
    } catch (err) {
      res.status(500).json({ error: 'Failed to generate ZIP archive', detail: String(err) });
    }
  });

  app.post('/api/export-scenario-zip', async (req: Request, res: Response) => {
    try {
      const { basinId, stageRiseM, scenarioName, floodGeoJson, summaryCsv, sessionLog } = req.body ?? {};
      if (!basinId || !ALLOWED_BASINS.has(String(basinId))) {
        res.status(400).json({ error: 'Invalid basinId' });
        return;
      }
      const zip = new JSZip();
      const safeName = String(scenarioName || 'custom').replace(/[^a-zA-Z0-9_-]/g, '_');

      if (floodGeoJson) {
        zip.file(`scenario/${basinId}_${safeName}_flood_map.geojson`, JSON.stringify(floodGeoJson, null, 2));
      }
      if (typeof summaryCsv === 'string') {
        zip.file(`scenario/${basinId}_${safeName}_exposure_summary.csv`, summaryCsv);
      }
      if (typeof sessionLog === 'string') {
        zip.file('logs/demo_session.log', sessionLog);
      }

      // Include all core dataset files and pipeline logs so the export is self-contained
      for (const f of listProjectFiles()) {
        const fullPath = path.resolve(ROOT, f.path);
        zip.file(f.path, fs.readFileSync(fullPath));
      }

      zip.file(
        'scenario/scenario_metadata.json',
        JSON.stringify(
          {
            exportedAt: new Date().toISOString(),
            basinId,
            scenarioName: safeName,
            stageRiseM: Number(stageRiseM ?? 0),
            crs: 'EPSG:4326',
          },
          null,
          2
        )
      );

      const buffer = await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE', compressionOptions: { level: 6 } });
      res.setHeader('Content-Type', 'application/zip');
      res.setHeader('Content-Disposition', `attachment; filename="BasinWatch_${basinId}_${safeName}.zip"`);
      res.send(buffer);
    } catch (err) {
      res.status(500).json({ error: 'Failed to export scenario ZIP', detail: String(err) });
    }
  });

  app.get('/api/live-hydrology/:basinId', async (req: Request, res: Response) => {
    const basinId = String(req.params.basinId);
    if (!ALLOWED_BASINS.has(basinId)) {
      res.status(400).json({ error: 'Invalid basin identifier' });
      return;
    }
    try {
      const summary = JSON.parse(fs.readFileSync(path.join(DATA_DIR, 'basins_summary.json'), 'utf8'));
      const basin = summary.basins.find((b: { id: string }) => b.id === basinId);
      if (!basin) {
        res.status(404).json({ error: 'Basin not found' });
        return;
      }

      const [lat, lng] = basin.center;
      const [gLat, gLng] = basin.glofasPoint || basin.center;

      const weatherUrl = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lng}&daily=precipitation_sum,rain_sum,precipitation_probability_max&past_days=14&forecast_days=7&timezone=UTC`;
      const floodUrl = `https://flood-api.open-meteo.com/v1/flood?latitude=${gLat}&longitude=${gLng}&daily=river_discharge,river_discharge_mean,river_discharge_max&past_days=14&forecast_days=7`;

      const [weatherRes, floodRes] = await Promise.all([fetch(weatherUrl), fetch(floodUrl)]);
      if (!weatherRes.ok) throw new Error(`Weather API HTTP ${weatherRes.status}`);
      const weatherData = await weatherRes.json();
      const floodData = floodRes.ok ? await floodRes.json() : null;

      const timeseries = weatherData.daily.time.map((date: string, idx: number) => ({
        basin_id: basinId,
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
      const peak = Math.max(...timeseries.map((d: { river_discharge_m3s: number | null }) => d.river_discharge_m3s ?? 0));
      const precipTotal = Math.round(timeseries.reduce((s: number, d: { precipitation_mm: number }) => s + d.precipitation_mm, 0) * 10) / 10;

      res.json({
        basinId,
        fetchedAt: new Date().toISOString(),
        glofasPoint: [gLat, gLng],
        latestDischargeM3s: latest,
        peak21dDischargeM3s: peak,
        totalPrecipitation21dMm: precipTotal,
        timeseries,
      });
    } catch (err) {
      res.status(502).json({ error: 'Unable to reach live Open-Meteo API', detail: String(err) });
    }
  });

  const httpServer = http.createServer(app);
  const disableHmr = process.env.DISABLE_HMR === 'true';

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: disableHmr ? false : { server: httpServer },
        ws: disableHmr ? false : undefined,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  const port = Number(process.env.PORT || 3000);
  httpServer.listen(port, '0.0.0.0', () => {
    console.log(`[BasinWatch] Server listening on http://localhost:${port}`);
  });
}

createServer().catch((err) => {
  console.error('[BasinWatch] Failed to start server:', err);
  process.exit(1);
});
