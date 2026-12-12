import express, { type Express, type NextFunction, type Request, type Response } from 'express';
import { type AppConfig, getPublicClientConfig } from '../config/appConfig.ts';
import { BookingAppError, isBookingAppError, normalizeToBookingError } from '../core/errors.ts';
import type { DiagnosticLogger } from '../core/logger.ts';
import type { PerformanceTracker } from '../core/performanceTracker.ts';
import { type RawBookingInput, validateBookingInput } from '../core/validators.ts';
import type { AppointmentStatus } from '../types/booking.ts';
import type { AppointmentStore } from './appointmentStore.ts';

export interface ServerDependencies {
  config: AppConfig;
  store: AppointmentStore;
  logger: DiagnosticLogger;
  tracker: PerformanceTracker;
}

export function createApiApp(deps: ServerDependencies): Express {
  const { config, store, logger, tracker } = deps;
  const app = express();

  app.disable('x-powered-by');
  app.use(express.json({ limit: '64kb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({
      ok: true,
      hospitalName: config.hospitalName,
      campusName: config.campusName,
      timestamp: new Date().toISOString(),
    });
  });

  app.get('/api/config', (_req: Request, res: Response) => {
    res.json(getPublicClientConfig(config));
  });

  app.get('/api/appointments', (_req: Request, res: Response) => {
    res.json({
      appointments: store.list(),
    });
  });

  app.post('/api/appointments', (req: Request, res: Response, next: NextFunction) => {
    try {
      const body = (req.body ?? {}) as RawBookingInput;
      const { result: validated } = tracker.measureSync(
        'server_booking_validation',
        'validation',
        () => validateBookingInput(body, config)
      );

      const created = store.create(validated);
      logger.info('AppointmentsAPI', 'Created hospital appointment', {
        appointmentId: created.id,
        referenceCode: created.referenceCode,
        department: created.department,
      });

      res.status(201).json({ appointment: created });
    } catch (error) {
      next(error);
    }
  });

  app.patch('/api/appointments/:id', (req: Request, res: Response, next: NextFunction) => {
    try {
      const id = String(req.params.id ?? '').trim();
      const status = (req.body as { status?: unknown } | undefined)?.status;
      if (status !== 'Confirmed' && status !== 'Cancelled') {
        throw new BookingAppError('Invalid appointment status update.', {
          code: 'VALIDATION_ERROR',
          statusCode: 400,
          userMessage: 'Status must be either "Confirmed" or "Cancelled".',
        });
      }

      const updated = store.updateStatus(id, status as AppointmentStatus);
      logger.info('AppointmentsAPI', 'Updated appointment status', {
        appointmentId: updated.id,
        status: updated.status,
      });

      res.json({ appointment: updated });
    } catch (error) {
      next(error);
    }
  });

  app.delete('/api/appointments/:id', (req: Request, res: Response, next: NextFunction) => {
    try {
      const id = String(req.params.id ?? '').trim();
      store.delete(id);
      logger.info('AppointmentsAPI', 'Deleted appointment record', { appointmentId: id });
      res.status(204).send();
    } catch (error) {
      next(error);
    }
  });

  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    const bookingError = isBookingAppError(err)
      ? err
      : normalizeToBookingError(err, 'Internal server error.');

    logger.error('ExpressAPI', bookingError.message, bookingError);
    res.status(bookingError.statusCode).json({
      error: bookingError.toJSON(),
    });
  });

  return app;
}
