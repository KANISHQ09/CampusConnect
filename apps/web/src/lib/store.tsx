'use client';

import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import {
  ApprovalDecision,
  ApprovalStepStatus,
  AppointmentStatus,
  CommentVisibility,
  ConfidentialityLevel,
  MeetingType,
  PriorityLevel,
  RequestStatus,
  UserRole,
} from '@campus-connect/shared-types';
import { CampusConnectClient } from '@campus-connect/api-client';
import { ToastBanner } from '@campus-connect/ui';

export interface PersonaUser {
  id: string;
  email: string;
  fullName: string;
  registrationNumber: string;
  departmentCode: string;
  departmentName: string;
  roles: UserRole[];
  mfaEnabled: boolean;
  avatarInitials: string;
  reportingChainLabel: string;
}

export interface UiRequestItem {
  id: string;
  trackingId: string;
  studentId: string;
  studentName: string;
  title: string;
  originalDescription: string;
  formalBody: string;
  categorySlug: string;
  categoryName: string;
  status: RequestStatus;
  priority: PriorityLevel;
  confidentiality: ConfidentialityLevel;
  requestedAuthorityRole?: UserRole | null;
  respondentUserId?: string | null;
  draftConfirmedByStudent: boolean;
  draftVersion: number;
  aiAnalysis?: {
    summary: string;
    extractedFacts: string[];
    missingInformation: string[];
    clarifyingQuestions: string[];
    recommendedAuthorityRole: UserRole;
    routingReasoning: string;
    confidenceScore: number;
    riskFlags: string[];
    executiveThreeLine: string;
  };
  steps: Array<{
    id: string;
    stageOrder: number;
    stageName: string;
    assignedUserId: string;
    assignedUserName: string;
    assignedRole: UserRole;
    status: ApprovalStepStatus;
    active: boolean;
    decision?: ApprovalDecision | null;
    remarks?: string | null;
    version: number;
    dueAt: string;
    decidedAt?: string | null;
    coiBypassed?: boolean;
  }>;
  timeline: Array<{
    id: string;
    title: string;
    description: string;
    actorName?: string;
    visibility: CommentVisibility;
    createdAt: string;
  }>;
  comments: Array<{
    id: string;
    authorName: string;
    authorRole: UserRole;
    body: string;
    visibility: CommentVisibility;
    createdAt: string;
  }>;
  attachments: Array<{
    id: string;
    fileName: string;
    sizeBytes: number;
    scanStatus: 'CLEAN' | 'PENDING';
  }>;
  createdAt: string;
  updatedAt: string;
}

export interface UiSlot {
  id: string;
  authorityId: string;
  authorityName: string;
  authorityRole: UserRole;
  startTime: string;
  endTime: string;
  meetingType: MeetingType;
  locationOrLink: string;
  isBooked: boolean;
}

export interface UiAppointment {
  id: string;
  requestId: string;
  trackingId: string;
  requestTitle: string;
  authorityId: string;
  authorityName: string;
  studentId: string;
  studentName: string;
  slotId: string;
  startTime: string;
  endTime: string;
  meetingType: MeetingType;
  locationOrLink: string;
  status: AppointmentStatus;
  notes?: string;
}

export interface UiNotification {
  id: string;
  userId: string;
  title: string;
  body: string;
  priority: 'CRITICAL' | 'NORMAL';
  read: boolean;
  createdAt: string;
  linkPath: string;
}

export interface UiAuditEntry {
  id: string;
  actorName: string;
  actorRole: string;
  entityType: string;
  entityId: string;
  action: string;
  details: string;
  prevHash: string;
  hash: string;
  createdAt: string;
}

export const DEMO_PERSONAS: PersonaUser[] = [
  {
    id: 'u-aarav',
    email: 'aarav.sharma@campusconnect.edu.in',
    fullName: 'Aarav Sharma',
    registrationNumber: 'BT24CSE042',
    departmentCode: 'CSE',
    departmentName: 'Computer Science & Engineering',
    roles: [UserRole.STUDENT],
    mfaEnabled: false,
    avatarInitials: 'AS',
    reportingChainLabel: 'Aarav → Dr. Meera (TG) → Prof. Rao (HOD) → Dr. Deshmukh (VC)',
  },
  {
    id: 'u-meera',
    email: 'dr.meera@campusconnect.edu.in',
    fullName: 'Dr. Meera Kulkarni',
    registrationNumber: 'FAC-CSE-104',
    departmentCode: 'CSE',
    departmentName: 'Computer Science & Engineering',
    roles: [UserRole.TG, UserRole.FACULTY],
    mfaEnabled: true,
    avatarInitials: 'MK',
    reportingChainLabel: 'Dr. Meera (TG) → Prof. Rao (HOD) → Dr. Deshmukh (VC)',
  },
  {
    id: 'u-rao',
    email: 'prof.rao@campusconnect.edu.in',
    fullName: 'Prof. Arvind Rao',
    registrationNumber: 'HOD-CSE-001',
    departmentCode: 'CSE',
    departmentName: 'Computer Science & Engineering',
    roles: [UserRole.HOD, UserRole.FACULTY],
    mfaEnabled: true,
    avatarInitials: 'AR',
    reportingChainLabel: 'Prof. Rao (HOD) → Dr. Deshmukh (VC) → Chairman',
  },
  {
    id: 'u-vikram',
    email: 'vikram.sec@campusconnect.edu.in',
    fullName: 'Vikram Menon',
    registrationNumber: 'SEC-001',
    departmentCode: 'IT',
    departmentName: 'IT Security Operations',
    roles: [UserRole.IT_SECURITY_HEAD],
    mfaEnabled: true,
    avatarInitials: 'VM',
    reportingChainLabel: 'Specialist Security Authority → Vice Chairman',
  },
  {
    id: 'u-ananya',
    email: 'ananya.grievance@campusconnect.edu.in',
    fullName: 'Ananya Verma',
    registrationNumber: 'GRV-001',
    departmentCode: 'IT',
    departmentName: 'Student Welfare & Grievance Cell',
    roles: [UserRole.GRIEVANCE_OFFICER],
    mfaEnabled: true,
    avatarInitials: 'AV',
    reportingChainLabel: 'Specialist Grievance Authority → Vice Chairman',
  },
  {
    id: 'u-vc',
    email: 'vc@campusconnect.edu.in',
    fullName: 'Dr. S. Deshmukh',
    registrationNumber: 'EXEC-VC-01',
    departmentCode: 'EXEC',
    departmentName: 'Office of the Vice Chairman',
    roles: [UserRole.VICE_CHAIRMAN],
    mfaEnabled: true,
    avatarInitials: 'SD',
    reportingChainLabel: 'Vice Chairman → Chairman',
  },
  {
    id: 'u-nisha',
    email: 'nisha.admin@campusconnect.edu.in',
    fullName: 'Nisha Patel',
    registrationNumber: 'ADM-001',
    departmentCode: 'IT',
    departmentName: 'Institutional IT Administration',
    roles: [UserRole.IT_ADMIN],
    mfaEnabled: true,
    avatarInitials: 'NP',
    reportingChainLabel: 'IT Admin (Configuration & Audit — Read Only)',
  },
];

const INITIAL_REQUESTS: UiRequestItem[] = [
  {
    id: 'req-101',
    trackingId: 'CC-2026-8F21A9',
    studentId: 'u-aarav',
    studentName: 'Aarav Sharma',
    title: 'Confidential Report: Unauthenticated Student Transcript Endpoint on ERP Portal',
    originalDescription:
      'While checking my semester marks on the college ERP portal, I noticed changing the roll number parameter in the URL displays other students personal data and phone numbers without authentication.',
    formalBody:
      'Respected Authority,\n\nI am reporting a critical data exposure vulnerability observed in the institutional ERP marks portal. Changing the student identifier parameter exposes other students’ academic records and contact numbers without authorization.\n\nRequesting urgent containment by IT Security Head and a confidential briefing with the Vice Chairman.',
    categorySlug: 'cybersecurity',
    categoryName: 'Cybersecurity & Data Exposure',
    status: RequestStatus.AWAITING_APPROVAL,
    priority: PriorityLevel.CRITICAL,
    confidentiality: ConfidentialityLevel.CONFIDENTIAL,
    requestedAuthorityRole: UserRole.VICE_CHAIRMAN,
    draftConfirmedByStudent: true,
    draftVersion: 2,
    aiAnalysis: {
      summary:
        'Potential IDOR vulnerability in institutional ERP student marks endpoint exposing personal student records.',
      extractedFacts: [
        'Observed on college ERP marks portal',
        'Parameter manipulation exposes other students’ academic & phone data',
        'No authentication check enforced on target endpoint',
      ],
      missingInformation: [],
      clarifyingQuestions: [],
      recommendedAuthorityRole: UserRole.IT_SECURITY_HEAD,
      routingReasoning:
        'Detected data exposure / ERP vulnerability; advisory route recommends immediate IT Security Head triage followed by Vice Chairman review.',
      confidenceScore: 0.96,
      riskFlags: ['SECURITY_VULNERABILITY', 'DPDP_EXPOSURE_RISK'],
      executiveThreeLine:
        'Student Aarav Sharma reported an IDOR data exposure in the ERP marks portal allowing unauthenticated viewing of peer student records. Deterministic risk rules elevated priority to CRITICAL and set confidentiality to CONFIDENTIAL. Immediate IT Security triage is active.',
    },
    steps: [
      {
        id: 'step-101-1',
        stageOrder: 1,
        stageName: 'IT Security Triage & Verification',
        assignedUserId: 'u-vikram',
        assignedUserName: 'Vikram Menon',
        assignedRole: UserRole.IT_SECURITY_HEAD,
        status: ApprovalStepStatus.PENDING,
        active: true,
        version: 1,
        dueAt: new Date(Date.now() + 45 * 60 * 1000).toISOString(),
      },
      {
        id: 'step-101-2',
        stageOrder: 2,
        stageName: 'Executive Security Review (VC)',
        assignedUserId: 'u-vc',
        assignedUserName: 'Dr. S. Deshmukh',
        assignedRole: UserRole.VICE_CHAIRMAN,
        status: ApprovalStepStatus.PENDING,
        active: false,
        version: 1,
        dueAt: new Date(Date.now() + 12 * 3600 * 1000).toISOString(),
      },
    ],
    timeline: [
      {
        id: 'tl-1',
        title: 'Request Submitted',
        description: 'Aarav Sharma confirmed formal draft v2 and submitted for policy routing.',
        actorName: 'Aarav Sharma',
        visibility: CommentVisibility.STUDENT_VISIBLE,
        createdAt: new Date(Date.now() - 25 * 60 * 1000).toISOString(),
      },
      {
        id: 'tl-2',
        title: 'Workflow & Parallel Security Alert',
        description:
          'Policy Engine assigned 2 stages (IT Security Head → VC) and dispatched immediate awareness alerts.',
        actorName: 'Policy Engine',
        visibility: CommentVisibility.STUDENT_VISIBLE,
        createdAt: new Date(Date.now() - 24 * 60 * 1000).toISOString(),
      },
    ],
    comments: [
      {
        id: 'c-1',
        authorName: 'Vikram Menon',
        authorRole: UserRole.IT_SECURITY_HEAD,
        body: 'Internal SOC note: Replicating in staging environment; WAF rule queued.',
        visibility: CommentVisibility.INTERNAL,
        createdAt: new Date(Date.now() - 10 * 60 * 1000).toISOString(),
      },
    ],
    attachments: [
      {
        id: 'att-1',
        fileName: 'redacted_erp_headers.pdf',
        sizeBytes: 245120,
        scanStatus: 'CLEAN',
      },
    ],
    createdAt: new Date(Date.now() - 40 * 60 * 1000).toISOString(),
    updatedAt: new Date(Date.now() - 10 * 60 * 1000).toISOString(),
  },
  {
    id: 'req-102',
    trackingId: 'CC-2026-4B90C2',
    studentId: 'u-aarav',
    studentName: 'Aarav Sharma',
    title: 'Medical Attendance Condonation for National Hackathon Participation',
    originalDescription:
      'I missed 4 days of CSE lab classes while representing the institute at Smart India Hackathon finals in Bengaluru. Attaching official OD letter.',
    formalBody:
      'Respected Authority,\n\nI kindly request attendance condonation for 4 instructional days during my representation of the institute at Smart India Hackathon Finals.\n\nOfficial participation certificate and travel logs are attached.',
    categorySlug: 'academic',
    categoryName: 'Academic & Attendance',
    status: RequestStatus.APPOINTMENT_PENDING,
    priority: PriorityLevel.MEDIUM,
    confidentiality: ConfidentialityLevel.PUBLIC,
    draftConfirmedByStudent: true,
    draftVersion: 1,
    aiAnalysis: {
      summary: 'Attendance condonation request for 4 days of official Smart India Hackathon representation.',
      extractedFacts: ['4 lab days missed', 'Smart India Hackathon Finals', 'OD letter attached'],
      missingInformation: [],
      clarifyingQuestions: [],
      recommendedAuthorityRole: UserRole.TG,
      routingReasoning: 'Standard academic request routed via Student → TG → HOD hierarchy.',
      confidenceScore: 0.91,
      riskFlags: [],
      executiveThreeLine:
        'Student Aarav Sharma requested 4-day attendance condonation for Smart India Hackathon Finals. Both TG (Dr. Meera) and HOD (Prof. Rao) approved with verified OD certificate. Ready for brief sign-off appointment.',
    },
    steps: [
      {
        id: 'step-102-1',
        stageOrder: 1,
        stageName: 'Teacher Guardian Review',
        assignedUserId: 'u-meera',
        assignedUserName: 'Dr. Meera Kulkarni',
        assignedRole: UserRole.TG,
        status: ApprovalStepStatus.APPROVED,
        active: false,
        decision: ApprovalDecision.APPROVE,
        remarks: 'Verified hackathon selection letter. Recommended for HOD approval.',
        version: 2,
        dueAt: new Date(Date.now() + 20 * 3600 * 1000).toISOString(),
        decidedAt: new Date(Date.now() - 4 * 3600 * 1000).toISOString(),
      },
      {
        id: 'step-102-2',
        stageOrder: 2,
        stageName: 'Department HOD Approval',
        assignedUserId: 'u-rao',
        assignedUserName: 'Prof. Arvind Rao',
        assignedRole: UserRole.HOD,
        status: ApprovalStepStatus.APPROVED,
        active: false,
        decision: ApprovalDecision.APPROVE,
        remarks: 'Approved. Please book a slot to collect signed condonation slip.',
        version: 2,
        dueAt: new Date(Date.now() + 40 * 3600 * 1000).toISOString(),
        decidedAt: new Date(Date.now() - 1 * 3600 * 1000).toISOString(),
      },
    ],
    timeline: [
      {
        id: 'tl-102-1',
        title: 'Teacher Guardian Review: APPROVE',
        description: 'Dr. Meera Kulkarni approved Stage 1.',
        actorName: 'Dr. Meera Kulkarni',
        visibility: CommentVisibility.STUDENT_VISIBLE,
        createdAt: new Date(Date.now() - 4 * 3600 * 1000).toISOString(),
      },
      {
        id: 'tl-102-2',
        title: 'Department HOD Approval: APPROVE',
        description: 'Prof. Arvind Rao approved Stage 2. Appointment booking unlocked.',
        actorName: 'Prof. Arvind Rao',
        visibility: CommentVisibility.STUDENT_VISIBLE,
        createdAt: new Date(Date.now() - 1 * 3600 * 1000).toISOString(),
      },
    ],
    comments: [],
    attachments: [],
    createdAt: new Date(Date.now() - 26 * 3600 * 1000).toISOString(),
    updatedAt: new Date(Date.now() - 1 * 3600 * 1000).toISOString(),
  },
  {
    id: 'req-103',
    trackingId: 'CC-2026-7C31E4',
    studentId: 'u-aarav',
    studentName: 'Aarav Sharma',
    title: 'Request for GPU Lab Access Extension for Final Year Capstone',
    originalDescription: 'Need extended evening lab access for CSE AI capstone training.',
    formalBody:
      'Respected Authority,\n\nRequesting extended evening access to the CSE GPU cluster lab from 6 PM to 9 PM for final-year capstone model evaluation.',
    categorySlug: 'academic',
    categoryName: 'Academic & Attendance',
    status: RequestStatus.AWAITING_APPROVAL,
    priority: PriorityLevel.MEDIUM,
    confidentiality: ConfidentialityLevel.PUBLIC,
    draftConfirmedByStudent: true,
    draftVersion: 1,
    steps: [
      {
        id: 'step-103-1',
        stageOrder: 1,
        stageName: 'Teacher Guardian Review',
        assignedUserId: 'u-meera',
        assignedUserName: 'Dr. Meera Kulkarni',
        assignedRole: UserRole.TG,
        status: ApprovalStepStatus.PENDING,
        active: true,
        version: 1,
        dueAt: new Date(Date.now() + 14 * 3600 * 1000).toISOString(),
      },
      {
        id: 'step-103-2',
        stageOrder: 2,
        stageName: 'Department HOD Approval',
        assignedUserId: 'u-rao',
        assignedUserName: 'Prof. Arvind Rao',
        assignedRole: UserRole.HOD,
        status: ApprovalStepStatus.PENDING,
        active: false,
        version: 1,
        dueAt: new Date(Date.now() + 48 * 3600 * 1000).toISOString(),
      },
    ],
    timeline: [
      {
        id: 'tl-103-1',
        title: 'Request Submitted',
        description: 'Submitted to Dr. Meera Kulkarni (TG).',
        actorName: 'Aarav Sharma',
        visibility: CommentVisibility.STUDENT_VISIBLE,
        createdAt: new Date(Date.now() - 2 * 3600 * 1000).toISOString(),
      },
    ],
    comments: [],
    attachments: [],
    createdAt: new Date(Date.now() - 2 * 3600 * 1000).toISOString(),
    updatedAt: new Date(Date.now() - 2 * 3600 * 1000).toISOString(),
  },
];

const INITIAL_SLOTS: UiSlot[] = [
  {
    id: 'slot-1',
    authorityId: 'u-vc',
    authorityName: 'Dr. S. Deshmukh',
    authorityRole: UserRole.VICE_CHAIRMAN,
    startTime: new Date(Date.now() + 24 * 3600 * 1000).toISOString(),
    endTime: new Date(Date.now() + 24.5 * 3600 * 1000).toISOString(),
    meetingType: MeetingType.IN_PERSON,
    locationOrLink: 'VC Chamber, Admin Block 3rd Floor',
    isBooked: false,
  },
  {
    id: 'slot-2',
    authorityId: 'u-vc',
    authorityName: 'Dr. S. Deshmukh',
    authorityRole: UserRole.VICE_CHAIRMAN,
    startTime: new Date(Date.now() + 26 * 3600 * 1000).toISOString(),
    endTime: new Date(Date.now() + 26.5 * 3600 * 1000).toISOString(),
    meetingType: MeetingType.ONLINE,
    locationOrLink: 'https://meet.campusconnect.edu.in/vc-briefing',
    isBooked: false,
  },
  {
    id: 'slot-3',
    authorityId: 'u-rao',
    authorityName: 'Prof. Arvind Rao',
    authorityRole: UserRole.HOD,
    startTime: new Date(Date.now() + 20 * 3600 * 1000).toISOString(),
    endTime: new Date(Date.now() + 20.5 * 3600 * 1000).toISOString(),
    meetingType: MeetingType.IN_PERSON,
    locationOrLink: 'CSE HOD Office, Block B-201',
    isBooked: false,
  },
  {
    id: 'slot-4',
    authorityId: 'u-meera',
    authorityName: 'Dr. Meera Kulkarni',
    authorityRole: UserRole.TG,
    startTime: new Date(Date.now() + 22 * 3600 * 1000).toISOString(),
    endTime: new Date(Date.now() + 22.5 * 3600 * 1000).toISOString(),
    meetingType: MeetingType.IN_PERSON,
    locationOrLink: 'Faculty Cabin B-112',
    isBooked: false,
  },
];

interface AppContextValue {
  currentUser: PersonaUser;
  switchPersona: (userId: string) => void;
  apiConnected: boolean;
  requests: UiRequestItem[];
  slots: UiSlot[];
  appointments: UiAppointment[];
  notifications: UiNotification[];
  auditLogs: UiAuditEntry[];
  toast: { type: 'success' | 'error'; title: string; message: string } | null;
  showToast: (type: 'success' | 'error', title: string, message: string) => void;
  dismissToast: () => void;
  createAndAnalyzeRequest: (input: {
    title?: string;
    originalDescription: string;
    categorySlug: string;
    confidentiality: ConfidentialityLevel;
    requestedAuthorityRole?: UserRole | null;
    respondentUserId?: string | null;
    attachments: Array<{ fileName: string; sizeBytes: number }>;
  }) => UiRequestItem;
  confirmAndSubmitRequest: (
    requestId: string,
    editedTitle: string,
    editedBody: string,
    clarificationAnswers?: Record<string, string>,
  ) => UiRequestItem;
  decideApprovalStep: (input: {
    requestId: string;
    stepId: string;
    decision: ApprovalDecision;
    remarks?: string;
    reassignToUserId?: string;
  }) => boolean;
  addComment: (requestId: string, body: string, visibility: CommentVisibility) => void;
  proposeAppointment: (requestId: string, slotId: string, notes?: string) => boolean;
  publishSlot: (input: {
    startTime: string;
    endTime: string;
    meetingType: MeetingType;
    locationOrLink: string;
  }) => void;
  updateAppointmentStatus: (appointmentId: string, status: AppointmentStatus) => void;
  markAllNotificationsRead: () => void;
  importCsvUsers: (csv: string) => { created: number; skipped: number; errors: string[] };
}

const AppContext = createContext<AppContextValue | null>(null);

function simpleHash(str: string): string {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(16).padStart(8, '0').repeat(8);
}

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [currentUser, setCurrentUser] = useState<PersonaUser>(DEMO_PERSONAS[0]);
  const [apiConnected, setApiConnected] = useState(false);
  const [requests, setRequests] = useState<UiRequestItem[]>(INITIAL_REQUESTS);
  const [slots, setSlots] = useState<UiSlot[]>(INITIAL_SLOTS);
  const [appointments, setAppointments] = useState<UiAppointment[]>([]);
  const [notifications, setNotifications] = useState<UiNotification[]>([
    {
      id: 'n-1',
      userId: 'u-vikram',
      title: 'CRITICAL Security Alert',
      body: 'Urgent cybersecurity request CC-2026-8F21A9 requires immediate triage.',
      priority: 'CRITICAL',
      read: false,
      createdAt: new Date(Date.now() - 9 * 60 * 1000).toISOString(),
      linkPath: '/requests/req-101',
    },
    {
      id: 'n-2',
      userId: 'u-aarav',
      title: 'Appointment Booking Unlocked',
      body: 'Your request CC-2026-4B90C2 has been approved by HOD. Book a slot now.',
      priority: 'NORMAL',
      read: false,
      createdAt: new Date(Date.now() - 45 * 60 * 1000).toISOString(),
      linkPath: '/appointments',
    },
    {
      id: 'n-3',
      userId: 'u-meera',
      title: 'New Approval Step Assigned',
      body: 'Request CC-2026-7C31E4 is awaiting your Teacher Guardian review.',
      priority: 'NORMAL',
      read: false,
      createdAt: new Date(Date.now() - 120 * 60 * 1000).toISOString(),
      linkPath: '/approvals',
    },
  ]);
  const [auditLogs, setAuditLogs] = useState<UiAuditEntry[]>([
    {
      id: 'aud-1',
      actorName: 'Policy Engine',
      actorRole: 'POLICY_ENGINE',
      entityType: 'WORKFLOW_INSTANCE',
      entityId: 'req-101',
      action: 'WORKFLOW_RESOLVED',
      details: 'Resolved WF-CYBERSECURITY-V1 (IT Security Head → Vice Chairman)',
      prevHash: '0'.repeat(64),
      hash: simpleHash('genesis|req-101'),
      createdAt: new Date(Date.now() - 24 * 60 * 1000).toISOString(),
    },
  ]);
  const [toast, setToast] = useState<{ type: 'success' | 'error'; title: string; message: string } | null>(
    null,
  );

  useEffect(() => {
    const client = new CampusConnectClient();
    client
      .request<{ status: string }>('/integrations/health')
      .then((res) => {
        if (res?.status === 'ok') setApiConnected(true);
      })
      .catch(() => setApiConnected(false));
  }, []);

  const showToast = useCallback((type: 'success' | 'error', title: string, message: string) => {
    setToast({ type, title, message });
    setTimeout(() => setToast(null), 4500);
  }, []);

  const dismissToast = useCallback(() => setToast(null), []);

  const appendAudit = useCallback(
    (entry: Omit<UiAuditEntry, 'id' | 'prevHash' | 'hash' | 'createdAt'>) => {
      setAuditLogs((prev) => {
        const prevHash = prev[0]?.hash ?? '0'.repeat(64);
        const createdAt = new Date().toISOString();
        const hash = simpleHash(`${prevHash}|${entry.action}|${entry.entityId}|${createdAt}`);
        return [
          {
            ...entry,
            id: `aud-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            prevHash,
            hash,
            createdAt,
          },
          ...prev,
        ];
      });
    },
    [],
  );

  const switchPersona = useCallback(
    (userId: string) => {
      const found = DEMO_PERSONAS.find((p) => p.id === userId);
      if (found) {
        setCurrentUser(found);
        showToast('success', 'Active Persona Switched', `Signed in as ${found.fullName}`);
      }
    },
    [showToast],
  );

  const createAndAnalyzeRequest = useCallback(
    (input: {
      title?: string;
      originalDescription: string;
      categorySlug: string;
      confidentiality: ConfidentialityLevel;
      requestedAuthorityRole?: UserRole | null;
      respondentUserId?: string | null;
      attachments: Array<{ fileName: string; sizeBytes: number }>;
    }): UiRequestItem => {
      const lower = input.originalDescription.toLowerCase();
      const isSecurity =
        input.categorySlug === 'cybersecurity' ||
        /vulnerability|data leak|exposure|sql injection|breach|erp/.test(lower);
      const isGrievance =
        input.categorySlug === 'grievance' || /harassment|threat|ragging|unfair/.test(lower);

      const finalSlug = isSecurity ? 'cybersecurity' : isGrievance ? 'grievance' : input.categorySlug;
      const finalPriority = isSecurity
        ? PriorityLevel.CRITICAL
        : isGrievance
          ? PriorityLevel.HIGH
          : PriorityLevel.MEDIUM;
      const finalConfidentiality =
        isSecurity || isGrievance ? ConfidentialityLevel.CONFIDENTIAL : input.confidentiality;

      const recommendedRole =
        finalSlug === 'cybersecurity'
          ? UserRole.IT_SECURITY_HEAD
          : finalSlug === 'grievance'
            ? UserRole.GRIEVANCE_OFFICER
            : finalSlug === 'executive-appointment'
              ? UserRole.VICE_CHAIRMAN
              : UserRole.TG;

      const clarifyingQuestions: string[] = [];
      if (isSecurity && !/endpoint|url|module|portal/i.test(lower)) {
        clarifyingQuestions.push('Which specific ERP module, URL, or endpoint did you observe this on?');
      }
      if (input.originalDescription.trim().length < 70) {
        clarifyingQuestions.push('Please include relevant dates, course/department, and desired outcome.');
      }

      const categoryNames: Record<string, string> = {
        cybersecurity: 'Cybersecurity & Data Exposure',
        academic: 'Academic & Attendance',
        examination: 'Examination & Grading',
        grievance: 'Welfare & Grievance',
        infrastructure: 'Campus & Hostel Infrastructure',
        'executive-appointment': 'Senior Management Appointment',
      };

      const trackingId = `CC-2026-${Math.random().toString(16).slice(2, 8).toUpperCase()}`;
      const newReq: UiRequestItem = {
        id: `req-${Date.now()}`,
        trackingId,
        studentId: currentUser.id,
        studentName: currentUser.fullName,
        title:
          input.title?.trim() ||
          (isSecurity
            ? 'Confidential Report: Institutional Security / Data Exposure'
            : `Formal ${categoryNames[finalSlug] ?? 'Institutional'} Request`),
        originalDescription: input.originalDescription,
        formalBody: `Respected Authority,\n\nI am submitting this formal request under ${categoryNames[finalSlug] ?? finalSlug}.\n\nDetails:\n${input.originalDescription}\n\nKindly review and advise on the appropriate decision and appointment slot.`,
        categorySlug: finalSlug,
        categoryName: categoryNames[finalSlug] ?? 'Academic & Attendance',
        status:
          clarifyingQuestions.length > 0
            ? RequestStatus.NEEDS_CLARIFICATION
            : RequestStatus.READY_FOR_SUBMISSION,
        priority: finalPriority,
        confidentiality: finalConfidentiality,
        requestedAuthorityRole: input.requestedAuthorityRole ?? null,
        respondentUserId: input.respondentUserId ?? null,
        draftConfirmedByStudent: false,
        draftVersion: 1,
        aiAnalysis: {
          summary: input.originalDescription.slice(0, 180),
          extractedFacts: input.originalDescription
            .split(/[.!?]+/)
            .map((s) => s.trim())
            .filter((s) => s.length > 6)
            .slice(0, 3),
          missingInformation: clarifyingQuestions.length ? ['Clarifying details needed'] : [],
          clarifyingQuestions,
          recommendedAuthorityRole: recommendedRole,
          routingReasoning: `Engine 1 Advisory: Recommends ${recommendedRole} based on ${finalSlug} classification. Final route will be resolved by Engine 2 Policy Engine.`,
          confidenceScore: isSecurity ? 0.95 : 0.88,
          riskFlags: isSecurity ? ['SECURITY_VULNERABILITY', 'DETERMINISTIC_CRITICAL_FLOOR'] : [],
          executiveThreeLine: `${currentUser.fullName} raised a ${finalPriority} ${finalSlug} request. AI drafted the formal statement and flagged advisory route ${recommendedRole}. Human decision required.`,
        },
        steps: [],
        timeline: [
          {
            id: `tl-${Date.now()}`,
            title: 'AI Analysis & Draft Generated',
            description: `Engine 1 generated draft v1 (${finalPriority}). Awaiting student confirmation.`,
            actorName: 'AI Intelligence Engine',
            visibility: CommentVisibility.STUDENT_VISIBLE,
            createdAt: new Date().toISOString(),
          },
        ],
        comments: [],
        attachments: input.attachments.map((a, i) => ({
          id: `att-${Date.now()}-${i}`,
          fileName: a.fileName,
          sizeBytes: a.sizeBytes,
          scanStatus: 'CLEAN',
        })),
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };

      setRequests((prev) => [newReq, ...prev]);
      showToast('success', 'AI Analysis Complete', `Draft v1 ready (${finalPriority})`);
      return newReq;
    },
    [currentUser, showToast],
  );

  const confirmAndSubmitRequest = useCallback(
    (
      requestId: string,
      editedTitle: string,
      editedBody: string,
      clarificationAnswers?: Record<string, string>,
    ): UiRequestItem => {
      let updatedItem!: UiRequestItem;

      setRequests((prev) =>
        prev.map((r) => {
          if (r.id !== requestId) return r;

          const extra =
            clarificationAnswers && Object.keys(clarificationAnswers).length > 0
              ? '\n\nClarifications:\n' +
                Object.entries(clarificationAnswers)
                  .map(([q, a]) => `- ${q}: ${a}`)
                  .join('\n')
              : '';

          // Deterministic Policy Engine (Engine 2) with Conflict-of-Interest exclusion!
          const stages: Array<{ name: string; userId: string; userName: string; role: UserRole; sla: number }> =
            r.categorySlug === 'cybersecurity'
              ? [
                  {
                    name: 'IT Security Triage & Verification',
                    userId: 'u-vikram',
                    userName: 'Vikram Menon',
                    role: UserRole.IT_SECURITY_HEAD,
                    sla: 1,
                  },
                  {
                    name: 'Executive Security Review (VC)',
                    userId: 'u-vc',
                    userName: 'Dr. S. Deshmukh',
                    role: UserRole.VICE_CHAIRMAN,
                    sla: 12,
                  },
                ]
              : r.categorySlug === 'grievance'
                ? [
                    {
                      name: 'Grievance Officer Assessment',
                      userId: 'u-ananya',
                      userName: 'Ananya Verma',
                      role: UserRole.GRIEVANCE_OFFICER,
                      sla: 12,
                    },
                    {
                      name: 'Vice Chairman Resolution Review',
                      userId: 'u-vc',
                      userName: 'Dr. S. Deshmukh',
                      role: UserRole.VICE_CHAIRMAN,
                      sla: 24,
                    },
                  ]
                : [
                    {
                      name: 'Teacher Guardian Review',
                      userId: 'u-meera',
                      userName: 'Dr. Meera Kulkarni',
                      role: UserRole.TG,
                      sla: 24,
                    },
                    {
                      name: 'Department HOD Approval',
                      userId: 'u-rao',
                      userName: 'Prof. Arvind Rao',
                      role: UserRole.HOD,
                      sla: 48,
                    },
                  ];

          // COI Check: Exclude respondentUserId if present in stages (SRS-F-042)
          const steps = stages.map((st, idx) => {
            const isConflicted = r.respondentUserId && st.userId === r.respondentUserId;
            const resolvedUser = isConflicted
              ? { userId: 'u-vc', userName: 'Dr. S. Deshmukh (COI Substitute)', role: UserRole.VICE_CHAIRMAN }
              : { userId: st.userId, userName: st.userName, role: st.role };

            return {
              id: `step-${Date.now()}-${idx}`,
              stageOrder: idx + 1,
              stageName: isConflicted ? `${st.name} (COI Bypassed)` : st.name,
              assignedUserId: resolvedUser.userId,
              assignedUserName: resolvedUser.userName,
              assignedRole: resolvedUser.role,
              status: ApprovalStepStatus.PENDING,
              active: idx === 0,
              version: 1,
              dueAt: new Date(Date.now() + st.sla * 3600 * 1000).toISOString(),
              coiBypassed: Boolean(isConflicted),
            };
          });

          updatedItem = {
            ...r,
            title: editedTitle,
            formalBody: editedBody + extra,
            draftConfirmedByStudent: true,
            status: RequestStatus.AWAITING_APPROVAL,
            steps,
            timeline: [
              ...r.timeline,
              {
                id: `tl-sub-${Date.now()}`,
                title: 'Student Confirmed Draft & Submitted',
                description: `Policy Engine activated Stage 1 (${steps[0]?.assignedUserName}).`,
                actorName: currentUser.fullName,
                visibility: CommentVisibility.STUDENT_VISIBLE,
                createdAt: new Date().toISOString(),
              },
            ],
            updatedAt: new Date().toISOString(),
          };
          return updatedItem;
        }),
      );

      if (updatedItem) {
        const firstStep = updatedItem.steps[0];
        if (firstStep) {
          setNotifications((prev) => [
            {
              id: `n-${Date.now()}`,
              userId: firstStep.assignedUserId,
              title:
                updatedItem.priority === PriorityLevel.CRITICAL
                  ? 'CRITICAL Security Alert'
                  : 'New Approval Step Assigned',
              body: `Request ${updatedItem.trackingId} requires your human decision.`,
              priority: updatedItem.priority === PriorityLevel.CRITICAL ? 'CRITICAL' : 'NORMAL',
              read: false,
              createdAt: new Date().toISOString(),
              linkPath: `/requests/${updatedItem.id}`,
            },
            ...prev,
          ]);
        }

        appendAudit({
          actorName: currentUser.fullName,
          actorRole: currentUser.roles[0],
          entityType: 'REQUEST',
          entityId: updatedItem.trackingId,
          action: 'REQUEST_SUBMITTED',
          details: `Confirmed draft and resolved ${updatedItem.steps.length} policy stage(s)`,
        });
      }

      showToast('success', 'Request Submitted', `Tracking ID ${updatedItem?.trackingId} routed to authority.`);
      return updatedItem;
    },
    [appendAudit, currentUser, showToast],
  );

  const decideApprovalStep = useCallback(
    (input: {
      requestId: string;
      stepId: string;
      decision: ApprovalDecision;
      remarks?: string;
      reassignToUserId?: string;
    }): boolean => {
      if (
        (input.decision === ApprovalDecision.REJECT ||
          input.decision === ApprovalDecision.RETURN_FOR_CLARIFICATION) &&
        (!input.remarks || input.remarks.trim().length < 5)
      ) {
        showToast('error', 'Remarks Required', 'Please enter at least 5 characters explaining reject/return.');
        return false;
      }

      const targetReq = requests.find((r) => r.id === input.requestId);
      const targetStep = targetReq?.steps.find((s) => s.id === input.stepId);
      if (!targetReq || !targetStep) return false;

      if (targetStep.assignedUserId !== currentUser.id) {
        showToast('error', 'Unauthorized Decision', 'Only the assigned authenticated human may decide this step.');
        return false;
      }
      if (!targetStep.active || targetStep.status !== ApprovalStepStatus.PENDING) {
        showToast('error', 'Concurrent Conflict', 'This step is no longer active or already decided.');
        return false;
      }

      setRequests((prev) =>
        prev.map((r) => {
          if (r.id !== input.requestId) return r;

          let nextReqStatus = r.status;
          const nextSteps = r.steps.map((s) => {
            if (s.id !== input.stepId) return s;
            const stepStatus =
              input.decision === ApprovalDecision.APPROVE
                ? ApprovalStepStatus.APPROVED
                : input.decision === ApprovalDecision.REJECT
                  ? ApprovalStepStatus.REJECTED
                  : input.decision === ApprovalDecision.RETURN_FOR_CLARIFICATION
                    ? ApprovalStepStatus.RETURNED
                    : ApprovalStepStatus.REASSIGNED;
            return {
              ...s,
              status: stepStatus,
              active: false,
              decision: input.decision,
              remarks: input.remarks ?? null,
              version: s.version + 1,
              decidedAt: new Date().toISOString(),
            };
          });

          if (input.decision === ApprovalDecision.APPROVE) {
            const nextPending = nextSteps.find(
              (s) => s.stageOrder > targetStep.stageOrder && s.status === ApprovalStepStatus.PENDING,
            );
            if (nextPending) {
              nextPending.active = true;
              nextReqStatus = RequestStatus.AWAITING_APPROVAL;
            } else {
              nextReqStatus = RequestStatus.APPOINTMENT_PENDING;
            }
          } else if (input.decision === ApprovalDecision.REJECT) {
            nextReqStatus = RequestStatus.REJECTED;
          } else if (input.decision === ApprovalDecision.RETURN_FOR_CLARIFICATION) {
            nextReqStatus = RequestStatus.NEEDS_CLARIFICATION;
          } else if (input.decision === ApprovalDecision.REASSIGN && input.reassignToUserId) {
            const targetUser = DEMO_PERSONAS.find((p) => p.id === input.reassignToUserId);
            if (targetUser) {
              nextSteps.push({
                id: `step-${Date.now()}`,
                stageOrder: targetStep.stageOrder,
                stageName: `${targetStep.stageName} (Reassigned)`,
                assignedUserId: targetUser.id,
                assignedUserName: targetUser.fullName,
                assignedRole: targetUser.roles[0],
                status: ApprovalStepStatus.PENDING,
                active: true,
                version: 1,
                dueAt: targetStep.dueAt,
              });
            }
          }

          return {
            ...r,
            status: nextReqStatus,
            steps: nextSteps,
            timeline: [
              ...r.timeline,
              {
                id: `tl-dec-${Date.now()}`,
                title: `${targetStep.stageName}: ${input.decision}`,
                description: input.remarks
                  ? `${currentUser.fullName} decided ${input.decision}. Remarks: ${input.remarks}`
                  : `${currentUser.fullName} approved this stage.`,
                actorName: currentUser.fullName,
                visibility: CommentVisibility.STUDENT_VISIBLE,
                createdAt: new Date().toISOString(),
              },
            ],
            updatedAt: new Date().toISOString(),
          };
        }),
      );

      appendAudit({
        actorName: currentUser.fullName,
        actorRole: currentUser.roles[0],
        entityType: 'APPROVAL_STEP',
        entityId: targetStep.id,
        action: `APPROVAL_${input.decision}`,
        details: input.remarks || `Approved stage ${targetStep.stageName}`,
      });

      setNotifications((prev) => [
        {
          id: `n-dec-${Date.now()}`,
          userId: targetReq.studentId,
          title: 'Request Decision Update',
          body: `Your request ${targetReq.trackingId} received decision: ${input.decision}.`,
          priority: 'NORMAL',
          read: false,
          createdAt: new Date().toISOString(),
          linkPath: `/requests/${targetReq.id}`,
        },
        ...prev,
      ]);

      showToast('success', 'Decision Recorded', `Recorded ${input.decision} on ${targetReq.trackingId}`);
      return true;
    },
    [appendAudit, currentUser, requests, showToast],
  );

  const addComment = useCallback(
    (requestId: string, body: string, visibility: CommentVisibility) => {
      if (!body.trim()) return;
      const isStudentOnly = currentUser.roles.every((r) => r === UserRole.STUDENT);
      const effectiveVisibility = isStudentOnly ? CommentVisibility.STUDENT_VISIBLE : visibility;

      setRequests((prev) =>
        prev.map((r) =>
          r.id === requestId
            ? {
                ...r,
                comments: [
                  ...r.comments,
                  {
                    id: `c-${Date.now()}`,
                    authorName: currentUser.fullName,
                    authorRole: currentUser.roles[0],
                    body: body.trim(),
                    visibility: effectiveVisibility,
                    createdAt: new Date().toISOString(),
                  },
                ],
              }
            : r,
        ),
      );
      showToast('success', 'Comment Added', effectiveVisibility === CommentVisibility.INTERNAL ? 'Saved as internal note' : 'Visible to student');
    },
    [currentUser, showToast],
  );

  const proposeAppointment = useCallback(
    (requestId: string, slotId: string, notes?: string): boolean => {
      const req = requests.find((r) => r.id === requestId);
      const slot = slots.find((s) => s.id === slotId);
      if (!req || !slot) return false;
      if (slot.isBooked) {
        showToast('error', 'Slot Unavailable', 'This availability slot has already been booked.');
        return false;
      }
      if (
        req.status !== RequestStatus.APPOINTMENT_PENDING &&
        req.status !== RequestStatus.APPOINTMENT_SCHEDULED
      ) {
        showToast('error', 'Approval Required', 'Appointments unlock only after approval completion.');
        return false;
      }

      setSlots((prev) => prev.map((s) => (s.id === slotId ? { ...s, isBooked: true } : s)));
      const appt: UiAppointment = {
        id: `appt-${Date.now()}`,
        requestId: req.id,
        trackingId: req.trackingId,
        requestTitle: req.title,
        authorityId: slot.authorityId,
        authorityName: slot.authorityName,
        studentId: req.studentId,
        studentName: req.studentName,
        slotId: slot.id,
        startTime: slot.startTime,
        endTime: slot.endTime,
        meetingType: slot.meetingType,
        locationOrLink: slot.locationOrLink,
        status:
          currentUser.id === slot.authorityId
            ? AppointmentStatus.CONFIRMED
            : AppointmentStatus.PROPOSED,
        notes,
      };
      setAppointments((prev) => [appt, ...prev]);
      setRequests((prev) =>
        prev.map((r) =>
          r.id === requestId
            ? {
                ...r,
                status: RequestStatus.APPOINTMENT_SCHEDULED,
                timeline: [
                  ...r.timeline,
                  {
                    id: `tl-appt-${Date.now()}`,
                    title: 'Appointment Booked',
                    description: `Scheduled with ${slot.authorityName} (${slot.locationOrLink}).`,
                    actorName: currentUser.fullName,
                    visibility: CommentVisibility.STUDENT_VISIBLE,
                    createdAt: new Date().toISOString(),
                  },
                ],
              }
            : r,
        ),
      );
      appendAudit({
        actorName: currentUser.fullName,
        actorRole: currentUser.roles[0],
        entityType: 'APPOINTMENT',
        entityId: appt.id,
        action: 'APPOINTMENT_BOOKED',
        details: `Booked slot ${slot.id} for ${req.trackingId}`,
      });
      showToast('success', 'Appointment Scheduled', `Meeting set with ${slot.authorityName}`);
      return true;
    },
    [appendAudit, currentUser, requests, showToast, slots],
  );

  const publishSlot = useCallback(
    (input: {
      startTime: string;
      endTime: string;
      meetingType: MeetingType;
      locationOrLink: string;
    }) => {
      setSlots((prev) => [
        {
          id: `slot-${Date.now()}`,
          authorityId: currentUser.id,
          authorityName: currentUser.fullName,
          authorityRole: currentUser.roles[0],
          startTime: input.startTime,
          endTime: input.endTime,
          meetingType: input.meetingType,
          locationOrLink: input.locationOrLink,
          isBooked: false,
        },
        ...prev,
      ]);
      showToast('success', 'Availability Published', 'Students can now propose this slot once approved.');
    },
    [currentUser, showToast],
  );

  const updateAppointmentStatus = useCallback(
    (appointmentId: string, status: AppointmentStatus) => {
      setAppointments((prev) =>
        prev.map((a) => {
          if (a.id !== appointmentId) return a;
          if (status === AppointmentStatus.CANCELLED) {
            setSlots((sPrev) => sPrev.map((s) => (s.id === a.slotId ? { ...s, isBooked: false } : s)));
          }
          return { ...a, status };
        }),
      );
      showToast('success', 'Appointment Updated', `Status changed to ${status}`);
    },
    [showToast],
  );

  const markAllNotificationsRead = useCallback(() => {
    setNotifications((prev) =>
      prev.map((n) => (n.userId === currentUser.id ? { ...n, read: true } : n)),
    );
  }, [currentUser.id]);

  const importCsvUsers = useCallback(
    (csv: string) => {
      const lines = csv
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter(Boolean);
      let created = 0;
      let skipped = 0;
      const errors: string[] = [];
      for (let i = 1; i < lines.length; i++) {
        const cols = lines[i].split(',').map((c) => c.trim());
        const email = cols[0];
        const name = cols[1];
        if (!email || !email.includes('@') || !name) {
          errors.push(`Row ${i + 1}: invalid email or fullName`);
        } else if (DEMO_PERSONAS.some((p) => p.email.toLowerCase() === email.toLowerCase())) {
          skipped++;
        } else {
          created++;
        }
      }
      appendAudit({
        actorName: currentUser.fullName,
        actorRole: currentUser.roles[0],
        entityType: 'BULK_IMPORT',
        entityId: 'CSV',
        action: 'USERS_CSV_IMPORTED',
        details: `Created ${created}, skipped ${skipped}, errors ${errors.length}`,
      });
      showToast('success', 'CSV Import Processed', `${created} users validated, ${skipped} duplicates skipped`);
      return { created, skipped, errors };
    },
    [appendAudit, currentUser, showToast],
  );

  return (
    <AppContext.Provider
      value={{
        currentUser,
        switchPersona,
        apiConnected,
        requests,
        slots,
        appointments,
        notifications,
        auditLogs,
        toast,
        showToast,
        dismissToast,
        createAndAnalyzeRequest,
        confirmAndSubmitRequest,
        decideApprovalStep,
        addComment,
        proposeAppointment,
        publishSlot,
        updateAppointmentStatus,
        markAllNotificationsRead,
        importCsvUsers,
      }}
    >
      {children}
      {toast ? (
        <div className="fixed bottom-6 right-6 z-50">
          <ToastBanner
            type={toast.type}
            title={toast.title}
            message={toast.message}
            onClose={dismissToast}
          />
        </div>
      ) : null}
    </AppContext.Provider>
  );
}

export function useAppStore() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useAppStore must be used inside AppProvider');
  return ctx;
}
