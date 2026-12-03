'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import {
  ArrowLeft,
  CalendarClock,
  CheckCircle2,
  Lock,
  MessageSquare,
  RotateCcw,
  ShieldAlert,
  Sparkles,
  UserCheck,
  XCircle,
} from 'lucide-react';
import { GlassCard, StatusPill } from '@campus-connect/ui';
import {
  ApprovalDecision,
  CommentVisibility,
  ConfidentialityLevel,
  UserRole,
} from '@campus-connect/shared-types';
import { DEMO_PERSONAS, useAppStore } from '@/lib/store';

export default function RequestDetailPage() {
  const params = useParams<{ id: string }>();
  const {
    currentUser,
    requests,
    slots,
    decideApprovalStep,
    addComment,
    proposeAppointment,
  } = useAppStore();

  const req = requests.find((r) => r.id === params.id);
  const [commentBody, setCommentBody] = useState('');
  const [commentVis, setCommentVis] = useState<CommentVisibility>(CommentVisibility.STUDENT_VISIBLE);

  // Confirm/Remarks modal (matching Image 1 modal styling)
  const [modalAction, setModalAction] = useState<{
    stepId: string;
    decision: ApprovalDecision;
  } | null>(null);
  const [remarks, setRemarks] = useState('');
  const [reassignUserId, setReassignUserId] = useState('u-vc');

  if (!req) {
    return (
      <GlassCard className="p-8 text-center">
        <p className="text-sm font-semibold text-[#111115]">Request not found</p>
        <Link href="/requests" className="text-xs text-zinc-500 hover:underline mt-2 inline-block">
          ← Back to Requests
        </Link>
      </GlassCard>
    );
  }

  const isOnlyStudent = currentUser.roles.every((r) => r === UserRole.STUDENT);
  const canRead =
    req.studentId === currentUser.id ||
    req.confidentiality === ConfidentialityLevel.PUBLIC ||
    req.steps.some((s) => s.assignedUserId === currentUser.id) ||
    currentUser.roles.includes(UserRole.IT_SECURITY_HEAD) ||
    currentUser.roles.includes(UserRole.VICE_CHAIRMAN) ||
    currentUser.roles.includes(UserRole.CHAIRMAN);

  if (!canRead) {
    return (
      <GlassCard className="p-8 text-center space-y-2">
        <Lock className="w-8 h-8 text-rose-600 mx-auto" />
        <h2 className="text-sm font-semibold text-[#111115]">Access Denied (ABAC Policy)</h2>
        <p className="text-xs text-zinc-500">
          This request is marked Confidential. Only assigned authorities with need-to-know clearance may inspect it.
        </p>
      </GlassCard>
    );
  }

  const myActiveStep = req.steps.find(
    (s) => s.assignedUserId === currentUser.id && s.active && s.status === 'PENDING',
  );

  const visibleComments = req.comments.filter(
    (c) => !isOnlyStudent || c.visibility === CommentVisibility.STUDENT_VISIBLE,
  );
  const visibleTimeline = req.timeline.filter(
    (t) => !isOnlyStudent || t.visibility === CommentVisibility.STUDENT_VISIBLE,
  );

  const availableSlots = slots.filter((s) => !s.isBooked);

  const handleConfirmDecision = () => {
    if (!modalAction) return;
    const ok = decideApprovalStep({
      requestId: req.id,
      stepId: modalAction.stepId,
      decision: modalAction.decision,
      remarks: remarks.trim() || undefined,
      reassignToUserId:
        modalAction.decision === ApprovalDecision.REASSIGN ? reassignUserId : undefined,
    });
    if (ok) {
      setModalAction(null);
      setRemarks('');
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/requests"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-600 hover:text-[#111115]"
        >
          <ArrowLeft className="w-3.5 h-3.5" /> Back to Requests
        </Link>
        <div className="flex items-center gap-2">
          <StatusPill status={req.priority} />
          <StatusPill status={req.confidentiality} />
          <StatusPill status={req.status} />
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Left Main Content */}
        <div className="lg:col-span-8 space-y-5">
          <GlassCard className="p-6 space-y-4">
            <div>
              <p className="text-xs font-mono font-semibold text-zinc-500">{req.trackingId}</p>
              <h1 className="text-xl font-semibold text-[#111115] mt-1">{req.title}</h1>
              <p className="text-xs text-zinc-500 mt-1">
                Submitted by <span className="font-medium text-[#111115]">{req.studentName}</span> ·{' '}
                {req.categoryName}
              </p>
            </div>

            <div className="rounded-2xl bg-white/90 border border-black/[0.05] p-4 whitespace-pre-wrap text-xs sm:text-sm text-zinc-800 leading-relaxed">
              {req.formalBody || req.originalDescription}
            </div>

            {req.attachments.length > 0 ? (
              <div className="flex flex-wrap gap-2">
                {req.attachments.map((att) => (
                  <span
                    key={att.id}
                    className="inline-flex items-center gap-1.5 rounded-full bg-white border border-black/[0.06] px-3 py-1 text-[11px] font-medium"
                  >
                    <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                    {att.fileName} · {att.scanStatus}
                  </span>
                ))}
              </div>
            ) : null}
          </GlassCard>

          {/* Engine 1 Executive Summary for Authorities */}
          {!isOnlyStudent && req.aiAnalysis ? (
            <GlassCard className="p-5 bg-gradient-to-br from-violet-50/90 to-white/90 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-[#111115] flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-violet-600" />
                  AI Executive Summary (Advisory Only)
                </span>
                <span className="text-[10px] font-medium px-2.5 py-0.5 rounded-full bg-[#111115] text-white">
                  Human Decision Required
                </span>
              </div>
              <p className="text-xs text-zinc-700 leading-relaxed">
                {req.aiAnalysis.executiveThreeLine}
              </p>
            </GlassCard>
          ) : null}

          {/* Human Decision Workbench (Engine 3) */}
          {myActiveStep ? (
            <GlassCard className="p-5 border-2 border-[#111115]/15 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs font-semibold text-[#111115]">
                    Action Required: {myActiveStep.stageName}
                  </p>
                  <p className="text-[11px] text-zinc-500">
                    Assigned to {myActiveStep.assignedUserName} ({myActiveStep.assignedRole})
                  </p>
                </div>
                <span className="text-[10px] font-semibold px-2.5 py-1 rounded-full bg-amber-100 text-amber-800">
                  Due {new Date(myActiveStep.dueAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                </span>
              </div>

              <div className="flex flex-wrap gap-2.5">
                <button
                  type="button"
                  onClick={() =>
                    setModalAction({
                      stepId: myActiveStep.id,
                      decision: ApprovalDecision.APPROVE,
                    })
                  }
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#111115] text-white px-4 py-2 text-xs font-medium hover:bg-zinc-800 transition"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" /> Approve Stage
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setModalAction({
                      stepId: myActiveStep.id,
                      decision: ApprovalDecision.RETURN_FOR_CLARIFICATION,
                    })
                  }
                  className="inline-flex items-center gap-1.5 rounded-full bg-white border border-black/15 text-[#111115] px-4 py-2 text-xs font-medium hover:bg-zinc-50 transition"
                >
                  <RotateCcw className="w-3.5 h-3.5" /> Return for Clarification
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setModalAction({
                      stepId: myActiveStep.id,
                      decision: ApprovalDecision.REASSIGN,
                    })
                  }
                  className="inline-flex items-center gap-1.5 rounded-full bg-white border border-black/15 text-[#111115] px-4 py-2 text-xs font-medium hover:bg-zinc-50 transition"
                >
                  <UserCheck className="w-3.5 h-3.5" /> Reassign
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setModalAction({
                      stepId: myActiveStep.id,
                      decision: ApprovalDecision.REJECT,
                    })
                  }
                  className="inline-flex items-center gap-1.5 rounded-full bg-rose-50 border border-rose-200 text-rose-700 px-4 py-2 text-xs font-medium hover:bg-rose-100 transition"
                >
                  <XCircle className="w-3.5 h-3.5" /> Reject
                </button>
              </div>
            </GlassCard>
          ) : null}

          {/* Appointment Booking Gate (SRS-F-063) */}
          {req.status === 'APPOINTMENT_PENDING' ? (
            <GlassCard className="p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-[#111115] flex items-center gap-1.5">
                  <CalendarClock className="w-4 h-4" /> Book Approved Appointment Slot
                </h3>
                <StatusPill status="APPOINTMENT_PENDING" />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {availableSlots.map((slot) => (
                  <div
                    key={slot.id}
                    className="rounded-2xl bg-white/90 border border-black/[0.06] p-3 flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-[#111115] truncate">
                        {slot.authorityName}
                      </p>
                      <p className="text-[11px] text-zinc-500">
                        {new Date(slot.startTime).toLocaleString()} · {slot.meetingType}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => proposeAppointment(req.id, slot.id)}
                      className="rounded-full bg-[#111115] text-white px-3 py-1.5 text-[11px] font-medium shrink-0"
                    >
                      Book
                    </button>
                  </div>
                ))}
              </div>
            </GlassCard>
          ) : null}

          {/* Comments & Internal Notes */}
          <GlassCard className="p-5 space-y-4">
            <h3 className="text-sm font-semibold text-[#111115] flex items-center gap-1.5">
              <MessageSquare className="w-4 h-4" /> Discussion & Remarks
            </h3>
            <div className="space-y-2.5">
              {visibleComments.length === 0 ? (
                <p className="text-xs text-zinc-400">No comments yet.</p>
              ) : (
                visibleComments.map((c) => (
                  <div
                    key={c.id}
                    className="rounded-2xl bg-white/90 border border-black/[0.05] p-3"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-[#111115]">
                        {c.authorName} ({c.authorRole})
                      </span>
                      {c.visibility === CommentVisibility.INTERNAL ? (
                        <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-zinc-900 text-white">
                          INTERNAL ONLY
                        </span>
                      ) : null}
                    </div>
                    <p className="text-xs text-zinc-700 mt-1">{c.body}</p>
                  </div>
                ))
              )}
            </div>

            <div className="flex flex-wrap gap-2 pt-2 border-t border-black/[0.06]">
              <input
                type="text"
                value={commentBody}
                onChange={(e) => setCommentBody(e.target.value)}
                placeholder="Write a comment or clarification..."
                className="flex-1 min-w-[200px] rounded-full bg-white border border-black/10 px-4 py-2 text-xs focus:outline-none"
              />
              {!isOnlyStudent ? (
                <select
                  value={commentVis}
                  onChange={(e) => setCommentVis(e.target.value as CommentVisibility)}
                  className="rounded-full bg-white border border-black/10 px-3 py-2 text-xs"
                >
                  <option value={CommentVisibility.STUDENT_VISIBLE}>Student Visible</option>
                  <option value={CommentVisibility.INTERNAL}>Internal Authority Note</option>
                </select>
              ) : null}
              <button
                type="button"
                onClick={() => {
                  addComment(req.id, commentBody, commentVis);
                  setCommentBody('');
                }}
                className="rounded-full bg-[#111115] text-white px-4 py-2 text-xs font-medium"
              >
                Post
              </button>
            </div>
          </GlassCard>
        </div>

        {/* Right Sidebar: Workflow Stages & Timeline */}
        <div className="lg:col-span-4 space-y-5">
          <GlassCard className="p-5 space-y-3">
            <h3 className="text-sm font-semibold text-[#111115]">Approval Workflow (Engine 2)</h3>
            <div className="space-y-2.5">
              {req.steps.map((step) => (
                <div
                  key={step.id}
                  className={`rounded-2xl p-3 border ${
                    step.active
                      ? 'bg-white border-[#111115]/25 shadow-sm'
                      : 'bg-white/70 border-black/[0.05]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-[#111115]">
                      Stage {step.stageOrder}: {step.stageName}
                    </span>
                    <StatusPill status={step.status} />
                  </div>
                  <p className="text-[11px] text-zinc-500 mt-1">
                    {step.assignedUserName} · {step.assignedRole}
                  </p>
                  {step.coiBypassed ? (
                    <p className="text-[10px] font-medium text-violet-700 mt-1">
                      COI Safeguard: Conflicted authority bypassed
                    </p>
                  ) : null}
                  {step.remarks ? (
                    <p className="text-[11px] text-zinc-700 mt-1.5 italic">“{step.remarks}”</p>
                  ) : null}
                </div>
              ))}
            </div>
          </GlassCard>

          <GlassCard className="p-5 space-y-3">
            <h3 className="text-sm font-semibold text-[#111115]">Audit Timeline</h3>
            <div className="space-y-3">
              {visibleTimeline.map((evt) => (
                <div key={evt.id} className="border-l-2 border-[#111115]/20 pl-3">
                  <p className="text-xs font-semibold text-[#111115]">{evt.title}</p>
                  <p className="text-[11px] text-zinc-600 mt-0.5">{evt.description}</p>
                  <p className="text-[10px] text-zinc-400 mt-0.5">
                    {new Date(evt.createdAt).toLocaleString()}
                  </p>
                </div>
              ))}
            </div>
          </GlassCard>
        </div>
      </div>

      {/* Confirm Decision Modal (matching Image 1 Delete/Confirm modal) */}
      {modalAction ? (
        <div className="fixed inset-0 bg-black/40 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="w-full max-w-sm rounded-[24px] bg-white border border-black/[0.08] shadow-2xl p-6 text-center space-y-4">
            <span className="w-11 h-11 rounded-2xl bg-zinc-100 text-[#111115] flex items-center justify-center mx-auto">
              <ShieldAlert className="w-5 h-5" />
            </span>
            <div>
              <h3 className="text-base font-semibold text-[#111115]">
                Confirm {modalAction.decision.replace(/_/g, ' ')}
              </h3>
              <p className="text-xs text-zinc-500 mt-1">
                This human decision will be recorded in the immutable append-only audit log.
              </p>
            </div>

            {modalAction.decision === ApprovalDecision.REASSIGN ? (
              <select
                value={reassignUserId}
                onChange={(e) => setReassignUserId(e.target.value)}
                className="w-full rounded-xl border border-black/10 px-3 py-2 text-xs"
              >
                {DEMO_PERSONAS.filter((p) => !p.roles.includes(UserRole.STUDENT)).map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.fullName} ({p.roles[0]})
                  </option>
                ))}
              </select>
            ) : null}

            <textarea
              rows={3}
              value={remarks}
              onChange={(e) => setRemarks(e.target.value)}
              placeholder={
                modalAction.decision === ApprovalDecision.REJECT ||
                modalAction.decision === ApprovalDecision.RETURN_FOR_CLARIFICATION
                  ? 'Mandatory remarks (min 5 characters)...'
                  : 'Optional decision remarks...'
              }
              className="w-full rounded-xl border border-black/10 p-3 text-xs text-left focus:outline-none"
            />

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setModalAction(null)}
                className="rounded-full border border-black/15 py-2.5 text-xs font-medium text-[#111115] hover:bg-zinc-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmDecision}
                className="rounded-full bg-[#111115] text-white py-2.5 text-xs font-medium hover:bg-zinc-800"
              >
                Confirm
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
