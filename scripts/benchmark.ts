import { loadAppConfig } from '../src/config/appConfig.ts';
import { createDiagnosticLogger } from '../src/core/logger.ts';
import { PerformanceTracker } from '../src/core/performanceTracker.ts';
import {
  addUtcDays,
  formatUtcDateOnly,
  validateBookingInput,
} from '../src/core/validators.ts';
import { fetchCampusWeather, fetchSpecialists } from '../src/services/apiClients.ts';

async function runBenchmark(): Promise<void> {
  const config = loadAppConfig(process.env);
  const tracker = new PerformanceTracker(500);
  const logger = createDiagnosticLogger({ level: 'error', silentConsole: true });

  console.log('Running Meridian Health Execution Timing Benchmark...');

  let mode: 'live-public-api' | 'synthetic-fallback' = 'live-public-api';

  // 1. Measure external Weather API + Specialist Directory API fetches (3 passes)
  for (let i = 0; i < 3; i += 1) {
    try {
      await fetchCampusWeather(config, tracker, logger);
      await fetchSpecialists({ page: i + 1 }, config, tracker, logger);
    } catch {
      mode = 'synthetic-fallback';
      const fallbackWeatherFetch = async () =>
        new Response(
          JSON.stringify({
            timezone: 'America/Los_Angeles',
            current: {
              temperature_2m: 19.2,
              apparent_temperature: 18.7,
              precipitation: 0,
              weather_code: 1,
              wind_speed_10m: 9.5,
            },
            daily: {
              temperature_2m_max: [22],
              temperature_2m_min: [13],
              precipitation_probability_max: [10],
            },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );

      const fallbackSpecialistsFetch = async () =>
        new Response(
          JSON.stringify({
            info: { count: 12, pages: 1, next: null, prev: null },
            results: Array.from({ length: 12 }).map((_, idx) => ({
              id: idx + 1,
              name: `Specialist ${idx + 1}`,
              status: 'Alive',
              species: 'Human',
              type: 'Outpatient',
              gender: 'Female',
              origin: { name: 'Northgate' },
              location: { name: 'Clinic' },
              image: '',
            })),
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );

      await fetchCampusWeather(config, tracker, logger, { fetchImpl: fallbackWeatherFetch });
      await fetchSpecialists({ page: 1 }, config, tracker, logger, {
        fetchImpl: fallbackSpecialistsFetch,
      });
    }
  }

  // 2. Measure card view-model transformation / render preparation (25 iterations)
  const sampleSpecialists = Array.from({ length: 12 }).map((_, idx) => ({
    id: idx + 1,
    displayName: `Dr. Clinician ${idx + 1}`,
    department: 'Cardiology',
    wing: 'Wing B',
    roomNumber: String(200 + idx),
    fee: 165,
  }));

  for (let i = 0; i < 25; i += 1) {
    tracker.measureSync('specialist_card_render_projection', 'card_render', () => {
      return sampleSpecialists.map(
        (s) => `${s.displayName}|${s.department}|${s.wing}-${s.roomNumber}|$${s.fee}`
      );
    });
  }

  // 3. Measure strict booking input validation (200 iterations)
  const tomorrow = addUtcDays(formatUtcDateOnly(new Date()), 1);
  for (let i = 0; i < 200; i += 1) {
    tracker.measureSync('booking_input_validation', 'validation', () =>
      validateBookingInput(
        {
          specialistId: (i % 12) + 1,
          specialistName: 'Dr. Rick Sanchez',
          department: 'Diagnostics',
          patientName: 'Jordan Taylor',
          patientEmail: 'jordan.taylor@example.com',
          patientPhone: '+1 (415) 555-0194',
          appointmentDate: tomorrow,
          timeSlot: '10:00',
          visitReason: 'Annual preventive consultation and blood pressure check.',
        },
        config
      )
    );
  }

  const report = tracker.getReport();
  console.log(`\nBenchmark Mode: ${mode}`);
  console.log(`Total Samples: ${report.totalSamples}\n`);
  console.table(
    Object.values(report.categories)
      .filter((c) => c.count > 0)
      .map((c) => ({
        Category: c.category,
        Samples: c.count,
        MinMs: c.minMs,
        AvgMs: c.avgMs,
        P95Ms: c.p95Ms,
        MaxMs: c.maxMs,
      }))
  );
}

runBenchmark().catch((err) => {
  console.error('Benchmark failed:', err);
  process.exit(1);
});
