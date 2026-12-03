'use client';

import React from 'react';
import Link from 'next/link';
import { CheckCircle2, Clock, Sparkles } from 'lucide-react';
import { GlassCard, StatusPill } from '@campus-connect/ui';
import { ApprovalDecision } from '@campus-connect/shared-types';
import { useAppStore } from '@/lib/store';

export default function ApprovalsInboxPage() {
  const { currentUser, requests, decideApprovalStep } = useAppStore();

  const pendingItems = requests.flatMap((r) =>
    r.steps
      .filter((s) => s.assignedUserId === currentUser.id && s.active && s.status === 'PENDING')
      .map((s) => ({ req: r, step: s })),
  );

  const priorityOrder: Record<string, number> = { CRITICAL: 4, HIGH: 3, MEDIUM: 2, LOW: 1 };
  pendingItems.sort((a, b) => {
    const diff = (priorityOrder[b.req.priority] ?? 0) - (priorityOrder[a.req.priority] ?? 0);
    if (diff !== 0) return diff;
    return new Date(a.step.dueAt).getTime() - new Date(b.step.dueAt).getTime();
  });

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-[#111115]">Approval Inbox</h1>
          <p className="text-xs text-zinc-500">
            Sorted by deterministic priority and SLA due date · Authenticated human decisions only
          </p>
        </div>
        <span className="rounded-full bg-[#111115] text-white px-4 py-1.5 text-xs font-medium">
          {pendingItems.length} Pending
        </span>
      </div>

      {pendingItems.length === 0 ? (
        <GlassCard className="p-10 text-center space-y-2">
          <CheckCircle2 className="w-8 h-8 text-emerald-600 mx-auto" />
          <p className="text-sm font-semibold text-[#111115]">All caught up!</p>
          <p className="text-xs text-zinc-500">
            No active approval steps are currently assigned to {currentUser.fullName}.
          </p>
        </GlassCard>
      ) : (
        <div className="space-y-4">
          {pendingItems.map(({ req, step }) => (
            <GlassCard key={step.id} className="p-5 space-y-3">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] font-mono font-semibold text-zinc-500">
                      {req.trackingId}
                    </span>
                    <StatusPill status={req.priority} />
                    <StatusPill status={req.confidentiality} />
                  </div>
                  <Link
                    href={`/requests/${req.id}`}
                    className="text-base font-semibold text-[#111115] hover:underline block mt-1"
                  >
                    {req.title}
                  </Link>
                  <p className="text-xs text-zinc-500">
                    {req.studentName} · Stage {step.stageOrder}: {step.stageName}
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <span className="inline-flex items-center gap-1 text-[11px] text-zinc-500 bg-white border border-black/[0.06] rounded-full px-3 py-1">
                    <Clock className="w-3 h-3" />
                    Due {new Date(step.dueAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                  </span>
                </div>
              </div>

              {req.aiAnalysis ? (
                <div className="rounded-2xl bg-violet-50/75 border border-violet-200/60 p-3.5 text-xs text-zinc-700">
                  <span className="inline-flex items-center gap-1 font-semibold text-violet-900 mr-1.5">
                    <Sparkles className="w-3 h-3" /> AI Summary (Advisory):
                  </span>
                  {req.aiAnalysis.executiveThreeLine}
                </div>
              ) : null}

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <Link
                  href={`/requests/${req.id}`}
                  className="text-xs font-medium text-zinc-600 hover:text-[#111115]"
                >
                  Open full details & remarks →
                </Link>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      decideApprovalStep({
                        requestId: req.id,
                        stepId: step.id,
                        decision: ApprovalDecision.APPROVE,
                        remarks: 'Approved via Priority Inbox',
                      })
                    }
                    className="rounded-full bg-[#111115] text-white px-4 py-1.5 text-xs font-medium hover:bg-zinc-800 transition"
                  >
                    Approve Stage
                  </button>
                </div>
              </div>
            </GlassCard>
          ))}
        </div>
      )}
    </div>
  );
}
