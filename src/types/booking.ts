import type { ClinicTimeSlot } from '../core/validators.ts';

export type AvailabilityMode = 'Accepting Patients' | 'Telehealth Only' | 'Consultation Pause';

export interface SpecialistProfile {
  id: number;
  displayName: string;
  rawName: string;
  department: string;
  credential: string;
  wing: string;
  roomNumber: string;
  consultationFeeUsd: number;
  availability: AvailabilityMode;
  nextOpenSlot: ClinicTimeSlot;
  avatarUrl: string;
  campusOrigin: string;
  specialtyNote: string;
}

export interface SpecialistDirectoryPage {
  specialists: SpecialistProfile[];
  page: number;
  totalPages: number;
  totalCount: number;
  fetchedAt: string;
  durationMs: number;
}

export interface CampusWeatherAdvisory {
  temperatureC: number;
  temperatureF: number;
  apparentTemperatureC: number;
  precipitationMm: number;
  precipitationProbabilityPct: number;
  windSpeedKmh: number;
  weatherCode: number;
  conditionLabel: string;
  transitAdvisory: string;
  advisorySeverity: 'normal' | 'caution' | 'alert';
  dailyMaxC: number;
  dailyMinC: number;
  timezone: string;
  fetchedAt: string;
  durationMs: number;
}

export type AppointmentStatus = 'Confirmed' | 'Cancelled';

export interface AppointmentRecord {
  id: string;
  referenceCode: string;
  specialistId: number;
  specialistName: string;
  department: string;
  patientName: string;
  patientEmail: string;
  patientPhone: string;
  appointmentDate: string;
  timeSlot: ClinicTimeSlot;
  visitReason: string;
  status: AppointmentStatus;
  createdAt: string;
  updatedAt: string;
}
