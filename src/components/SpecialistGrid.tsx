import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { AlertCircle, ChevronLeft, ChevronRight, Search, Stethoscope } from 'lucide-react';
import type { SpecialistProfile } from '../types/booking.ts';

interface SpecialistGridProps {
  specialists: SpecialistProfile[];
  loading: boolean;
  error: string | null;
  searchQuery: string;
  searchError: string | null;
  selectedDepartment: string;
  statusFilter: 'all' | 'alive' | 'unknown';
  page: number;
  totalPages: number;
  totalCount: number;
  onSearchChange: (value: string) => void;
  onDepartmentChange: (department: string) => void;
  onStatusFilterChange: (status: 'all' | 'alive' | 'unknown') => void;
  onPageChange: (nextPage: number) => void;
  onRetry: () => void;
  onSelectSpecialist: (specialist: SpecialistProfile) => void;
  onMeasureCardRender: (durationMs: number, count: number) => void;
}

const DEPARTMENTS = [
  'All',
  'Cardiology',
  'Neurology',
  'Internal Medicine',
  'Orthopedics',
  'Pediatrics',
  'Diagnostics',
];

function SpecialistAvatar({ name, avatarUrl }: { name: string; avatarUrl: string }) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [avatarUrl]);

  const initials = name
    .replace(/^Dr\.\s+/i, '')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('');

  if (!avatarUrl || failed) {
    return (
      <div
        aria-hidden="true"
        className="flex h-14 w-14 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-slate-100 text-sm font-semibold text-slate-700"
      >
        {initials || <Stethoscope className="h-5 w-5 text-slate-500" />}
      </div>
    );
  }

  return (
    <img
      src={avatarUrl}
      alt={`Portrait of ${name}`}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className="h-14 w-14 shrink-0 rounded-lg border border-slate-200 object-cover bg-slate-100"
    />
  );
}

export function SpecialistGrid({
  specialists,
  loading,
  error,
  searchQuery,
  searchError,
  selectedDepartment,
  statusFilter,
  page,
  totalPages,
  totalCount,
  onSearchChange,
  onDepartmentChange,
  onStatusFilterChange,
  onPageChange,
  onRetry,
  onSelectSpecialist,
  onMeasureCardRender,
}: SpecialistGridProps) {
  const renderStartRef = useRef<number>(performance.now());
  renderStartRef.current = performance.now();

  useLayoutEffect(() => {
    if (!loading) {
      const elapsed = Math.max(0.01, performance.now() - renderStartRef.current);
      onMeasureCardRender(elapsed, specialists.length);
    }
  }, [specialists, loading, onMeasureCardRender]);

  return (
    <section id="specialists" className="mx-auto max-w-7xl px-6 py-12">
      <div className="flex flex-wrap items-end justify-between gap-4 pb-6">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-slate-900">
            Outpatient Specialist Directory
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            Live specialist roster loaded from external directory API
            {totalCount > 0 ? (
              <span className="font-mono tabular-nums"> · {totalCount} records indexed</span>
            ) : null}
          </p>
        </div>

        <div className="flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-100 p-1">
          {(
            [
              { id: 'all', label: 'All Clinicians' },
              { id: 'alive', label: 'Accepting' },
              { id: 'unknown', label: 'Telehealth' },
            ] as const
          ).map((option) => (
            <button
              key={option.id}
              type="button"
              onClick={() => onStatusFilterChange(option.id)}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                statusFilter === option.id
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {option.label}
            </button>
          ))}
        </div>
      </div>

      <div className="flex flex-col gap-4 pb-8 lg:flex-row lg:items-center lg:justify-between">
        <div className="w-full lg:max-w-sm">
          <label htmlFor="specialist-search" className="sr-only">
            Search specialists by name
          </label>
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              id="specialist-search"
              type="search"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Filter specialists by name..."
              maxLength={85}
              className="w-full rounded-lg border border-slate-300 bg-white py-2.5 pl-9 pr-4 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/20"
            />
          </div>
          {searchError ? (
            <p role="alert" className="mt-1.5 text-xs font-medium text-red-700">
              {searchError}
            </p>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {DEPARTMENTS.map((dept) => (
            <button
              key={dept}
              type="button"
              onClick={() => onDepartmentChange(dept)}
              className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                selectedDepartment === dept
                  ? 'border-teal-700 bg-teal-700 text-white'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              {dept}
            </button>
          ))}
        </div>
      </div>

      {error ? (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-red-200 bg-red-50 p-6 text-sm text-red-800"
        >
          <div className="flex items-center gap-3">
            <AlertCircle className="h-5 w-5 shrink-0 text-red-700" />
            <div>
              <p className="font-semibold">Unable to load specialist directory</p>
              <p className="mt-0.5 text-red-700">{error}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onRetry}
            className="rounded-lg bg-red-700 px-4 py-2 text-xs font-semibold text-white hover:bg-red-800 whitespace-nowrap shrink-0 cursor-pointer"
          >
            Retry Request
          </button>
        </div>
      ) : loading ? (
        <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3" aria-busy="true">
          {Array.from({ length: 6 }).map((_, idx) => (
            <div
              key={idx}
              className="rounded-xl border border-slate-200 bg-white p-5 space-y-4"
            >
              <div className="flex items-center gap-4">
                <div className="h-14 w-14 rounded-lg bg-slate-100" />
                <div className="flex-1 space-y-2">
                  <div className="h-4 w-3/4 rounded bg-slate-100" />
                  <div className="h-3 w-1/2 rounded bg-slate-100" />
                </div>
              </div>
              <div className="h-3 w-full rounded bg-slate-100" />
              <div className="h-9 w-full rounded-lg bg-slate-100" />
            </div>
          ))}
        </div>
      ) : specialists.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-10 text-center">
          <p className="text-base font-semibold text-slate-900">
            No specialists matched your filters
          </p>
          <p className="mt-1 text-sm text-slate-500">
            Try clearing the name query or switching back to all clinical departments.
          </p>
          <button
            type="button"
            onClick={() => {
              onSearchChange('');
              onDepartmentChange('All');
              onStatusFilterChange('all');
            }}
            className="mt-4 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 cursor-pointer"
          >
            Reset Filters
          </button>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
            {specialists.map((specialist) => {
              const isPaused = specialist.availability === 'Consultation Pause';
              return (
                <article
                  key={specialist.id}
                  className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 transition-colors hover:border-slate-300"
                >
                  <div>
                    <div className="flex items-start gap-4">
                      <SpecialistAvatar
                        name={specialist.displayName}
                        avatarUrl={specialist.avatarUrl}
                      />
                      <div className="min-w-0 flex-1">
                        <h3 className="truncate text-base font-semibold text-slate-900">
                          {specialist.displayName}
                        </h3>
                        <p className="mt-0.5 text-xs text-slate-500">
                          {specialist.credential} · {specialist.department}
                        </p>
                        <p
                          className={`mt-1.5 text-xs font-medium ${
                            specialist.availability === 'Accepting Patients'
                              ? 'text-emerald-700'
                              : specialist.availability === 'Telehealth Only'
                                ? 'text-amber-700'
                                : 'text-slate-500'
                          }`}
                        >
                          {specialist.availability}
                        </p>
                      </div>
                    </div>

                    <div className="mt-4 border-t border-slate-100 pt-3.5 text-xs text-slate-600 space-y-1.5">
                      <div className="flex items-center justify-between">
                        <span>Location</span>
                        <span className="font-medium text-slate-900">
                          {specialist.wing}, Room {specialist.roomNumber}
                        </span>
                      </div>
                      <div className="flex items-center justify-between">
                        <span>Next Open Slot</span>
                        <span className="font-mono font-medium tabular-nums text-slate-900">
                          {specialist.nextOpenSlot}
                        </span>
                      </div>
                      <div className="flex items-center justify-between">
                        <span>Consultation Fee</span>
                        <span className="font-mono font-medium tabular-nums text-slate-900">
                          ${specialist.consultationFeeUsd}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="mt-5">
                    <button
                      type="button"
                      disabled={isPaused}
                      onClick={() => onSelectSpecialist(specialist)}
                      className="w-full rounded-lg bg-slate-900 px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-teal-700 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-500 cursor-pointer"
                    >
                      {isPaused ? 'Schedule Paused' : 'Select & Book'}
                    </button>
                  </div>
                </article>
              );
            })}
          </div>

          {totalPages > 1 ? (
            <div className="mt-8 flex items-center justify-between border-t border-slate-200 pt-6">
              <p className="font-mono text-xs tabular-nums text-slate-600">
                Page {page} of {totalPages}
              </p>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={page <= 1}
                  onClick={() => onPageChange(page - 1)}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                  <span>Previous</span>
                </button>
                <button
                  type="button"
                  disabled={page >= totalPages}
                  onClick={() => onPageChange(page + 1)}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
                >
                  <span>Next</span>
                  <ChevronRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          ) : null}
        </>
      )}
    </section>
  );
}
