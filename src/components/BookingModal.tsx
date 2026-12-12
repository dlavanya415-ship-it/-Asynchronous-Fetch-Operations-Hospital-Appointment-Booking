import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { X } from 'lucide-react';
import type { AppConfig } from '../config/appConfig.ts';
import { isBookingAppError } from '../core/errors.ts';
import type { PerformanceTracker } from '../core/performanceTracker.ts';
import {
  addUtcDays,
  CLINIC_TIME_SLOTS,
  type ClinicTimeSlot,
  formatUtcDateOnly,
  type ValidatedBookingInput,
  validateBookingInput,
} from '../core/validators.ts';
import type { AppointmentRecord, SpecialistProfile } from '../types/booking.ts';

interface BookingModalProps {
  isOpen: boolean;
  config: AppConfig;
  specialists: SpecialistProfile[];
  initialSpecialist: SpecialistProfile | null;
  existingAppointments: AppointmentRecord[];
  tracker: PerformanceTracker;
  onClose: () => void;
  onSubmitBooking: (validated: ValidatedBookingInput) => Promise<void>;
}

export function BookingModal({
  isOpen,
  config,
  specialists,
  initialSpecialist,
  existingAppointments,
  tracker,
  onClose,
  onSubmitBooking,
}: BookingModalProps) {
  const todayStr = useMemo(() => formatUtcDateOnly(new Date()), []);
  const maxDateStr = useMemo(
    () => addUtcDays(todayStr, config.bookingWindowDays),
    [todayStr, config.bookingWindowDays]
  );

  const bookableSpecialists = useMemo(
    () => specialists.filter((s) => s.availability !== 'Consultation Pause'),
    [specialists]
  );

  const [selectedSpecialistId, setSelectedSpecialistId] = useState<number>(0);
  const [appointmentDate, setAppointmentDate] = useState<string>(todayStr);
  const [timeSlot, setTimeSlot] = useState<ClinicTimeSlot>('09:15');
  const [patientName, setPatientName] = useState('');
  const [patientEmail, setPatientEmail] = useState('');
  const [patientPhone, setPatientPhone] = useState('');
  const [visitReason, setVisitReason] = useState('');
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    const chosen = initialSpecialist ?? bookableSpecialists[0] ?? null;
    if (chosen) {
      setSelectedSpecialistId(chosen.id);
      setTimeSlot(chosen.nextOpenSlot);
    }
    setAppointmentDate(todayStr);
    setFieldErrors({});
    setSubmitError(null);
  }, [isOpen, initialSpecialist, bookableSpecialists, todayStr]);

  const activeSpecialist = useMemo(() => {
    if (initialSpecialist && initialSpecialist.id === selectedSpecialistId) {
      return initialSpecialist;
    }
    return bookableSpecialists.find((s) => s.id === selectedSpecialistId) ?? initialSpecialist ?? null;
  }, [initialSpecialist, bookableSpecialists, selectedSpecialistId]);

  const takenSlots = useMemo(() => {
    const set = new Set<string>();
    for (const apt of existingAppointments) {
      if (
        apt.status === 'Confirmed' &&
        apt.specialistId === selectedSpecialistId &&
        apt.appointmentDate === appointmentDate
      ) {
        set.add(apt.timeSlot);
      }
    }
    return set;
  }, [existingAppointments, selectedSpecialistId, appointmentDate]);

  if (!isOpen) {
    return null;
  }

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setFieldErrors({});
    setSubmitError(null);

    try {
      const { result: validated } = tracker.measureSync(
        'client_booking_validation',
        'validation',
        () =>
          validateBookingInput(
            {
              specialistId: activeSpecialist?.id ?? selectedSpecialistId,
              specialistName: activeSpecialist?.displayName ?? '',
              department: activeSpecialist?.department ?? '',
              patientName,
              patientEmail,
              patientPhone,
              appointmentDate,
              timeSlot,
              visitReason,
            },
            config
          )
      );

      setSubmitting(true);
      await onSubmitBooking(validated);
      setPatientName('');
      setPatientEmail('');
      setPatientPhone('');
      setVisitReason('');
      onClose();
    } catch (err) {
      if (isBookingAppError(err)) {
        if (Object.keys(err.fieldErrors).length > 0) {
          setFieldErrors(err.fieldErrors);
        }
        setSubmitError(err.userMessage);
      } else {
        setSubmitError('Unable to schedule appointment. Please check your entries.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="booking-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 overflow-y-auto"
    >
      <div className="w-full max-w-xl rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
        <div className="flex items-start justify-between gap-4 border-b border-slate-100 pb-4">
          <div>
            <h2 id="booking-modal-title" className="text-lg font-bold text-slate-900">
              Schedule Outpatient Appointment
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              {config.hospitalName} · {config.campusName}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close booking dialog"
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} noValidate className="mt-5 space-y-4">
          {submitError ? (
            <div
              role="alert"
              className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-800"
            >
              {submitError}
            </div>
          ) : null}

          <div>
            <label htmlFor="booking-specialist" className="block text-xs font-semibold text-slate-700">
              Specialist &amp; Department
            </label>
            <select
              id="booking-specialist"
              value={selectedSpecialistId}
              onChange={(e) => setSelectedSpecialistId(Number(e.target.value))}
              className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/20"
            >
              {activeSpecialist &&
              !bookableSpecialists.some((s) => s.id === activeSpecialist.id) ? (
                <option value={activeSpecialist.id}>
                  {activeSpecialist.displayName} — {activeSpecialist.department} ($
                  {activeSpecialist.consultationFeeUsd})
                </option>
              ) : null}
              {bookableSpecialists.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.displayName} — {s.department} (${s.consultationFeeUsd})
                </option>
              ))}
            </select>
            {fieldErrors.specialistId ? (
              <p className="mt-1 text-xs text-red-700">{fieldErrors.specialistId}</p>
            ) : null}
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="booking-date" className="block text-xs font-semibold text-slate-700">
                Preferred Date
              </label>
              <input
                id="booking-date"
                type="date"
                value={appointmentDate}
                min={todayStr}
                max={maxDateStr}
                onChange={(e) => setAppointmentDate(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm text-slate-900 focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/20"
              />
              {fieldErrors.appointmentDate ? (
                <p className="mt-1 text-xs text-red-700">{fieldErrors.appointmentDate}</p>
              ) : null}
            </div>

            <div>
              <span className="block text-xs font-semibold text-slate-700">Clinic Time Slot</span>
              <div className="mt-1.5 grid grid-cols-4 gap-1.5">
                {CLINIC_TIME_SLOTS.map((slot) => {
                  const isTaken = takenSlots.has(slot);
                  const isSelected = timeSlot === slot;
                  return (
                    <button
                      key={slot}
                      type="button"
                      disabled={isTaken}
                      onClick={() => setTimeSlot(slot)}
                      className={`rounded-md border py-1.5 font-mono text-xs tabular-nums transition-colors cursor-pointer ${
                        isTaken
                          ? 'border-slate-200 bg-slate-100 text-slate-400 line-through cursor-not-allowed'
                          : isSelected
                            ? 'border-teal-700 bg-teal-700 font-semibold text-white'
                            : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      {slot}
                    </button>
                  );
                })}
              </div>
              {fieldErrors.timeSlot ? (
                <p className="mt-1 text-xs text-red-700">{fieldErrors.timeSlot}</p>
              ) : null}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="patient-name" className="block text-xs font-semibold text-slate-700">
                Patient Full Name
              </label>
              <input
                id="patient-name"
                type="text"
                value={patientName}
                onChange={(e) => setPatientName(e.target.value)}
                placeholder="Jordan Taylor"
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/20"
              />
              {fieldErrors.patientName ? (
                <p className="mt-1 text-xs text-red-700">{fieldErrors.patientName}</p>
              ) : null}
            </div>

            <div>
              <label htmlFor="patient-phone" className="block text-xs font-semibold text-slate-700">
                Contact Phone
              </label>
              <input
                id="patient-phone"
                type="tel"
                value={patientPhone}
                onChange={(e) => setPatientPhone(e.target.value)}
                placeholder="+1 (415) 555-0194"
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/20"
              />
              {fieldErrors.patientPhone ? (
                <p className="mt-1 text-xs text-red-700">{fieldErrors.patientPhone}</p>
              ) : null}
            </div>
          </div>

          <div>
            <label htmlFor="patient-email" className="block text-xs font-semibold text-slate-700">
              Patient Email
            </label>
            <input
              id="patient-email"
              type="email"
              value={patientEmail}
              onChange={(e) => setPatientEmail(e.target.value)}
              placeholder="jordan.taylor@example.com"
              className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/20"
            />
            {fieldErrors.patientEmail ? (
              <p className="mt-1 text-xs text-red-700">{fieldErrors.patientEmail}</p>
            ) : null}
          </div>

          <div>
            <div className="flex items-center justify-between">
              <label htmlFor="visit-reason" className="block text-xs font-semibold text-slate-700">
                Reason for Visit
              </label>
              <span className="font-mono text-xs tabular-nums text-slate-500">
                {visitReason.trim().length} / {config.maxNotesLength}
              </span>
            </div>
            <textarea
              id="visit-reason"
              rows={3}
              value={visitReason}
              onChange={(e) => setVisitReason(e.target.value)}
              placeholder="Describe symptoms, referral details, or follow-up questions..."
              className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/20"
            />
            {fieldErrors.visitReason ? (
              <p className="mt-1 text-xs text-red-700">{fieldErrors.visitReason}</p>
            ) : null}
          </div>

          <div className="flex items-center justify-end gap-3 border-t border-slate-100 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="rounded-lg bg-teal-700 px-5 py-2 text-xs font-semibold text-white hover:bg-teal-800 disabled:opacity-50 cursor-pointer"
            >
              {submitting ? 'Confirming...' : 'Confirm Appointment'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
