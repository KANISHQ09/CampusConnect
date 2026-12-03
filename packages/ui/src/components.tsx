import React from 'react';
import { CheckCircle2, AlertCircle, X } from 'lucide-react';

export function GlassCard({
  children,
  className = '',
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={`rounded-[22px] border border-black/[0.06] bg-white/80 backdrop-blur-md shadow-[0_6px_28px_rgba(17,17,24,0.04)] ${className}`}
    >
      {children}
    </div>
  );
}

const STATUS_STYLES: Record<string, string> = {
  APPROVED: 'bg-emerald-100/90 text-emerald-700 border-emerald-200/70',
  RESOLVED: 'bg-emerald-100/90 text-emerald-700 border-emerald-200/70',
  CONFIRMED: 'bg-emerald-100/90 text-emerald-700 border-emerald-200/70',
  PUBLISHED: 'bg-emerald-100/90 text-emerald-700 border-emerald-200/70',
  PENDING: 'bg-amber-100/90 text-amber-700 border-amber-200/70',
  AWAITING_APPROVAL: 'bg-amber-100/90 text-amber-700 border-amber-200/70',
  NEEDS_CLARIFICATION: 'bg-amber-100/90 text-amber-700 border-amber-200/70',
  PROPOSED: 'bg-amber-100/90 text-amber-700 border-amber-200/70',
  UNDER_REVIEW: 'bg-sky-100/90 text-sky-700 border-sky-200/70',
  APPOINTMENT_PENDING: 'bg-sky-100/90 text-sky-700 border-sky-200/70',
  APPOINTMENT_SCHEDULED: 'bg-indigo-100/90 text-indigo-700 border-indigo-200/70',
  IN_PROGRESS: 'bg-sky-100/90 text-sky-700 border-sky-200/70',
  READY_FOR_SUBMISSION: 'bg-violet-100/90 text-violet-700 border-violet-200/70',
  REJECTED: 'bg-rose-100/90 text-rose-700 border-rose-200/70',
  CANCELLED: 'bg-rose-100/90 text-rose-700 border-rose-200/70',
  CRITICAL: 'bg-rose-100 text-rose-700 border-rose-200',
  HIGH: 'bg-orange-100 text-orange-700 border-orange-200',
  MEDIUM: 'bg-amber-100 text-amber-700 border-amber-200',
  LOW: 'bg-zinc-100 text-zinc-600 border-zinc-200',
  DRAFT: 'bg-zinc-100 text-zinc-600 border-zinc-200',
  CLOSED: 'bg-zinc-100 text-zinc-600 border-zinc-200',
};

export function StatusPill({ status, label }: { status: string; label?: string }) {
  const style = STATUS_STYLES[status] ?? 'bg-zinc-100 text-zinc-700 border-zinc-200';
  const text = label ?? status.replace(/_/g, ' ');
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-medium capitalize tracking-tight ${style}`}
    >
      {text.toLowerCase()}
    </span>
  );
}

export function ProgressRing({
  percent,
  size = 36,
}: {
  percent: number;
  size?: number;
}) {
  const stroke = 3;
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const clamped = Math.max(0, Math.min(100, percent));
  const offset = circumference - (clamped / 100) * circumference;

  return (
    <div className="relative inline-flex items-center justify-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="rgba(17,17,24,0.1)"
          strokeWidth={stroke}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="#111115"
          strokeWidth={stroke}
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          strokeLinecap="round"
        />
      </svg>
      <span className="absolute text-[9px] font-semibold text-[#111115]">{clamped}%</span>
    </div>
  );
}

export function KpiStatCard({
  title,
  value,
  badge,
  icon,
}: {
  title: string;
  value: string | number;
  badge?: string;
  icon: React.ReactNode;
}) {
  return (
    <GlassCard className="p-5 flex flex-col justify-between min-h-[118px]">
      <div className="flex items-center justify-between">
        <span className="text-xs font-medium text-zinc-500">{title}</span>
        <span className="w-7 h-7 rounded-full bg-[#111115] text-white flex items-center justify-center">
          {icon}
        </span>
      </div>
      <div className="mt-4 flex items-baseline gap-2.5">
        <span className="text-[28px] leading-none font-bold tracking-tight text-[#111115]">
          {value}
        </span>
        {badge ? (
          <span className="inline-flex items-center rounded-full bg-[#111115] text-white px-2 py-0.5 text-[10px] font-semibold">
            {badge}
          </span>
        ) : null}
      </div>
    </GlassCard>
  );
}

export function ToastBanner({
  type,
  title,
  message,
  onClose,
}: {
  type: 'success' | 'error';
  title: string;
  message: string;
  onClose?: () => void;
}) {
  return (
    <div className="flex items-center gap-3 rounded-2xl border border-black/[0.08] bg-white/95 backdrop-blur-md px-4 py-3 shadow-lg max-w-sm">
      {type === 'success' ? (
        <span className="w-8 h-8 rounded-full bg-emerald-500 text-white flex items-center justify-center shrink-0">
          <CheckCircle2 className="w-4 h-4" />
        </span>
      ) : (
        <span className="w-8 h-8 rounded-full bg-orange-500 text-white flex items-center justify-center shrink-0">
          <AlertCircle className="w-4 h-4" />
        </span>
      )}
      <div className="min-w-0 flex-1">
        <p className="text-xs font-semibold text-[#111115]">{title}</p>
        <p className="text-[11px] text-zinc-500 truncate">{message}</p>
      </div>
      {onClose ? (
        <button
          type="button"
          onClick={onClose}
          className="text-zinc-400 hover:text-zinc-700 p-1"
          aria-label="Dismiss notification"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      ) : null}
    </div>
  );
}
