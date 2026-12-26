import { useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react';
import L from 'leaflet';
import {
  Crosshair,
  Download,
  Layers,
  RotateCcw,
  Upload,
  X,
} from 'lucide-react';
import type {
  BasemapId,
  BasinData,
  FloodCellProperties,
  FloodGeoJsonCollection,
  LayerVisibility,
  LogLevel,
  ScenarioId,
} from '../types';
import {
  buildComputedScenarioGeoJson,
  classifyHazard,
  computeCellDepth,
  computeScenarioMetrics,
  formatNumber,
  HAZARD_COLORS,
  type HazardTier,
} from '../utils/floodMath';

interface FloodMapViewProps {
  basins: BasinData[];
  selectedBasin: BasinData;
  onSelectBasin: (basinId: string) => void;
  floodGeoJson: FloodGeoJsonCollection | null;
  loadingGeoJson: boolean;
  scenario: ScenarioId;
  stageRiseM: number;
  onChangeScenario: (scenario: ScenarioId, stage: number) => void;
  onChangeStage: (stage: number) => void;
  onLog: (level: LogLevel, stage: string, message: string) => void;
  sessionLogText: string;
}

const BASEMAP_TILES: Record<BasemapId, { label: string; url: string; attribution: string; maxZoom: number }> = {
  light: {
    label: 'Light Map',
    url: 'https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png',
    attribution: '&copy; OpenStreetMap &copy; CARTO',
    maxZoom: 19,
  },
  satellite: {
    label: 'Satellite',
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
    attribution: 'Tiles &copy; Esri World Imagery',
    maxZoom: 18,
  },
  topo: {
    label: 'Topographic',
    url: 'https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png',
    attribution: '&copy; OpenStreetMap &copy; OpenTopoMap',
    maxZoom: 17,
  },
};

const LEGEND_TIERS: Array<{ tier: HazardTier; range: string }> = [
  { tier: 'Low', range: '0.1 – 0.8 m' },
  { tier: 'Moderate', range: '0.8 – 2.0 m' },
  { tier: 'High', range: '2.0 – 3.5 m' },
  { tier: 'Severe', range: '> 3.5 m' },
];

export function FloodMapView({
  basins,
  selectedBasin,
  onSelectBasin,
  floodGeoJson,
  loadingGeoJson,
  scenario,
  stageRiseM,
  onChangeScenario,
  onChangeStage,
  onLog,
  sessionLogText,
}: FloodMapViewProps) {
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const tileLayerRef = useRef<L.TileLayer | null>(null);
  const floodLayerRef = useRef<L.LayerGroup | null>(null);
  const riverLayerRef = useRef<L.LayerGroup | null>(null);
  const stationLayerRef = useRef<L.LayerGroup | null>(null);
  const shelterLayerRef = useRef<L.LayerGroup | null>(null);
  const gridLayerRef = useRef<L.LayerGroup | null>(null);
  const customLayerRef = useRef<L.LayerGroup | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [basemap, setBasemap] = useState<BasemapId>('light');
  const [layers, setLayers] = useState<LayerVisibility>({
    floodZones: true,
    riverNetwork: true,
    gaugeStations: true,
    shelters: true,
    elevationGrid: false,
    customLayer: true,
  });
  const [cursorCoord, setCursorCoord] = useState<{ lat: number; lng: number } | null>(null);
  const [selectedCell, setSelectedCell] = useState<FloodCellProperties | null>(null);
  const [customGeoJson, setCustomGeoJson] = useState<object | null>(null);
  const [customFileName, setCustomFileName] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);

  const metrics = useMemo(
    () => computeScenarioMetrics(floodGeoJson, selectedBasin, stageRiseM, scenario),
    [floodGeoJson, selectedBasin, stageRiseM, scenario]
  );

  // Initialize Leaflet map once
  useEffect(() => {
    if (!mapContainerRef.current || mapRef.current) return;

    const map = L.map(mapContainerRef.current, {
      center: selectedBasin.center,
      zoom: selectedBasin.zoom,
      zoomControl: true,
      preferCanvas: true,
    });

    L.control.scale({ position: 'bottomleft', metric: true, imperial: false }).addTo(map);

    tileLayerRef.current = L.tileLayer(BASEMAP_TILES.light.url, {
      attribution: BASEMAP_TILES.light.attribution,
      maxZoom: BASEMAP_TILES.light.maxZoom,
    }).addTo(map);

    floodLayerRef.current = L.layerGroup().addTo(map);
    riverLayerRef.current = L.layerGroup().addTo(map);
    gridLayerRef.current = L.layerGroup().addTo(map);
    stationLayerRef.current = L.layerGroup().addTo(map);
    shelterLayerRef.current = L.layerGroup().addTo(map);
    customLayerRef.current = L.layerGroup().addTo(map);

    map.on('mousemove', (e: L.LeafletMouseEvent) => {
      setCursorCoord({ lat: e.latlng.lat, lng: e.latlng.lng });
    });
    map.on('mouseout', () => setCursorCoord(null));

    mapRef.current = map;

    return () => {
      map.remove();
      mapRef.current = null;
    };
  }, []);

  // Recenter map when basin changes
  useEffect(() => {
    if (!mapRef.current) return;
    setSelectedCell(null);
    mapRef.current.flyTo(selectedBasin.center, selectedBasin.zoom, { duration: 0.6 });
  }, [selectedBasin.id]);

  // Update basemap tile layer
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (tileLayerRef.current) {
      map.removeLayer(tileLayerRef.current);
    }
    const cfg = BASEMAP_TILES[basemap];
    tileLayerRef.current = L.tileLayer(cfg.url, {
      attribution: cfg.attribution,
      maxZoom: cfg.maxZoom,
    }).addTo(map);
    tileLayerRef.current.bringToBack();
  }, [basemap]);

  // Render Flood Inundation GeoJSON Polygons
  useEffect(() => {
    const group = floodLayerRef.current;
    if (!group) return;
    group.clearLayers();
    if (!layers.floodZones || !floodGeoJson) return;

    const geoLayer = L.geoJSON(floodGeoJson as GeoJSON.GeoJsonObject, {
      style: (feature) => {
        const props = feature?.properties as FloodCellProperties | undefined;
        const hand = props?.hand_m ?? 99;
        const depth = computeCellDepth(hand, stageRiseM, scenario);
        const tier = classifyHazard(depth);
        const isSelected = selectedCell?.cell_id === props?.cell_id;

        if (tier === 'Dry') {
          return {
            color: basemap === 'satellite' ? 'rgba(255,255,255,0.22)' : 'rgba(100,116,139,0.20)',
            weight: isSelected ? 2 : 0.5,
            fillColor: 'transparent',
            fillOpacity: 0,
          };
        }

        return {
          color: isSelected ? '#0F172A' : HAZARD_COLORS[tier],
          weight: isSelected ? 2.5 : 0.8,
          fillColor: HAZARD_COLORS[tier],
          fillOpacity: tier === 'Severe' ? 0.62 : tier === 'High' ? 0.52 : tier === 'Moderate' ? 0.42 : 0.30,
        };
      },
      onEachFeature: (feature, layer) => {
        const props = feature.properties as FloodCellProperties;
        const depth = computeCellDepth(props.hand_m, stageRiseM, scenario);
        const tier = classifyHazard(depth);

        layer.bindTooltip(
          `<div style="font-family:IBM Plex Mono, monospace;">
            <div style="font-weight:600;margin-bottom:2px;">Cell ${props.cell_id} · ${tier}</div>
            <div>Depth: <strong>${depth.toFixed(2)} m</strong></div>
            <div>DEM Elev: ${props.elevation_m.toFixed(1)} m</div>
            <div>HAND: ${props.hand_m.toFixed(2)} m</div>
            <div>River Dist: ${props.dist_to_river_km.toFixed(2)} km</div>
          </div>`,
          { sticky: true, className: 'bw-tooltip' }
        );

        layer.on('click', () => {
          setSelectedCell(props);
          onLog(
            'INFO',
            'INSPECT',
            `Inspected cell ${props.cell_id} (${selectedBasin.id}): DEM=${props.elevation_m}m, HAND=${props.hand_m}m, depth=${depth.toFixed(2)}m (${tier})`
          );
        });
      },
    });

    geoLayer.addTo(group);
  }, [floodGeoJson, layers.floodZones, stageRiseM, scenario, selectedCell?.cell_id, basemap]);

  // Render Elevation Grid Sample Points
  useEffect(() => {
    const group = gridLayerRef.current;
    if (!group) return;
    group.clearLayers();
    if (!layers.elevationGrid || !floodGeoJson) return;

    for (const f of floodGeoJson.features) {
      const ring = f.geometry.coordinates[0];
      const lng = (ring[0][0] + ring[2][0]) / 2;
      const lat = (ring[0][1] + ring[2][1]) / 2;
      const marker = L.divIcon({
        className: '',
        html: `<div style="font-family:IBM Plex Mono,monospace;font-size:10px;font-weight:600;color:${
          basemap === 'satellite' ? '#F8FAFC' : '#0F172A'
        };text-shadow:${
          basemap === 'satellite' ? '0 1px 2px #000' : '0 0 3px #fff'
        };white-space:nowrap;transform:translate(-50%,-50%);">${f.properties.elevation_m.toFixed(0)}m</div>`,
        iconSize: [0, 0],
      });
      L.marker([lat, lng], { icon: marker, interactive: false }).addTo(group);
    }
  }, [floodGeoJson, layers.elevationGrid, basemap]);

  // Render River Centerline
  useEffect(() => {
    const group = riverLayerRef.current;
    if (!group) return;
    group.clearLayers();
    if (!layers.riverNetwork) return;

    L.polyline(selectedBasin.riverPath, {
      color: '#0369A1',
      weight: 4,
      opacity: 0.92,
    })
      .bindTooltip(
        `<div style="font-family:IBM Plex Mono,monospace;"><strong>${selectedBasin.riverName}</strong><br/>Latest discharge: ${formatNumber(selectedBasin.stats.latestDischargeM3s)} m³/s</div>`,
        { sticky: true, className: 'bw-tooltip' }
      )
      .addTo(group);
  }, [selectedBasin, layers.riverNetwork]);

  // Render Gauge Stations
  useEffect(() => {
    const group = stationLayerRef.current;
    if (!group) return;
    group.clearLayers();
    if (!layers.gaugeStations) return;

    for (const s of selectedBasin.stations) {
      L.circleMarker([s.lat, s.lng], {
        radius: 7,
        fillColor: '#0F172A',
        color: '#FFFFFF',
        weight: 2,
        fillOpacity: 1,
      })
        .bindTooltip(
          `<div style="font-family:IBM Plex Mono,monospace;">
            <div style="font-weight:600;">${s.id} · ${s.name}</div>
            <div>Type: ${s.type}</div>
            <div>DEM Elev: ${s.elevationM.toFixed(1)} m</div>
            <div>Warning: ${s.warningLevelM} m · Danger: ${s.dangerLevelM} m</div>
          </div>`,
          { direction: 'top', className: 'bw-tooltip' }
        )
        .addTo(group);
    }
  }, [selectedBasin, layers.gaugeStations]);

  // Render Evacuation Shelters
  useEffect(() => {
    const group = shelterLayerRef.current;
    if (!group) return;
    group.clearLayers();
    if (!layers.shelters) return;

    for (const sh of selectedBasin.shelters) {
      const icon = L.divIcon({
        className: '',
        html: `<div style="width:20px;height:20px;background:#0F766E;border:2px solid #FFFFFF;border-radius:4px;display:flex;align-items:center;justify-content:center;color:#FFFFFF;font-family:IBM Plex Mono,monospace;font-size:11px;font-weight:700;box-shadow:0 2px 6px rgba(15,23,42,0.3);transform:translate(-50%,-50%);">S</div>`,
        iconSize: [0, 0],
      });
      L.marker([sh.lat, sh.lng], { icon })
        .bindTooltip(
          `<div style="font-family:IBM Plex Mono,monospace;">
            <div style="font-weight:600;">${sh.name}</div>
            <div>${sh.category}</div>
            <div>Capacity: ${formatNumber(sh.capacity)} people</div>
            <div>DEM Elev: ${sh.elevationM.toFixed(1)} m</div>
          </div>`,
          { direction: 'top', className: 'bw-tooltip' }
        )
        .addTo(group);
    }
  }, [selectedBasin, layers.shelters]);

  // Render User-Uploaded Custom GeoJSON Layer
  useEffect(() => {
    const group = customLayerRef.current;
    if (!group) return;
    group.clearLayers();
    if (!layers.customLayer || !customGeoJson) return;

    const customLayer = L.geoJSON(customGeoJson as GeoJSON.GeoJsonObject, {
      style: {
        color: '#7C3AED',
        weight: 2.5,
        fillColor: '#7C3AED',
        fillOpacity: 0.18,
      },
      pointToLayer: (_f, latlng) =>
        L.circleMarker(latlng, {
          radius: 6,
          fillColor: '#7C3AED',
          color: '#FFFFFF',
          weight: 2,
          fillOpacity: 0.95,
        }),
    }).addTo(group);

    try {
      const bounds = customLayer.getBounds();
      if (bounds.isValid() && mapRef.current) {
        mapRef.current.fitBounds(bounds, { padding: [40, 40], maxZoom: 14 });
      }
    } catch {
      // Ignore empty bounds
    }
  }, [customGeoJson, layers.customLayer]);

  const handleToggleLayer = (key: keyof LayerVisibility) => {
    setLayers((prev) => {
      const next = { ...prev, [key]: !prev[key] };
      onLog('INFO', 'LAYER', `Layer "${key}" set to ${next[key] ? 'visible' : 'hidden'}`);
      return next;
    });
  };

  const handleUploadGeoJson = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        if (!parsed.type) throw new Error('Missing GeoJSON "type" property');
        setCustomGeoJson(parsed);
        setCustomFileName(file.name);
        setLayers((prev) => ({ ...prev, customLayer: true }));
        const count = Array.isArray(parsed.features) ? parsed.features.length : 1;
        onLog('INFO', 'UPLOAD', `Loaded custom GeoJSON overlay "${file.name}" (${count} feature${count === 1 ? '' : 's'})`);
      } catch (err) {
        onLog('ERROR', 'UPLOAD', `Failed to parse "${file.name}": ${String(err)}`);
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleExportScenarioZip = async () => {
    if (!floodGeoJson) return;
    setExporting(true);
    try {
      const computedGeoJson = buildComputedScenarioGeoJson(floodGeoJson, stageRiseM, scenario);
      const summaryCsv = [
        'metric,value,unit',
        `basin_id,${selectedBasin.id},id`,
        `scenario,${scenario},return_period`,
        `stage_rise,${stageRiseM.toFixed(1)},m`,
        `inundated_area,${metrics.inundatedAreaKm2.toFixed(2)},km2`,
        `study_area,${metrics.totalAreaKm2.toFixed(2)},km2`,
        `percent_inundated,${metrics.percentInundated.toFixed(1)},%`,
        `peak_depth,${metrics.peakDepthM.toFixed(2)},m`,
        `mean_flood_depth,${metrics.meanFloodDepthM.toFixed(2)},m`,
        `flooded_cells,${metrics.floodedCells},cells`,
        `exposed_population,${metrics.exposedPopulation},people`,
        `latest_discharge,${selectedBasin.stats.latestDischargeM3s},m3/s`,
      ].join('\n') + '\n';

      const res = await fetch('/api/export-scenario-zip', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          basinId: selectedBasin.id,
          stageRiseM,
          scenarioName: `${scenario}_${stageRiseM.toFixed(1)}m`,
          floodGeoJson: computedGeoJson,
          summaryCsv,
          sessionLog: sessionLogText,
        }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `BasinWatch_${selectedBasin.id}_${scenario}_${stageRiseM.toFixed(1)}m.zip`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);

      onLog(
        'EXPORT',
        'ZIP',
        `Exported scenario ZIP (${selectedBasin.id}, ${scenario}, +${stageRiseM.toFixed(1)}m, ${metrics.inundatedAreaKm2} km² inundated)`
      );
    } catch (err) {
      onLog('ERROR', 'EXPORT', `Scenario ZIP export failed: ${String(err)}`);
    } finally {
      setExporting(false);
    }
  };

  const selectedCellDepth = selectedCell
    ? computeCellDepth(selectedCell.hand_m, stageRiseM, scenario)
    : 0;
  const selectedCellTier = classifyHazard(selectedCellDepth);

  return (
    <div className="flex flex-col gap-5">
      {/* Main asymmetric GIS workspace */}
      <div className="flex flex-col lg:flex-row gap-5 items-stretch">
        {/* Left Parameter & Layer Console */}
        <aside className="w-full lg:w-[320px] shrink-0 bg-white border border-slate-200 rounded-lg flex flex-col">
          <div className="p-4 border-b border-slate-200">
            <label htmlFor="basin-select" className="block text-xs font-medium text-slate-600 mb-1.5">
              Study Basin
            </label>
            <select
              id="basin-select"
              value={selectedBasin.id}
              onChange={(e) => onSelectBasin(e.target.value)}
              className="w-full px-3 py-2 text-sm font-medium text-slate-900 bg-slate-50 border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-sky-500/30 focus:border-sky-600"
            >
              {basins.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name} — {b.region}
                </option>
              ))}
            </select>
            <p className="mt-2 text-xs text-slate-500 font-mono tabular-nums">
              {selectedBasin.stats.gridCells} DEM cells · {selectedBasin.stats.minElevationM}–{selectedBasin.stats.maxElevationM} m · EPSG:4326
            </p>
          </div>

          {/* Scenario & Water Stage Control */}
          <div className="p-4 border-b border-slate-200">
            <div className="text-xs font-medium text-slate-600 mb-2">Flood Return Scenario</div>
            <div className="grid grid-cols-4 gap-1 p-1 bg-slate-100 rounded-md">
              {(
                [
                  { id: 'normal', label: 'Normal', stage: selectedBasin.returnStages.normal },
                  { id: '25yr', label: '25-Yr', stage: selectedBasin.returnStages['25yr'] },
                  { id: '100yr', label: '100-Yr', stage: selectedBasin.returnStages['100yr'] },
                  { id: 'extreme', label: 'Extreme', stage: selectedBasin.returnStages.extreme },
                ] as const
              ).map((item) => {
                const active = scenario === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onChangeScenario(item.id, item.stage)}
                    className={`px-2 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      active
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })}
            </div>

            <div className="mt-4">
              <div className="flex items-baseline justify-between mb-2">
                <label htmlFor="stage-slider" className="text-xs font-medium text-slate-600">
                  Water Stage Rise
                </label>
                <span className="font-mono tabular-nums text-sm font-semibold text-sky-700">
                  +{stageRiseM.toFixed(1)} m
                </span>
              </div>
              <input
                id="stage-slider"
                type="range"
                min={0}
                max={6}
                step={0.1}
                value={stageRiseM}
                onChange={(e) => onChangeStage(parseFloat(e.target.value))}
                className="bw-slider"
              />
              <div className="flex justify-between mt-1.5 text-[11px] font-mono tabular-nums text-slate-400">
                <span>0.0 m</span>
                <span>2.0 m</span>
                <span>4.0 m</span>
                <span>6.0 m</span>
              </div>
            </div>
          </div>

          {/* Basemap Switcher */}
          <div className="p-4 border-b border-slate-200">
            <div className="text-xs font-medium text-slate-600 mb-2">Basemap Tiles</div>
            <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100 rounded-md">
              {(Object.keys(BASEMAP_TILES) as BasemapId[]).map((id) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => {
                    setBasemap(id);
                    onLog('INFO', 'BASEMAP', `Switched map basemap to "${BASEMAP_TILES[id].label}"`);
                  }}
                  className={`px-2 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    basemap === id
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {BASEMAP_TILES[id].label}
                </button>
              ))}
            </div>
          </div>

          {/* Layer Toggles */}
          <div className="p-4 border-b border-slate-200 flex-1">
            <div className="flex items-center gap-1.5 text-xs font-medium text-slate-600 mb-2.5">
              <Layers className="w-3.5 h-3.5 text-slate-400" />
              <span>Map Layers</span>
            </div>
            <div className="space-y-2">
              {(
                [
                  { key: 'floodZones', label: 'Flood Inundation Zones', meta: `${metrics.floodedCells}/${metrics.totalCells}` },
                  { key: 'riverNetwork', label: 'River Centerline', meta: 'LineString' },
                  { key: 'gaugeStations', label: 'Gauge Stations', meta: `${selectedBasin.stations.length}` },
                  { key: 'shelters', label: 'Evacuation Shelters', meta: `${selectedBasin.shelters.length}` },
                  { key: 'elevationGrid', label: 'DEM Elevation Labels', meta: '90m' },
                ] as const
              ).map((item) => (
                <label
                  key={item.key}
                  className="flex items-center justify-between gap-2 text-xs text-slate-700 cursor-pointer py-0.5 hover:text-slate-900"
                >
                  <span className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={layers[item.key]}
                      onChange={() => handleToggleLayer(item.key)}
                      className="w-3.5 h-3.5 rounded border-slate-300 text-sky-600 focus:ring-sky-500"
                    />
                    <span>{item.label}</span>
                  </span>
                  <span className="font-mono tabular-nums text-[11px] text-slate-400">{item.meta}</span>
                </label>
              ))}

              {customFileName && (
                <label className="flex items-center justify-between gap-2 text-xs text-violet-700 cursor-pointer py-0.5">
                  <span className="flex items-center gap-2 truncate">
                    <input
                      type="checkbox"
                      checked={layers.customLayer}
                      onChange={() => handleToggleLayer('customLayer')}
                      className="w-3.5 h-3.5 rounded border-violet-300 text-violet-600"
                    />
                    <span className="truncate">{customFileName}</span>
                  </span>
                  <button
                    type="button"
                    onClick={(ev) => {
                      ev.preventDefault();
                      setCustomGeoJson(null);
                      setCustomFileName(null);
                      onLog('INFO', 'UPLOAD', 'Cleared custom GeoJSON overlay');
                    }}
                    className="text-slate-400 hover:text-slate-700 cursor-pointer"
                    aria-label="Remove custom layer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </label>
              )}
            </div>

            <div className="mt-3 pt-3 border-t border-slate-100">
              <input
                ref={fileInputRef}
                type="file"
                accept=".geojson,.json"
                onChange={handleUploadGeoJson}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="w-full flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium text-slate-700 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-md transition-colors cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>Upload Custom GeoJSON</span>
              </button>
            </div>
          </div>

          {/* Scenario Export Action */}
          <div className="p-4">
            <button
              type="button"
              disabled={exporting || !floodGeoJson}
              onClick={handleExportScenarioZip}
              className="w-full flex items-center justify-center gap-2 px-4 py-2 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 disabled:opacity-50 rounded-md transition-colors cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>{exporting ? 'Packaging Scenario...' : 'Export Scenario Bundle'}</span>
            </button>
          </div>
        </aside>

        {/* Main Interactive Leaflet Map Stage */}
        <div className="flex-1 min-w-0 bg-white border border-slate-200 rounded-lg overflow-hidden relative flex flex-col">
          <div className="relative flex-1 min-h-[520px] lg:min-h-[600px]">
            <div ref={mapContainerRef} className="w-full h-full min-h-[520px] lg:min-h-[600px]" />

            {loadingGeoJson && (
              <div className="absolute inset-0 bg-white/75 z-[500] flex items-center justify-center text-sm font-medium text-slate-700">
                Loading Copernicus DEM flood grid...
              </div>
            )}

            {/* Top-right Map HUD: Reset & Coordinate Crosshair */}
            <div className="absolute top-3 right-3 z-[450] flex items-center gap-2">
              <div className="hidden sm:flex items-center gap-1.5 px-2.5 py-1.5 bg-white/95 border border-slate-200 rounded-md font-mono tabular-nums text-[11px] text-slate-700 shadow-xs">
                <Crosshair className="w-3 h-3 text-slate-400" />
                <span>
                  {cursorCoord
                    ? `${cursorCoord.lat.toFixed(4)}°, ${cursorCoord.lng.toFixed(4)}°`
                    : `${selectedBasin.center[0].toFixed(4)}°, ${selectedBasin.center[1].toFixed(4)}°`}
                </span>
              </div>
              <button
                type="button"
                onClick={() => mapRef.current?.flyTo(selectedBasin.center, selectedBasin.zoom, { duration: 0.5 })}
                className="flex items-center gap-1.5 px-2.5 py-1.5 bg-white/95 hover:bg-slate-50 border border-slate-200 rounded-md text-xs font-medium text-slate-700 shadow-xs cursor-pointer"
                title="Reset map view"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset</span>
              </button>
            </div>

            {/* Bottom-right Hazard Depth Legend */}
            <div className="absolute bottom-4 right-3 z-[450] bg-white/95 border border-slate-200 rounded-md px-3 py-2.5 shadow-xs">
              <div className="text-[11px] font-medium text-slate-700 mb-1.5">Flood Depth Class</div>
              <div className="flex flex-col gap-1">
                {LEGEND_TIERS.map((item) => (
                  <div key={item.tier} className="flex items-center justify-between gap-4 text-[11px]">
                    <span className="flex items-center gap-1.5 text-slate-700">
                      <span
                        className="w-3 h-2.5 rounded-[2px] inline-block"
                        style={{ backgroundColor: HAZARD_COLORS[item.tier] }}
                      />
                      <span>{item.tier}</span>
                    </span>
                    <span className="font-mono tabular-nums text-slate-500">{item.range}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* Selected Grid Cell Inspector */}
            {selectedCell && (
              <div className="absolute bottom-4 left-3 z-[450] w-[260px] bg-white/97 border border-slate-300 rounded-md p-3 shadow-sm">
                <div className="flex items-start justify-between gap-2 pb-2 mb-2 border-b border-slate-200">
                  <div>
                    <div className="text-xs font-semibold text-slate-900 font-mono">
                      {selectedCell.cell_id}
                    </div>
                    <div className="text-[11px] text-slate-500">
                      {selectedCellTier} Hazard · {selectedCell.area_km2.toFixed(2)} km²
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedCell(null)}
                    className="text-slate-400 hover:text-slate-700 cursor-pointer"
                    aria-label="Close cell details"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
                <dl className="grid grid-cols-2 gap-y-1.5 gap-x-3 text-[11px]">
                  <dt className="text-slate-500">Simulated Depth</dt>
                  <dd className="text-right font-mono tabular-nums font-semibold text-slate-900">
                    {selectedCellDepth.toFixed(2)} m
                  </dd>
                  <dt className="text-slate-500">DEM Elevation</dt>
                  <dd className="text-right font-mono tabular-nums text-slate-800">
                    {selectedCell.elevation_m.toFixed(1)} m
                  </dd>
                  <dt className="text-slate-500">River Elevation</dt>
                  <dd className="text-right font-mono tabular-nums text-slate-800">
                    {selectedCell.river_elev_m.toFixed(1)} m
                  </dd>
                  <dt className="text-slate-500">HAND Height</dt>
                  <dd className="text-right font-mono tabular-nums text-slate-800">
                    {selectedCell.hand_m.toFixed(2)} m
                  </dd>
                  <dt className="text-slate-500">River Distance</dt>
                  <dd className="text-right font-mono tabular-nums text-slate-800">
                    {selectedCell.dist_to_river_km.toFixed(2)} km
                  </dd>
                </dl>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* 4-column aligned KPI strip below map stage */}
      <div className="grid grid-cols-2 lg:grid-cols-4 bg-white border border-slate-200 rounded-lg divide-y lg:divide-y-0 lg:divide-x divide-slate-200">
        <div className="p-4">
          <div className="text-xs font-medium text-slate-500">Inundated Area</div>
          <div className="mt-1 flex items-baseline gap-1.5">
            <span className="text-2xl font-semibold font-mono tabular-nums text-slate-900">
              {metrics.inundatedAreaKm2.toFixed(1)}
            </span>
            <span className="text-xs font-mono text-slate-500">km²</span>
          </div>
          <div className="mt-1 text-xs text-slate-500 font-mono tabular-nums">
            {metrics.percentInundated.toFixed(1)}% of {metrics.totalAreaKm2.toFixed(0)} km² grid
          </div>
        </div>

        <div className="p-4">
          <div className="text-xs font-medium text-slate-500">Peak Flood Depth</div>
          <div className="mt-1 flex items-baseline gap-1.5">
            <span className="text-2xl font-semibold font-mono tabular-nums text-slate-900">
              {metrics.peakDepthM.toFixed(2)}
            </span>
            <span className="text-xs font-mono text-slate-500">m</span>
          </div>
          <div className="mt-1 text-xs text-slate-500 font-mono tabular-nums">
            Mean flooded: {metrics.meanFloodDepthM.toFixed(2)} m
          </div>
        </div>

        <div className="p-4">
          <div className="text-xs font-medium text-slate-500">Estimated Exposure</div>
          <div className="mt-1 flex items-baseline gap-1.5">
            <span className="text-2xl font-semibold font-mono tabular-nums text-slate-900">
              {formatNumber(metrics.exposedPopulation)}
            </span>
            <span className="text-xs font-mono text-slate-500">people</span>
          </div>
          <div className="mt-1 text-xs text-slate-500 font-mono tabular-nums">
            High/Severe cells: {metrics.tierCounts.High + metrics.tierCounts.Severe}
          </div>
        </div>

        <div className="p-4">
          <div className="text-xs font-medium text-slate-500">Latest River Discharge</div>
          <div className="mt-1 flex items-baseline gap-1.5">
            <span className="text-2xl font-semibold font-mono tabular-nums text-slate-900">
              {formatNumber(selectedBasin.stats.latestDischargeM3s)}
            </span>
            <span className="text-xs font-mono text-slate-500">m³/s</span>
          </div>
          <div className="mt-1 text-xs text-slate-500 font-mono tabular-nums">
            21-day peak: {formatNumber(selectedBasin.stats.peak21dDischargeM3s)} m³/s
          </div>
        </div>
      </div>
    </div>
  );
}
