import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Download } from 'lucide-react';
import type {
  BasinData,
  FloodGeoJsonCollection,
  HydrologyPoint,
  LogEntry,
  LogLevel,
  ScenarioId,
  TabId,
} from './types';
import { FloodMapView } from './components/FloodMapView';
import { HydrologyView } from './components/HydrologyView';
import { DataFilesView } from './components/DataFilesView';
import { LogsView } from './components/LogsView';
import { formatLogsAsText } from './utils/floodMath';

const NAV_ITEMS: Array<{ id: TabId; label: string }> = [
  { id: 'map', label: 'Flood Map' },
  { id: 'hydrology', label: 'Hydrology' },
  { id: 'files', label: 'Data Files' },
  { id: 'logs', label: 'Project Logs' },
];

export default function App() {
  const [activeTab, setActiveTab] = useState<TabId>('map');
  const [basins, setBasins] = useState<BasinData[]>([]);
  const [selectedBasinId, setSelectedBasinId] = useState<string>('yamuna-delhi');
  const [floodGeoJson, setFloodGeoJson] = useState<FloodGeoJsonCollection | null>(null);
  const [loadingBasins, setLoadingBasins] = useState(true);
  const [loadingGeoJson, setLoadingGeoJson] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [scenario, setScenario] = useState<ScenarioId>('100yr');
  const [stageRiseM, setStageRiseM] = useState<number>(3.8);
  const [downloadingZip, setDownloadingZip] = useState(false);
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const stageLogTimer = useRef<number | null>(null);

  const appendLog = useCallback((level: LogLevel, stage: string, message: string) => {
    const entry: LogEntry = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      timestamp: new Date().toISOString(),
      level,
      stage,
      message,
    };
    setLogs((prev) => [entry, ...prev].slice(0, 250));
  }, []);

  // Load initial bundled basins dataset
  useEffect(() => {
    appendLog('INFO', 'BOOT', 'Initializing BasinWatch flood mapping workspace');
    fetch('/api/basins')
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json();
      })
      .then((data) => {
        const list: BasinData[] = data.basins || [];
        setBasins(list);
        if (list.length > 0) {
          setSelectedBasinId(list[0].id);
          setStageRiseM(list[0].returnStages['100yr']);
          appendLog(
            'INFO',
            'DATASET',
            `Loaded ${list.length} river basins from data/basins_summary.json (generated ${data.generatedAt.slice(0, 10)})`
          );
        }
      })
      .catch((err) => {
        setLoadError(String(err));
        appendLog('ERROR', 'DATASET', `Failed to load basins_summary.json: ${String(err)}`);
      })
      .finally(() => setLoadingBasins(false));
  }, [appendLog]);

  const selectedBasin = useMemo(
    () => basins.find((b) => b.id === selectedBasinId) || basins[0] || null,
    [basins, selectedBasinId]
  );

  // Load GeoJSON grid whenever basin changes
  useEffect(() => {
    if (!selectedBasinId || basins.length === 0) return;
    setLoadingGeoJson(true);
    fetch(`/api/geojson/${selectedBasinId}`)
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json();
      })
      .then((geo: FloodGeoJsonCollection) => {
        setFloodGeoJson(geo);
        appendLog(
          'COMPUTE',
          'GEOJSON',
          `Loaded ${geo.features.length} flood-model cells from data/${selectedBasinId}_flood_zones.geojson`
        );
      })
      .catch((err) => {
        appendLog('ERROR', 'GEOJSON', `Failed to load GeoJSON for ${selectedBasinId}: ${String(err)}`);
      })
      .finally(() => setLoadingGeoJson(false));
  }, [selectedBasinId, basins.length, appendLog]);

  const handleSelectBasin = (basinId: string) => {
    const target = basins.find((b) => b.id === basinId);
    if (!target) return;
    setSelectedBasinId(basinId);
    setScenario('100yr');
    setStageRiseM(target.returnStages['100yr']);
    appendLog(
      'INFO',
      'BASIN',
      `Switched active basin to ${target.name} (${target.region}), default 100-yr stage +${target.returnStages['100yr'].toFixed(1)}m`
    );
  };

  const handleChangeScenario = (nextScenario: ScenarioId, stage: number) => {
    setScenario(nextScenario);
    setStageRiseM(stage);
    appendLog(
      'COMPUTE',
      'SCENARIO',
      `Applied ${nextScenario} flood scenario (+${stage.toFixed(1)}m water stage rise) on ${selectedBasinId}`
    );
  };

  const handleChangeStage = (nextStage: number) => {
    setScenario('custom');
    setStageRiseM(nextStage);
    if (stageLogTimer.current) window.clearTimeout(stageLogTimer.current);
    stageLogTimer.current = window.setTimeout(() => {
      appendLog(
        'COMPUTE',
        'MODEL',
        `Recomputed inundation grid for ${selectedBasinId} at custom stage +${nextStage.toFixed(1)}m`
      );
    }, 380);
  };

  const handleUpdateBasinHydrology = (
    basinId: string,
    timeseries: HydrologyPoint[],
    latestDischargeM3s: number,
    peak21dDischargeM3s: number,
    totalPrecipitation21dMm: number
  ) => {
    setBasins((prev) =>
      prev.map((b) =>
        b.id === basinId
          ? {
              ...b,
              hydrologyTimeseries: timeseries,
              stats: {
                ...b.stats,
                latestDischargeM3s,
                peak21dDischargeM3s,
                totalPrecipitation21dMm,
              },
            }
          : b
      )
    );
  };

  const handleDownloadFullZip = async () => {
    setDownloadingZip(true);
    try {
      const res = await fetch('/api/download-zip');
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'BasinWatch-Flood-Mapping-Data.zip';
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      appendLog('EXPORT', 'ZIP', 'Downloaded full BasinWatch-Flood-Mapping-Data.zip archive (data, logs, docs, scripts)');
    } catch (err) {
      appendLog('ERROR', 'ZIP', `ZIP archive download failed: ${String(err)}`);
    } finally {
      setDownloadingZip(false);
    }
  };

  const sessionLogText = useMemo(() => formatLogsAsText(logs), [logs]);

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-[#0F172A] flex flex-col">
      {/* Strict 3-Zone Top Bar Contract */}
      <header className="sticky top-0 z-50 bg-white border-b border-slate-200">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-8">
          {/* Zone 1: Single-element wordmark */}
          <button
            type="button"
            onClick={() => setActiveTab('map')}
            className="text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 cursor-pointer"
          >
            BasinWatch
          </button>

          {/* Zone 2: 4 clean single-line navigation links */}
          <nav className="hidden md:flex items-center gap-6 h-full">
            {NAV_ITEMS.map((item) => {
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setActiveTab(item.id);
                    appendLog('INFO', 'NAV', `Opened "${item.label}" view`);
                  }}
                  className={`relative h-full inline-flex items-center text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active ? 'text-slate-900' : 'text-slate-500 hover:text-slate-900'
                  }`}
                >
                  <span>{item.label}</span>
                  {active && (
                    <span className="absolute bottom-0 left-0 right-0 h-[2px] bg-sky-600" />
                  )}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: 1 primary action */}
          <button
            type="button"
            onClick={handleDownloadFullZip}
            disabled={downloadingZip}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 disabled:opacity-60 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>{downloadingZip ? 'Preparing...' : 'Download ZIP'}</span>
          </button>
        </div>

        {/* Mobile navigation row */}
        <nav className="flex md:hidden items-center justify-around border-t border-slate-100 px-2 overflow-x-auto">
          {NAV_ITEMS.map((item) => {
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`px-3 py-2.5 text-xs font-medium whitespace-nowrap shrink-0 border-b-2 transition-colors cursor-pointer ${
                  active ? 'border-sky-600 text-slate-900' : 'border-transparent text-slate-500'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>
      </header>

      {/* Main Content Stage */}
      <main className="flex-1 w-full max-w-[1440px] mx-auto px-4 sm:px-6 py-5">
        {loadingBasins ? (
          <div className="bg-white border border-slate-200 rounded-lg p-12 text-center text-sm text-slate-600">
            Loading hydrological basin datasets...
          </div>
        ) : loadError || !selectedBasin ? (
          <div className="bg-red-50 border border-red-200 rounded-lg p-6 text-sm text-red-900">
            Unable to load flood mapping data: {loadError || 'No basins found.'}
          </div>
        ) : activeTab === 'map' ? (
          <FloodMapView
            basins={basins}
            selectedBasin={selectedBasin}
            onSelectBasin={handleSelectBasin}
            floodGeoJson={floodGeoJson}
            loadingGeoJson={loadingGeoJson}
            scenario={scenario}
            stageRiseM={stageRiseM}
            onChangeScenario={handleChangeScenario}
            onChangeStage={handleChangeStage}
            onLog={appendLog}
            sessionLogText={sessionLogText}
          />
        ) : activeTab === 'hydrology' ? (
          <HydrologyView
            basins={basins}
            selectedBasin={selectedBasin}
            onSelectBasin={handleSelectBasin}
            onUpdateBasinHydrology={handleUpdateBasinHydrology}
            onLog={appendLog}
          />
        ) : activeTab === 'files' ? (
          <DataFilesView onDownloadZip={handleDownloadFullZip} onLog={appendLog} />
        ) : (
          <LogsView
            logs={logs}
            onClearLogs={() => {
              setLogs([]);
              appendLog('INFO', 'LOG', 'Cleared session activity log');
            }}
            onLog={appendLog}
          />
        )}
      </main>

      {/* Quiet footer */}
      <footer className="border-t border-slate-200 bg-white mt-auto">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 py-3 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-500">
          <span>BasinWatch · Data sourced from Open-Meteo Copernicus DEM 90m &amp; GloFAS Flood API</span>
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={() => setActiveTab('files')}
              className="hover:text-slate-900 transition-colors cursor-pointer"
            >
              Inspect Data Files
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('logs')}
              className="hover:text-slate-900 transition-colors cursor-pointer"
            >
              View Pipeline Logs
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}
