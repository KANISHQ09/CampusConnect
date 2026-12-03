import {
  ApprovalDecision,
  ApprovalStepStatus,
  AppointmentStatus,
  CommentVisibility,
  ConfidentialityLevel,
  MeetingType,
  PriorityLevel,
  RequestStatus,
  StageExecutionMode,
  UserRole,
} from './enums';

export interface ApiErrorEnvelope {
  code: string;
  message: string;
  details?: Record<string, unknown> | Array<Record<string, unknown>>;
  requestId: string;
  timestamp: string;
}

export interface CursorPaginatedResponse<T> {
  items: T[];
  nextCursor: string | null;
  hasMore: boolean;
  totalEstimate?: number;
}

export interface UserSummary {
  id: string;
  institutionId: string;
  campusId?: string | null;
  departmentId?: string | null;
  email: string;
  fullName: string;
  registrationNumber?: string | null;
  roles: UserRole[];
  mfaEnabled: boolean;
  emailVerified: boolean;
}

export interface RequestTimelineEvent {
  id: string;
  requestId: string;
  eventType: string;
  title: string;
  description: string;
  actorName?: string;
  actorRole?: UserRole;
  visibility: CommentVisibility;
  createdAt: string;
}

export interface AiAnalysisResult {
  id: string;
  requestId: string;
  categorySlug: string;
  aiPriority: PriorityLevel;
  deterministicPriority: PriorityLevel;
  finalPriority: PriorityLevel;
  summary: string;
  extractedFacts: string[];
  missingInformation: string[];
  clarifyingQuestions: string[];
  recommendedAuthorityRole: UserRole;
  routingReasoning: string;
  confidenceScore: number;
  confidentialitySuggested: ConfidentialityLevel;
  riskFlags: string[];
  modelName: string;
  modelVersion: string;
  createdAt: string;
}

export interface AiDraftResult {
  id: string;
  requestId: string;
  version: number;
  formalTitle: string;
  formalBody: string;
  confirmedByStudent: boolean;
  confirmedAt?: string | null;
  createdAt: string;
}

export interface AiExecutiveSummaryResult {
  threeLineSummary: string;
  keyFacts: string[];
  missingEvidence: string[];
  suggestedNextAction: string;
  similarRequestIds: string[];
  advisoryNotice: string;
}

export interface WorkflowStageDefinition {
  stageOrder: number;
  name: string;
  mode: StageExecutionMode;
  targetRole: UserRole;
  slaHours: number;
  allowAppointmentAfter: boolean;
  requireRemarksOnApprove?: boolean;
}

export interface ApprovalStepDto {
  id: string;
  workflowInstanceId: string;
  requestId: string;
  stageOrder: number;
  stageName: string;
  assignedUserId: string;
  assignedUserName?: string;
  assignedRole: UserRole;
  status: ApprovalStepStatus;
  active: boolean;
  decision?: ApprovalDecision | null;
  remarks?: string | null;
  version: number;
  dueAt: string;
  decidedAt?: string | null;
}

export interface RequestCardDto {
  id: string;
  trackingId: string;
  institutionId: string;
  studentId: string;
  studentName?: string;
  title: string;
  categorySlug: string;
  categoryName?: string;
  status: RequestStatus;
  priority: PriorityLevel;
  confidentiality: ConfidentialityLevel;
  totalSteps: number;
  completedSteps: number;
  progressPercent: number;
  requestedAuthorityRole?: UserRole | null;
  respondentUserId?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface AppointmentDto {
  id: string;
  requestId: string;
  authorityId: string;
  authorityName?: string;
  studentId: string;
  studentName?: string;
  slotId?: string | null;
  startTime: string;
  endTime: string;
  meetingType: MeetingType;
  locationOrLink: string;
  status: AppointmentStatus;
  notes?: string | null;
}
