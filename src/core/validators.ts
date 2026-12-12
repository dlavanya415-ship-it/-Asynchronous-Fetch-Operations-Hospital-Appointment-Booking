import type { AppConfig } from '../config/appConfig.ts';
import { BookingAppError } from './errors.ts';

export const CLINIC_TIME_SLOTS = [
  '08:30',
  '09:15',
  '10:00',
  '11:00',
  '13:30',
  '14:15',
  '15:00',
  '16:00',
] as const;

export type ClinicTimeSlot = (typeof CLINIC_TIME_SLOTS)[number];

export interface RawBookingInput {
  specialistId: unknown;
  specialistName: unknown;
  department: unknown;
  patientName: unknown;
  patientEmail: unknown;
  patientPhone: unknown;
  appointmentDate: unknown;
  timeSlot: unknown;
  visitReason: unknown;
}

export interface ValidatedBookingInput {
  specialistId: number;
  specialistName: string;
  department: string;
  patientName: string;
  patientEmail: string;
  patientPhone: string;
  appointmentDate: string;
  timeSlot: ClinicTimeSlot;
  visitReason: string;
}

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const CONTROL_CHAR_REGEX = /[\u0000-\u001F\u007F]/;
const HTML_TAG_REGEX = /[<>]/;
const PATIENT_NAME_REGEX = /^[\p{L}\p{M} .'-]+$/u;

function asTrimmedString(value: unknown): string {
  if (typeof value !== 'string') {
    return '';
  }
  return value.trim();
}

export function isValidIsoCalendarDate(dateStr: string): boolean {
  if (!DATE_REGEX.test(dateStr)) {
    return false;
  }
  const [yearStr, monthStr, dayStr] = dateStr.split('-');
  const year = Number(yearStr);
  const month = Number(monthStr);
  const day = Number(dayStr);

  if (month < 1 || month > 12 || day < 1 || day > 31) {
    return false;
  }
  const utc = new Date(Date.UTC(year, month - 1, day));
  return (
    utc.getUTCFullYear() === year &&
    utc.getUTCMonth() === month - 1 &&
    utc.getUTCDate() === day
  );
}

export function formatUtcDateOnly(date: Date): string {
  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, '0');
  const day = String(date.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function addUtcDays(dateStr: string, days: number): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return formatUtcDateOnly(dt);
}

export function validateBookingInput(
  raw: RawBookingInput,
  config: Pick<AppConfig, 'maxNotesLength' | 'bookingWindowDays'>,
  referenceDate?: Date
): ValidatedBookingInput {
  const fieldErrors: Record<string, string> = {};

  const specialistIdNum =
    typeof raw.specialistId === 'number'
      ? raw.specialistId
      : typeof raw.specialistId === 'string' && raw.specialistId.trim() !== ''
        ? Number(raw.specialistId)
        : NaN;

  if (!Number.isInteger(specialistIdNum) || specialistIdNum <= 0 || specialistIdNum > 100000) {
    fieldErrors.specialistId = 'Select a valid specialist from the directory.';
  }

  const specialistName = asTrimmedString(raw.specialistName);
  if (specialistName.length < 2 || specialistName.length > 100 || HTML_TAG_REGEX.test(specialistName)) {
    fieldErrors.specialistName = 'Specialist name must be 2–100 plain text characters.';
  }

  const department = asTrimmedString(raw.department);
  if (department.length < 2 || department.length > 80 || HTML_TAG_REGEX.test(department)) {
    fieldErrors.department = 'Clinical department must be 2–80 characters.';
  }

  const patientName = asTrimmedString(raw.patientName);
  if (patientName.length < 2) {
    fieldErrors.patientName = 'Patient full name is required (at least 2 characters).';
  } else if (patientName.length > 80) {
    fieldErrors.patientName = 'Patient full name cannot exceed 80 characters.';
  } else if (
    CONTROL_CHAR_REGEX.test(patientName) ||
    HTML_TAG_REGEX.test(patientName) ||
    !PATIENT_NAME_REGEX.test(patientName)
  ) {
    fieldErrors.patientName = 'Patient name contains unsupported characters.';
  }

  const patientEmail = asTrimmedString(raw.patientEmail).toLowerCase();
  if (!patientEmail) {
    fieldErrors.patientEmail = 'Patient email address is required.';
  } else if (patientEmail.length > 120 || !EMAIL_REGEX.test(patientEmail)) {
    fieldErrors.patientEmail = 'Enter a valid email address (max 120 characters).';
  }

  const patientPhone = asTrimmedString(raw.patientPhone);
  const digitsOnly = patientPhone.replace(/\D/g, '');
  if (!patientPhone) {
    fieldErrors.patientPhone = 'Contact phone number is required.';
  } else if (patientPhone.length > 24 || digitsOnly.length < 7 || digitsOnly.length > 15) {
    fieldErrors.patientPhone = 'Enter a valid phone number containing 7–15 digits.';
  }

  const appointmentDate = asTrimmedString(raw.appointmentDate);
  const todayIso = formatUtcDateOnly(referenceDate ?? new Date());
  const maxIso = addUtcDays(todayIso, config.bookingWindowDays);

  if (!appointmentDate) {
    fieldErrors.appointmentDate = 'Appointment date is required.';
  } else if (!isValidIsoCalendarDate(appointmentDate)) {
    fieldErrors.appointmentDate = 'Appointment date must be a valid YYYY-MM-DD calendar date.';
  } else if (appointmentDate < todayIso) {
    fieldErrors.appointmentDate = 'Appointment date cannot be in the past.';
  } else if (appointmentDate > maxIso) {
    fieldErrors.appointmentDate = `Appointments can only be booked up to ${config.bookingWindowDays} days ahead.`;
  }

  const timeSlotRaw = asTrimmedString(raw.timeSlot);
  if (!CLINIC_TIME_SLOTS.includes(timeSlotRaw as ClinicTimeSlot)) {
    fieldErrors.timeSlot = `Select a valid clinic slot (${CLINIC_TIME_SLOTS.join(', ')}).`;
  }

  const visitReason = asTrimmedString(raw.visitReason);
  if (visitReason.length < 5) {
    fieldErrors.visitReason = 'Describe the reason for your visit (at least 5 characters).';
  } else if (visitReason.length > config.maxNotesLength) {
    fieldErrors.visitReason = `Visit notes cannot exceed ${config.maxNotesLength} characters.`;
  } else if (CONTROL_CHAR_REGEX.test(visitReason) || HTML_TAG_REGEX.test(visitReason)) {
    fieldErrors.visitReason = 'Visit notes cannot include control characters or HTML brackets.';
  }

  if (Object.keys(fieldErrors).length > 0) {
    const firstIssue = Object.values(fieldErrors)[0];
    throw new BookingAppError(`Booking validation failed: ${firstIssue}`, {
      code: 'VALIDATION_ERROR',
      statusCode: 400,
      userMessage: firstIssue,
      fieldErrors,
    });
  }

  return {
    specialistId: specialistIdNum,
    specialistName,
    department,
    patientName,
    patientEmail,
    patientPhone,
    appointmentDate,
    timeSlot: timeSlotRaw as ClinicTimeSlot,
    visitReason,
  };
}

export function validateSearchQuery(rawQuery: unknown, maxLength = 80): string {
  if (rawQuery === undefined || rawQuery === null) {
    return '';
  }
  if (typeof rawQuery !== 'string') {
    throw new BookingAppError('Search query must be a string.', {
      code: 'VALIDATION_ERROR',
      statusCode: 400,
      userMessage: 'Search query must be plain text.',
    });
  }
  const trimmed = rawQuery.trim();
  if (trimmed.length > maxLength) {
    throw new BookingAppError(`Search query exceeds ${maxLength} characters.`, {
      code: 'VALIDATION_ERROR',
      statusCode: 400,
      userMessage: `Search query cannot exceed ${maxLength} characters.`,
    });
  }
  if (CONTROL_CHAR_REGEX.test(trimmed) || HTML_TAG_REGEX.test(trimmed)) {
    throw new BookingAppError('Search query contains invalid characters.', {
      code: 'VALIDATION_ERROR',
      statusCode: 400,
      userMessage: 'Search query cannot contain HTML brackets or control characters.',
    });
  }
  return trimmed;
}

export function validateWeatherPayload(payload: unknown): {
  temperatureC: number;
  apparentTemperatureC: number;
  precipitationMm: number;
  weatherCode: number;
  windSpeedKmh: number;
  dailyMaxC: number;
  dailyMinC: number;
  precipitationProbabilityPct: number;
  timezone: string;
} {
  if (!payload || typeof payload !== 'object') {
    throw new BookingAppError('Weather API returned a non-object JSON payload.', {
      code: 'MALFORMED_PAYLOAD',
      statusCode: 502,
      userMessage: 'Campus weather data format was unexpected.',
    });
  }
  const obj = payload as Record<string, unknown>;
  const current = obj.current as Record<string, unknown> | undefined;
  const daily = obj.daily as Record<string, unknown> | undefined;

  if (!current || typeof current !== 'object') {
    throw new BookingAppError('Weather API payload missing "current" telemetry object.', {
      code: 'MALFORMED_PAYLOAD',
      statusCode: 502,
      userMessage: 'Campus weather readings are temporarily unavailable.',
    });
  }

  const temperatureC = current.temperature_2m;
  const apparentTemperatureC = current.apparent_temperature;
  const precipitationMm = current.precipitation;
  const weatherCode = current.weather_code;
  const windSpeedKmh = current.wind_speed_10m;

  if (
    typeof temperatureC !== 'number' ||
    typeof apparentTemperatureC !== 'number' ||
    typeof precipitationMm !== 'number' ||
    typeof weatherCode !== 'number' ||
    typeof windSpeedKmh !== 'number'
  ) {
    throw new BookingAppError('Weather API "current" block contains invalid numeric types.', {
      code: 'MALFORMED_PAYLOAD',
      statusCode: 502,
      userMessage: 'Campus weather readings could not be parsed.',
    });
  }

  const dailyMaxArr = Array.isArray(daily?.temperature_2m_max) ? daily?.temperature_2m_max : [];
  const dailyMinArr = Array.isArray(daily?.temperature_2m_min) ? daily?.temperature_2m_min : [];
  const precipProbArr = Array.isArray(daily?.precipitation_probability_max)
    ? daily?.precipitation_probability_max
    : [];

  return {
    temperatureC,
    apparentTemperatureC,
    precipitationMm,
    weatherCode,
    windSpeedKmh,
    dailyMaxC: typeof dailyMaxArr[0] === 'number' ? dailyMaxArr[0] : temperatureC,
    dailyMinC: typeof dailyMinArr[0] === 'number' ? dailyMinArr[0] : temperatureC,
    precipitationProbabilityPct: typeof precipProbArr[0] === 'number' ? precipProbArr[0] : 0,
    timezone: typeof obj.timezone === 'string' ? obj.timezone : 'UTC',
  };
}

export interface RawCharacterRecord {
  id: number;
  name: string;
  status: string;
  species: string;
  type: string;
  gender: string;
  origin: { name: string };
  location: { name: string };
  image: string;
}

export function validateSpecialistsPayload(payload: unknown): {
  info: { count: number; pages: number; next: string | null; prev: string | null };
  results: RawCharacterRecord[];
} {
  if (!payload || typeof payload !== 'object') {
    throw new BookingAppError('Specialists API returned a non-object JSON payload.', {
      code: 'MALFORMED_PAYLOAD',
      statusCode: 502,
      userMessage: 'Specialist directory response format was invalid.',
    });
  }

  const obj = payload as Record<string, unknown>;
  const info = obj.info as Record<string, unknown> | undefined;
  const results = obj.results;

  if (
    !info ||
    typeof info !== 'object' ||
    typeof info.count !== 'number' ||
    typeof info.pages !== 'number' ||
    !Array.isArray(results)
  ) {
    throw new BookingAppError('Specialists API payload missing pagination info or results array.', {
      code: 'MALFORMED_PAYLOAD',
      statusCode: 502,
      userMessage: 'Specialist directory data could not be parsed.',
    });
  }

  for (const item of results) {
    if (
      !item ||
      typeof item !== 'object' ||
      typeof (item as Record<string, unknown>).id !== 'number' ||
      typeof (item as Record<string, unknown>).name !== 'string' ||
      typeof (item as Record<string, unknown>).status !== 'string' ||
      typeof (item as Record<string, unknown>).species !== 'string'
    ) {
      throw new BookingAppError('Specialists API contains malformed specialist record.', {
        code: 'MALFORMED_PAYLOAD',
        statusCode: 502,
        userMessage: 'A specialist record from the directory was malformed.',
      });
    }
  }

  return {
    info: {
      count: info.count,
      pages: info.pages,
      next: typeof info.next === 'string' ? info.next : null,
      prev: typeof info.prev === 'string' ? info.prev : null,
    },
    results: results as RawCharacterRecord[],
  };
}
