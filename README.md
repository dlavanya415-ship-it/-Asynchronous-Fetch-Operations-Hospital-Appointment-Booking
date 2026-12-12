# Meridian Health — Hospital Appointment Booking

Production-ready Hospital Appointment Booking web application built with React, TypeScript, Express, and Tailwind CSS. The portal consumes live external public APIs asynchronously via `fetch` with `AbortController` timeouts, enforces strict client/server input validation and slot-conflict protection, externalizes all runtime configuration, instruments execution timings with `PerformanceTracker`, and runs automated tests on every push.

---

## Key Capabilities

1. **Asynchronous Public API Clients (`src/services/apiClients.ts`)**
   - **Campus Weather & Transit Advisory**: Queries the Open-Meteo Forecast API (`https://api.open-meteo.com/v1/forecast`) for campus temperature, apparent temperature, wind speed, precipitation probability, and derives arrival/shuttle advisories.
   - **Outpatient Specialist Directory**: Queries the Rick and Morty API (`https://rickandmortyapi.com/api/character`) asynchronously with pagination, name filtering, and clinical availability mapping (`Accepting Patients`, `Telehealth Only`, `Consultation Pause`).
   - **Timeout & Cancellation Resilience**: Every request uses `AbortController` bounded by `API_TIMEOUT_MS` plus optional caller cancellation signals, mapping timeouts, network failures, HTTP status errors, and malformed JSON payloads into structured `BookingAppError` instances.
2. **Externalized Configuration (`src/config/appConfig.ts`, `.env.example`)**
   - All service endpoints, hospital/campus labels, campus coordinates, timeout durations, page limits, notes length limits, booking windows, log levels, and server ports are loaded from environment variables with bounds clamping and safe fallbacks.
   - The Express server exposes safe non-secret runtime configuration at `GET /api/config` so environment overrides take effect without rebuilding client bundles.
3. **Validation, Error Handling & Diagnostics (`src/core/`)**
   - `validateBookingInput`, `validateSearchQuery`, `validateWeatherPayload`, and `validateSpecialistsPayload` enforce length limits, calendar date validity, booking window bounds, format checks, and HTML/control-character rejection.
   - `BookingAppError` and `DiagnosticLogger` provide structured error codes (`VALIDATION_ERROR`, `TIMEOUT_ERROR`, `HTTP_ERROR`, `NETWORK_ERROR`, `MALFORMED_PAYLOAD`, `CONFLICT`, `NOT_FOUND`) and bounded diagnostic event logging.
4. **Execution Timing Instrumentation (`src/core/performanceTracker.ts`)**
   - Measures real runtime durations (`api_fetch`, `card_render`, `validation`, `booking_submit`) with min, average, max, and P95 statistics both in the live UI (`Performance` section) and via `npm run benchmark`.

---

## One-Command Execution

### Option A: Node.js (Single Command Build & Start)

Requires Node.js 22+ (`node --version` >= 22.0.0):

```bash
npm install && npm run build && npm start
```

Or run in development mode (Express + Vite middleware on port 3000):

```bash
npm install && npm run dev
```

Open `http://localhost:3000`.

### Option B: Docker (One-Command Container Build & Run)

```bash
docker compose up --build
```

Or directly with Docker CLI:

```bash
docker build -t meridian-hospital-booking . && docker run --rm -p 3000:3000 meridian-hospital-booking
```

---

## Externalized Configuration (`.env`)

Copy `.env.example` to `.env` to override defaults outside source code:

| Variable | Default | Bounds / Rule | Purpose |
| :--- | :--- | :--- | :--- |
| `PORT` | `3000` | `1 – 65535` | Express HTTP listen port |
| `HOSPITAL_NAME` | `Meridian Clinical Center` | `2 – 80 chars` | Header and booking confirmation branding |
| `CAMPUS_NAME` | `Northgate Outpatient Pavilion` | `2 – 80 chars` | Campus label for weather & transit strip |
| `CAMPUS_LATITUDE` | `37.7749` | `-90 – 90` | Latitude for Open-Meteo campus forecast |
| `CAMPUS_LONGITUDE` | `-122.4194` | `-180 – 180` | Longitude for Open-Meteo campus forecast |
| `WEATHER_API_BASE_URL` | `https://api.open-meteo.com/v1/forecast` | `http(s)` URL | External weather API endpoint |
| `SPECIALISTS_API_BASE_URL` | `https://rickandmortyapi.com/api/character` | `http(s)` URL | External specialist directory API endpoint |
| `API_TIMEOUT_MS` | `8000` | `500 – 30000` | `AbortController` timeout per request |
| `MAX_SPECIALISTS_PER_PAGE` | `12` | `1 – 20` | Maximum specialist cards rendered per page |
| `MAX_NOTES_LENGTH` | `500` | `50 – 2000` | Maximum visit reason character length |
| `BOOKING_WINDOW_DAYS` | `60` | `1 – 365` | Future appointment horizon in days |
| `LOG_LEVEL` | `info` | `debug\|info\|warn\|error` | `DiagnosticLogger` verbosity threshold |
| `DATA_FILE` | `data/appointments.json` | File path | JSON persistence path for server bookings |

---

## Measured Execution Times (`PerformanceTracker`)

Measured via `npm run benchmark` (`tsx scripts/benchmark.ts`) against live public APIs (`live-public-api` mode, 234 total samples):

| Instrumented Category | Samples | Min (ms) | Avg (ms) | P95 (ms) | Max (ms) |
| :--- | ---: | ---: | ---: | ---: | ---: |
| `api_fetch` (Open-Meteo + Rick & Morty) | 6 | 17.82 | 334.33 | 1258.95 | 1258.95 |
| `card_render` (12-card view projection) | 25 | 0.00 | 0.00 | 0.01 | 0.09 |
| `validation` (`validateBookingInput` + query) | 203 | 0.00 | 0.01 | 0.02 | 0.92 |

In the browser UI, React commit duration for rendering the specialist card grid (`specialist_card_grid_render`) and live `api_fetch` / `booking_submit` durations are continuously recorded and displayed in the **Execution Timing & Diagnostics** table.

---

## Testing & Continuous Integration

Run the full automated unit, edge-case, and API integration test suite (21 test cases):

```bash
npm test
```

Run TypeScript type-checking and production build:

```bash
npm run lint && npm run build
```

Test suites in `tests/`:
- `tests/config.test.ts` — Environment defaults, overrides, numeric bounds clamping, URL sanitization, and client-safe config filtering.
- `tests/validators.test.ts` — Valid booking normalization, blank/empty fields, oversized inputs, past/invalid calendar dates, out-of-window dates, HTML/script rejection, search queries, and malformed API payload checks.
- `tests/apiClients.test.ts` — Async `fetch` parsing, 404 empty search handling, HTTP 500 mapping, `AbortController` timeout mapping (`TIMEOUT_ERROR`), network failure mapping (`NETWORK_ERROR`), and malformed JSON handling (`MALFORMED_PAYLOAD`).
- `tests/performanceAndLogger.test.ts` — `PerformanceTracker` aggregations/P95 and `DiagnosticLogger` level filtering + ring buffer bounds.
- `tests/serverApi.test.ts` — End-to-end Express server tests (`/api/health`, `/api/config`, `/api/appointments` CRUD, 400 validation errors, 409 double-booking conflict protection).

GitHub Actions (`.github/workflows/ci.yml`) automatically runs `npm ci`, `npm run lint`, `npm test`, and `npm run build` on every `push` and `pull_request`.

---

## Design Notes

- **Isomorphic Core Modules**: `appConfig`, `errors`, `logger`, `performanceTracker`, `validators`, and `apiClients` contain zero browser-only or Express-only dependencies, allowing identical validation rules and error contracts to execute in both React and Node.js.
- **Double-Booking Prevention**: Slot conflicts (`specialistId + appointmentDate + timeSlot` with status `Confirmed`) are blocked visually in the booking modal and enforced atomically in `AppointmentStore.create` (`409 CONFLICT`).
- **Node 22 Direct Execution**: TypeScript modules use explicit `.ts` relative import specifiers and avoid non-erasable syntax (`enum`, parameter properties), enabling `node server.ts` to run directly on Node 22 without a separate server compilation step.
