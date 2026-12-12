import { useMemo, useState } from 'react';
import type { AppointmentRecord, AppointmentStatus } from '../types/booking.ts';

interface AppointmentsSectionProps {
  appointments: AppointmentRecord[];
  loading: boolean;
  error: string | null;
  updatingId: string | null;
  onUpdateStatus: (id: string, status: AppointmentStatus) => Promise<void>;
  onOpenBooking: () => void;
}

export function AppointmentsSection({
  appointments,
  loading,
  error,
  updatingId,
  onUpdateStatus,
  onOpenBooking,
}: AppointmentsSectionProps) {
  const [filter, setFilter] = useState<'All' | AppointmentStatus>('All');

  const filteredAppointments = useMemo(() => {
    if (filter === 'All') return appointments;
    return appointments.filter((item) => item.status === filter);
  }, [appointments, filter]);

  return (
    <section id="appointments" className="mx-auto max-w-7xl px-6 py-12 border-t border-slate-200">
      <div className="flex flex-wrap items-end justify-between gap-4 pb-6">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-slate-900">
            Scheduled Appointments
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            Confirmed and cancelled outpatient visits stored with slot-conflict validation
          </p>
        </div>

        <div className="flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-100 p-1">
          {(['All', 'Confirmed', 'Cancelled'] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setFilter(tab)}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                filter === tab
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {tab}
            </button>
          ))}
        </div>
      </div>

      {error ? (
        <div
          role="alert"
          className="mb-6 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
        >
          {error}
        </div>
      ) : null}

      {loading ? (
        <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-3" aria-busy="true">
          {[0, 1, 2].map((idx) => (
            <div key={idx} className="h-10 rounded bg-slate-100" />
          ))}
        </div>
      ) : filteredAppointments.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-10 text-center">
          <p className="text-base font-semibold text-slate-900">No appointments scheduled</p>
          <p className="mt-1 text-sm text-slate-500">
            Select an available specialist from the directory above or start a new booking request.
          </p>
          <button
            type="button"
            onClick={onOpenBooking}
            className="mt-4 rounded-lg bg-teal-700 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-800 cursor-pointer"
          >
            Book First Appointment
          </button>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                <th className="px-4 py-3">Reference</th>
                <th className="px-4 py-3">Patient</th>
                <th className="px-4 py-3">Specialist</th>
                <th className="px-4 py-3">Department</th>
                <th className="px-4 py-3">Date &amp; Time</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredAppointments.map((apt) => {
                const isBusy = updatingId === apt.id;
                return (
                  <tr key={apt.id} className="hover:bg-slate-50/70 transition-colors">
                    <td className="px-4 py-3 font-mono text-xs font-semibold tabular-nums text-slate-900 whitespace-nowrap">
                      {apt.referenceCode}
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-medium text-slate-900">{apt.patientName}</p>
                      <p className="text-xs text-slate-500">{apt.patientEmail}</p>
                    </td>
                    <td className="px-4 py-3 text-slate-800 whitespace-nowrap">
                      {apt.specialistName}
                    </td>
                    <td className="px-4 py-3 text-slate-600 whitespace-nowrap">{apt.department}</td>
                    <td className="px-4 py-3 font-mono text-xs tabular-nums text-slate-800 whitespace-nowrap">
                      {apt.appointmentDate} · {apt.timeSlot}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <span
                        className={`text-xs font-semibold ${
                          apt.status === 'Confirmed' ? 'text-emerald-700' : 'text-slate-500'
                        }`}
                      >
                        {apt.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      {apt.status === 'Confirmed' ? (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => onUpdateStatus(apt.id, 'Cancelled')}
                          className="rounded-md border border-slate-200 bg-white px-3 py-1 text-xs font-medium text-slate-700 hover:bg-red-50 hover:border-red-200 hover:text-red-700 disabled:opacity-50 cursor-pointer"
                        >
                          {isBusy ? 'Saving...' : 'Cancel Visit'}
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => onUpdateStatus(apt.id, 'Confirmed')}
                          className="rounded-md border border-slate-200 bg-white px-3 py-1 text-xs font-medium text-slate-700 hover:bg-teal-50 hover:border-teal-200 hover:text-teal-800 disabled:opacity-50 cursor-pointer"
                        >
                          {isBusy ? 'Saving...' : 'Restore'}
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
