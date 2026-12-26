export type TabId = 'map' | 'hydrology' | 'files' | 'logs';

export type BasemapId = 'light' | 'satellite' | 'topo';

export type ScenarioId = 'normal' | '25yr' | '100yr' | 'extreme' | 'custom';

export type LogLevel = 'INFO' | 'API' | 'COMPUTE' | 'EXPORT' | 'WARN' | 'ERROR';

export interface LogEntry {
  id: string;
  timestamp: string;
  level: LogLevel;
  stage: string;
  message: string;
}

export interface GaugeStation {
  id: string;
  name: string;
  lat: number;
  lng: number;
  type: string;
  elevationM: number;
  warningLevelM: number;
  dangerLevelM: number;
}

export interface EvacuationShelter {
  id: string;
  name: string;
  lat: number;
  lng: number;
  capacity: number;
  category: string;
  elevationM: number;
}

export interface HypsometricPoint {
  stageM: number;
  inundatedAreaKm2: number;
  percentBasin: number;
  maxDepthM: number;
}

export interface HydrologyPoint {
  basin_id: string;
  date: string;
  precipitation_mm: number;
  rain_prob_pct: number;
  river_discharge_m3s: number | null;
  discharge_mean_m3s: number | null;
  discharge_max_m3s: number | null;
  data_source: string;
}

export interface LandCoverExposure {
  basin_id: string;
  land_cover: string;
  inundated_km2_100yr: number;
  share_pct: number;
  exposed_assets: string;
}

export interface BasinData {
  id: string;
  name: string;
  region: string;
  riverName: string;
  country: string;
  center: [number, number];
  glofasPoint: [number, number];
  zoom: number;
  bounds: { minLat: number; maxLat: number; minLng: number; maxLng: number };
  datumElevM: number;
  thresholds: { warningM3s: number; dangerM3s: number; extremeM3s: number };
  popDensityPerKm2: number;
  returnStages: { normal: number; '25yr': number; '100yr': number; extreme: number };
  stats: {
    totalStudyAreaKm2: number;
    gridCells: number;
    minElevationM: number;
    maxElevationM: number;
    meanElevationM: number;
    inundated100yrKm2: number;
    peakDepth100yrM: number;
    latestDischargeM3s: number;
    peak21dDischargeM3s: number;
    totalPrecipitation21dMm: number;
  };
  riverPath: [number, number][];
  stations: GaugeStation[];
  shelters: EvacuationShelter[];
  hypsometricCurve: HypsometricPoint[];
  hydrologyTimeseries: HydrologyPoint[];
  landCoverExposure: LandCoverExposure[];
  floodGeoJsonFile: string;
}

export interface FloodCellProperties {
  basin_id: string;
  cell_id: string;
  elevation_m: number;
  river_elev_m: number;
  dist_to_river_km: number;
  hand_m: number;
  area_km2: number;
  depth_25yr_m: number;
  depth_100yr_m: number;
  depth_extreme_m: number;
  hazard_100yr: string;
}

export interface FloodGeoJsonFeature {
  type: 'Feature';
  properties: FloodCellProperties;
  geometry: {
    type: 'Polygon';
    coordinates: number[][][];
  };
}

export interface FloodGeoJsonCollection {
  type: 'FeatureCollection';
  name: string;
  features: FloodGeoJsonFeature[];
}

export interface DataFileRecord {
  path: string;
  filename: string;
  folder: 'data' | 'logs' | 'docs' | 'scripts';
  format: string;
  sizeBytes: number;
  records: number;
  crs: string;
  sha256: string;
  description: string;
}

export interface LayerVisibility {
  floodZones: boolean;
  riverNetwork: boolean;
  gaugeStations: boolean;
  shelters: boolean;
  elevationGrid: boolean;
  customLayer: boolean;
}
