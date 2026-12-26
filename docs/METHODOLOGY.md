# Flood Mapping Methodology

## Overview
BasinWatch maps riverine flood hazard zones across four major flood-prone basins using real-world elevation grids, river discharge forecasts, and rainfall observations sourced from Open-Meteo's keyless open geospatial APIs.

## Data Sources
1. **Topography (DEM)**: Copernicus DEM 90m elevation values fetched via the Open-Meteo Elevation API (`https://api.open-meteo.com/v1/elevation`).
2. **River Discharge**: Global Flood Awareness System (GloFAS) modeled discharge (`m³/s`) via the Open-Meteo Flood API (`https://flood-api.open-meteo.com/v1/flood`).
3. **Precipitation & Forecast**: 14-day historical + 7-day forecast precipitation totals via the Open-Meteo Forecast API (`https://api.open-meteo.com/v1/forecast`).
4. **Basemap Tiles**: Esri World Light Gray Canvas (cartographic light with reference labels), Esri World Imagery (satellite), and Esri World Topographic Map — all keyless public tile services.

## Flood Inundation Model (HAND-Proxy Thresholding)
Each study basin is discretized into a regular latitude/longitude grid in **EPSG:4326 (WGS 84)**:
- For each cell center, we compute its Haversine distance (`d_km`) to the nearest river centerline segment.
- We estimate **Height Above Nearest Drainage (HAND)**:
  `HAND = max(0, DEM_cell - DEM_river_node) + 0.28 × d_km`
- For a given flood water-stage rise `S` (meters above bankfull), flood depth is computed as:
  `depth = max(0, S - k × HAND)`
  where `k` scales attenuation across return periods (`0.82` for 25-year, `0.72` for 100-year, `0.65` for Extreme).
- Each cell is classified into a hazard tier:
  - **Dry**: `<= 0.05 m`
  - **Low**: `0.05 m – 0.80 m`
  - **Moderate**: `0.80 m – 2.00 m`
  - **High**: `2.00 m – 3.50 m`
  - **Severe**: `> 3.50 m`

## Verification & Reproducibility
All datasets are bundled locally in `/data` with SHA-256 checksums recorded in `/logs/processing_pipeline.log` and `/data/dataset_manifest.json`. You can re-run `node scripts/build-datasets.mjs` at any time to refresh every file directly from live APIs.
