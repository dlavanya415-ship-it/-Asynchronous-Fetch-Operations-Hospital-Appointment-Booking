import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { BookingAppError } from '../core/errors.ts';
import type { ValidatedBookingInput } from '../core/validators.ts';
import type { AppointmentRecord, AppointmentStatus } from '../types/booking.ts';

export interface AppointmentStoreOptions {
  filePath?: string;
  persistToDisk?: boolean;
}

export class AppointmentStore {
  private readonly filePath: string;
  private readonly persistToDisk: boolean;
  private appointments: AppointmentRecord[] = [];

  constructor(options: AppointmentStoreOptions = {}) {
    this.filePath = path.resolve(options.filePath ?? 'data/appointments.json');
    this.persistToDisk = options.persistToDisk ?? true;
    if (this.persistToDisk) {
      this.loadFromDisk();
    }
  }

  public list(): AppointmentRecord[] {
    return [...this.appointments].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  public getById(id: string): AppointmentRecord | undefined {
    return this.appointments.find((item) => item.id === id);
  }

  public create(input: ValidatedBookingInput): AppointmentRecord {
    const conflict = this.appointments.find(
      (item) =>
        item.status === 'Confirmed' &&
        item.specialistId === input.specialistId &&
        item.appointmentDate === input.appointmentDate &&
        item.timeSlot === input.timeSlot
    );

    if (conflict) {
      throw new BookingAppError(
        `Slot ${input.timeSlot} on ${input.appointmentDate} is already booked for ${input.specialistName}.`,
        {
          code: 'CONFLICT',
          statusCode: 409,
          userMessage: `That ${input.timeSlot} slot on ${input.appointmentDate} is already reserved. Please pick another time.`,
          context: {
            specialistId: input.specialistId,
            appointmentDate: input.appointmentDate,
            timeSlot: input.timeSlot,
          },
        }
      );
    }

    const now = new Date().toISOString();
    const shortCode = crypto.randomBytes(3).toString('hex').toUpperCase();
    const record: AppointmentRecord = {
      id: `apt_${crypto.randomUUID()}`,
      referenceCode: `MH-${shortCode}`,
      specialistId: input.specialistId,
      specialistName: input.specialistName,
      department: input.department,
      patientName: input.patientName,
      patientEmail: input.patientEmail,
      patientPhone: input.patientPhone,
      appointmentDate: input.appointmentDate,
      timeSlot: input.timeSlot,
      visitReason: input.visitReason,
      status: 'Confirmed',
      createdAt: now,
      updatedAt: now,
    };

    this.appointments.push(record);
    this.saveToDisk();
    return record;
  }

  public updateStatus(id: string, status: AppointmentStatus): AppointmentRecord {
    const existing = this.appointments.find((item) => item.id === id);
    if (!existing) {
      throw new BookingAppError(`Appointment "${id}" not found.`, {
        code: 'NOT_FOUND',
        statusCode: 404,
        userMessage: 'Appointment could not be found.',
      });
    }

    if (status === 'Confirmed' && existing.status !== 'Confirmed') {
      const conflict = this.appointments.find(
        (item) =>
          item.id !== existing.id &&
          item.status === 'Confirmed' &&
          item.specialistId === existing.specialistId &&
          item.appointmentDate === existing.appointmentDate &&
          item.timeSlot === existing.timeSlot
      );
      if (conflict) {
        throw new BookingAppError('Cannot re-confirm slot because another booking holds it.', {
          code: 'CONFLICT',
          statusCode: 409,
          userMessage: 'This time slot has since been booked by another patient.',
        });
      }
    }

    existing.status = status;
    existing.updatedAt = new Date().toISOString();
    this.saveToDisk();
    return existing;
  }

  public delete(id: string): void {
    const index = this.appointments.findIndex((item) => item.id === id);
    if (index === -1) {
      throw new BookingAppError(`Appointment "${id}" not found.`, {
        code: 'NOT_FOUND',
        statusCode: 404,
        userMessage: 'Appointment could not be found.',
      });
    }
    this.appointments.splice(index, 1);
    this.saveToDisk();
  }

  private loadFromDisk(): void {
    try {
      if (!fs.existsSync(this.filePath)) {
        return;
      }
      const raw = fs.readFileSync(this.filePath, 'utf8');
      if (!raw.trim()) {
        return;
      }
      const parsed = JSON.parse(raw) as unknown;
      if (Array.isArray(parsed)) {
        this.appointments = parsed as AppointmentRecord[];
      }
    } catch {
      this.appointments = [];
    }
  }

  private saveToDisk(): void {
    if (!this.persistToDisk) {
      return;
    }
    const dir = path.dirname(this.filePath);
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(this.filePath, JSON.stringify(this.appointments, null, 2), 'utf8');
  }
}
