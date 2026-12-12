import assert from 'node:assert/strict';
import test from 'node:test';
import {
  DEFAULT_APP_CONFIG,
  getPublicClientConfig,
  loadAppConfig,
  parseBoundedInt,
  parseBoundedNumber,
  parseSafeHttpUrl,
} from '../src/config/appConfig.ts';

test('loadAppConfig returns safe defaults when env is empty', () => {
  const cfg = loadAppConfig({});
  assert.equal(cfg.port, DEFAULT_APP_CONFIG.port);
  assert.equal(cfg.apiTimeoutMs, DEFAULT_APP_CONFIG.apiTimeoutMs);
  assert.equal(cfg.maxSpecialistsPerPage, DEFAULT_APP_CONFIG.maxSpecialistsPerPage);
  assert.equal(cfg.weatherApiBaseUrl, DEFAULT_APP_CONFIG.weatherApiBaseUrl);
  assert.equal(cfg.specialistsApiBaseUrl, DEFAULT_APP_CONFIG.specialistsApiBaseUrl);
});

test('loadAppConfig loads valid externalized overrides from env', () => {
  const cfg = loadAppConfig({
    PORT: '8080',
    HOSPITAL_NAME: 'St. Jude Regional',
    CAMPUS_LATITUDE: '40.7128',
    CAMPUS_LONGITUDE: '-74.0060',
    API_TIMEOUT_MS: '4500',
    MAX_SPECIALISTS_PER_PAGE: '9',
    MAX_NOTES_LENGTH: '300',
    BOOKING_WINDOW_DAYS: '30',
    LOG_LEVEL: 'warn',
  });

  assert.equal(cfg.port, 8080);
  assert.equal(cfg.hospitalName, 'St. Jude Regional');
  assert.equal(cfg.campusLatitude, 40.7128);
  assert.equal(cfg.campusLongitude, -74.006);
  assert.equal(cfg.apiTimeoutMs, 4500);
  assert.equal(cfg.maxSpecialistsPerPage, 9);
  assert.equal(cfg.maxNotesLength, 300);
  assert.equal(cfg.bookingWindowDays, 30);
  assert.equal(cfg.logLevel, 'warn');
});

test('bounds checks clamp out-of-range numeric settings and reject invalid URLs', () => {
  assert.equal(parseBoundedInt('999999', 8000, 500, 30000), 30000);
  assert.equal(parseBoundedInt('10', 8000, 500, 30000), 500);
  assert.equal(parseBoundedNumber('not-a-number', 37.7, -90, 90), 37.7);
  assert.equal(parseBoundedNumber('-140', 37.7, -90, 90), -90);

  assert.equal(
    parseSafeHttpUrl('javascript:alert(1)', DEFAULT_APP_CONFIG.weatherApiBaseUrl),
    DEFAULT_APP_CONFIG.weatherApiBaseUrl
  );
  assert.equal(
    parseSafeHttpUrl('https://example.org/weather///', DEFAULT_APP_CONFIG.weatherApiBaseUrl),
    'https://example.org/weather'
  );
});

test('getPublicClientConfig omits server-only port and dataFile fields', () => {
  const cfg = loadAppConfig({ PORT: '4000', DATA_FILE: 'private/data.json' });
  const clientCfg = getPublicClientConfig(cfg) as Record<string, unknown>;
  assert.equal('port' in clientCfg, false);
  assert.equal('dataFile' in clientCfg, false);
  assert.equal(clientCfg.hospitalName, cfg.hospitalName);
});
