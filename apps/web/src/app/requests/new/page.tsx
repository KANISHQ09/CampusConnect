'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  Building2,
  CalendarClock,
  CheckCircle2,
  FileCheck2,
  Globe,
  GraduationCap,
  ImagePlus,
  Lock,
  Scale,
  ShieldAlert,
  Sparkles,
  Upload,
} from 'lucide-react';
import { GlassCard, StatusPill } from '@campus-connect/ui';
import { ConfidentialityLevel, UserRole } from '@campus-connect/shared-types';
import { DEMO_PERSONAS, UiRequestItem, useAppStore } from '@/lib/store';

const CATEGORIES = [
  { slug: 'cybersecurity', label: 'Cybersecurity', icon: ShieldAlert },
  { slug: 'academic', label: 'Academic', icon: GraduationCap },
  { slug: 'examination', label: 'Examination', icon: FileCheck2 },
  { slug: 'grievance', label: 'Grievance', icon: Scale },
  { slug: 'infrastructure', label: 'Infrastructure', icon: Building2 },
  { slug: 'executive-appointment', label: 'Executive Appt', icon: CalendarClock },
];

export default function NewRequestPage() {
  const router = useRouter();
  const { createAndAnalyzeRequest, confirmAndSubmitRequest, showToast } = useAppStore();

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [categorySlug, setCategorySlug] = useState('academic');
  const [confidentiality, setConfidentiality] = useState<ConfidentialityLevel>(
    ConfidentialityLevel.PUBLIC,
  );
  const [requestedAuthority, setRequestedAuthority] = useState<string>('');
  const [respondentUserId, setRespondentUserId] = useState<string>('');
  const [attachments, setAttachments] = useState<Array<{ fileName: string; sizeBytes: number }>>([]);

  // AI Draft state
  const [analyzedReq, setAnalyzedReq] = useState<UiRequestItem | null>(null);
  const [editedTitle, setEditedTitle] = useState('');
  const [editedBody, setEditedBody] = useState('');
  const [clarificationAnswers, setClarificationAnswers] = useState<Record<string, string>>({});
  const [studentConfirmed, setStudentConfirmed] = useState(false);

  const handleFilePick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    const valid = files.map((f) => ({ fileName: f.name, sizeBytes: f.size }));
    setAttachments((prev) => [...prev, ...valid]);
  };

  const handleAiAnalyze = () => {
    if (description.trim().length < 15) {
      showToast('error', 'More Detail Needed', 'Describe your concern in at least 15 characters.');
      return;
    }
    const created = createAndAnalyzeRequest({
      title: title || undefined,
      originalDescription: description,
      categorySlug,
      confidentiality,
      requestedAuthorityRole: (requestedAuthority as UserRole) || null,
      respondentUserId: respondentUserId || null,
      attachments,
    });
    setAnalyzedReq(created);
    setEditedTitle(created.title);
    setEditedBody(created.formalBody);
    setCategorySlug(created.categorySlug);
    setConfidentiality(created.confidentiality);
    setStudentConfirmed(false);
  };

  const handleSubmit = () => {
    if (!analyzedReq) return;
    if (!studentConfirmed) {
      showToast('error', 'Confirmation Required', 'Please confirm the formal draft before submitting.');
      return;
    }
    const submitted = confirmAndSubmitRequest(
      analyzedReq.id,
      editedTitle,
      editedBody,
      clarificationAnswers,
    );
    router.push(`/requests/${submitted.id}`);
  };

  const authorities = DEMO_PERSONAS.filter((p) => !p.roles.includes(UserRole.STUDENT));

  return (
    <div className="max-w-3xl mx-auto space-y-5">
      {/* Upload Supporting Evidence Zone (matching Image 1 top dropzone) */}
      <GlassCard className="p-6">
        <label className="border-2 border-dashed border-black/10 rounded-2xl bg-white/60 p-8 flex flex-col items-center justify-center text-center cursor-pointer hover:bg-white/90 transition">
          <span className="w-11 h-11 rounded-2xl bg-[#111115] text-white flex items-center justify-center mb-3 shadow-sm">
            <ImagePlus className="w-5 h-5" />
          </span>
          <p className="text-sm font-semibold text-[#111115]">Upload Supporting Evidence</p>
          <p className="text-[11px] text-zinc-500 mt-1">
            Private encrypted storage · PDF, PNG, JPG up to 10 MB · Malware-scanned
          </p>
          <span className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-[#111115] text-white px-4 py-2 text-xs font-medium">
            <Upload className="w-3.5 h-3.5" />
            Upload File
          </span>
          <input type="file" multiple className="hidden" onChange={handleFilePick} />
        </label>
        {attachments.length > 0 ? (
          <div className="mt-3 flex flex-wrap gap-2">
            {attachments.map((att, idx) => (
              <span
                key={`${att.fileName}-${idx}`}
                className="inline-flex items-center gap-1.5 rounded-full bg-white border border-black/[0.06] px-3 py-1 text-[11px] text-zinc-700"
              >
                <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                {att.fileName} ({Math.max(1, Math.round(att.sizeBytes / 1024))} KB)
              </span>
            ))}
          </div>
        ) : null}
      </GlassCard>

      {/* Main Request Composer Card (matching Image 1 center card) */}
      <GlassCard className="p-6 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Enter Request Title (or let AI draft one)"
            className="flex-1 min-w-[220px] text-xl sm:text-2xl font-semibold text-[#111115] placeholder:text-zinc-400 bg-transparent focus:outline-none"
          />

          {/* Public | Confidential Segmented Pill (matching Image 1 Public/Private toggle) */}
          <div className="inline-flex items-center rounded-full bg-zinc-100 p-1 border border-black/[0.05]">
            <button
              type="button"
              onClick={() => setConfidentiality(ConfidentialityLevel.PUBLIC)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-medium transition ${
                confidentiality === ConfidentialityLevel.PUBLIC
                  ? 'bg-[#111115] text-white shadow-sm'
                  : 'text-zinc-600'
              }`}
            >
              <Globe className="w-3.5 h-3.5" />
              Public
            </button>
            <button
              type="button"
              onClick={() => setConfidentiality(ConfidentialityLevel.CONFIDENTIAL)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-medium transition ${
                confidentiality !== ConfidentialityLevel.PUBLIC
                  ? 'bg-[#111115] text-white shadow-sm'
                  : 'text-zinc-600'
              }`}
            >
              <Lock className="w-3.5 h-3.5" />
              Confidential
            </button>
          </div>
        </div>

        {/* Category Chips (matching Image 1 Category pills) */}
        <div>
          <p className="text-xs font-semibold text-[#111115] mb-2.5">Category</p>
          <div className="flex flex-wrap gap-2">
            {CATEGORIES.map((cat) => {
              const Icon = cat.icon;
              const selected = categorySlug === cat.slug;
              return (
                <button
                  key={cat.slug}
                  type="button"
                  onClick={() => setCategorySlug(cat.slug)}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-medium border transition ${
                    selected
                      ? 'bg-[#111115] text-white border-[#111115] shadow-sm'
                      : 'bg-white text-zinc-700 border-black/[0.07] hover:bg-zinc-50'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {cat.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Preferred Authority & COI Subject Selector */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="rounded-2xl bg-white/80 border border-black/[0.06] p-3">
            <label className="block text-[10px] font-semibold uppercase tracking-wider text-zinc-400 mb-1">
              Preferred Authority (Advisory Request Only)
            </label>
            <select
              value={requestedAuthority}
              onChange={(e) => setRequestedAuthority(e.target.value)}
              className="w-full text-xs font-medium text-[#111115] bg-transparent focus:outline-none"
            >
              <option value="">Let Policy Engine Decide</option>
              <option value={UserRole.TG}>Teacher Guardian (TG)</option>
              <option value={UserRole.HOD}>Head of Department (HOD)</option>
              <option value={UserRole.IT_SECURITY_HEAD}>IT Security Head</option>
              <option value={UserRole.GRIEVANCE_OFFICER}>Grievance Officer</option>
              <option value={UserRole.VICE_CHAIRMAN}>Vice Chairman</option>
            </select>
          </div>

          <div className="rounded-2xl bg-white/80 border border-black/[0.06] p-3">
            <label className="block text-[10px] font-semibold uppercase tracking-wider text-zinc-400 mb-1">
              Subject of Complaint (Conflict-of-Interest Check)
            </label>
            <select
              value={respondentUserId}
              onChange={(e) => setRespondentUserId(e.target.value)}
              className="w-full text-xs font-medium text-[#111115] bg-transparent focus:outline-none"
            >
              <option value="">None / Not against an authority</option>
              {authorities.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.fullName} ({a.roles[0]})
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Description + AI Analyze & Draft Button (matching Image 1 AI Description pill) */}
        <div>
          <div className="flex items-center justify-between mb-2">
            <p className="text-xs font-semibold text-[#111115]">Describe Your Concern in Plain Language</p>
            <button
              type="button"
              onClick={handleAiAnalyze}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#111115] text-white px-4 py-1.5 text-xs font-medium hover:bg-zinc-800 transition shadow-sm"
            >
              <Sparkles className="w-3.5 h-3.5" />
              AI Analyze & Draft
            </button>
          </div>
          <textarea
            rows={5}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Example: While checking my marks on the college ERP portal, changing the roll number parameter exposes other students' phone numbers and grades..."
            className="w-full rounded-2xl bg-white/90 border border-black/[0.07] p-4 text-xs sm:text-sm text-[#111115] placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-[#111115]/15"
          />
        </div>
      </GlassCard>

      {/* Engine 1 & Engine 2 Review Panel (shows after AI analysis) */}
      {analyzedReq?.aiAnalysis ? (
        <GlassCard className="p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-[#111115]">
                AI Analysis & Formal Draft (v{analyzedReq.draftVersion})
              </h2>
              <p className="text-[11px] text-zinc-500">
                Engine 1 prepares your draft & advisory route. Engine 2 enforces institutional policy. AI never approves.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <StatusPill status={analyzedReq.priority} />
              <StatusPill status={analyzedReq.confidentiality} />
            </div>
          </div>

          {/* Advisory Routing vs Policy Preview */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="rounded-2xl bg-violet-50/80 border border-violet-200/60 p-4">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-violet-700">
                Engine 1 · AI Advisory Recommendation
              </p>
              <p className="text-xs font-semibold text-[#111115] mt-1">
                Recommended: {analyzedReq.aiAnalysis.recommendedAuthorityRole} (
                {Math.round(analyzedReq.aiAnalysis.confidenceScore * 100)}% confidence)
              </p>
              <p className="text-[11px] text-zinc-600 mt-1">
                {analyzedReq.aiAnalysis.routingReasoning}
              </p>
            </div>

            <div className="rounded-2xl bg-white/90 border border-black/[0.06] p-4">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
                Engine 2 · Policy Engine Guardrails
              </p>
              <p className="text-xs font-semibold text-[#111115] mt-1">
                {analyzedReq.categorySlug === 'cybersecurity'
                  ? 'IT Security Head → Vice Chairman (Parallel Alert)'
                  : analyzedReq.categorySlug === 'grievance'
                    ? 'Grievance Officer → Vice Chairman'
                    : 'TG → Department HOD'}
              </p>
              <p className="text-[11px] text-zinc-600 mt-1">
                {respondentUserId
                  ? 'Conflict-of-Interest safeguard active: selected respondent will be excluded.'
                  : 'Authenticated human decision required at every stage.'}
              </p>
            </div>
          </div>

          {/* Clarifying Questions */}
          {analyzedReq.aiAnalysis.clarifyingQuestions.length > 0 ? (
            <div className="rounded-2xl bg-amber-50/70 border border-amber-200/70 p-4 space-y-3">
              <p className="text-xs font-semibold text-amber-900">
                Clarifying Questions (Helps avoid back-and-forth)
              </p>
              {analyzedReq.aiAnalysis.clarifyingQuestions.map((q) => (
                <div key={q}>
                  <label className="block text-[11px] font-medium text-zinc-700 mb-1">{q}</label>
                  <input
                    type="text"
                    value={clarificationAnswers[q] ?? ''}
                    onChange={(e) =>
                      setClarificationAnswers((prev) => ({ ...prev, [q]: e.target.value }))
                    }
                    placeholder="Your clarification..."
                    className="w-full rounded-xl bg-white border border-black/10 px-3 py-2 text-xs"
                  />
                </div>
              ))}
            </div>
          ) : null}

          {/* Editable Formal Draft */}
          <div className="space-y-3">
            <div>
              <label className="block text-[11px] font-semibold text-zinc-600 mb-1">
                Formal Subject Title
              </label>
              <input
                type="text"
                value={editedTitle}
                onChange={(e) => setEditedTitle(e.target.value)}
                className="w-full rounded-xl bg-white border border-black/10 px-3.5 py-2.5 text-xs font-medium text-[#111115]"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-zinc-600 mb-1">
                Formal Request Body (Editable)
              </label>
              <textarea
                rows={6}
                value={editedBody}
                onChange={(e) => setEditedBody(e.target.value)}
                className="w-full rounded-xl bg-white border border-black/10 px-3.5 py-2.5 text-xs text-[#111115]"
              />
            </div>
          </div>

          {/* Explicit Student Consent & Submit (SRS-F-032) */}
          <div className="flex flex-wrap items-center justify-between gap-4 pt-2 border-t border-black/[0.06]">
            <label className="flex items-center gap-2 text-xs text-zinc-700 cursor-pointer">
              <input
                type="checkbox"
                checked={studentConfirmed}
                onChange={(e) => setStudentConfirmed(e.target.checked)}
                className="accent-[#111115] w-4 h-4 rounded"
              />
              <span>I have reviewed and confirm this formal draft for submission.</span>
            </label>

            <button
              type="button"
              onClick={handleSubmit}
              className="rounded-full bg-[#111115] text-white px-6 py-2.5 text-xs font-medium hover:bg-zinc-800 transition shadow-sm"
            >
              Submit to Policy Engine
            </button>
          </div>
        </GlassCard>
      ) : null}
    </div>
  );
}
