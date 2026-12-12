import assert from 'node:assert/strict';
import test from 'node:test';
import { BookingAppError } from '../src/core/errors.ts';
import { createDiagnosticLogger } from '../src/core/logger.ts';
import { PerformanceTracker } from '../src/core/performanceTracker.ts';

test('PerformanceTracker computes category summaries and P95 metrics', async () => {
  const tracker = new PerformanceTracker(50);

  for (const ms of [10, 20, 30, 40, 100]) {
    tracker.record('fetch_sample', 'api_fetch', ms, true);
  }
  tracker.record('render_sample', 'card_render', 4.5, true);

  const summary = tracker.getCategorySummary('api_fetch');
  assert.equal(summary.count, 5);
  assert.equal(summary.minMs, 10);
  assert.equal(summary.maxMs, 100);
  assert.equal(summary.avgMs, 40);
  assert.equal(summary.p95Ms, 100);
  assert.equal(summary.lastMs, 100);

  const report = tracker.getReport(10);
  assert.equal(report.totalSamples, 6);
  assert.equal(report.categories.card_render.lastMs, 4.5);
});

test('PerformanceTracker measureAsync records failed operations before rethrowing', async () => {
  const tracker = new PerformanceTracker();

  await assert.rejects(
    () =>
      tracker.measureAsync('failing_op', 'api_fetch', async () => {
        throw new Error('boom');
      }),
    /boom/
  );

  const summary = tracker.getCategorySummary('api_fetch');
  assert.equal(summary.count, 1);
  assert.equal(summary.successCount, 0);
});

test('DiagnosticLogger filters by log level and bounds ring buffer', () => {
  const logger = createDiagnosticLogger({ level: 'warn', maxEntries: 10, silentConsole: true });

  assert.equal(logger.debug('Test', 'ignored debug'), null);
  assert.equal(logger.info('Test', 'ignored info'), null);
  assert.ok(logger.warn('Test', 'captured warning'));
  assert.ok(
    logger.error(
      'Test',
      'captured error',
      new BookingAppError('Bad input', { code: 'VALIDATION_ERROR' })
    )
  );

  const entries = logger.getEntries(10);
  assert.equal(entries.length, 2);
  assert.equal(entries[0].errorCode, 'VALIDATION_ERROR');
  assert.equal(entries[1].level, 'warn');
});
