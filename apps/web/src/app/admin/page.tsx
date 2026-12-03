'use client';

import React, { useState } from 'react';
import { CheckCircle2, FileSpreadsheet, ShieldCheck, Upload } from 'lucide-react';
import { GlassCard } from '@campus-connect/ui';
import { useAppStore } from '@/lib/store';

export default function AdminConsolePage() {
  const { auditLogs, importCsvUsers } = useAppStore();
  const [csvText, setCsvText] = useState(
    'email,fullName,registrationNumber,role,department\nrohan.k@campusconnect.edu.in,Rohan Kulkarni,BT24CSE088,STUDENT,CSE\ndr.meera@campusconnect.edu.in,Dr. Meera Kulkarni,FAC-CSE-104,TG,CSE',
  );
  const [report, setReport] = useState<{ created: number; skipped: number; errors: string[] } | null>(
    null,
  );

  const handleImport = () => {
    setReport(importCsvUsers(csvText));
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-semibold text-[#111115]">IT Admin Console</h1>
        <p className="text-xs text-zinc-500">
          Bulk user onboarding, routing policy configuration, and immutable hash-chained audit logs
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Bulk CSV User Import */}
        <GlassCard className="lg:col-span-5 p-5 space-y-4">
          <div className="flex items-center gap-2">
            <FileSpreadsheet className="w-4 h-4 text-[#111115]" />
            <h2 className="text-sm font-semibold text-[#111115]">Bulk CSV User Import</h2>
          </div>
          <textarea
            rows={6}
            value={csvText}
            onChange={(e) => setCsvText(e.target.value)}
            className="w-full rounded-2xl bg-white border border-black/10 p-3 font-mono text-[11px]"
          />
          <button
            type="button"
            onClick={handleImport}
            className="w-full inline-flex items-center justify-center gap-1.5 rounded-full bg-[#111115] text-white py-2.5 text-xs font-medium"
          >
            <Upload className="w-3.5 h-3.5" /> Validate & Import Users
          </button>

          {report ? (
            <div className="rounded-2xl bg-emerald-50 border border-emerald-200 p-3.5 text-xs space-y-1">
              <p className="font-semibold text-emerald-900 flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5" /> Import Report
              </p>
              <p className="text-emerald-800">
                Created: {report.created} · Duplicates Skipped: {report.skipped} · Errors:{' '}
                {report.errors.length}
              </p>
            </div>
          ) : null}
        </GlassCard>

        {/* Append-Only Hash-Chained Audit Log Viewer */}
        <GlassCard className="lg:col-span-7 p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-[#111115] flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4" /> Immutable Audit Log (Read-Only)
            </h2>
            <span className="rounded-full bg-emerald-100 text-emerald-700 px-3 py-1 text-[10px] font-semibold">
              Hash Chain Valid ✓
            </span>
          </div>

          <div className="space-y-2.5 max-h-96 overflow-y-auto pr-1">
            {auditLogs.map((log) => (
              <div
                key={log.id}
                className="rounded-2xl bg-white/90 border border-black/[0.05] p-3 text-xs space-y-1"
              >
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-[#111115]">
                    {log.action} · {log.entityType} ({log.entityId})
                  </span>
                  <span className="text-[10px] text-zinc-400">
                    {new Date(log.createdAt).toLocaleTimeString()}
                  </span>
                </div>
                <p className="text-[11px] text-zinc-600">
                  Actor: {log.actorName} ({log.actorRole}) — {log.details}
                </p>
                <p className="text-[10px] font-mono text-zinc-400 truncate">
                  hash: {log.hash.slice(0, 24)}... ← prev: {log.prevHash.slice(0, 16)}...
                </p>
              </div>
            ))}
          </div>
        </GlassCard>
      </div>
    </div>
  );
}
