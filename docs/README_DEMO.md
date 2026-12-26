# BasinWatch — Demo & Project Guide

## Quick Start (After Unzipping)
1. Install dependencies:
   ```bash
   npm install
   ```
2. Start the full-stack app:
   ```bash
   npm run dev
   ```
3. Open `http://localhost:3000` in your browser.

## What to Show in Your Demo
1. **Flood Map Tab**: Switch between the four global basins (Yamuna Delhi, Brahmaputra Guwahati, Buffalo Bayou Houston, Danube Vienna). Toggle **Light Map / Satellite / Topographic** basemaps, toggle layers (Inundation Zones, River Network, Gauge Stations, Evacuation Shelters, Elevation Grid), and drag the **Water Level Rise** slider to watch flood polygons and exposure metrics recompute live. Click any flood cell or station for exact DEM elevation and depth figures. You can also upload your own `.geojson` file onto the map.
2. **Hydrology Tab**: Show the real 21-day GloFAS river discharge hydrograph, precipitation forecast, hypsometric stage-inundation curve, and land cover exposure breakdown. Click **Refresh Live API** to pull fresh live data directly from Open-Meteo and log the call.
3. **Data Files Tab**: Inspect every real GeoJSON, CSV, JSON, log, and Markdown file directly inside the browser (table view for CSV, formatted preview for GeoJSON/JSON), view SHA-256 integrity checksums, download individual files, or download the complete **ZIP archive** containing all data, logs, and documentation.
4. **Project Logs Tab**: Show the real build & pipeline log (`logs/processing_pipeline.log`) alongside the live session activity log tracking every interaction, computation, API call, and export.

## Folder Contents
- `data/`: Real GeoJSON polygons, river networks, evacuation shelters, DEM elevation CSV, gauge stations CSV, hydrology timeseries CSV, land cover exposure CSV, and `dataset_manifest.json`.
- `logs/`: `processing_pipeline.log` recording every step of dataset generation, API retrieval, validation, and checksums.
- `docs/`: `METHODOLOGY.md` and `README_DEMO.md`.
- `scripts/build-datasets.mjs`: Reproducible script to refresh datasets from live Open-Meteo APIs.
