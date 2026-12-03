'use client';

import React, { useState } from 'react';
import { CalendarClock, MapPin, Plus, Video } from 'lucide-react';
import { GlassCard, StatusPill } from '@campus-connect/ui';
import { AppointmentStatus, MeetingType, UserRole } from '@campus-connect/shared-types';
import { useAppStore } from '@/lib/store';

export default function AppointmentsPage() {
  const {
    currentUser,
    requests,
    slots,
    appointments,
    proposeAppointment,
    publishSlot,
    updateAppointmentStatus,
  } = useAppStore();

  const isStudent = currentUser.roles.every((r) => r === UserRole.STUDENT);
  const [selectedRequestId, setSelectedRequestId] = useState<string>(
    requests.find((r) => r.status === 'APPOINTMENT_PENDING')?.id ?? '',
  );

  // Authority slot publisher form
  const [slotDate, setSlotDate] = useState(
    new Date(Date.now() + 48 * 3600 * 1000).toISOString().slice(0, 16),
  );
  const [meetingType, setMeetingType] = useState<MeetingType>(MeetingType.IN_PERSON);
  const [locationOrLink, setLocationOrLink] = useState('Faculty / Authority Chamber');

  const eligibleRequests = requests.filter(
    (r) => r.studentId === currentUser.id && r.status === 'APPOINTMENT_PENDING',
  );

  const handlePublishSlot = (e: React.FormEvent) => {
    e.preventDefault();
    const start = new Date(slotDate);
    const end = new Date(start.getTime() + 30 * 60 * 1000);
    publishSlot({
      startTime: start.toISOString(),
      endTime: end.toISOString(),
      meetingType,
      locationOrLink,
    });
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-semibold text-[#111115]">Appointments & Availability</h1>
        <p className="text-xs text-zinc-500">
          Double-booking protected · Appointments unlock only after required human approvals complete
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Left: Available Slots & Booking */}
        <GlassCard className="lg:col-span-7 p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-[#111115]">Available Authority Slots</h2>
            {isStudent ? (
              <select
                value={selectedRequestId}
                onChange={(e) => setSelectedRequestId(e.target.value)}
                className="rounded-full bg-white border border-black/10 px-3 py-1.5 text-xs"
              >
                <option value="">Select Approved Request...</option>
                {eligibleRequests.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.trackingId} — {r.title.slice(0, 32)}
                  </option>
                ))}
              </select>
            ) : null}
          </div>

          <div className="space-y-2.5">
            {slots.map((slot) => (
              <div
                key={slot.id}
                className="flex flex-wrap sm:flex-nowrap items-center justify-between gap-3 p-3.5 rounded-2xl bg-white/85 border border-black/[0.05]"
              >
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-[#111115]">
                    {slot.authorityName} ({slot.authorityRole})
                  </p>
                  <p className="text-[11px] text-zinc-500 flex items-center gap-1.5 mt-0.5">
                    <CalendarClock className="w-3 h-3" />
                    {new Date(slot.startTime).toLocaleString()}
                  </p>
                  <p className="text-[11px] text-zinc-500 flex items-center gap-1.5 mt-0.5">
                    {slot.meetingType === MeetingType.ONLINE ? (
                      <Video className="w-3 h-3" />
                    ) : (
                      <MapPin className="w-3 h-3" />
                    )}
                    {slot.locationOrLink}
                  </p>
                </div>

                {slot.isBooked ? (
                  <span className="rounded-full bg-zinc-100 text-zinc-500 px-3 py-1 text-[11px] font-medium">
                    Booked
                  </span>
                ) : isStudent ? (
                  <button
                    type="button"
                    disabled={!selectedRequestId}
                    onClick={() => proposeAppointment(selectedRequestId, slot.id)}
                    className="rounded-full bg-[#111115] text-white px-4 py-1.5 text-xs font-medium disabled:opacity-40 hover:bg-zinc-800 transition"
                  >
                    Book Slot
                  </button>
                ) : (
                  <span className="rounded-full bg-emerald-100 text-emerald-700 px-3 py-1 text-[11px] font-medium">
                    Open
                  </span>
                )}
              </div>
            ))}
          </div>
        </GlassCard>

        {/* Right: Scheduled Appointments + Authority Slot Publisher */}
        <div className="lg:col-span-5 space-y-5">
          {!isStudent ? (
            <GlassCard className="p-5">
              <h2 className="text-sm font-semibold text-[#111115] mb-3">Publish Availability Slot</h2>
              <form onSubmit={handlePublishSlot} className="space-y-3">
                <input
                  type="datetime-local"
                  value={slotDate}
                  onChange={(e) => setSlotDate(e.target.value)}
                  className="w-full rounded-xl bg-white border border-black/10 px-3 py-2 text-xs"
                />
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setMeetingType(MeetingType.IN_PERSON)}
                    className={`rounded-full py-1.5 text-xs font-medium border ${
                      meetingType === MeetingType.IN_PERSON
                        ? 'bg-[#111115] text-white border-[#111115]'
                        : 'bg-white text-zinc-700 border-black/10'
                    }`}
                  >
                    In Person
                  </button>
                  <button
                    type="button"
                    onClick={() => setMeetingType(MeetingType.ONLINE)}
                    className={`rounded-full py-1.5 text-xs font-medium border ${
                      meetingType === MeetingType.ONLINE
                        ? 'bg-[#111115] text-white border-[#111115]'
                        : 'bg-white text-zinc-700 border-black/10'
                    }`}
                  >
                    Online
                  </button>
                </div>
                <input
                  type="text"
                  value={locationOrLink}
                  onChange={(e) => setLocationOrLink(e.target.value)}
                  placeholder="Room or Meeting Link"
                  className="w-full rounded-xl bg-white border border-black/10 px-3 py-2 text-xs"
                />
                <button
                  type="submit"
                  className="w-full inline-flex items-center justify-center gap-1.5 rounded-full bg-[#111115] text-white py-2 text-xs font-medium"
                >
                  <Plus className="w-3.5 h-3.5" /> Publish 30-min Slot
                </button>
              </form>
            </GlassCard>
          ) : null}

          <GlassCard className="p-5 space-y-3">
            <h2 className="text-sm font-semibold text-[#111115]">Scheduled Appointments</h2>
            {appointments.length === 0 ? (
              <p className="text-xs text-zinc-400 py-4 text-center">
                No appointments scheduled yet.
              </p>
            ) : (
              appointments.map((appt) => (
                <div
                  key={appt.id}
                  className="rounded-2xl bg-white/85 border border-black/[0.05] p-3.5 space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-[#111115]">
                      {appt.trackingId} · {appt.authorityName}
                    </span>
                    <StatusPill status={appt.status} />
                  </div>
                  <p className="text-[11px] text-zinc-500">
                    {new Date(appt.startTime).toLocaleString()} · {appt.locationOrLink}
                  </p>
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {!isStudent && appt.status === AppointmentStatus.PROPOSED ? (
                      <button
                        type="button"
                        onClick={() =>
                          updateAppointmentStatus(appt.id, AppointmentStatus.CONFIRMED)
                        }
                        className="rounded-full bg-[#111115] text-white px-3 py-1 text-[10px] font-medium"
                      >
                        Confirm
                      </button>
                    ) : null}
                    {appt.status !== AppointmentStatus.CANCELLED &&
                    appt.status !== AppointmentStatus.COMPLETED ? (
                      <button
                        type="button"
                        onClick={() =>
                          updateAppointmentStatus(appt.id, AppointmentStatus.CANCELLED)
                        }
                        className="rounded-full bg-white border border-black/15 text-zinc-700 px-3 py-1 text-[10px] font-medium"
                      >
                        Cancel
                      </button>
                    ) : null}
                  </div>
                </div>
              ))
            )}
          </GlassCard>
        </div>
      </div>
    </div>
  );
}
