'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  Calendar,
  CheckCircle2,
  Clock,
  FileText,
  Filter,
  ShieldAlert,
  Sparkles,
  X,
} from 'lucide-react';
import { GlassCard, KpiStatCard, ProgressRing, StatusPill } from '@campus-connect/ui';
import { ConfidentialityLevel, PriorityLevel, UserRole } from '@campus-connect/shared-types';
import { useAppStore } from '@/lib/store';

const CHART_HOURS = [
  { label: '8AM', value: 42 },
  { label: '9AM', value: 36 },
  { label: '10AM', value: 61 },
  { label: '11AM', value: 84 },
  { label: '12PM', value: 39 },
  { label: '1PM', value: 89, active: true },
  { label: '2PM', value: 63 },
  { label: '3PM', value: 32 },
  { label: '4PM', value: 42 },
  { label: '5PM', value: 61 },
  { label: '6PM', value: 39 },
  { label: '7PM', value: 63 },
];

export default function DashboardPage() {
  const { currentUser, requests, appointments } = useAppStore();
  const [filterOpen, setFilterOpen] = useState(false);
  const [period, setPeriod] = useState<'Today' | 'Last 7 days' | 'Last 30 days' | 'All time'>('Today');
  const [selectedBar, setSelectedBar] = useState<string>('1PM');

  const isOnlyStudent = currentUser.roles.every((r) => r === UserRole.STUDENT);

  // Enforce ABAC confidentiality on dashboard visibility
  const visibleRequests = requests.filter((r) => {
    if (isOnlyStudent) return r.studentId === currentUser.id;
    if (r.confidentiality === ConfidentialityLevel.PUBLIC) return true;
    if (r.steps.some((s) => s.assignedUserId === currentUser.id)) return true;
    return (
      currentUser.roles.includes(UserRole.IT_SECURITY_HEAD) ||
      currentUser.roles.includes(UserRole.VICE_CHAIRMAN) ||
      currentUser.roles.includes(UserRole.CHAIRMAN)
    );
  });

  const myPendingSteps = requests.flatMap((r) =>
    r.steps
      .filter((s) => s.assignedUserId === currentUser.id && s.active && s.status === 'PENDING')
      .map((s) => ({ request: r, step: s })),
  );

  const criticalCount = visibleRequests.filter((r) => r.priority === PriorityLevel.CRITICAL).length;
  const resolvedCount = visibleRequests.filter(
    (r) => r.status === 'RESOLVED' || r.status === 'APPOINTMENT_PENDING' || r.status === 'APPOINTMENT_SCHEDULED',
  ).length;
  const slaRate = visibleRequests.length > 0 ? Math.round((resolvedCount / visibleRequests.length) * 100) : 100;

  return (
    <div className="space-y-6">
      {/* Greeting & Filter Bar (Image 3 + Image 1 Filter Popover) */}
      <div className="flex flex-wrap items-center justify-between gap-4 relative">
        <div>
          <h1 className="text-2xl sm:text-[30px] font-semibold tracking-tight text-[#111115]">
            Hello, {currentUser.fullName.split(' ')[0]}!
          </h1>
          <p className="text-xs text-zinc-500 mt-1">
            Role: <span className="font-medium text-[#111115]">{currentUser.roles.join(' · ')}</span>{' '}
            · {currentUser.departmentName}
          </p>
        </div>

        <div className="flex items-center gap-2.5 relative">
          {isOnlyStudent ? (
            <Link
              href="/requests/new"
              className="inline-flex items-center gap-1.5 rounded-full bg-[#111115] text-white px-4 py-2 text-xs font-medium shadow-sm hover:bg-zinc-800 transition"
            >
              <Sparkles className="w-3.5 h-3.5" />
              New AI Request
            </Link>
          ) : null}

          <button
            type="button"
            onClick={() => setFilterOpen((v) => !v)}
            className="inline-flex items-center gap-2 rounded-full bg-white/90 border border-black/[0.06] px-4 py-2 text-xs font-medium text-[#111115] shadow-sm hover:bg-white transition"
          >
            <Calendar className="w-3.5 h-3.5 text-zinc-500" />
            <span>{period}</span>
          </button>

          {filterOpen ? (
            <div className="absolute right-0 top-12 w-60 rounded-[20px] bg-white/95 backdrop-blur-xl border border-black/[0.08] shadow-2xl p-4 z-40">
              <div className="flex items-center justify-between mb-3">
                <span className="text-xs font-semibold text-[#111115] flex items-center gap-1.5">
                  <Filter className="w-3.5 h-3.5" /> Filter Period
                </span>
                <button
                  type="button"
                  onClick={() => setFilterOpen(false)}
                  className="text-zinc-400 hover:text-zinc-700"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
              <div className="space-y-2 mb-4">
                {(['Today', 'Last 7 days', 'Last 30 days', 'All time'] as const).map((opt) => (
                  <label
                    key={opt}
                    className="flex items-center gap-2.5 text-xs text-zinc-700 cursor-pointer py-1"
                  >
                    <input
                      type="radio"
                      name="period"
                      checked={period === opt}
                      onChange={() => setPeriod(opt)}
                      className="accent-[#111115]"
                    />
                    <span>{opt}</span>
                  </label>
                ))}
              </div>
              <button
                type="button"
                onClick={() => setFilterOpen(false)}
                className="w-full rounded-full bg-[#111115] text-white py-2 text-xs font-medium hover:bg-zinc-800 transition"
              >
                Save
              </button>
            </div>
          ) : null}
        </div>
      </div>

      {/* 4 KPI Cards (Image 3 layout) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <KpiStatCard
          title="Active Requests"
          value={visibleRequests.length}
          badge={`${slaRate}% Flow`}
          icon={<FileText className="w-3.5 h-3.5" />}
        />
        <KpiStatCard
          title={isOnlyStudent ? 'Awaiting Decision' : 'Your Pending Inbox'}
          value={isOnlyStudent ? visibleRequests.filter((r) => r.status === 'AWAITING_APPROVAL').length : myPendingSteps.length}
          badge="Human Gate"
          icon={<Clock className="w-3.5 h-3.5" />}
        />
        <KpiStatCard
          title="Critical Alerts"
          value={criticalCount}
          badge={criticalCount > 0 ? 'Urgent' : 'Clear'}
          icon={<ShieldAlert className="w-3.5 h-3.5" />}
        />
        <KpiStatCard
          title="Appointments"
          value={appointments.length}
          badge="Scheduled"
          icon={<CheckCircle2 className="w-3.5 h-3.5" />}
        />
      </div>

      {/* Rounded Bar Chart Card (matching Ticket Sales in Image 3) */}
      <GlassCard className="p-5 sm:p-6">
        <div className="flex items-center justify-between mb-6">
          <div>
            <h2 className="text-sm font-semibold text-[#111115]">Institutional Request Intake</h2>
            <p className="text-[11px] text-zinc-500">
              Hourly triage volume across campus portals (UTC+05:30 IST)
            </p>
          </div>
          <span className="text-[11px] font-medium px-3 py-1 rounded-full bg-white border border-black/[0.06] text-zinc-600">
            Peak: 1PM (89)
          </span>
        </div>

        <div className="flex items-end justify-between gap-2 sm:gap-4 h-48 pt-6 overflow-x-auto pb-1">
          {CHART_HOURS.map((bar) => {
            const isSelected = selectedBar === bar.label;
            const heightPct = Math.max(18, Math.round((bar.value / 100) * 100));
            return (
              <button
                key={bar.label}
                type="button"
                onClick={() => setSelectedBar(bar.label)}
                className="flex-1 min-w-[36px] flex flex-col items-center justify-end h-full group"
              >
                <div className="relative w-full max-w-[38px] flex flex-col items-center justify-end h-full">
                  <div
                    className={`w-full rounded-t-xl rounded-b-md transition-all duration-200 flex items-start justify-center pt-1.5 ${
                      isSelected
                        ? 'bg-[#111115] text-white shadow-md'
                        : 'bg-white/95 border border-black/[0.05] text-[#111115] group-hover:bg-white'
                    }`}
                    style={{ height: `${heightPct}%` }}
                  >
                    <span
                      className={`text-[10px] font-semibold px-1.5 py-0.5 rounded-full ${
                        isSelected ? 'bg-white text-[#111115]' : 'bg-zinc-100/80 text-zinc-600'
                      }`}
                    >
                      {bar.value}
                    </span>
                  </div>
                </div>
                <span className="mt-2 text-[10px] font-medium text-zinc-500">{bar.label}</span>
              </button>
            );
          })}
        </div>
      </GlassCard>

      {/* Two-Column Lower Section (matching Eventos & Ventas in Image 3) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Left: Requests & Workflow Progress */}
        <GlassCard className="lg:col-span-7 p-5 sm:p-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-sm font-semibold text-[#111115]">
              {isOnlyStudent ? 'My Requests' : 'Institutional Requests'}
            </h2>
            <Link
              href="/requests"
              className="text-xs font-medium text-zinc-500 hover:text-[#111115] transition"
            >
              View all →
            </Link>
          </div>

          <div className="space-y-3">
            {visibleRequests.slice(0, 6).map((req) => {
              const totalSteps = req.steps.length || 1;
              const doneSteps = req.steps.filter((s) => s.status === 'APPROVED').length;
              const pct =
                req.steps.length > 0 ? Math.round((doneSteps / totalSteps) * 100) : req.draftConfirmedByStudent ? 25 : 10;

              return (
                <Link
                  key={req.id}
                  href={`/requests/${req.id}`}
                  className="flex flex-wrap sm:flex-nowrap items-center justify-between gap-3 p-3 rounded-2xl bg-white/80 border border-black/[0.04] hover:bg-white hover:shadow-sm transition"
                >
                  <div className="flex items-center gap-3 min-w-0 flex-1">
                    <span
                      className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 text-xs font-bold ${
                        req.priority === PriorityLevel.CRITICAL
                          ? 'bg-rose-100 text-rose-700'
                          : 'bg-violet-100 text-violet-700'
                      }`}
                    >
                      {req.priority === PriorityLevel.CRITICAL ? (
                        <AlertTriangle className="w-4 h-4" />
                      ) : (
                        req.studentName
                          .split(' ')
                          .map((p) => p[0])
                          .join('')
                          .slice(0, 2)
                      )}
                    </span>
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-[#111115] truncate">{req.title}</p>
                      <p className="text-[11px] text-zinc-500 truncate">
                        {req.trackingId} · {req.categoryName}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-3 shrink-0">
                    <StatusPill status={req.status} />
                    <ProgressRing percent={pct} size={36} />
                    <span className="text-[11px] font-medium text-zinc-500 w-10 text-right">
                      {doneSteps} / {req.steps.length || 2}
                    </span>
                  </div>
                </Link>
              );
            })}
          </div>
        </GlassCard>

        {/* Right: Pending Approvals / Recent Escalations */}
        <GlassCard className="lg:col-span-5 p-5 sm:p-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-sm font-semibold text-[#111115]">
              {isOnlyStudent ? 'Upcoming Appointments' : 'Priority Approvals & Alerts'}
            </h2>
            <Link
              href={isOnlyStudent ? '/appointments' : '/approvals'}
              className="text-xs font-medium text-zinc-500 hover:text-[#111115] transition"
            >
              Open →
            </Link>
          </div>

          <div className="space-y-3">
            {!isOnlyStudent && myPendingSteps.length > 0 ? (
              myPendingSteps.map(({ request, step }) => (
                <Link
                  key={step.id}
                  href={`/requests/${request.id}`}
                  className="flex items-center justify-between gap-3 p-3 rounded-2xl bg-white/80 border border-black/[0.04] hover:bg-white transition"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="w-9 h-9 rounded-full bg-[#111115] text-white text-[11px] font-semibold flex items-center justify-center shrink-0">
                      {request.studentName
                        .split(' ')
                        .map((p) => p[0])
                        .join('')
                        .slice(0, 2)}
                    </span>
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-[#111115] truncate">
                        {request.studentName}
                      </p>
                      <p className="text-[11px] text-zinc-500 truncate">{step.stageName}</p>
                    </div>
                  </div>
                  <StatusPill status={request.priority} />
                </Link>
              ))
            ) : appointments.length > 0 ? (
              appointments.map((appt) => (
                <div
                  key={appt.id}
                  className="flex items-center justify-between gap-3 p-3 rounded-2xl bg-white/80 border border-black/[0.04]"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-[#111115] truncate">
                      {appt.authorityName}
                    </p>
                    <p className="text-[11px] text-zinc-500 truncate">
                      {new Date(appt.startTime).toLocaleString()} · {appt.meetingType}
                    </p>
                  </div>
                  <StatusPill status={appt.status} />
                </div>
              ))
            ) : (
              <div className="rounded-2xl bg-white/70 border border-dashed border-black/10 p-6 text-center">
                <p className="text-xs font-medium text-zinc-600">
                  {isOnlyStudent
                    ? 'No appointments scheduled yet.'
                    : 'Your approval inbox is currently clear.'}
                </p>
                <p className="text-[11px] text-zinc-400 mt-1">
                  {isOnlyStudent
                    ? 'Once an authority approves your request, book a time slot in Appointments.'
                    : 'Switch personas from the top-right avatar to inspect other authority queues.'}
                </p>
              </div>
            )}
          </div>
        </GlassCard>
      </div>
    </div>
  );
}
