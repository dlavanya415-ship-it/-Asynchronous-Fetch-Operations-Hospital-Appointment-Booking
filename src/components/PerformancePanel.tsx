import { Play } from 'lucide-react';
import type { DiagnosticLogEntry } from '../core/logger.ts';
import type { PerformanceReport, TimingCategory } from '../core/performanceTracker.ts';

interface PerformancePanelProps {
  report: PerformanceReport;
  logs: DiagnosticLogEntry[];
  runningBenchmark: boolean;
  onRunBenchmark: () => void;
}

const CATEGORY_LABELS: Record<TimingCategory, string> = {
  api_fetch: 'External & Backend API Fetch',
  card_render: 'Directory Card Rendering',
  validation: 'Input & Schema Validation',
  booking_submit: 'Booking Persistence Submit',
};

export function PerformancePanel({
  report,
  logs,
  runningBenchmark,
  onRunBenchmark,
}: PerformancePanelProps) {
  const categories = Object.values(report.categories);

  return (
    <section id="benchmarks" className="mx-auto max-w-7xl px-6 py-12 border-t border-slate-200">
      <div className="flex flex-wrap items-end justify-between gap-4 pb-6">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-slate-900">
            Execution Timing &amp; Diagnostics
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            Measured runtime durations recorded by PerformanceTracker across {report.totalSamples}{' '}
            instrumented operations
          </p>
        </div>

        <button
          type="button"
          onClick={onRunBenchmark}
          disabled={runningBenchmark}
          className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Play className="h-3.5 w-3.5" />
          <span>{runningBenchmark ? 'Running Benchmark...' : 'Run Live Benchmark'}</span>
        </button>
      </div>

      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
        <table className="w-full border-collapse text-left text-sm">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
              <th className="px-4 py-3">Instrumented Stage</th>
              <th className="px-4 py-3 text-right">Samples</th>
              <th className="px-4 py-3 text-right">Last (ms)</th>
              <th className="px-4 py-3 text-right">Average (ms)</th>
              <th className="px-4 py-3 text-right">Min (ms)</th>
              <th className="px-4 py-3 text-right">P95 (ms)</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {categories.map((cat) => (
              <tr key={cat.category} className="hover:bg-slate-50/70">
                <td className="px-4 py-3 font-medium text-slate-900">
                  {CATEGORY_LABELS[cat.category]}
                </td>
                <td className="px-4 py-3 text-right font-mono text-xs tabular-nums text-slate-700">
                  {cat.count}
                </td>
                <td className="px-4 py-3 text-right font-mono text-xs tabular-nums text-slate-900">
                  {cat.count > 0 ? cat.lastMs.toFixed(2) : '—'}
                </td>
                <td className="px-4 py-3 text-right font-mono text-xs tabular-nums text-slate-900">
                  {cat.count > 0 ? cat.avgMs.toFixed(2) : '—'}
                </td>
                <td className="px-4 py-3 text-right font-mono text-xs tabular-nums text-slate-600">
                  {cat.count > 0 ? cat.minMs.toFixed(2) : '—'}
                </td>
                <td className="px-4 py-3 text-right font-mono text-xs font-semibold tabular-nums text-teal-800">
                  {cat.count > 0 ? cat.p95Ms.toFixed(2) : '—'}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="mt-8">
        <h3 className="text-sm font-semibold text-slate-900">Recent Diagnostic Events</h3>
        <div className="mt-3 overflow-x-auto rounded-xl border border-slate-200 bg-white">
          {logs.length === 0 ? (
            <p className="px-4 py-6 text-xs text-slate-500">
              No diagnostic events recorded yet.
            </p>
          ) : (
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 font-semibold text-slate-600">
                  <th className="px-4 py-2.5">Timestamp</th>
                  <th className="px-4 py-2.5">Level</th>
                  <th className="px-4 py-2.5">Component</th>
                  <th className="px-4 py-2.5">Message</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {logs.slice(0, 8).map((entry) => (
                  <tr key={entry.id}>
                    <td className="px-4 py-2.5 font-mono tabular-nums text-slate-500 whitespace-nowrap">
                      {entry.timestamp.slice(11, 23)} UTC
                    </td>
                    <td
                      className={`px-4 py-2.5 font-mono font-semibold uppercase whitespace-nowrap ${
                        entry.level === 'error'
                          ? 'text-red-700'
                          : entry.level === 'warn'
                            ? 'text-amber-700'
                            : 'text-slate-700'
                      }`}
                    >
                      {entry.level}
                    </td>
                    <td className="px-4 py-2.5 font-medium text-slate-800 whitespace-nowrap">
                      {entry.component}
                    </td>
                    <td className="px-4 py-2.5 text-slate-600">{entry.message}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </section>
  );
}
