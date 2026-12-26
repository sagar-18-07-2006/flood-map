import { useEffect, useMemo, useState } from 'react';
import { Download, Search, Trash2 } from 'lucide-react';
import type { LogEntry, LogLevel } from '../types';
import { formatLogsAsText, triggerTextDownload } from '../utils/floodMath';
import { loadProjectFileContent } from '../utils/apiClient';

interface LogsViewProps {
  logs: LogEntry[];
  onClearLogs: () => void;
  onLog: (level: LogLevel, stage: string, message: string) => void;
}

const LEVEL_COLORS: Record<string, string> = {
  INFO: 'text-slate-600',
  API: 'text-sky-700',
  COMPUTE: 'text-teal-700',
  EXPORT: 'text-violet-700',
  WARN: 'text-amber-700',
  ERROR: 'text-red-700',
};

export function LogsView({ logs, onClearLogs, onLog }: LogsViewProps) {
  const [sourceTab, setSourceTab] = useState<'session' | 'pipeline'>('session');
  const [levelFilter, setLevelFilter] = useState<'ALL' | LogLevel>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [pipelineText, setPipelineText] = useState<string>('');
  const [loadingPipeline, setLoadingPipeline] = useState(false);

  useEffect(() => {
    setLoadingPipeline(true);
    loadProjectFileContent('logs/processing_pipeline.log')
      .then((content) => setPipelineText(content))
      .catch((err) => setPipelineText(`Unable to load pipeline log: ${String(err)}`))
      .finally(() => setLoadingPipeline(false));
  }, []);

  const parsedPipelineLines = useMemo(() => {
    if (!pipelineText) return [];
    return pipelineText
      .trim()
      .split('\n')
      .filter(Boolean)
      .map((raw, idx) => {
        const m = raw.match(/^\[([^\]]+)\]\s+\[([^\]]+)\]\s+\[([^\]]+)\]\s+(.*)$/);
        if (m) {
          return {
            id: `pipe-${idx}`,
            timestamp: m[1].trim(),
            level: m[2].trim() as LogLevel,
            stage: m[3].trim(),
            message: m[4],
          };
        }
        return {
          id: `pipe-${idx}`,
          timestamp: '',
          level: 'INFO' as LogLevel,
          stage: 'RAW',
          message: raw,
        };
      });
  }, [pipelineText]);

  const activeEntries = sourceTab === 'session' ? logs : parsedPipelineLines;

  const filteredEntries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return activeEntries.filter((entry) => {
      if (levelFilter !== 'ALL' && entry.level !== levelFilter) return false;
      if (!q) return true;
      return (
        entry.message.toLowerCase().includes(q) ||
        entry.stage.toLowerCase().includes(q) ||
        entry.level.toLowerCase().includes(q)
      );
    });
  }, [activeEntries, levelFilter, searchQuery]);

  const handleDownloadLogFile = () => {
    const content = sourceTab === 'session' ? formatLogsAsText(logs) : pipelineText;
    const filename = sourceTab === 'session' ? 'basinwatch_session.log' : 'processing_pipeline.log';
    triggerTextDownload(filename, content, 'text/plain;charset=utf-8');
    onLog('EXPORT', 'LOG', `Exported ${filename} (${activeEntries.length} entries)`);
  };

  const handleDownloadJson = () => {
    const content = JSON.stringify(activeEntries, null, 2);
    const filename = sourceTab === 'session' ? 'basinwatch_session_logs.json' : 'processing_pipeline_logs.json';
    triggerTextDownload(filename, content, 'application/json;charset=utf-8');
    onLog('EXPORT', 'LOG', `Exported ${filename}`);
  };

  return (
    <div className="flex flex-col gap-5">
      {/* Control Header */}
      <div className="bg-white border border-slate-200 rounded-lg p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex p-1 bg-slate-100 rounded-md">
            <button
              type="button"
              onClick={() => setSourceTab('session')}
              className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                sourceTab === 'session' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Session Activity ({logs.length})
            </button>
            <button
              type="button"
              onClick={() => setSourceTab('pipeline')}
              className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                sourceTab === 'pipeline' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Data Pipeline Log ({parsedPipelineLines.length})
            </button>
          </div>

          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filter logs..."
              className="pl-8 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-sky-500/30 w-44 sm:w-56"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={levelFilter}
            onChange={(e) => setLevelFilter(e.target.value as 'ALL' | LogLevel)}
            aria-label="Filter by log level"
            className="px-2.5 py-1.5 text-xs font-medium bg-slate-50 border border-slate-200 rounded-md text-slate-700"
          >
            <option value="ALL">All Levels</option>
            <option value="INFO">INFO</option>
            <option value="API">API</option>
            <option value="COMPUTE">COMPUTE</option>
            <option value="EXPORT">EXPORT</option>
            <option value="WARN">WARN</option>
            <option value="ERROR">ERROR</option>
          </select>

          <button
            type="button"
            onClick={handleDownloadLogFile}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-md whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export .LOG</span>
          </button>

          <button
            type="button"
            onClick={handleDownloadJson}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-md whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export .JSON</span>
          </button>

          {sourceTab === 'session' && (
            <button
              type="button"
              onClick={onClearLogs}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-600 hover:text-red-700 hover:bg-red-50 border border-slate-200 rounded-md whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Clear</span>
            </button>
          )}
        </div>
      </div>

      {/* Log Stream Table */}
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-4 py-2.5 border-b border-slate-200 bg-slate-50 flex items-center justify-between text-xs text-slate-600">
          <span className="font-medium">
            {sourceTab === 'session' ? 'Live Interactive Session Audit Trail' : 'logs/processing_pipeline.log (On-Disk Execution Record)'}
          </span>
          <span className="font-mono tabular-nums text-[11px] text-slate-500">
            Showing {filteredEntries.length} of {activeEntries.length} entries
          </span>
        </div>

        <div className="max-h-[460px] overflow-auto">
          {sourceTab === 'pipeline' && loadingPipeline ? (
            <div className="p-8 text-xs text-slate-500 text-center">Loading pipeline log...</div>
          ) : filteredEntries.length === 0 ? (
            <div className="p-8 text-xs text-slate-500 text-center">No log entries match your current filter.</div>
          ) : (
            <table className="w-full text-left border-collapse">
              <thead className="sticky top-0 bg-white border-b border-slate-200 text-[11px] font-medium text-slate-500">
                <tr>
                  <th className="py-2 px-4 whitespace-nowrap w-48">Timestamp (UTC)</th>
                  <th className="py-2 px-3 whitespace-nowrap w-24">Level</th>
                  <th className="py-2 px-3 whitespace-nowrap w-28">Stage</th>
                  <th className="py-2 px-4">Message</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-[11.5px] font-mono">
                {filteredEntries.map((entry) => (
                  <tr key={entry.id} className="hover:bg-slate-50/80">
                    <td className="py-2 px-4 text-slate-400 tabular-nums whitespace-nowrap align-top">
                      {entry.timestamp ? entry.timestamp.replace('T', ' ').slice(0, 19) : '—'}
                    </td>
                    <td className={`py-2 px-3 font-semibold whitespace-nowrap align-top ${LEVEL_COLORS[entry.level] || 'text-slate-700'}`}>
                      {entry.level}
                    </td>
                    <td className="py-2 px-3 text-slate-600 whitespace-nowrap align-top">{entry.stage}</td>
                    <td className="py-2 px-4 text-slate-800 break-words align-top">{entry.message}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {/* Methodology & Data Sources Reference */}
      <div className="bg-white border border-slate-200 rounded-lg p-5">
        <h2 className="text-sm font-semibold text-slate-900 mb-3">Pipeline Architecture & Verified Data Sources</h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 text-xs text-slate-600 leading-relaxed">
          <div>
            <div className="font-semibold text-slate-900 mb-1">1. Elevation Grid (DEM)</div>
            <p>
              480 real Copernicus DEM 90m sample points fetched via the Open-Meteo Elevation API across four river basins in EPSG:4326 (WGS 84).
            </p>
          </div>
          <div>
            <div className="font-semibold text-slate-900 mb-1">2. River Discharge & Rainfall</div>
            <p>
              21-day GloFAS discharge (m³/s) snapped to verified main-stem river grid cells, paired with daily precipitation totals and 7-day forecasts.
            </p>
          </div>
          <div>
            <div className="font-semibold text-slate-900 mb-1">3. HAND Flood Depth Model</div>
            <p>
              Height Above Nearest Drainage computed per grid cell using Haversine river distance and DEM relief. Dragging the stage slider recomputes depth tiers live.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
