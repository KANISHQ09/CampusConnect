import { z } from 'zod';
import {
  ApprovalDecision,
  AppointmentStatus,
  CommentVisibility,
  ConfidentialityLevel,
  MeetingType,
  PriorityLevel,
  UserRole,
} from '@campus-connect/shared-types';

export const RegisterSchema = z.object({
  institutionCode: z.string().min(2).max(32),
  campusCode: z.string().min(2).max(32).optional(),
  departmentCode: z.string().min(2).max(32).optional(),
  email: z.string().email(),
  password: z
    .string()
    .min(10, 'Password must be at least 10 characters')
    .regex(/[A-Z]/, 'Must contain an uppercase letter')
    .regex(/[a-z]/, 'Must contain a lowercase letter')
    .regex(/[0-9]/, 'Must contain a number')
    .regex(/[^A-Za-z0-9]/, 'Must contain a special character'),
  fullName: z.string().min(2).max(120),
  registrationNumber: z.string().min(3).max(40),
  dpdpConsentAccepted: z.literal(true, {
    errorMap: () => ({ message: 'DPDP Act 2023 data processing consent is required' }),
  }),
});

export const LoginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
  totpCode: z.string().length(6).optional(),
});

export const CreateRequestSchema = z.object({
  title: z.string().min(5).max(180).optional(),
  originalDescription: z.string().min(10).max(8000),
  categorySlug: z.string().min(2).max(64).optional(),
  confidentiality: z.nativeEnum(ConfidentialityLevel).default(ConfidentialityLevel.PUBLIC),
  priority: z.nativeEnum(PriorityLevel).optional(),
  requestedAuthorityRole: z.nativeEnum(UserRole).optional(),
  respondentUserId: z.string().uuid().optional().nullable(),
  useAiAssistant: z.boolean().default(true),
});

export const UpdateRequestSchema = z.object({
  title: z.string().min(5).max(180).optional(),
  formalBody: z.string().min(20).max(8000).optional(),
  categorySlug: z.string().min(2).max(64).optional(),
  confidentiality: z.nativeEnum(ConfidentialityLevel).optional(),
  priority: z.nativeEnum(PriorityLevel).optional(),
  requestedAuthorityRole: z.nativeEnum(UserRole).optional().nullable(),
  respondentUserId: z.string().uuid().optional().nullable(),
  clarificationAnswers: z.record(z.string(), z.string()).optional(),
});

export const SubmitRequestSchema = z.object({
  draftId: z.string().uuid().optional(),
  confirmedDraft: z.boolean().refine((v) => v === true, {
    message: 'Student must explicitly confirm the draft before submission (SRS-F-032)',
  }),
});

export const AddCommentSchema = z.object({
  body: z.string().min(1).max(4000),
  visibility: z.nativeEnum(CommentVisibility).default(CommentVisibility.STUDENT_VISIBLE),
});

export const ApprovalDecisionSchema = z
  .object({
    decision: z.nativeEnum(ApprovalDecision),
    remarks: z.string().max(2000).optional(),
    reassignToUserId: z.string().uuid().optional(),
    expectedVersion: z.number().int().positive(),
  })
  .superRefine((val, ctx) => {
    if (
      (val.decision === ApprovalDecision.REJECT ||
        val.decision === ApprovalDecision.RETURN_FOR_CLARIFICATION) &&
      (!val.remarks || val.remarks.trim().length < 5)
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['remarks'],
        message: 'Mandatory remarks (min 5 chars) required on reject or return (SRS-F-051)',
      });
    }
    if (val.decision === ApprovalDecision.REASSIGN && !val.reassignToUserId) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['reassignToUserId'],
        message: 'reassignToUserId is required when decision is REASSIGN',
      });
    }
  });

export const CreateAvailabilitySlotSchema = z.object({
  startTime: z.string().datetime(),
  endTime: z.string().datetime(),
  meetingType: z.nativeEnum(MeetingType).default(MeetingType.IN_PERSON),
  locationOrLink: z.string().min(2).max(300),
});

export const ProposeAppointmentSchema = z.object({
  requestId: z.string().uuid(),
  authorityId: z.string().uuid(),
  slotId: z.string().uuid(),
  notes: z.string().max(1000).optional(),
});

export const UpdateAppointmentStatusSchema = z.object({
  status: z.nativeEnum(AppointmentStatus),
  newSlotId: z.string().uuid().optional(),
  notes: z.string().max(1000).optional(),
});
