import type { LogLevel } from '../core/logger.ts';

export interface AppConfig {
  port: number;
  hospitalName: string;
  campusName: string;
  campusLatitude: number;
  campusLongitude: number;
  weatherApiBaseUrl: string;
  specialistsApiBaseUrl: string;
  apiTimeoutMs: number;
  maxSpecialistsPerPage: number;
  maxNotesLength: number;
  bookingWindowDays: number;
  logLevel: LogLevel;
  dataFile: string;
}

export type EnvSource = Record<string, string | undefined>;

export const DEFAULT_APP_CONFIG: AppConfig = {
  port: 3000,
  hospitalName: 'Meridian Clinical Center',
  campusName: 'Northgate Outpatient Pavilion',
  campusLatitude: 37.7749,
  campusLongitude: -122.4194,
  weatherApiBaseUrl: 'https://api.open-meteo.com/v1/forecast',
  specialistsApiBaseUrl: 'https://rickandmortyapi.com/api/character',
  apiTimeoutMs: 8000,
  maxSpecialistsPerPage: 12,
  maxNotesLength: 500,
  bookingWindowDays: 60,
  logLevel: 'info',
  dataFile: 'data/appointments.json',
};

export function parseBoundedNumber(
  rawValue: string | undefined,
  fallback: number,
  min: number,
  max: number
): number {
  if (rawValue === undefined || rawValue.trim() === '') {
    return fallback;
  }
  const parsed = Number(rawValue);
  if (!Number.isFinite(parsed)) {
    return fallback;
  }
  if (parsed < min) {
    return min;
  }
  if (parsed > max) {
    return max;
  }
  return parsed;
}

export function parseBoundedInt(
  rawValue: string | undefined,
  fallback: number,
  min: number,
  max: number
): number {
  const num = parseBoundedNumber(rawValue, fallback, min, max);
  return Math.round(num);
}

export function parseSafeHttpUrl(rawValue: string | undefined, fallback: string): string {
  if (!rawValue || rawValue.trim() === '') {
    return fallback;
  }
  try {
    const parsed = new URL(rawValue.trim());
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return fallback;
    }
    return parsed.toString().replace(/\/+$/, '');
  } catch {
    return fallback;
  }
}

export function parseSafeText(
  rawValue: string | undefined,
  fallback: string,
  maxLength = 100
): string {
  if (!rawValue) {
    return fallback;
  }
  const cleaned = rawValue.replace(/[\r\n\t]/g, ' ').trim();
  if (cleaned.length < 2) {
    return fallback;
  }
  return cleaned.slice(0, maxLength);
}

export function parseLogLevel(rawValue: string | undefined, fallback: LogLevel): LogLevel {
  if (!rawValue) {
    return fallback;
  }
  const normalized = rawValue.trim().toLowerCase();
  if (normalized === 'debug' || normalized === 'info' || normalized === 'warn' || normalized === 'error') {
    return normalized;
  }
  return fallback;
}

export function loadAppConfig(envSource?: EnvSource): AppConfig {
  const env: EnvSource =
    envSource ??
    (typeof process !== 'undefined' && process.env
      ? process.env
      : typeof import.meta !== 'undefined' && (import.meta as ImportMeta & { env?: EnvSource }).env
        ? ((import.meta as ImportMeta & { env?: EnvSource }).env as EnvSource)
        : {});

  const pick = (serverKey: string, viteKey: string): string | undefined => {
    return env[serverKey] ?? env[viteKey];
  };

  return {
    port: parseBoundedInt(pick('PORT', 'VITE_PORT'), DEFAULT_APP_CONFIG.port, 1, 65535),
    hospitalName: parseSafeText(
      pick('HOSPITAL_NAME', 'VITE_HOSPITAL_NAME'),
      DEFAULT_APP_CONFIG.hospitalName,
      80
    ),
    campusName: parseSafeText(
      pick('CAMPUS_NAME', 'VITE_CAMPUS_NAME'),
      DEFAULT_APP_CONFIG.campusName,
      80
    ),
    campusLatitude: parseBoundedNumber(
      pick('CAMPUS_LATITUDE', 'VITE_CAMPUS_LATITUDE'),
      DEFAULT_APP_CONFIG.campusLatitude,
      -90,
      90
    ),
    campusLongitude: parseBoundedNumber(
      pick('CAMPUS_LONGITUDE', 'VITE_CAMPUS_LONGITUDE'),
      DEFAULT_APP_CONFIG.campusLongitude,
      -180,
      180
    ),
    weatherApiBaseUrl: parseSafeHttpUrl(
      pick('WEATHER_API_BASE_URL', 'VITE_WEATHER_API_BASE_URL'),
      DEFAULT_APP_CONFIG.weatherApiBaseUrl
    ),
    specialistsApiBaseUrl: parseSafeHttpUrl(
      pick('SPECIALISTS_API_BASE_URL', 'VITE_SPECIALISTS_API_BASE_URL'),
      DEFAULT_APP_CONFIG.specialistsApiBaseUrl
    ),
    apiTimeoutMs: parseBoundedInt(
      pick('API_TIMEOUT_MS', 'VITE_API_TIMEOUT_MS'),
      DEFAULT_APP_CONFIG.apiTimeoutMs,
      500,
      30000
    ),
    maxSpecialistsPerPage: parseBoundedInt(
      pick('MAX_SPECIALISTS_PER_PAGE', 'VITE_MAX_SPECIALISTS_PER_PAGE'),
      DEFAULT_APP_CONFIG.maxSpecialistsPerPage,
      1,
      20
    ),
    maxNotesLength: parseBoundedInt(
      pick('MAX_NOTES_LENGTH', 'VITE_MAX_NOTES_LENGTH'),
      DEFAULT_APP_CONFIG.maxNotesLength,
      50,
      2000
    ),
    bookingWindowDays: parseBoundedInt(
      pick('BOOKING_WINDOW_DAYS', 'VITE_BOOKING_WINDOW_DAYS'),
      DEFAULT_APP_CONFIG.bookingWindowDays,
      1,
      365
    ),
    logLevel: parseLogLevel(pick('LOG_LEVEL', 'VITE_LOG_LEVEL'), DEFAULT_APP_CONFIG.logLevel),
    dataFile: parseSafeText(pick('DATA_FILE', 'VITE_DATA_FILE'), DEFAULT_APP_CONFIG.dataFile, 200),
  };
}

export function getPublicClientConfig(config: AppConfig): Omit<AppConfig, 'port' | 'dataFile'> {
  return {
    hospitalName: config.hospitalName,
    campusName: config.campusName,
    campusLatitude: config.campusLatitude,
    campusLongitude: config.campusLongitude,
    weatherApiBaseUrl: config.weatherApiBaseUrl,
    specialistsApiBaseUrl: config.specialistsApiBaseUrl,
    apiTimeoutMs: config.apiTimeoutMs,
    maxSpecialistsPerPage: config.maxSpecialistsPerPage,
    maxNotesLength: config.maxNotesLength,
    bookingWindowDays: config.bookingWindowDays,
    logLevel: config.logLevel,
  };
}
