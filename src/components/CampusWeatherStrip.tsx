import { AlertTriangle, CheckCircle2, CloudRain, RefreshCw, Wind } from 'lucide-react';
import type { CampusWeatherAdvisory } from '../types/booking.ts';

interface CampusWeatherStripProps {
  campusName: string;
  weather: CampusWeatherAdvisory | null;
  loading: boolean;
  error: string | null;
  onRefresh: () => void;
}

export function CampusWeatherStrip({
  campusName,
  weather,
  loading,
  error,
  onRefresh,
}: CampusWeatherStripProps) {
  return (
    <section
      id="transit"
      aria-label="Campus weather and transit advisory"
      className="mx-auto max-w-7xl px-6 pt-8"
    >
      <div className="rounded-xl border border-slate-200 bg-white p-6">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 pb-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Campus Weather &amp; Transit Advisory
            </h2>
            <p className="text-sm text-slate-500">
              {campusName}
              {weather ? ` · ${weather.timezone} · Fetched in ${weather.durationMs.toFixed(1)} ms` : ''}
            </p>
          </div>
          <button
            type="button"
            onClick={onRefresh}
            disabled={loading}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>{loading ? 'Updating' : 'Refresh Weather'}</span>
          </button>
        </div>

        {loading && !weather ? (
          <div className="grid grid-cols-1 gap-6 pt-5 sm:grid-cols-2 lg:grid-cols-4" aria-busy="true">
            {[0, 1, 2, 3].map((idx) => (
              <div key={idx} className="space-y-2">
                <div className="h-3.5 w-24 rounded bg-slate-100" />
                <div className="h-7 w-32 rounded bg-slate-100" />
              </div>
            ))}
          </div>
        ) : error ? (
          <div className="flex flex-wrap items-center justify-between gap-4 pt-5 text-sm text-red-700">
            <div className="flex items-center gap-2.5">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
            <button
              type="button"
              onClick={onRefresh}
              className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-1.5 text-xs font-semibold text-red-800 hover:bg-red-100 whitespace-nowrap shrink-0 cursor-pointer"
            >
              Retry Fetch
            </button>
          </div>
        ) : weather ? (
          <div className="grid grid-cols-1 gap-6 pt-5 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <p className="text-xs font-medium text-slate-500">Current Conditions</p>
              <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-slate-900">
                {weather.temperatureC.toFixed(1)}°C{' '}
                <span className="text-sm font-normal text-slate-500">
                  ({weather.temperatureF.toFixed(1)}°F)
                </span>
              </p>
              <p className="mt-1 text-xs text-slate-600">
                {weather.conditionLabel} · Feels like {weather.apparentTemperatureC.toFixed(1)}°C
              </p>
            </div>

            <div>
              <p className="text-xs font-medium text-slate-500">Daily Range</p>
              <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-slate-900">
                {weather.dailyMinC.toFixed(0)}° / {weather.dailyMaxC.toFixed(0)}°C
              </p>
              <p className="mt-1 flex items-center gap-1.5 text-xs text-slate-600">
                <Wind className="h-3.5 w-3.5 text-slate-400" />
                <span className="font-mono tabular-nums">
                  Wind {weather.windSpeedKmh.toFixed(1)} km/h
                </span>
              </p>
            </div>

            <div>
              <p className="text-xs font-medium text-slate-500">Precipitation Risk</p>
              <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-slate-900">
                {weather.precipitationProbabilityPct}%
              </p>
              <p className="mt-1 flex items-center gap-1.5 text-xs text-slate-600">
                <CloudRain className="h-3.5 w-3.5 text-slate-400" />
                <span className="font-mono tabular-nums">
                  Current {weather.precipitationMm.toFixed(1)} mm
                </span>
              </p>
            </div>

            <div>
              <div className="flex items-center gap-1.5 text-xs font-semibold">
                {weather.advisorySeverity === 'normal' ? (
                  <>
                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-700" />
                    <span className="text-emerald-800">Normal Transit</span>
                  </>
                ) : weather.advisorySeverity === 'caution' ? (
                  <>
                    <AlertTriangle className="h-3.5 w-3.5 text-amber-700" />
                    <span className="text-amber-800">Shuttle Recommended</span>
                  </>
                ) : (
                  <>
                    <AlertTriangle className="h-3.5 w-3.5 text-red-700" />
                    <span className="text-red-800">Weather Advisory</span>
                  </>
                )}
              </div>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
                {weather.transitAdvisory}
              </p>
            </div>
          </div>
        ) : null}
      </div>
    </section>
  );
}
