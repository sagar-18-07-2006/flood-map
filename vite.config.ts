import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import crypto from 'node:crypto';
import fs from 'fs';
import path from 'path';
import {defineConfig} from 'vite';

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
  'docs/BasinWatch_Presentation.pptx': '9-slide widescreen PowerPoint deck presenting BasinWatch with real data charts, logs, and a blank bottom-right square on every slide.',
  'docs/README_DEMO.md': 'Step-by-step setup and presentation demo guide for running BasinWatch.',
  'scripts/build-datasets.mjs': 'Reproducible Node.js ingestion script that queries live Open-Meteo APIs and rebuilds every dataset and log file.',
  'scripts/build-presentation.mjs': 'Reproducible Node.js script that generates docs/BasinWatch_Presentation.pptx from live project datasets.',
};

function buildFilesManifest(rootDir: string) {
  const folders = ['data', 'logs', 'docs', 'scripts'] as const;
  const files: Array<{
    path: string;
    filename: string;
    folder: (typeof folders)[number];
    format: string;
    sizeBytes: number;
    records: number;
    crs: string;
    sha256: string;
    description: string;
  }> = [];

  for (const folder of folders) {
    const dir = path.resolve(rootDir, folder);
    if (!fs.existsSync(dir)) continue;
    for (const filename of fs.readdirSync(dir).sort()) {
      const fullPath = path.join(dir, filename);
      const stat = fs.statSync(fullPath);
      if (!stat.isFile()) continue;
      const buf = fs.readFileSync(fullPath);
      const text = buf.toString('utf8');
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
      } else if (filename.endsWith('.pptx')) {
        records = 9;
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
          ? filename.endsWith('.pptx') ? 'PowerPoint' : 'Markdown'
          : folder === 'scripts'
          ? 'ESM Script'
          : 'Tabular/JSON';

      files.push({
        path: relPath,
        filename,
        folder,
        format: ext,
        sizeBytes: stat.size,
        records,
        crs,
        sha256: crypto.createHash('sha256').update(buf).digest('hex'),
        description: FILE_DESCRIPTIONS[relPath] || 'Project data asset.',
      });
    }
  }

  return {
    generatedAt: new Date().toISOString(),
    totalFiles: files.length,
    totalBytes: files.reduce((sum, f) => sum + f.sizeBytes, 0),
    files,
  };
}

export default defineConfig(() => {
  return {
    plugins: [
      react(),
      tailwindcss(),
      // Copies src/assets into dist/ so root-relative URLs like
      // "/src/assets/images/..." (e.g. generate_image output) still resolve
      // in production builds. Do not remove.
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(__dirname, 'dist');
          const srcAssets = path.resolve(__dirname, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, {recursive: true, force: true});
          }
        },
      },
      // Copies static dataset, log, docs, and script directories into dist/ and
      // generates dist/files_manifest.json so static hosts like Vercel work with zero backend.
      {
        name: 'copy-static-flood-datasets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) return;
          const distDir = path.resolve(__dirname, 'dist');
          if (!fs.existsSync(distDir)) return;
          for (const folder of ['data', 'logs', 'docs', 'scripts']) {
            const srcDir = path.resolve(__dirname, folder);
            const destDir = path.resolve(distDir, folder);
            if (fs.existsSync(srcDir)) {
              fs.cpSync(srcDir, destDir, {recursive: true, force: true});
            }
          }
          const manifest = buildFilesManifest(__dirname);
          fs.writeFileSync(
            path.join(distDir, 'files_manifest.json'),
            JSON.stringify(manifest, null, 2)
          );
        },
      },
    ],
    // Pre-bundle pre-installed React hook libraries at boot so lazy discovery
    // with HMR disabled cannot split React across mismatched .vite/deps hashes.
    optimizeDeps: {
      include: ['react', 'react-dom', 'react-dom/client', 'lucide-react'],
    },
    resolve: {
      dedupe: ['react', 'react-dom'],
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
