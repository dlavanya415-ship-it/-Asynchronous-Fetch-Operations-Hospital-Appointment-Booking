import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import test from 'node:test';
import { DEFAULT_APP_CONFIG } from '../src/config/appConfig.ts';
import { createDiagnosticLogger } from '../src/core/logger.ts';
import { PerformanceTracker } from '../src/core/performanceTracker.ts';
import { addUtcDays, formatUtcDateOnly } from '../src/core/validators.ts';
import { AppointmentStore } from '../src/server/appointmentStore.ts';
import { createApiApp } from '../src/server/createApp.ts';

async function withTestServer(fn: (baseUrl: string) => Promise<void>): Promise<void> {
  const store = new AppointmentStore({ persistToDisk: false });
  const logger = createDiagnosticLogger({ silentConsole: true });
  const tracker = new PerformanceTracker();
  const app = createApiApp({
    config: DEFAULT_APP_CONFIG,
    store,
    logger,
    tracker,
  });

  const server = await new Promise<ReturnType<typeof app.listen>>((resolve) => {
    const srv = app.listen(0, '127.0.0.1', () => resolve(srv));
  });

  try {
    const addr = server.address() as AddressInfo;
    await fn(`http://127.0.0.1:${addr.port}`);
  } finally {
    await new Promise<void>((resolve, reject) => {
      server.close((err) => (err ? reject(err) : resolve()));
    });
  }
}

test('Express API supports health, config, appointment lifecycle, validation, and conflict checks', async () => {
  await withTestServer(async (baseUrl) => {
    const healthRes = await fetch(`${baseUrl}/api/health`);
    assert.equal(healthRes.status, 200);
    const healthBody = (await healthRes.json()) as { ok: boolean };
    assert.equal(healthBody.ok, true);

    const cfgRes = await fetch(`${baseUrl}/api/config`);
    assert.equal(cfgRes.status, 200);
    const cfgBody = (await cfgRes.json()) as Record<string, unknown>;
    assert.equal('port' in cfgBody, false);

    // Invalid appointment returns 400 VALIDATION_ERROR
    const invalidRes = await fetch(`${baseUrl}/api/appointments`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ patientName: '' }),
    });
    assert.equal(invalidRes.status, 400);

    const tomorrow = addUtcDays(formatUtcDateOnly(new Date()), 1);
    const validPayload = {
      specialistId: 1,
      specialistName: 'Dr. Rick Sanchez',
      department: 'Diagnostics',
      patientName: 'Morgan Lee',
      patientEmail: 'morgan.lee@example.com',
      patientPhone: '+1 415 555 0102',
      appointmentDate: tomorrow,
      timeSlot: '10:00',
      visitReason: 'Follow-up diagnostic consultation for lab panel.',
    };

    const createRes = await fetch(`${baseUrl}/api/appointments`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(validPayload),
    });
    assert.equal(createRes.status, 201);
    const createdJson = (await createRes.json()) as {
      appointment: { id: string; status: string; referenceCode: string };
    };
    assert.equal(createdJson.appointment.status, 'Confirmed');
    assert.ok(createdJson.appointment.referenceCode.startsWith('MH-'));

    // Duplicate slot returns 409 CONFLICT
    const conflictRes = await fetch(`${baseUrl}/api/appointments`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(validPayload),
    });
    assert.equal(conflictRes.status, 409);

    // Cancel appointment
    const cancelRes = await fetch(`${baseUrl}/api/appointments/${createdJson.appointment.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'Cancelled' }),
    });
    assert.equal(cancelRes.status, 200);
    const cancelledJson = (await cancelRes.json()) as { appointment: { status: string } };
    assert.equal(cancelledJson.appointment.status, 'Cancelled');
  });
});
