import type { AppConfig } from '../config/appConfig.ts';
import { BookingAppError, isBookingAppError, normalizeToBookingError } from '../core/errors.ts';
import type { DiagnosticLogger } from '../core/logger.ts';
import type { PerformanceTracker } from '../core/performanceTracker.ts';
import {
  CLINIC_TIME_SLOTS,
  type RawCharacterRecord,
  validateSearchQuery,
  validateSpecialistsPayload,
  validateWeatherPayload,
} from '../core/validators.ts';
import type {
  AvailabilityMode,
  CampusWeatherAdvisory,
  SpecialistDirectoryPage,
  SpecialistProfile,
} from '../types/booking.ts';

export type FetchLike = (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>;

export interface ApiClientDependencies {
  fetchImpl?: FetchLike;
  signal?: AbortSignal;
}

export interface FetchSpecialistsQuery {
  page?: number;
  search?: string;
  statusFilter?: 'all' | 'alive' | 'unknown';
}

const DEPARTMENTS = [
  'Cardiology',
  'Neurology',
  'Internal Medicine',
  'Orthopedics',
  'Pediatrics',
  'Diagnostics',
] as const;

const WINGS = ['Wing A', 'Wing B', 'Wing C', 'Surgical Pavilion'] as const;

export function decodeWeatherCode(code: number): string {
  if (code === 0) return 'Clear Sky';
  if (code >= 1 && code <= 3) return 'Partly Cloudy';
  if (code === 45 || code === 48) return 'Morning Fog';
  if (code >= 51 && code <= 57) return 'Light Drizzle';
  if (code >= 61 && code <= 67) return 'Steady Rain';
  if (code >= 71 && code <= 77) return 'Snow Showers';
  if (code >= 80 && code <= 82) return 'Passing Showers';
  if (code >= 95) return 'Thunderstorms';
  return 'Variable Conditions';
}

export function buildTransitAdvisory(metrics: {
  precipitationMm: number;
  precipitationProbabilityPct: number;
  windSpeedKmh: number;
  temperatureC: number;
  weatherCode: number;
}): { advisory: string; severity: 'normal' | 'caution' | 'alert' } {
  if (metrics.weatherCode >= 95 || metrics.windSpeedKmh >= 45 || metrics.precipitationMm >= 8) {
    return {
      advisory:
        'Severe weather transit advisory: Covered valet drop-off is open at the Northgate Atrium; allow 15 extra minutes for arrival.',
      severity: 'alert',
    };
  }
  if (metrics.precipitationMm > 0.2 || metrics.precipitationProbabilityPct >= 50 || metrics.temperatureC <= 3) {
    return {
      advisory:
        'Wet or chilly campus conditions: Heated courtyard shuttle runs every 8 minutes from West Garage.',
      severity: 'caution',
    };
  }
  return {
    advisory:
      'Normal campus transit: Main outpatient walkway and West Garage elevators are operating on standard schedule.',
    severity: 'normal',
  };
}

export function mapCharacterToSpecialist(character: RawCharacterRecord): SpecialistProfile {
  const department = DEPARTMENTS[character.id % DEPARTMENTS.length];
  const wing = WINGS[character.id % WINGS.length];
  const roomNumber = `${100 + ((character.id * 17) % 390)}`;
  const feeUsd = 140 + ((character.id * 15) % 120);
  const nextOpenSlot = CLINIC_TIME_SLOTS[character.id % CLINIC_TIME_SLOTS.length];

  let availability: AvailabilityMode = 'Accepting Patients';
  if (character.status === 'unknown') {
    availability = 'Telehealth Only';
  } else if (character.status === 'Dead') {
    availability = 'Consultation Pause';
  }

  const cleanName = character.name.trim();
  const displayName = cleanName.startsWith('Dr.') ? cleanName : `Dr. ${cleanName}`;
  const credential = character.species === 'Human' ? 'MD, FACP' : 'MD, PhD';
  const originLabel =
    character.origin?.name && character.origin.name !== 'unknown'
      ? character.origin.name
      : 'Meridian Teaching Faculty';

  return {
    id: character.id,
    displayName,
    rawName: cleanName,
    department,
    credential,
    wing,
    roomNumber,
    consultationFeeUsd: feeUsd,
    availability,
    nextOpenSlot,
    avatarUrl: typeof character.image === 'string' ? character.image : '',
    campusOrigin: originLabel,
    specialtyNote: character.type ? `${character.type} Clinic` : `${department} Outpatient Unit`,
  };
}

export async function fetchJsonWithTimeout<T>(
  url: string,
  options: {
    timeoutMs: number;
    serviceName: string;
    fetchImpl?: FetchLike;
    signal?: AbortSignal;
    allowNotFound?: boolean;
  }
): Promise<{ status: number; data: T | null }> {
  const fetchFn = options.fetchImpl ?? globalThis.fetch;
  if (typeof fetchFn !== 'function') {
    throw new BookingAppError('Global fetch implementation is unavailable.', {
      code: 'CONFIG_ERROR',
      statusCode: 500,
      userMessage: 'Network client is not available in this runtime.',
    });
  }

  const controller = new AbortController();
  let timedOut = false;

  const onExternalAbort = (): void => {
    controller.abort();
  };

  if (options.signal) {
    if (options.signal.aborted) {
      throw new BookingAppError(`${options.serviceName} request was cancelled.`, {
        code: 'TIMEOUT_ERROR',
        statusCode: 504,
        userMessage: 'The request was cancelled before completion.',
      });
    }
    options.signal.addEventListener('abort', onExternalAbort, { once: true });
  }

  const timeoutId = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, options.timeoutMs);

  try {
    const response = await fetchFn(url, {
      method: 'GET',
      headers: {
        Accept: 'application/json',
      },
      signal: controller.signal,
    });

    if (options.allowNotFound && response.status === 404) {
      return { status: 404, data: null };
    }

    if (!response.ok) {
      throw new BookingAppError(
        `${options.serviceName} responded with HTTP ${response.status}.`,
        {
          code: 'HTTP_ERROR',
          statusCode: response.status >= 400 && response.status < 600 ? response.status : 502,
          userMessage: `${options.serviceName} returned an error (${response.status}). Please try again.`,
          context: { url, httpStatus: response.status },
        }
      );
    }

    try {
      const json = (await response.json()) as T;
      return { status: response.status, data: json };
    } catch (parseError) {
      throw new BookingAppError(`${options.serviceName} returned malformed JSON.`, {
        code: 'MALFORMED_PAYLOAD',
        statusCode: 502,
        userMessage: `${options.serviceName} returned unreadable data.`,
        context: { url },
        cause: parseError,
      });
    }
  } catch (error) {
    if (isBookingAppError(error)) {
      throw error;
    }
    if (timedOut || (error instanceof Error && error.name === 'AbortError')) {
      throw new BookingAppError(
        `${options.serviceName} request timed out after ${options.timeoutMs}ms.`,
        {
          code: 'TIMEOUT_ERROR',
          statusCode: 504,
          userMessage: `${options.serviceName} timed out after ${options.timeoutMs}ms. Check your connection and retry.`,
          context: { url, timeoutMs: options.timeoutMs, timedOut },
          cause: error,
        }
      );
    }
    throw normalizeToBookingError(
      error,
      `Unable to reach ${options.serviceName}. Verify network connectivity.`
    );
  } finally {
    clearTimeout(timeoutId);
    if (options.signal) {
      options.signal.removeEventListener('abort', onExternalAbort);
    }
  }
}

export async function fetchCampusWeather(
  config: Pick<
    AppConfig,
    'weatherApiBaseUrl' | 'campusLatitude' | 'campusLongitude' | 'apiTimeoutMs'
  >,
  tracker: PerformanceTracker,
  logger: DiagnosticLogger,
  deps: ApiClientDependencies = {}
): Promise<CampusWeatherAdvisory> {
  const url = new URL(config.weatherApiBaseUrl);
  url.searchParams.set('latitude', String(config.campusLatitude));
  url.searchParams.set('longitude', String(config.campusLongitude));
  url.searchParams.set(
    'current',
    'temperature_2m,apparent_temperature,precipitation,weather_code,wind_speed_10m'
  );
  url.searchParams.set(
    'daily',
    'temperature_2m_max,temperature_2m_min,precipitation_probability_max'
  );
  url.searchParams.set('timezone', 'auto');

  try {
    const { result, sample } = await tracker.measureAsync(
      'weather_api_fetch',
      'api_fetch',
      async () => {
        const response = await fetchJsonWithTimeout<unknown>(url.toString(), {
          timeoutMs: config.apiTimeoutMs,
          serviceName: 'Campus Weather API',
          fetchImpl: deps.fetchImpl,
          signal: deps.signal,
        });
        return validateWeatherPayload(response.data);
      },
      { endpoint: 'open-meteo' }
    );

    const conditionLabel = decodeWeatherCode(result.weatherCode);
    const transit = buildTransitAdvisory(result);
    const temperatureF = Math.round(((result.temperatureC * 9) / 5 + 32) * 10) / 10;

    logger.info('WeatherClient', 'Fetched campus weather telemetry', {
      durationMs: sample.durationMs,
      temperatureC: result.temperatureC,
      condition: conditionLabel,
    });

    return {
      temperatureC: result.temperatureC,
      temperatureF,
      apparentTemperatureC: result.apparentTemperatureC,
      precipitationMm: result.precipitationMm,
      precipitationProbabilityPct: result.precipitationProbabilityPct,
      windSpeedKmh: result.windSpeedKmh,
      weatherCode: result.weatherCode,
      conditionLabel,
      transitAdvisory: transit.advisory,
      advisorySeverity: transit.severity,
      dailyMaxC: result.dailyMaxC,
      dailyMinC: result.dailyMinC,
      timezone: result.timezone,
      fetchedAt: new Date().toISOString(),
      durationMs: sample.durationMs,
    };
  } catch (error) {
    const bookingError = normalizeToBookingError(error, 'Failed to fetch campus weather.');
    logger.error('WeatherClient', 'Campus weather fetch failed', bookingError, {
      url: url.toString(),
    });
    throw bookingError;
  }
}

export async function fetchSpecialists(
  query: FetchSpecialistsQuery,
  config: Pick<AppConfig, 'specialistsApiBaseUrl' | 'apiTimeoutMs' | 'maxSpecialistsPerPage'>,
  tracker: PerformanceTracker,
  logger: DiagnosticLogger,
  deps: ApiClientDependencies = {}
): Promise<SpecialistDirectoryPage> {
  const page =
    typeof query.page === 'number' && Number.isInteger(query.page) && query.page >= 1
      ? query.page
      : 1;

  const { result: cleanSearch } = tracker.measureSync('search_query_validation', 'validation', () =>
    validateSearchQuery(query.search ?? '')
  );

  const url = new URL(config.specialistsApiBaseUrl);
  url.searchParams.set('page', String(page));
  if (cleanSearch) {
    url.searchParams.set('name', cleanSearch);
  }
  if (query.statusFilter && query.statusFilter !== 'all') {
    url.searchParams.set('status', query.statusFilter);
  }

  try {
    const { result, sample } = await tracker.measureAsync(
      'specialists_api_fetch',
      'api_fetch',
      async () => {
        const response = await fetchJsonWithTimeout<unknown>(url.toString(), {
          timeoutMs: config.apiTimeoutMs,
          serviceName: 'Specialist Directory API',
          fetchImpl: deps.fetchImpl,
          signal: deps.signal,
          allowNotFound: true,
        });

        if (response.status === 404 || response.data === null) {
          return {
            specialists: [] as SpecialistProfile[],
            totalPages: 0,
            totalCount: 0,
          };
        }

        const validated = validateSpecialistsPayload(response.data);
        const mapped = validated.results
          .slice(0, config.maxSpecialistsPerPage)
          .map(mapCharacterToSpecialist);

        return {
          specialists: mapped,
          totalPages: validated.info.pages,
          totalCount: validated.info.count,
        };
      },
      { page, hasSearch: Boolean(cleanSearch) }
    );

    logger.info('SpecialistsClient', 'Fetched specialist directory page', {
      page,
      count: result.specialists.length,
      totalCount: result.totalCount,
      durationMs: sample.durationMs,
    });

    return {
      specialists: result.specialists,
      page,
      totalPages: result.totalPages,
      totalCount: result.totalCount,
      fetchedAt: new Date().toISOString(),
      durationMs: sample.durationMs,
    };
  } catch (error) {
    const bookingError = normalizeToBookingError(error, 'Failed to load specialist directory.');
    logger.error('SpecialistsClient', 'Specialist directory fetch failed', bookingError, {
      page,
      search: cleanSearch,
    });
    throw bookingError;
  }
}
