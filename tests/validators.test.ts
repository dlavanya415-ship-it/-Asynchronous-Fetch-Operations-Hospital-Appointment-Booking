import assert from 'node:assert/strict';
import test from 'node:test';
import { BookingAppError } from '../src/core/errors.ts';
import {
  addUtcDays,
  formatUtcDateOnly,
  isValidIsoCalendarDate,
  validateBookingInput,
  validateSearchQuery,
  validateSpecialistsPayload,
  validateWeatherPayload,
} from '../src/core/validators.ts';

const TEST_REF_DATE = new Date('2026-06-15T12:00:00Z');
const TEST_CONFIG = { maxNotesLength: 500, bookingWindowDays: 60 };

function makeValidBooking(overrides: Record<string, unknown> = {}) {
  return {
    specialistId: 1,
    specialistName: 'Dr. Rick Sanchez',
    department: 'Diagnostics',
    patientName: 'Jordan Taylor',
    patientEmail: 'Jordan.Taylor@Example.COM ',
    patientPhone: '+1 (415) 555-0194',
    appointmentDate: '2026-06-20',
    timeSlot: '10:00',
    visitReason: 'Annual cardiac wellness checkup and blood pressure review.',
    ...overrides,
  };
}

test('validateBookingInput normalizes and accepts valid appointment payload', () => {
  const result = validateBookingInput(makeValidBooking(), TEST_CONFIG, TEST_REF_DATE);
  assert.equal(result.specialistId, 1);
  assert.equal(result.patientName, 'Jordan Taylor');
  assert.equal(result.patientEmail, 'jordan.taylor@example.com');
  assert.equal(result.timeSlot, '10:00');
});

test('validateBookingInput rejects empty and blank fields', () => {
  assert.throws(
    () =>
      validateBookingInput(
        makeValidBooking({ patientName: '   ', patientEmail: '', visitReason: '   ' }),
        TEST_CONFIG,
        TEST_REF_DATE
      ),
    (err: unknown) => {
      assert.ok(err instanceof BookingAppError);
      assert.equal(err.code, 'VALIDATION_ERROR');
      assert.ok(err.fieldErrors.patientName);
      assert.ok(err.fieldErrors.patientEmail);
      assert.ok(err.fieldErrors.visitReason);
      return true;
    }
  );
});

test('validateBookingInput rejects oversized inputs and invalid formats', () => {
  const oversizedReason = 'a'.repeat(501);
  assert.throws(
    () =>
      validateBookingInput(
        makeValidBooking({
          patientName: 'X'.repeat(81),
          patientEmail: 'invalid-email',
          patientPhone: '123',
          visitReason: oversizedReason,
          timeSlot: '25:99',
        }),
        TEST_CONFIG,
        TEST_REF_DATE
      ),
    (err: unknown) => {
      assert.ok(err instanceof BookingAppError);
      assert.ok(err.fieldErrors.patientName);
      assert.ok(err.fieldErrors.patientEmail);
      assert.ok(err.fieldErrors.patientPhone);
      assert.ok(err.fieldErrors.visitReason);
      assert.ok(err.fieldErrors.timeSlot);
      return true;
    }
  );
});

test('validateBookingInput rejects past dates, invalid calendar dates, and dates beyond window', () => {
  const today = formatUtcDateOnly(TEST_REF_DATE);
  const pastDate = addUtcDays(today, -1);
  const tooFarDate = addUtcDays(today, 61);

  assert.equal(isValidIsoCalendarDate('2026-02-30'), false);
  assert.equal(isValidIsoCalendarDate('2026-06-15'), true);

  for (const badDate of [pastDate, '2026-02-30', tooFarDate]) {
    assert.throws(
      () => validateBookingInput(makeValidBooking({ appointmentDate: badDate }), TEST_CONFIG, TEST_REF_DATE),
      (err: unknown) => err instanceof BookingAppError && Boolean(err.fieldErrors.appointmentDate)
    );
  }
});

test('validateBookingInput blocks HTML/script characters in patient name and notes', () => {
  assert.throws(
    () =>
      validateBookingInput(
        makeValidBooking({
          patientName: '<script>alert(1)</script>',
          visitReason: 'Checkup <img src=x onerror=alert(1)>',
        }),
        TEST_CONFIG,
        TEST_REF_DATE
      ),
    (err: unknown) =>
      err instanceof BookingAppError &&
      Boolean(err.fieldErrors.patientName) &&
      Boolean(err.fieldErrors.visitReason)
  );
});

test('validateSearchQuery trims valid input and rejects oversized or bracketed queries', () => {
  assert.equal(validateSearchQuery('  Rick  '), 'Rick');
  assert.equal(validateSearchQuery(undefined), '');
  assert.throws(() => validateSearchQuery('a'.repeat(81)), BookingAppError);
  assert.throws(() => validateSearchQuery('Rick<script>'), BookingAppError);
});

test('payload validators reject malformed weather and specialist schemas', () => {
  assert.throws(() => validateWeatherPayload(null), BookingAppError);
  assert.throws(() => validateWeatherPayload({ current: { temperature_2m: 'hot' } }), BookingAppError);
  assert.throws(() => validateSpecialistsPayload({ info: { count: 1, pages: 1 }, results: [{}] }), BookingAppError);
});
