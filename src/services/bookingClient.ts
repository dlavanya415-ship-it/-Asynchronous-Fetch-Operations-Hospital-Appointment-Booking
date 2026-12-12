import type { AppConfig } from '../config/appConfig.ts';
import { BookingAppError, normalizeToBookingError } from '../core/errors.ts';
import type { PerformanceTracker } from '../core/performanceTracker.ts';
import type { ValidatedBookingInput } from '../core/validators.ts';
import type { AppointmentRecord, AppointmentStatus } from '../types/booking.ts';

export async function fetchRuntimeConfig(
  fallbackConfig: AppConfig,
  timeoutMs = 3000
): Promise<AppConfig> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch('/api/config', {
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    });
    if (!response.ok) {
      return fallbackConfig;
    }
    const data = (await response.json()) as Partial<AppConfig>;
    return {
      ...fallbackConfig,
      ...data,
    };
  } catch {
    return fallbackConfig;
  } finally {
    clearTimeout(timer);
  }
}

export async function listAppointments(
  tracker: PerformanceTracker,
  timeoutMs = 6000
): Promise<AppointmentRecord[]> {
  const { result } = await tracker.measureAsync(
    'appointments_list_fetch',
    'api_fetch',
    async () => {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);
      try {
        const res = await fetch('/api/appointments', {
          headers: { Accept: 'application/json' },
          signal: controller.signal,
        });
        if (!res.ok) {
          throw new BookingAppError(`Failed to load appointments (${res.status}).`, {
            code: 'HTTP_ERROR',
            statusCode: res.status,
            userMessage: 'Unable to load saved appointments from the server.',
          });
        }
        const json = (await res.json()) as { appointments?: AppointmentRecord[] };
        return Array.isArray(json.appointments) ? json.appointments : [];
      } catch (err) {
        throw normalizeToBookingError(err, 'Unable to load appointments.');
      } finally {
        clearTimeout(timer);
      }
    }
  );
  return result;
}

export async function createAppointment(
  input: ValidatedBookingInput,
  tracker: PerformanceTracker,
  timeoutMs = 8000
): Promise<AppointmentRecord> {
  const { result } = await tracker.measureAsync(
    'appointment_create_submit',
    'booking_submit',
    async () => {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);
      try {
        const res = await fetch('/api/appointments', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Accept: 'application/json',
          },
          body: JSON.stringify(input),
          signal: controller.signal,
        });
        const payload = (await res.json().catch(() => ({}))) as {
          appointment?: AppointmentRecord;
          error?: { code?: string; userMessage?: string; message?: string; fieldErrors?: Record<string, string> };
        };

        if (!res.ok) {
          const errInfo = payload.error;
          throw new BookingAppError(
            errInfo?.message || `Booking failed with HTTP ${res.status}.`,
            {
              code:
                res.status === 409
                  ? 'CONFLICT'
                  : res.status === 400
                    ? 'VALIDATION_ERROR'
                    : 'HTTP_ERROR',
              statusCode: res.status,
              userMessage: errInfo?.userMessage || 'Unable to confirm appointment.',
              fieldErrors: errInfo?.fieldErrors,
            }
          );
        }

        if (!payload.appointment) {
          throw new BookingAppError('Server response missing created appointment.', {
            code: 'MALFORMED_PAYLOAD',
            statusCode: 502,
            userMessage: 'Appointment response was incomplete.',
          });
        }
        return payload.appointment;
      } catch (err) {
        throw normalizeToBookingError(err, 'Failed to submit appointment request.');
      } finally {
        clearTimeout(timer);
      }
    }
  );
  return result;
}

export async function updateAppointmentStatus(
  id: string,
  status: AppointmentStatus,
  tracker: PerformanceTracker,
  timeoutMs = 6000
): Promise<AppointmentRecord> {
  const { result } = await tracker.measureAsync(
    'appointment_status_update',
    'booking_submit',
    async () => {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);
      try {
        const res = await fetch(`/api/appointments/${encodeURIComponent(id)}`, {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            Accept: 'application/json',
          },
          body: JSON.stringify({ status }),
          signal: controller.signal,
        });
        const payload = (await res.json().catch(() => ({}))) as {
          appointment?: AppointmentRecord;
          error?: { userMessage?: string; message?: string };
        };
        if (!res.ok || !payload.appointment) {
          throw new BookingAppError(
            payload.error?.message || `Failed to update appointment (${res.status}).`,
            {
              code: res.status === 404 ? 'NOT_FOUND' : 'HTTP_ERROR',
              statusCode: res.status,
              userMessage: payload.error?.userMessage || 'Could not update appointment status.',
            }
          );
        }
        return payload.appointment;
      } catch (err) {
        throw normalizeToBookingError(err, 'Failed to update appointment.');
      } finally {
        clearTimeout(timer);
      }
    }
  );
  return result;
}
