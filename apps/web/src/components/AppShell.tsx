'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  Bell,
  CalendarClock,
  CheckSquare,
  FileText,
  LayoutGrid,
  PlusCircle,
  ShieldCheck,
  X,
} from 'lucide-react';
import { UserRole } from '@campus-connect/shared-types';
import { DEMO_PERSONAS, useAppStore } from '@/lib/store';

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { currentUser, switchPersona, notifications, markAllNotificationsRead, apiConnected } =
    useAppStore();
  const [notifOpen, setNotifOpen] = useState(false);
  const [personaOpen, setPersonaOpen] = useState(false);

  const isStudent = currentUser.roles.includes(UserRole.STUDENT);
  const isAdmin =
    currentUser.roles.includes(UserRole.IT_ADMIN) ||
    currentUser.roles.includes(UserRole.SUPER_ADMIN);
  const isAuthority = !isStudent && !isAdmin;

  const navItems = [
    { href: '/', label: 'Dashboard', icon: LayoutGrid },
    ...(isStudent ? [{ href: '/requests/new', label: 'New Request', icon: PlusCircle }] : []),
    ...(isAuthority || isAdmin
      ? [{ href: '/approvals', label: 'Approvals', icon: CheckSquare }]
      : []),
    { href: '/requests', label: 'Requests', icon: FileText },
    { href: '/appointments', label: 'Appointments', icon: CalendarClock },
    ...(isAdmin ? [{ href: '/admin', label: 'Admin', icon: ShieldCheck }] : []),
  ];

  const userNotifs = notifications.filter((n) => n.userId === currentUser.id);
  const unreadCount = userNotifs.filter((n) => !n.read).length;

  return (
    <div className="min-h-screen bg-[#141418] p-2 sm:p-4 md:p-6 flex justify-center">
      <div className="w-full max-w-[1320px] min-h-[calc(100vh-3rem)] rounded-[28px] cc-mesh-canvas border border-white/50 shadow-2xl overflow-hidden flex flex-col">
        {/* Top Floating Header matching Design Guide */}
        <header className="px-5 sm:px-8 pt-5 pb-3 flex flex-wrap items-center justify-between gap-4 relative z-30">
          {/* Left Brand */}
          <Link href="/" className="flex items-center gap-2.5 group">
            <span className="w-9 h-9 rounded-full bg-[#111115] text-white flex items-center justify-center font-bold text-xs tracking-tight shadow-sm group-hover:scale-105 transition">
              CC
            </span>
            <div className="hidden sm:block">
              <p className="text-sm font-semibold text-[#111115] leading-tight">CampusConnect</p>
              <p className="text-[10px] text-zinc-500 flex items-center gap-1">
                <span
                  className={`w-1.5 h-1.5 rounded-full ${apiConnected ? 'bg-emerald-500' : 'bg-violet-500'}`}
                />
                {apiConnected ? 'Live API' : 'Institutional Sandbox'}
              </p>
            </div>
          </Link>

          {/* Center Floating Dark Pill Navigation */}
          <nav
            aria-label="Primary Navigation"
            className="bg-[#111115] rounded-full p-1 flex items-center gap-0.5 shadow-[0_8px_24px_rgba(17,17,24,0.18)] overflow-x-auto max-w-full"
          >
            {navItems.map((item) => {
              const active =
                item.href === '/'
                  ? pathname === '/'
                  : pathname === item.href ||
                    (item.href !== '/requests/new' &&
                      pathname.startsWith(item.href) &&
                      !(item.href === '/requests' && pathname === '/requests/new'));
              const Icon = item.icon;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs sm:text-[13px] whitespace-nowrap transition ${
                    active
                      ? 'bg-white text-[#111115] font-medium shadow-sm'
                      : 'text-zinc-400 hover:text-white'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </nav>

          {/* Right Notification Bell & Profile / Persona Switcher */}
          <div className="flex items-center gap-2.5 relative">
            <button
              type="button"
              onClick={() => {
                setNotifOpen((v) => !v);
                setPersonaOpen(false);
              }}
              className="w-9 h-9 rounded-full bg-white/90 border border-black/[0.06] flex items-center justify-center text-[#111115] hover:bg-white transition relative shadow-sm"
              aria-label="Notifications"
            >
              <Bell className="w-4 h-4" />
              {unreadCount > 0 ? (
                <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-blue-500 ring-2 ring-white" />
              ) : null}
            </button>

            <button
              type="button"
              onClick={() => {
                setPersonaOpen((v) => !v);
                setNotifOpen(false);
              }}
              className="flex items-center gap-2 pl-1 pr-3 py-1 rounded-full bg-white/90 border border-black/[0.06] hover:bg-white transition shadow-sm"
            >
              <span className="w-7 h-7 rounded-full bg-[#111115] text-white text-[11px] font-semibold flex items-center justify-center">
                {currentUser.avatarInitials}
              </span>
              <span className="hidden md:inline text-xs font-medium text-[#111115]">
                {currentUser.fullName.split(' ')[0]}
              </span>
            </button>

            {/* Notifications Popover (Image 2 style) */}
            {notifOpen ? (
              <div className="absolute right-0 top-12 w-80 sm:w-96 rounded-[22px] bg-white/95 backdrop-blur-xl border border-black/[0.08] shadow-2xl p-5 z-50">
                <div className="flex items-center justify-between mb-4">
                  <h3 className="text-sm font-semibold text-[#111115]">Notifications</h3>
                  <button
                    type="button"
                    onClick={() => setNotifOpen(false)}
                    className="text-zinc-400 hover:text-zinc-700"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
                <div className="space-y-3 max-h-72 overflow-y-auto pr-1">
                  {userNotifs.length === 0 ? (
                    <p className="text-xs text-zinc-400 py-4 text-center">No notifications yet.</p>
                  ) : (
                    userNotifs.map((n) => (
                      <Link
                        key={n.id}
                        href={n.linkPath}
                        onClick={() => setNotifOpen(false)}
                        className="flex items-start gap-3 p-2.5 rounded-xl hover:bg-zinc-50 transition"
                      >
                        <div className="relative mt-0.5">
                          <span className="w-8 h-8 rounded-full bg-zinc-100 flex items-center justify-center text-zinc-700">
                            <Bell className="w-3.5 h-3.5" />
                          </span>
                          {!n.read ? (
                            <span className="absolute -top-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-blue-500 ring-2 ring-white" />
                          ) : null}
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="text-xs font-semibold text-[#111115]">{n.title}</p>
                          <p className="text-[11px] text-zinc-500 leading-snug mt-0.5">{n.body}</p>
                          <p className="text-[10px] text-zinc-400 mt-1">
                            {new Date(n.createdAt).toLocaleTimeString([], {
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </p>
                        </div>
                      </Link>
                    ))
                  )}
                </div>
                <div className="mt-4 pt-3 border-t border-black/[0.06] flex items-center justify-between">
                  <button
                    type="button"
                    onClick={markAllNotificationsRead}
                    className="text-xs font-medium text-[#111115] hover:underline mx-auto"
                  >
                    Clear All
                  </button>
                </div>
              </div>
            ) : null}

            {/* Profile & Role Switcher Popover */}
            {personaOpen ? (
              <div className="absolute right-0 top-12 w-80 rounded-[22px] bg-white/95 backdrop-blur-xl border border-black/[0.08] shadow-2xl p-4 z-50">
                <div className="flex items-center justify-between pb-3 border-b border-black/[0.06]">
                  <div>
                    <p className="text-xs font-semibold text-[#111115]">{currentUser.fullName}</p>
                    <p className="text-[11px] text-zinc-500">{currentUser.roles.join(' · ')}</p>
                  </div>
                  <Link
                    href="/profile"
                    onClick={() => setPersonaOpen(false)}
                    className="text-[11px] font-medium px-3 py-1 rounded-full bg-[#111115] text-white"
                  >
                    Profile
                  </Link>
                </div>
                <p className="text-[10px] uppercase tracking-wider font-semibold text-zinc-400 mt-3 mb-2">
                  Switch Institutional Persona
                </p>
                <div className="space-y-1 max-h-64 overflow-y-auto">
                  {DEMO_PERSONAS.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => {
                        switchPersona(p.id);
                        setPersonaOpen(false);
                      }}
                      className={`w-full text-left px-2.5 py-2 rounded-xl flex items-center gap-2.5 transition ${
                        p.id === currentUser.id ? 'bg-[#111115] text-white' : 'hover:bg-zinc-100 text-[#111115]'
                      }`}
                    >
                      <span
                        className={`w-7 h-7 rounded-full text-[10px] font-bold flex items-center justify-center shrink-0 ${
                          p.id === currentUser.id
                            ? 'bg-white text-[#111115]'
                            : 'bg-zinc-200 text-zinc-800'
                        }`}
                      >
                        {p.avatarInitials}
                      </span>
                      <div className="min-w-0">
                        <p className="text-xs font-medium truncate">{p.fullName}</p>
                        <p
                          className={`text-[10px] truncate ${
                            p.id === currentUser.id ? 'text-zinc-300' : 'text-zinc-500'
                          }`}
                        >
                          {p.roles[0]}
                        </p>
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            ) : null}
          </div>
        </header>

        {/* Main Content */}
        <main className="flex-1 px-5 sm:px-8 pb-8 pt-2">{children}</main>
      </div>
    </div>
  );
}
