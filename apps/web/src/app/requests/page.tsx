'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { Lock, Search } from 'lucide-react';
import { GlassCard, ProgressRing, StatusPill } from '@campus-connect/ui';
import { ConfidentialityLevel, UserRole } from '@campus-connect/shared-types';
import { useAppStore } from '@/lib/store';

export default function RequestsListPage() {
  const { currentUser, requests } = useAppStore();
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');

  const isOnlyStudent = currentUser.roles.every((r) => r === UserRole.STUDENT);

  const visible = requests
    .filter((r) => {
      if (isOnlyStudent) return r.studentId === currentUser.id;
      if (r.confidentiality === ConfidentialityLevel.PUBLIC) return true;
      if (r.steps.some((s) => s.assignedUserId === currentUser.id)) return true;
      return (
        currentUser.roles.includes(UserRole.IT_SECURITY_HEAD) ||
        currentUser.roles.includes(UserRole.VICE_CHAIRMAN) ||
        currentUser.roles.includes(UserRole.CHAIRMAN)
      );
    })
    .filter((r) => (statusFilter === 'ALL' ? true : r.status === statusFilter))
    .filter(
      (r) =>
        !search.trim() ||
        r.title.toLowerCase().includes(search.toLowerCase()) ||
        r.trackingId.toLowerCase().includes(search.toLowerCase()),
    );

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-[#111115]">Requests</h1>
          <p className="text-xs text-zinc-500">
            Confidential requests are restricted strictly by ABAC need-to-know access.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex items-center gap-2 rounded-full bg-white/90 border border-black/[0.06] px-3.5 py-2">
            <Search className="w-3.5 h-3.5 text-zinc-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search tracking ID or title..."
              className="text-xs bg-transparent focus:outline-none w-44"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-full bg-white/90 border border-black/[0.06] px-3.5 py-2 text-xs font-medium text-[#111115]"
          >
            <option value="ALL">All Statuses</option>
            <option value="AWAITING_APPROVAL">Awaiting Approval</option>
            <option value="APPOINTMENT_PENDING">Appointment Pending</option>
            <option value="NEEDS_CLARIFICATION">Needs Clarification</option>
            <option value="REJECTED">Rejected</option>
          </select>
        </div>
      </div>

      <GlassCard className="p-5 space-y-3">
        {visible.length === 0 ? (
          <p className="text-xs text-zinc-500 py-8 text-center">No matching requests found.</p>
        ) : (
          visible.map((req) => {
            const done = req.steps.filter((s) => s.status === 'APPROVED').length;
            const total = req.steps.length || 1;
            const pct = req.steps.length > 0 ? Math.round((done / total) * 100) : 15;
            return (
              <Link
                key={req.id}
                href={`/requests/${req.id}`}
                className="flex flex-wrap sm:flex-nowrap items-center justify-between gap-3 p-3.5 rounded-2xl bg-white/85 border border-black/[0.05] hover:bg-white transition"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] font-mono font-semibold text-zinc-500">
                      {req.trackingId}
                    </span>
                    {req.confidentiality !== ConfidentialityLevel.PUBLIC ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-zinc-900 text-white px-2 py-0.5 text-[10px]">
                        <Lock className="w-2.5 h-2.5" /> Confidential
                      </span>
                    ) : null}
                  </div>
                  <p className="text-sm font-semibold text-[#111115] truncate mt-0.5">{req.title}</p>
                  <p className="text-[11px] text-zinc-500">
                    {req.studentName} · {req.categoryName}
                  </p>
                </div>

                <div className="flex items-center gap-3 shrink-0">
                  <StatusPill status={req.priority} />
                  <StatusPill status={req.status} />
                  <ProgressRing percent={pct} size={36} />
                </div>
              </Link>
            );
          })
        )}
      </GlassCard>
    </div>
  );
}
