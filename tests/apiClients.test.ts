import assert from 'node:assert/strict';
import test from 'node:test';
import { DEFAULT_APP_CONFIG } from '../src/config/appConfig.ts';
import { BookingAppError } from '../src/core/errors.ts';
import { createDiagnosticLogger } from '../src/core/logger.ts';
import { PerformanceTracker } from '../src/core/performanceTracker.ts';
import {
  fetchCampusWeather,
  fetchSpecialists,
  type FetchLike,
} from '../src/services/apiClients.ts';

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

test('fetchCampusWeather parses Open-Meteo response and records timing', async () => {
  const tracker = new PerformanceTracker();
  const logger = createDiagnosticLogger({ silentConsole: true });

  const mockFetch: FetchLike = async () =>
    jsonResponse({
      timezone: 'America/Los_Angeles',
      current: {
        temperature_2m: 18.4,
        apparent_temperature: 17.6,
        precipitation: 0.0,
        weather_code: 1,
        wind_speed_10m: 11.2,
      },
      daily: {
        temperature_2m_max: [21.0],
        temperature_2m_min: [12.5],
        precipitation_probability_max: [10],
      },
    });

  const result = await fetchCampusWeather(DEFAULT_APP_CONFIG, tracker, logger, {
    fetchImpl: mockFetch,
  });

  assert.equal(result.temperatureC, 18.4);
  assert.equal(result.conditionLabel, 'Partly Cloudy');
  assert.equal(result.advisorySeverity, 'normal');
  assert.equal(tracker.getCategorySummary('api_fetch').count, 1);
});

test('fetchSpecialists maps Rick & Morty API records into hospital specialist cards', async () => {
  const tracker = new PerformanceTracker();
  const logger = createDiagnosticLogger({ silentConsole: true });

  const mockFetch: FetchLike = async () =>
    jsonResponse({
      info: { count: 2, pages: 1, next: null, prev: null },
      results: [
        {
          id: 1,
          name: 'Rick Sanchez',
          status: 'Alive',
          species: 'Human',
          type: 'Toxicology',
          gender: 'Male',
          origin: { name: 'Earth (C-137)' },
          location: { name: 'Citadel' },
          image: 'https://rickandmortyapi.com/api/character/avatar/1.jpeg',
        },
        {
          id: 2,
          name: 'Morty Smith',
          status: 'unknown',
          species: 'Human',
          type: '',
          gender: 'Male',
          origin: { name: 'unknown' },
          location: { name: 'Earth' },
          image: 'https://rickandmortyapi.com/api/character/avatar/2.jpeg',
        },
      ],
    });

  const page = await fetchSpecialists({ page: 1 }, DEFAULT_APP_CONFIG, tracker, logger, {
    fetchImpl: mockFetch,
  });

  assert.equal(page.specialists.length, 2);
  assert.equal(page.specialists[0].displayName, 'Dr. Rick Sanchez');
  assert.equal(page.specialists[0].availability, 'Accepting Patients');
  assert.equal(page.specialists[1].availability, 'Telehealth Only');
  assert.equal(page.totalCount, 2);
});

test('fetchSpecialists returns empty results gracefully on 404 search miss', async () => {
  const tracker = new PerformanceTracker();
  const logger = createDiagnosticLogger({ silentConsole: true });
  const mockFetch: FetchLike = async () => jsonResponse({ error: 'There is nothing here' }, 404);

  const page = await fetchSpecialists(
    { page: 1, search: 'NonexistentDoctor' },
    DEFAULT_APP_CONFIG,
    tracker,
    logger,
    { fetchImpl: mockFetch }
  );

  assert.deepEqual(page.specialists, []);
  assert.equal(page.totalCount, 0);
});

test('fetchCampusWeather maps HTTP 500 to BookingAppError HTTP_ERROR', async () => {
  const tracker = new PerformanceTracker();
  const logger = createDiagnosticLogger({ silentConsole: true });
  const mockFetch: FetchLike = async () => new Response('Internal Server Error', { status: 500 });

  await assert.rejects(
    () => fetchCampusWeather(DEFAULT_APP_CONFIG, tracker, logger, { fetchImpl: mockFetch }),
    (err: unknown) => err instanceof BookingAppError && err.code === 'HTTP_ERROR' && err.statusCode === 500
  );
});

test('fetchCampusWeather maps AbortController timeout to TIMEOUT_ERROR', async () => {
  const tracker = new PerformanceTracker();
  const logger = createDiagnosticLogger({ silentConsole: true });
  const fastTimeoutConfig = { ...DEFAULT_APP_CONFIG, apiTimeoutMs: 25 };

  const slowFetch: FetchLike = (_input, init) =>
    new Promise((_resolve, reject) => {
      init?.signal?.addEventListener('abort', () => {
        const abortErr = new Error('The operation was aborted.');
        abortErr.name = 'AbortError';
        reject(abortErr);
      });
    });

  await assert.rejects(
    () => fetchCampusWeather(fastTimeoutConfig, tracker, logger, { fetchImpl: slowFetch }),
    (err: unknown) => err instanceof BookingAppError && err.code === 'TIMEOUT_ERROR' && err.statusCode === 504
  );
});

test('fetchSpecialists maps network failure and malformed JSON cleanly', async () => {
  const tracker = new PerformanceTracker();
  const logger = createDiagnosticLogger({ silentConsole: true });

  const failingNetwork: FetchLike = async () => {
    throw new TypeError('fetch failed: ECONNREFUSED');
  };

  await assert.rejects(
    () => fetchSpecialists({}, DEFAULT_APP_CONFIG, tracker, logger, { fetchImpl: failingNetwork }),
    (err: unknown) => err instanceof BookingAppError && err.code === 'NETWORK_ERROR'
  );

  const badJsonFetch: FetchLike = async () =>
    new Response('{not-valid-json', { status: 200, headers: { 'Content-Type': 'application/json' } });

  await assert.rejects(
    () => fetchSpecialists({}, DEFAULT_APP_CONFIG, tracker, logger, { fetchImpl: badJsonFetch }),
    (err: unknown) => err instanceof BookingAppError && err.code === 'MALFORMED_PAYLOAD'
  );
});
