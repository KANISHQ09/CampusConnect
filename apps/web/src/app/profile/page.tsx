'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, Building2, KeyRound, Lock, LogOut, Mail, ShieldCheck, User, X } from 'lucide-react';
import { GlassCard } from '@campus-connect/ui';
import { useAppStore } from '@/lib/store';

export default function ProfilePage() {
  const { currentUser, showToast } = useAppStore();
  const [pwdOpen, setPwdOpen] = useState(false);
  const [currPwd, setCurrPwd] = useState('');
  const [newPwd, setNewPwd] = useState('');
  const [repPwd, setRepPwd] = useState('');

  const handleSavePwd = (e: React.FormEvent) => {
    e.preventDefault();
    if (newPwd.length < 10 || newPwd !== repPwd) {
      showToast('error', 'Something went wrong', 'Passwords must match and be at least 10 characters.');
      return;
    }
    setPwdOpen(false);
    setCurrPwd('');
    setNewPwd('');
    setRepPwd('');
    showToast('success', 'Success', 'The changes have been saved successfully.');
  };

  return (
    <div className="max-w-lg mx-auto py-4">
      <GlassCard className="p-6 space-y-6">
        <div className="flex items-center justify-between">
          <Link
            href="/"
            className="inline-flex items-center gap-2 text-sm font-semibold text-[#111115]"
          >
            <ArrowLeft className="w-4 h-4" /> Profile
          </Link>
          <span className="text-[11px] font-medium px-2.5 py-1 rounded-full bg-white border border-black/[0.06] text-zinc-600">
            DPDP Verified
          </span>
        </div>

        {/* User Avatar & Institutional Handle (Image 2 Profile Card) */}
        <div className="flex items-center gap-4">
          <span className="w-16 h-16 rounded-full bg-[#111115] text-white text-xl font-bold flex items-center justify-center shadow-md">
            {currentUser.avatarInitials}
          </span>
          <div>
            <h1 className="text-xl font-semibold text-[#111115]">{currentUser.fullName}</h1>
            <p className="text-xs text-blue-600 font-medium">
              campusconnect.edu.in/{currentUser.registrationNumber.toLowerCase()}
            </p>
            <div className="flex flex-wrap items-center gap-3 mt-1.5 text-[11px] text-zinc-500">
              <span className="inline-flex items-center gap-1">
                <Mail className="w-3 h-3" /> {currentUser.email}
              </span>
            </div>
          </div>
        </div>

        {/* Institutional & Hierarchy Info Card (Image 2 grouped info list) */}
        <div>
          <p className="text-xs font-semibold text-[#111115] mb-2">Institutional & Hierarchy</p>
          <div className="rounded-2xl bg-white/95 border border-black/[0.05] divide-y divide-black/[0.04]">
            <div className="flex items-center justify-between px-4 py-3 text-xs">
              <span className="text-zinc-500 flex items-center gap-2">
                <Building2 className="w-3.5 h-3.5" /> Department
              </span>
              <span className="font-medium text-[#111115]">{currentUser.departmentName}</span>
            </div>
            <div className="flex items-center justify-between px-4 py-3 text-xs">
              <span className="text-zinc-500 flex items-center gap-2">
                <User className="w-3.5 h-3.5" /> Registration ID
              </span>
              <span className="font-medium text-[#111115]">{currentUser.registrationNumber}</span>
            </div>
            <div className="flex items-center justify-between px-4 py-3 text-xs">
              <span className="text-zinc-500 flex items-center gap-2">
                <ShieldCheck className="w-3.5 h-3.5" /> Active Roles
              </span>
              <span className="font-medium text-[#111115]">{currentUser.roles.join(', ')}</span>
            </div>
            <div className="px-4 py-3 text-xs">
              <span className="text-zinc-500 block mb-1">Reporting Escalation Chain</span>
              <span className="font-medium text-[#111115]">{currentUser.reportingChainLabel}</span>
            </div>
          </div>
        </div>

        {/* Security & Password Card (Image 2 Password row) */}
        <div>
          <p className="text-xs font-semibold text-[#111115] mb-2">Security & MFA</p>
          <div className="rounded-2xl bg-white/95 border border-black/[0.05] px-4 py-3 flex items-center justify-between text-xs">
            <span className="text-zinc-500 flex items-center gap-2">
              <Lock className="w-3.5 h-3.5" /> Password · TOTP MFA{' '}
              {currentUser.mfaEnabled ? '(Enabled)' : '(Optional)'}
            </span>
            <button
              type="button"
              onClick={() => setPwdOpen(true)}
              className="font-medium text-[#111115] hover:underline"
            >
              Change Password
            </button>
          </div>
        </div>

        <div className="flex items-center justify-between pt-2">
          <span className="text-[11px] text-zinc-400 flex items-center gap-1">
            <KeyRound className="w-3 h-3" /> Argon2id + Rotating Refresh
          </span>
          <button
            type="button"
            onClick={() => showToast('success', 'Session Active', 'Switch personas anytime via top-right menu.')}
            className="inline-flex items-center gap-1.5 rounded-full bg-[#111115] text-white px-5 py-2 text-xs font-medium"
          >
            <LogOut className="w-3.5 h-3.5" /> Log Out
          </button>
        </div>
      </GlassCard>

      {/* Change Password Modal (exact match to Image 2 Change Password card) */}
      {pwdOpen ? (
        <div className="fixed inset-0 bg-black/40 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <form
            onSubmit={handleSavePwd}
            className="w-full max-w-sm rounded-[24px] bg-white border border-black/[0.08] shadow-2xl p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-[#111115]">Change Password</h3>
              <button
                type="button"
                onClick={() => setPwdOpen(false)}
                className="text-zinc-400 hover:text-zinc-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div>
              <label className="block text-[10px] font-medium text-zinc-500 mb-1">
                Current Password
              </label>
              <input
                type="password"
                value={currPwd}
                onChange={(e) => setCurrPwd(e.target.value)}
                placeholder="Enter Current Password"
                className="w-full rounded-xl border border-black/10 px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="block text-[10px] font-medium text-zinc-500 mb-1">
                New Password
              </label>
              <input
                type="password"
                value={newPwd}
                onChange={(e) => setNewPwd(e.target.value)}
                placeholder="Enter New Password"
                className="w-full rounded-xl border border-black/10 px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="block text-[10px] font-medium text-zinc-500 mb-1">
                Repeat Password
              </label>
              <input
                type="password"
                value={repPwd}
                onChange={(e) => setRepPwd(e.target.value)}
                placeholder="Repeat Your New Password"
                className="w-full rounded-xl border border-black/10 px-3 py-2 text-xs"
              />
            </div>
            <div className="grid grid-cols-2 gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setPwdOpen(false)}
                className="rounded-full border border-black/15 py-2 text-xs font-medium text-[#111115]"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-full bg-[#111115] text-white py-2 text-xs font-medium"
              >
                Save
              </button>
            </div>
          </form>
        </div>
      ) : null}
    </div>
  );
}
