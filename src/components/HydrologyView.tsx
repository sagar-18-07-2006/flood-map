import { useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { RefreshCw } from 'lucide-react';
import type { BasinData, HydrologyPoint, LogLevel } from '../types';
import { formatNumber } from '../utils/floodMath';

interface HydrologyViewProps {
  basins: BasinData[];
  selectedBasin: BasinData;
  onSelectBasin: (basinId: string) => void;
  onUpdateBasinHydrology: (
    basinId: string,
    timeseries: HydrologyPoint[],
    latestDischargeM3s: number,
    peak21dDischargeM3s: number,
    totalPrecipitation21dMm: number
  ) => void;
  onLog: (level: LogLevel, stage: string, message: string) => void;
}

export function HydrologyView({
  basins,
  selectedBasin,
  onSelectBasin,
  onUpdateBasinHydrology,
  onLog,
}: HydrologyViewProps) {
  const [refreshing, setRefreshing] = useState(false);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleRefreshLive = async () => {
    setRefreshing(true);
    setErrorMsg(null);
    onLog('API', 'GLOFAS', `Requesting live Open-Meteo discharge & precipitation for ${selectedBasin.id}`);
    try {
      const res = await fetch(`/api/live-hydrology/${selectedBasin.id}`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      onUpdateBasinHydrology(
        selectedBasin.id,
        data.timeseries,
        data.latestDischargeM3s,
        data.peak21dDischargeM3s,
        data.totalPrecipitation21dMm
      );
      setLastSyncedAt(data.fetchedAt);
      onLog(
        'API',
        'GLOFAS',
        `Live sync complete for ${selectedBasin.id}: discharge=${data.latestDischargeM3s} m³/s, peak=${data.peak21dDischargeM3s} m³/s, 21d rain=${data.totalPrecipitation21dMm} mm`
      );
    } catch (err) {
      const msg = String(err);
      setErrorMsg(`Unable to refresh live API data (${msg}). Displaying bundled dataset.`);
      onLog('ERROR', 'GLOFAS', `Live refresh failed for ${selectedBasin.id}: ${msg}`);
    } finally {
      setRefreshing(false);
    }
  };

  const chartData = selectedBasin.hydrologyTimeseries.map((d) => ({
    ...d,
    shortDate: d.date.slice(5),
  }));

  const dischargeRatio =
    selectedBasin.thresholds.warningM3s > 0
      ? (selectedBasin.stats.latestDischargeM3s / selectedBasin.thresholds.warningM3s) * 100
      : 0;

  return (
    <div className="flex flex-col gap-5">
      {/* Header Control Bar */}
      <div className="bg-white border border-slate-200 rounded-lg p-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex flex-col sm:flex-row sm:items-center gap-3">
          <select
            value={selectedBasin.id}
            onChange={(e) => onSelectBasin(e.target.value)}
            aria-label="Select basin for hydrology view"
            className="px-3 py-2 text-sm font-medium text-slate-900 bg-slate-50 border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-sky-500/30"
          >
            {basins.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name} — {b.region}
              </option>
            ))}
          </select>
          <div className="text-xs text-slate-500 font-mono tabular-nums">
            GloFAS cell ({selectedBasin.glofasPoint[0].toFixed(3)}, {selectedBasin.glofasPoint[1].toFixed(3)})
            {lastSyncedAt && (
              <>
                <span className="mx-1.5" aria-hidden="true">·</span>
                Synced {new Date(lastSyncedAt).toLocaleTimeString()}
              </>
            )}
          </div>
        </div>

        <button
          type="button"
          onClick={handleRefreshLive}
          disabled={refreshing}
          className="inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-medium text-slate-900 bg-slate-100 hover:bg-slate-200 border border-slate-200 rounded-md transition-colors disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
          <span>{refreshing ? 'Fetching Live Data...' : 'Refresh Live API'}</span>
        </button>
      </div>

      {errorMsg && (
        <div className="bg-amber-50 border border-amber-200 rounded-lg px-4 py-3 text-xs text-amber-900">
          {errorMsg}
        </div>
      )}

      {/* Key Hydrology Readouts */}
      <div className="grid grid-cols-2 lg:grid-cols-4 bg-white border border-slate-200 rounded-lg divide-y lg:divide-y-0 lg:divide-x divide-slate-200">
        <div className="p-4">
          <div className="text-xs font-medium text-slate-500">Current Discharge</div>
          <div className="mt-1 flex items-baseline gap-1.5">
            <span className="text-2xl font-semibold font-mono tabular-nums text-slate-900">
              {formatNumber(selectedBasin.stats.latestDischargeM3s)}
            </span>
            <span className="text-xs font-mono text-slate-500">m³/s</span>
          </div>
          <div className="mt-1 text-xs font-mono tabular-nums text-slate-500">
            {dischargeRatio.toFixed(1)}% of warning ({formatNumber(selectedBasin.thresholds.warningM3s)})
          </div>
        </div>

        <div className="p-4">
          <div className="text-xs font-medium text-slate-500">21-Day Peak Flow</div>
          <div className="mt-1 flex items-baseline gap-1.5">
            <span className="text-2xl font-semibold font-mono tabular-nums text-slate-900">
              {formatNumber(selectedBasin.stats.peak21dDischargeM3s)}
            </span>
            <span className="text-xs font-mono text-slate-500">m³/s</span>
          </div>
          <div className="mt-1 text-xs font-mono tabular-nums text-slate-500">
            Danger threshold: {formatNumber(selectedBasin.thresholds.dangerM3s)} m³/s
          </div>
        </div>

        <div className="p-4">
          <div className="text-xs font-medium text-slate-500">21-Day Precipitation</div>
          <div className="mt-1 flex items-baseline gap-1.5">
            <span className="text-2xl font-semibold font-mono tabular-nums text-slate-900">
              {selectedBasin.stats.totalPrecipitation21dMm.toFixed(1)}
            </span>
            <span className="text-xs font-mono text-slate-500">mm</span>
          </div>
          <div className="mt-1 text-xs text-slate-500">14 past days + 7-day forecast</div>
        </div>

        <div className="p-4">
          <div className="text-xs font-medium text-slate-500">DEM Elevation Range</div>
          <div className="mt-1 flex items-baseline gap-1.5">
            <span className="text-2xl font-semibold font-mono tabular-nums text-slate-900">
              {selectedBasin.stats.minElevationM}–{selectedBasin.stats.maxElevationM}
            </span>
            <span className="text-xs font-mono text-slate-500">m</span>
          </div>
          <div className="mt-1 text-xs font-mono tabular-nums text-slate-500">
            Mean: {selectedBasin.stats.meanElevationM.toFixed(1)} m (Copernicus 90m)
          </div>
        </div>
      </div>

      {/* Primary Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <div className="mb-4">
            <h2 className="text-sm font-semibold text-slate-900">River Discharge Hydrograph (21 Days)</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Open-Meteo GloFAS main-stem discharge (m³/s) — solid line median, dashed ensemble max
            </p>
          </div>
          <div className="h-[260px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={chartData} margin={{ top: 8, right: 12, left: 4, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="shortDate" tick={{ fontSize: 11, fill: '#64748B', fontFamily: 'IBM Plex Mono' }} />
                <YAxis tick={{ fontSize: 11, fill: '#64748B', fontFamily: 'IBM Plex Mono' }} width={56} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0F172A',
                    border: '1px solid #334155',
                    borderRadius: 6,
                    fontSize: 12,
                    color: '#F8FAFC',
                    fontFamily: 'IBM Plex Mono',
                  }}
                />
                <Line
                  type="monotone"
                  dataKey="river_discharge_m3s"
                  name="Discharge (m³/s)"
                  stroke="#0284C7"
                  strokeWidth={2.2}
                  dot={false}
                  connectNulls
                />
                <Line
                  type="monotone"
                  dataKey="discharge_max_m3s"
                  name="Ensemble Max (m³/s)"
                  stroke="#D97706"
                  strokeWidth={1.4}
                  strokeDasharray="4 4"
                  dot={false}
                  connectNulls
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <div className="mb-4">
            <h2 className="text-sm font-semibold text-slate-900">Daily Precipitation & Forecast</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Total daily rainfall (mm) over the basin centroid — historical 14 days and 7-day forecast
            </p>
          </div>
          <div className="h-[260px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} margin={{ top: 8, right: 12, left: 4, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="shortDate" tick={{ fontSize: 11, fill: '#64748B', fontFamily: 'IBM Plex Mono' }} />
                <YAxis tick={{ fontSize: 11, fill: '#64748B', fontFamily: 'IBM Plex Mono' }} width={42} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0F172A',
                    border: '1px solid #334155',
                    borderRadius: 6,
                    fontSize: 12,
                    color: '#F8FAFC',
                    fontFamily: 'IBM Plex Mono',
                  }}
                />
                <Bar dataKey="precipitation_mm" name="Precipitation (mm)" fill="#0D9488" radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Secondary Row: Hypsometric Curve & Land Cover Exposure */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <div className="mb-4">
            <h2 className="text-sm font-semibold text-slate-900">Stage vs. Inundation Hypsometric Curve</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Computed directly from the {selectedBasin.stats.gridCells} Copernicus DEM cells across 0–6 m stage rise
            </p>
          </div>
          <div className="h-[240px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={selectedBasin.hypsometricCurve} margin={{ top: 8, right: 12, left: 4, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis
                  dataKey="stageM"
                  tickFormatter={(v) => `+${v}m`}
                  tick={{ fontSize: 11, fill: '#64748B', fontFamily: 'IBM Plex Mono' }}
                />
                <YAxis
                  tickFormatter={(v) => `${v}%`}
                  tick={{ fontSize: 11, fill: '#64748B', fontFamily: 'IBM Plex Mono' }}
                  width={46}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0F172A',
                    border: '1px solid #334155',
                    borderRadius: 6,
                    fontSize: 12,
                    color: '#F8FAFC',
                    fontFamily: 'IBM Plex Mono',
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="percentBasin"
                  name="Basin Inundated (%)"
                  stroke="#0284C7"
                  fill="#0284C7"
                  fillOpacity={0.16}
                  strokeWidth={2}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <div className="mb-4">
            <h2 className="text-sm font-semibold text-slate-900">100-Year Land Cover Exposure</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Estimated breakdown of {selectedBasin.stats.inundated100yrKm2.toFixed(2)} km² submerged at 100-year stage
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-xs font-medium text-slate-500">
                  <th className="py-2 pr-3">Land Cover Class</th>
                  <th className="py-2 px-3 text-right">Area (km²)</th>
                  <th className="py-2 px-3 text-right">Share</th>
                  <th className="py-2 pl-3">Exposed Assets</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {selectedBasin.landCoverExposure.map((row) => (
                  <tr key={row.land_cover} className="hover:bg-slate-50">
                    <td className="py-2.5 pr-3 font-medium text-slate-900">{row.land_cover}</td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-800">
                      {row.inundated_km2_100yr.toFixed(2)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-600">
                      {row.share_pct.toFixed(1)}%
                    </td>
                    <td className="py-2.5 pl-3 text-slate-500">{row.exposed_assets}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
