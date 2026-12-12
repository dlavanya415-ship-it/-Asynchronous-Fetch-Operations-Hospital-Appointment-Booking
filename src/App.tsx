import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CheckCircle2 } from 'lucide-react';
import { AppointmentsSection } from './components/AppointmentsSection.tsx';
import { BookingModal } from './components/BookingModal.tsx';
import { CampusWeatherStrip } from './components/CampusWeatherStrip.tsx';
import { HeaderNav } from './components/HeaderNav.tsx';
import { PerformancePanel } from './components/PerformancePanel.tsx';
import { SpecialistGrid } from './components/SpecialistGrid.tsx';
import { type AppConfig, loadAppConfig } from './config/appConfig.ts';
import { isBookingAppError } from './core/errors.ts';
import { createDiagnosticLogger, type DiagnosticLogEntry } from './core/logger.ts';
import { type PerformanceReport, PerformanceTracker } from './core/performanceTracker.ts';
import {
  formatUtcDateOnly,
  type ValidatedBookingInput,
  validateBookingInput,
  validateSearchQuery,
} from './core/validators.ts';
import { fetchCampusWeather, fetchSpecialists } from './services/apiClients.ts';
import {
  createAppointment,
  fetchRuntimeConfig,
  listAppointments,
  updateAppointmentStatus,
} from './services/bookingClient.ts';
import type {
  AppointmentRecord,
  AppointmentStatus,
  CampusWeatherAdvisory,
  SpecialistProfile,
} from './types/booking.ts';

const HERO_IMAGE_PATH = '/src/assets/images/hospital_atrium_hero_1797063835508.jpg';

export default function App() {
  const initialConfig = useMemo(() => loadAppConfig(), []);
  const [config, setConfig] = useState<AppConfig>(initialConfig);
  const [configReady, setConfigReady] = useState(false);

  const trackerRef = useRef<PerformanceTracker>(new PerformanceTracker());
  const loggerRef = useRef(
    createDiagnosticLogger({ level: initialConfig.logLevel, silentConsole: true })
  );

  const [weather, setWeather] = useState<CampusWeatherAdvisory | null>(null);
  const [weatherLoading, setWeatherLoading] = useState(true);
  const [weatherError, setWeatherError] = useState<string | null>(null);

  const [specialists, setSpecialists] = useState<SpecialistProfile[]>([]);
  const [specialistsLoading, setSpecialistsLoading] = useState(true);
  const [specialistsError, setSpecialistsError] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalCount, setTotalCount] = useState(0);

  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [searchError, setSearchError] = useState<string | null>(null);
  const [selectedDepartment, setSelectedDepartment] = useState('All');
  const [statusFilter, setStatusFilter] = useState<'all' | 'alive' | 'unknown'>('all');

  const [appointments, setAppointments] = useState<AppointmentRecord[]>([]);
  const [appointmentsLoading, setAppointmentsLoading] = useState(true);
  const [appointmentsError, setAppointmentsError] = useState<string | null>(null);
  const [updatingId, setUpdatingId] = useState<string | null>(null);

  const [bookingOpen, setBookingOpen] = useState(false);
  const [bookingSpecialist, setBookingSpecialist] = useState<SpecialistProfile | null>(null);
  const [confirmationBanner, setConfirmationBanner] = useState<string | null>(null);

  const [heroImgFailed, setHeroImgFailed] = useState(false);
  const [runningBenchmark, setRunningBenchmark] = useState(false);
  const [perfReport, setPerfReport] = useState<PerformanceReport>(() =>
    trackerRef.current.getReport()
  );
  const [diagLogs, setDiagLogs] = useState<DiagnosticLogEntry[]>([]);

  const syncTelemetry = useCallback(() => {
    setPerfReport(trackerRef.current.getReport());
    setDiagLogs(loggerRef.current.getEntries(20));
  }, []);

  useEffect(() => {
    let active = true;
    fetchRuntimeConfig(initialConfig).then((resolved) => {
      if (!active) return;
      setConfig(resolved);
      loggerRef.current.setLevel(resolved.logLevel);
      setConfigReady(true);
    });
    return () => {
      active = false;
    };
  }, [initialConfig]);

  const loadWeather = useCallback(
    async (signal?: AbortSignal) => {
      setWeatherLoading(true);
      setWeatherError(null);
      try {
        const result = await fetchCampusWeather(config, trackerRef.current, loggerRef.current, {
          signal,
        });
        setWeather(result);
      } catch (err) {
        if (signal?.aborted) return;
        const msg = isBookingAppError(err)
          ? err.userMessage
          : 'Campus weather could not be loaded.';
        setWeatherError(msg);
      } finally {
        if (!signal?.aborted) {
          setWeatherLoading(false);
          syncTelemetry();
        }
      }
    },
    [config, syncTelemetry]
  );

  const loadSpecialists = useCallback(
    async (signal?: AbortSignal) => {
      setSpecialistsLoading(true);
      setSpecialistsError(null);
      try {
        const result = await fetchSpecialists(
          {
            page,
            search: debouncedSearch,
            statusFilter,
          },
          config,
          trackerRef.current,
          loggerRef.current,
          { signal }
        );
        setSpecialists(result.specialists);
        setTotalPages(result.totalPages);
        setTotalCount(result.totalCount);
      } catch (err) {
        if (signal?.aborted) return;
        const msg = isBookingAppError(err)
          ? err.userMessage
          : 'Specialist directory could not be loaded.';
        setSpecialistsError(msg);
      } finally {
        if (!signal?.aborted) {
          setSpecialistsLoading(false);
          syncTelemetry();
        }
      }
    },
    [config, page, debouncedSearch, statusFilter, syncTelemetry]
  );

  const loadAppointments = useCallback(async () => {
    setAppointmentsLoading(true);
    setAppointmentsError(null);
    try {
      const list = await listAppointments(trackerRef.current, config.apiTimeoutMs);
      setAppointments(list);
    } catch (err) {
      const msg = isBookingAppError(err)
        ? err.userMessage
        : 'Unable to load scheduled appointments.';
      setAppointmentsError(msg);
    } finally {
      setAppointmentsLoading(false);
      syncTelemetry();
    }
  }, [config.apiTimeoutMs, syncTelemetry]);

  useEffect(() => {
    if (!configReady) return;
    const controller = new AbortController();
    void loadWeather(controller.signal);
    void loadAppointments();
    return () => controller.abort();
  }, [configReady, loadWeather, loadAppointments]);

  useEffect(() => {
    if (!configReady) return;
    const controller = new AbortController();
    void loadSpecialists(controller.signal);
    return () => controller.abort();
  }, [configReady, loadSpecialists]);

  useEffect(() => {
    const timer = setTimeout(() => {
      try {
        const valid = validateSearchQuery(searchQuery);
        setSearchError(null);
        setDebouncedSearch(valid);
        setPage(1);
      } catch (err) {
        setSearchError(
          isBookingAppError(err) ? err.userMessage : 'Invalid search input.'
        );
      }
    }, 220);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  const visibleSpecialists = useMemo(() => {
    if (selectedDepartment === 'All') {
      return specialists;
    }
    return specialists.filter((s) => s.department === selectedDepartment);
  }, [specialists, selectedDepartment]);

  const handleMeasureCardRender = useCallback(
    (durationMs: number, count: number) => {
      trackerRef.current.record('specialist_card_grid_render', 'card_render', durationMs, true, {
        cardCount: count,
      });
      setPerfReport(trackerRef.current.getReport());
    },
    []
  );

  const handleSubmitBooking = useCallback(
    async (validated: ValidatedBookingInput) => {
      const created = await createAppointment(
        validated,
        trackerRef.current,
        config.apiTimeoutMs
      );
      setAppointments((prev) => [created, ...prev]);
      loggerRef.current.info('BookingWorkflow', 'Confirmed outpatient appointment', {
        referenceCode: created.referenceCode,
        specialist: created.specialistName,
      });
      setConfirmationBanner(
        `Appointment ${created.referenceCode} confirmed with ${created.specialistName} on ${created.appointmentDate} at ${created.timeSlot}.`
      );
      syncTelemetry();
    },
    [config.apiTimeoutMs, syncTelemetry]
  );

  const handleUpdateAppointmentStatus = useCallback(
    async (id: string, status: AppointmentStatus) => {
      setUpdatingId(id);
      setAppointmentsError(null);
      try {
        const updated = await updateAppointmentStatus(
          id,
          status,
          trackerRef.current,
          config.apiTimeoutMs
        );
        setAppointments((prev) => prev.map((item) => (item.id === id ? updated : item)));
        loggerRef.current.info('BookingWorkflow', `Marked appointment ${status.toLowerCase()}`, {
          referenceCode: updated.referenceCode,
        });
      } catch (err) {
        setAppointmentsError(
          isBookingAppError(err) ? err.userMessage : 'Failed to update appointment.'
        );
      } finally {
        setUpdatingId(null);
        syncTelemetry();
      }
    },
    [config.apiTimeoutMs, syncTelemetry]
  );

  const handleRunBenchmark = useCallback(async () => {
    setRunningBenchmark(true);
    try {
      await Promise.all([loadWeather(), loadSpecialists()]);
      trackerRef.current.measureSync('benchmark_validation_pass', 'validation', () =>
        validateBookingInput(
          {
            specialistId: 1,
            specialistName: 'Dr. Rick Sanchez',
            department: 'Diagnostics',
            patientName: 'Avery Mercer',
            patientEmail: 'avery.mercer@example.com',
            patientPhone: '+1 415 555 0144',
            appointmentDate: formatUtcDateOnly(new Date()),
            timeSlot: '10:00',
            visitReason: 'Annual cardiovascular screening and lab review.',
          },
          config
        )
      );
      loggerRef.current.info('Benchmark', 'Completed live API and validation benchmark pass');
    } finally {
      setRunningBenchmark(false);
      syncTelemetry();
    }
  }, [config, loadSpecialists, loadWeather, syncTelemetry]);

  return (
    <div id="top" className="min-h-screen bg-slate-50 text-slate-900">
      <HeaderNav
        hospitalName={config.hospitalName}
        onBookClick={() => {
          setBookingSpecialist(null);
          setBookingOpen(true);
        }}
      />

      <main>
        {confirmationBanner ? (
          <div className="mx-auto max-w-7xl px-6 pt-6">
            <div
              role="status"
              className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900"
            >
              <div className="flex items-center gap-2.5">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-700" />
                <span className="font-medium">{confirmationBanner}</span>
              </div>
              <button
                type="button"
                onClick={() => setConfirmationBanner(null)}
                className="text-xs font-semibold text-emerald-800 hover:underline cursor-pointer"
              >
                Dismiss
              </button>
            </div>
          </div>
        ) : null}

        <section className="mx-auto max-w-7xl px-6 pt-10">
          <div className="grid grid-cols-1 items-stretch gap-8 lg:grid-cols-12">
            <div className="flex flex-col justify-center rounded-xl border border-slate-200 bg-white p-8 lg:col-span-6 lg:p-10">
              <p className="text-xs font-semibold text-teal-800">{config.campusName}</p>
              <h1
                style={{ textWrap: 'balance' }}
                className="mt-3 text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl lg:text-[2.65rem] lg:leading-[1.15]"
              >
                Book specialist care with live campus readiness.
              </h1>
              <p className="mt-4 max-w-xl text-base leading-relaxed text-slate-600">
                Browse outpatient specialists fetched asynchronously from external clinical
                directories, review real-time arrival conditions, and reserve an open clinic slot
                with conflict protection.
              </p>

              <div className="mt-8 flex flex-wrap items-center gap-4">
                <a
                  href="#specialists"
                  className="rounded-lg bg-teal-700 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-teal-800 whitespace-nowrap shrink-0"
                >
                  Browse Specialists
                </a>
                <a
                  href="#appointments"
                  className="rounded-lg border border-slate-200 bg-white px-5 py-2.5 text-sm font-semibold text-slate-800 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0"
                >
                  View Schedule ({appointments.filter((a) => a.status === 'Confirmed').length})
                </a>
              </div>
            </div>

            <div className="overflow-hidden rounded-xl border border-slate-200 bg-slate-100 lg:col-span-6 min-h-[260px]">
              {!heroImgFailed ? (
                <img
                  src={HERO_IMAGE_PATH}
                  alt={`${config.hospitalName} ${config.campusName} outpatient pavilion atrium`}
                  referrerPolicy="no-referrer"
                  onError={() => setHeroImgFailed(true)}
                  className="h-full w-full object-cover"
                />
              ) : (
                <div className="flex h-full w-full flex-col items-center justify-center bg-gradient-to-br from-slate-100 to-teal-50 p-8 text-center">
                  <p className="text-base font-semibold text-slate-800">{config.hospitalName}</p>
                  <p className="mt-1 text-sm text-slate-600">{config.campusName}</p>
                </div>
              )}
            </div>
          </div>
        </section>

        <CampusWeatherStrip
          campusName={config.campusName}
          weather={weather}
          loading={weatherLoading}
          error={weatherError}
          onRefresh={() => void loadWeather()}
        />

        <SpecialistGrid
          specialists={visibleSpecialists}
          loading={specialistsLoading}
          error={specialistsError}
          searchQuery={searchQuery}
          searchError={searchError}
          selectedDepartment={selectedDepartment}
          statusFilter={statusFilter}
          page={page}
          totalPages={totalPages}
          totalCount={totalCount}
          onSearchChange={setSearchQuery}
          onDepartmentChange={setSelectedDepartment}
          onStatusFilterChange={(nextStatus) => {
            setStatusFilter(nextStatus);
            setPage(1);
          }}
          onPageChange={setPage}
          onRetry={() => void loadSpecialists()}
          onSelectSpecialist={(specialist) => {
            setBookingSpecialist(specialist);
            setBookingOpen(true);
          }}
          onMeasureCardRender={handleMeasureCardRender}
        />

        <AppointmentsSection
          appointments={appointments}
          loading={appointmentsLoading}
          error={appointmentsError}
          updatingId={updatingId}
          onUpdateStatus={handleUpdateAppointmentStatus}
          onOpenBooking={() => {
            setBookingSpecialist(null);
            setBookingOpen(true);
          }}
        />

        <PerformancePanel
          report={perfReport}
          logs={diagLogs}
          runningBenchmark={runningBenchmark}
          onRunBenchmark={() => void handleRunBenchmark()}
        />
      </main>

      <footer className="border-t border-slate-200 bg-white">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-6 py-6 text-xs text-slate-500">
          <p>
            {config.hospitalName} · {config.campusName}
          </p>
          <p>
            Weather telemetry via Open-Meteo · Directory via Rick &amp; Morty API · Timeout{' '}
            <span className="font-mono tabular-nums">{config.apiTimeoutMs} ms</span>
          </p>
        </div>
      </footer>

      <BookingModal
        isOpen={bookingOpen}
        config={config}
        specialists={specialists}
        initialSpecialist={bookingSpecialist}
        existingAppointments={appointments}
        tracker={trackerRef.current}
        onClose={() => setBookingOpen(false)}
        onSubmitBooking={handleSubmitBooking}
      />
    </div>
  );
}
