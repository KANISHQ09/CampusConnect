import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { createHash, createHmac, randomBytes } from 'crypto';
import { Prisma } from '@campus-connect/database';
import {
  CommentVisibility,
  ConfidentialityLevel,
  EDITABLE_REQUEST_STATUSES,
  PriorityLevel,
  RequestStatus,
  UserRole,
  WITHDRAWABLE_REQUEST_STATUSES,
} from '@campus-connect/shared-types';
import { PrismaService } from '../../prisma/prisma.service';
import { AuthenticatedUser } from '../../common/decorators/auth.decorators';
import { AuditService } from '../audit/audit.module';
import { AiService } from '../ai/ai.service';
import { evaluateDeterministicRiskRules } from '../ai/ai.safety';
import { WorkflowsService } from '../workflows/workflows.module';
import { RequestsPolicy } from './requests.policy';

const ALLOWED_MIME_TYPES = new Set([
  'application/pdf',
  'image/png',
  'image/jpeg',
  'text/plain',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
]);
const MAX_ATTACHMENT_BYTES = 10 * 1024 * 1024; // 10 MB

@Injectable()
export class RequestsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly policy: RequestsPolicy,
    private readonly auditService: AuditService,
    private readonly aiService: AiService,
    private readonly workflowsService: WorkflowsService,
  ) {}

  private generateTrackingId(): string {
    const year = new Date().getFullYear();
    const rand = randomBytes(3).toString('hex').toUpperCase();
    return `CC-${year}-${rand}`;
  }

  async createDraft(
    user: AuthenticatedUser,
    input: {
      title?: string;
      originalDescription: string;
      categorySlug?: string;
      confidentiality?: ConfidentialityLevel;
      priority?: PriorityLevel;
      requestedAuthorityRole?: UserRole;
      respondentUserId?: string | null;
      useAiAssistant?: boolean;
    },
  ) {
    const risk = evaluateDeterministicRiskRules(input.originalDescription);
    const resolvedSlug = input.categorySlug || risk.suggestedCategorySlug || 'academic';

    let category = await this.prisma.requestCategory.findUnique({
      where: { institutionId_slug: { institutionId: user.institutionId, slug: resolvedSlug } },
    });
    if (!category) {
      category = await this.prisma.requestCategory.findFirst({
        where: { institutionId: user.institutionId, active: true },
      });
    }
    if (!category) {
      throw new BadRequestException('No request category configured for institution');
    }

    const trackingId = this.generateTrackingId();
    const initialStatus = input.useAiAssistant !== false ? RequestStatus.AI_PROCESSING : RequestStatus.DRAFT;

    const reqRecord = await this.prisma.request.create({
      data: {
        trackingId,
        institutionId: user.institutionId,
        studentId: user.userId,
        categoryId: category.id,
        title: input.title || 'Draft Institutional Request',
        originalDescription: input.originalDescription,
        status: initialStatus,
        priority: input.priority || risk.priorityFloor || category.defaultPriority,
        confidentiality:
          input.confidentiality && input.confidentiality !== ConfidentialityLevel.PUBLIC
            ? input.confidentiality
            : risk.confidentialityFloor,
        requestedAuthorityRole: input.requestedAuthorityRole ?? null,
        respondentUserId: input.respondentUserId ?? null,
      },
      include: { category: true },
    });

    await this.prisma.requestTimelineEvent.create({
      data: {
        institutionId: user.institutionId,
        requestId: reqRecord.id,
        eventType: 'REQUEST_CREATED',
        title: 'Request Draft Created',
        description: `Tracking ID ${trackingId} assigned.`,
        actorId: user.userId,
        actorName: user.fullName,
        actorRole: user.roles[0],
        visibility: CommentVisibility.STUDENT_VISIBLE,
      },
    });

    // Trigger AI Intelligence Engine analysis & initial draft if enabled
    if (input.useAiAssistant !== false) {
      try {
        const analysis = await this.aiService.analyzeRequest(
          user.institutionId,
          reqRecord.id,
          input.originalDescription,
        );
        const draft = await this.aiService.generateDraft(
          user.institutionId,
          reqRecord.id,
          input.originalDescription,
        );
        const nextStatus =
          Array.isArray(analysis.clarifyingQuestions) && analysis.clarifyingQuestions.length > 0
            ? RequestStatus.NEEDS_CLARIFICATION
            : RequestStatus.READY_FOR_SUBMISSION;

        const analyzedCat = await this.prisma.requestCategory.findUnique({
          where: {
            institutionId_slug: { institutionId: user.institutionId, slug: analysis.categorySlug },
          },
        });

        await this.prisma.request.update({
          where: { id: reqRecord.id },
          data: {
            status: nextStatus,
            priority: analysis.finalPriority,
            confidentiality:
              input.confidentiality ?? analysis.confidentialitySuggested ?? reqRecord.confidentiality,
            title: input.title || draft.formalTitle,
            formalBody: draft.formalBody,
            ...(analyzedCat ? { categoryId: analyzedCat.id } : {}),
          },
        });
      } catch {
        // Graceful fallback to manual DRAFT per SRS Section 19
        await this.prisma.request.update({
          where: { id: reqRecord.id },
          data: { status: RequestStatus.DRAFT },
        });
      }
    }

    return this.getRequestDetail(user, reqRecord.id);
  }

  async updateDraft(
    user: AuthenticatedUser,
    requestId: string,
    input: {
      title?: string;
      formalBody?: string;
      categorySlug?: string;
      confidentiality?: ConfidentialityLevel;
      priority?: PriorityLevel;
      requestedAuthorityRole?: UserRole | null;
      respondentUserId?: string | null;
      clarificationAnswers?: Record<string, string>;
    },
  ) {
    const reqRecord = await this.prisma.request.findFirst({
      where: { id: requestId, institutionId: user.institutionId },
    });
    if (!reqRecord) throw new NotFoundException('Request not found');
    if (reqRecord.studentId !== user.userId) {
      throw new ForbiddenException('Only the authoring student may edit this request');
    }
    if (!EDITABLE_REQUEST_STATUSES.has(reqRecord.status as RequestStatus)) {
      throw new ConflictException(`Request cannot be edited in status ${reqRecord.status}`);
    }

    let categoryId = reqRecord.categoryId;
    if (input.categorySlug) {
      const cat = await this.prisma.requestCategory.findUnique({
        where: {
          institutionId_slug: { institutionId: user.institutionId, slug: input.categorySlug },
        },
      });
      if (cat) categoryId = cat.id;
    }

    await this.prisma.request.update({
      where: { id: reqRecord.id },
      data: {
        ...(input.title ? { title: input.title } : {}),
        ...(input.formalBody ? { formalBody: input.formalBody } : {}),
        ...(input.confidentiality ? { confidentiality: input.confidentiality } : {}),
        ...(input.priority ? { priority: input.priority } : {}),
        ...(input.requestedAuthorityRole !== undefined
          ? { requestedAuthorityRole: input.requestedAuthorityRole }
          : {}),
        ...(input.respondentUserId !== undefined
          ? { respondentUserId: input.respondentUserId }
          : {}),
        categoryId,
      },
    });

    if (input.clarificationAnswers && Object.keys(input.clarificationAnswers).length > 0) {
      const draft = await this.aiService.generateDraft(
        user.institutionId,
        reqRecord.id,
        reqRecord.originalDescription,
        input.clarificationAnswers,
      );
      await this.prisma.request.update({
        where: { id: reqRecord.id },
        data: {
          title: input.title ?? draft.formalTitle,
          formalBody: draft.formalBody,
          status: RequestStatus.READY_FOR_SUBMISSION,
        },
      });
    }

    return this.getRequestDetail(user, reqRecord.id);
  }

  async submitRequest(
    user: AuthenticatedUser,
    requestId: string,
    input: { draftId?: string; confirmedDraft: boolean },
    idempotencyKey?: string,
  ) {
    if (!input.confirmedDraft) {
      throw new BadRequestException('Student must explicitly confirm draft before submission');
    }

    if (idempotencyKey) {
      const cached = await this.prisma.idempotencyKey.findUnique({
        where: {
          userId_endpoint_key: {
            userId: user.userId,
            endpoint: `submit:${requestId}`,
            key: idempotencyKey,
          },
        },
      });
      if (cached) return cached.responseBody;
    }

    const reqRecord = await this.prisma.request.findFirst({
      where: { id: requestId, institutionId: user.institutionId },
      include: { category: true },
    });
    if (!reqRecord) throw new NotFoundException('Request not found');
    if (reqRecord.studentId !== user.userId) {
      throw new ForbiddenException('Only the authoring student may submit this request');
    }

    if (
      reqRecord.status !== RequestStatus.DRAFT &&
      reqRecord.status !== RequestStatus.NEEDS_CLARIFICATION &&
      reqRecord.status !== RequestStatus.READY_FOR_SUBMISSION
    ) {
      throw new ConflictException(`Request already submitted or closed (${reqRecord.status})`);
    }

    await this.prisma.$transaction(async (tx: Prisma.TransactionClient) => {
      if (input.draftId) {
        await tx.aiDraft.updateMany({
          where: { id: input.draftId, requestId },
          data: { confirmedByStudent: true, confirmedAt: new Date() },
        });
      }

      await tx.request.update({
        where: { id: requestId },
        data: {
          status: RequestStatus.SUBMITTED,
          submittedAt: new Date(),
          formalBody: reqRecord.formalBody || reqRecord.originalDescription,
        },
      });

      await tx.requestTimelineEvent.create({
        data: {
          institutionId: user.institutionId,
          requestId,
          eventType: 'REQUEST_SUBMITTED',
          title: 'Request Submitted',
          description: 'Student confirmed draft and submitted request for institutional routing.',
          actorId: user.userId,
          actorName: user.fullName,
          actorRole: UserRole.STUDENT,
          visibility: CommentVisibility.STUDENT_VISIBLE,
        },
      });

      await tx.outboxEvent.create({
        data: {
          institutionId: user.institutionId,
          aggregateType: 'REQUEST',
          aggregateId: requestId,
          eventType: 'RequestSubmitted',
          payload: { requestId, trackingId: reqRecord.trackingId },
        },
      });

      await this.auditService.append(
        {
          institutionId: user.institutionId,
          actorId: user.userId,
          actorRole: UserRole.STUDENT,
          entityType: 'REQUEST',
          entityId: requestId,
          action: 'REQUEST_SUBMITTED',
          newValue: { trackingId: reqRecord.trackingId },
        },
        tx,
      );
    });

    // Run Engine 1 advisory route recommendation & Engine 2 policy workflow resolution
    await this.aiService.recommendRoute(
      user.institutionId,
      requestId,
      reqRecord.title,
      reqRecord.category.slug,
    );
    await this.workflowsService.startWorkflowForRequest(requestId, user.institutionId);

    const detail = await this.getRequestDetail(user, requestId);

    if (idempotencyKey) {
      await this.prisma.idempotencyKey.create({
        data: {
          institutionId: user.institutionId,
          userId: user.userId,
          endpoint: `submit:${requestId}`,
          key: idempotencyKey,
          responseCode: 200,
          responseBody: detail as unknown as Prisma.InputJsonValue,
        },
      });
    }

    return detail;
  }

  async withdrawRequest(user: AuthenticatedUser, requestId: string) {
    const reqRecord = await this.prisma.request.findFirst({
      where: { id: requestId, institutionId: user.institutionId },
    });
    if (!reqRecord) throw new NotFoundException('Request not found');
    if (reqRecord.studentId !== user.userId) {
      throw new ForbiddenException('Only the authoring student may withdraw this request');
    }
    if (!WITHDRAWABLE_REQUEST_STATUSES.has(reqRecord.status as RequestStatus)) {
      throw new ConflictException(`Cannot withdraw request in status ${reqRecord.status}`);
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.request.update({
        where: { id: requestId },
        data: { status: RequestStatus.CANCELLED },
      });
      await tx.workflowInstance.updateMany({
        where: { requestId, status: 'ACTIVE' },
        data: { status: 'CANCELLED' },
      });
      await tx.approvalStep.updateMany({
        where: { requestId, status: 'PENDING' },
        data: { active: false },
      });
      await tx.requestTimelineEvent.create({
        data: {
          institutionId: user.institutionId,
          requestId,
          eventType: 'REQUEST_WITHDRAWN',
          title: 'Request Withdrawn by Student',
          description: 'Student cancelled the request before completion.',
          actorId: user.userId,
          actorName: user.fullName,
          actorRole: UserRole.STUDENT,
          visibility: CommentVisibility.STUDENT_VISIBLE,
        },
      });
    });

    return { cancelled: true, requestId };
  }

  async listRequests(
    user: AuthenticatedUser,
    opts: { status?: string; priority?: string; cursor?: string; limit?: number; scope?: string },
  ) {
    const take = Math.min(opts.limit ?? 25, 100);
    const isOnlyStudent = user.roles.every((r) => r === UserRole.STUDENT);

    const where: Prisma.RequestWhereInput = {
      institutionId: user.institutionId,
      ...(opts.status ? { status: opts.status } : {}),
      ...(opts.priority ? { priority: opts.priority } : {}),
      ...(isOnlyStudent || opts.scope === 'mine'
        ? { studentId: user.userId }
        : {
            OR: [
              { confidentiality: ConfidentialityLevel.PUBLIC },
              { studentId: user.userId },
              {
                workflowInstances: {
                  some: { steps: { some: { assignedUserId: user.userId } } },
                },
              },
            ],
          }),
    };

    const items = await this.prisma.request.findMany({
      where,
      take: take + 1,
      ...(opts.cursor ? { cursor: { id: opts.cursor }, skip: 1 } : {}),
      orderBy: { createdAt: 'desc' },
      include: {
        student: { select: { id: true, fullName: true, registrationNumber: true } },
        category: { select: { slug: true, name: true } },
        workflowInstances: {
          take: 1,
          orderBy: { startedAt: 'desc' },
          include: { steps: { orderBy: { stageOrder: 'asc' } } },
        },
      },
    });

    const hasMore = items.length > take;
    const trimmed = hasMore ? items.slice(0, take) : items;
    return {
      items: trimmed.map((r) => {
        const steps = r.workflowInstances[0]?.steps ?? [];
        const completedSteps = steps.filter((s) => s.status === 'APPROVED').length;
        const totalSteps = steps.length;
        return {
          id: r.id,
          trackingId: r.trackingId,
          institutionId: r.institutionId,
          studentId: r.studentId,
          studentName: r.student.fullName,
          title: r.title,
          categorySlug: r.category.slug,
          categoryName: r.category.name,
          status: r.status,
          priority: r.priority,
          confidentiality: r.confidentiality,
          totalSteps,
          completedSteps,
          progressPercent: totalSteps > 0 ? Math.round((completedSteps / totalSteps) * 100) : 0,
          createdAt: r.createdAt,
          updatedAt: r.updatedAt,
        };
      }),
      nextCursor: hasMore ? trimmed[trimmed.length - 1].id : null,
      hasMore,
    };
  }

  async getRequestDetail(user: AuthenticatedUser, requestId: string) {
    const reqRecord = await this.prisma.request.findFirst({
      where: { id: requestId, institutionId: user.institutionId },
      include: {
        student: { select: { id: true, fullName: true, email: true, registrationNumber: true } },
        category: true,
        attachments: true,
        aiAnalyses: { orderBy: { createdAt: 'desc' }, take: 1 },
        aiDrafts: { orderBy: { version: 'desc' } },
        aiRecommendations: { orderBy: { createdAt: 'desc' }, take: 1 },
        workflowInstances: {
          orderBy: { startedAt: 'desc' },
          take: 1,
          include: {
            definition: true,
            steps: {
              orderBy: { stageOrder: 'asc' },
              include: { assignedUser: { select: { id: true, fullName: true, email: true } } },
            },
          },
        },
        appointments: {
          orderBy: { startTime: 'desc' },
          include: { authority: { select: { id: true, fullName: true } } },
        },
      },
    });

    if (!reqRecord) throw new NotFoundException('Request not found');

    const assignedApproverIds =
      reqRecord.workflowInstances[0]?.steps.map((s) => s.assignedUserId) ?? [];

    const allowed = this.policy.canReadRequest(user, {
      institutionId: reqRecord.institutionId,
      studentId: reqRecord.studentId,
      confidentiality: reqRecord.confidentiality,
      respondentUserId: reqRecord.respondentUserId,
      assignedApproverIds,
    });

    if (!allowed) {
      throw new ForbiddenException('You do not have need-to-know access to this request');
    }

    // Audit every confidential read (SRS Section 8)
    if (reqRecord.confidentiality !== ConfidentialityLevel.PUBLIC) {
      await this.auditService.append({
        institutionId: user.institutionId,
        actorId: user.userId,
        actorRole: user.roles[0],
        entityType: 'REQUEST',
        entityId: reqRecord.id,
        action: 'CONFIDENTIAL_REQUEST_READ',
      });
    }

    const canSeeInternal = this.policy.canViewInternalNotes(user, reqRecord.studentId);

    const comments = await this.prisma.requestComment.findMany({
      where: {
        requestId,
        ...(canSeeInternal ? {} : { visibility: CommentVisibility.STUDENT_VISIBLE }),
      },
      include: { author: { select: { id: true, fullName: true } } },
      orderBy: { createdAt: 'asc' },
    });

    const timeline = await this.prisma.requestTimelineEvent.findMany({
      where: {
        requestId,
        ...(canSeeInternal ? {} : { visibility: CommentVisibility.STUDENT_VISIBLE }),
      },
      orderBy: { createdAt: 'asc' },
    });

    return {
      ...reqRecord,
      comments,
      timeline,
    };
  }

  async addComment(
    user: AuthenticatedUser,
    requestId: string,
    body: string,
    visibility: CommentVisibility,
  ) {
    const detail = await this.getRequestDetail(user, requestId);
    const isOnlyStudent = user.roles.every((r) => r === UserRole.STUDENT);
    const effectiveVisibility = isOnlyStudent ? CommentVisibility.STUDENT_VISIBLE : visibility;

    return this.prisma.requestComment.create({
      data: {
        institutionId: detail.institutionId,
        requestId,
        authorId: user.userId,
        body,
        visibility: effectiveVisibility,
      },
      include: { author: { select: { id: true, fullName: true } } },
    });
  }

  async registerAttachment(
    user: AuthenticatedUser,
    requestId: string,
    fileMeta: { fileName: string; mimeType: string; sizeBytes: number; contentBase64?: string },
  ) {
    const reqRecord = await this.prisma.request.findFirst({
      where: { id: requestId, institutionId: user.institutionId },
    });
    if (!reqRecord) throw new NotFoundException('Request not found');
    if (reqRecord.studentId !== user.userId) {
      throw new ForbiddenException('Only the authoring student may attach files');
    }
    if (!ALLOWED_MIME_TYPES.has(fileMeta.mimeType)) {
      throw new BadRequestException('Unsupported file MIME type');
    }
    if (fileMeta.sizeBytes <= 0 || fileMeta.sizeBytes > MAX_ATTACHMENT_BYTES) {
      throw new BadRequestException('File exceeds 10 MB limit');
    }

    const safeName = fileMeta.fileName.replace(/[^a-zA-Z0-9._-]/g, '_');
    const storageKey = `institutions/${user.institutionId}/requests/${requestId}/${randomBytes(8).toString('hex')}-${safeName}`;
    const checksumSha256 = createHash('sha256')
      .update(fileMeta.contentBase64 || safeName)
      .digest('hex');

    return this.prisma.requestAttachment.create({
      data: {
        institutionId: user.institutionId,
        requestId,
        uploadedById: user.userId,
        fileName: safeName,
        mimeType: fileMeta.mimeType,
        sizeBytes: fileMeta.sizeBytes,
        storageKey,
        checksumSha256,
        scanStatus: 'CLEAN',
      },
    });
  }

  async getSignedAttachmentUrl(user: AuthenticatedUser, requestId: string, attachmentId: string) {
    await this.getRequestDetail(user, requestId);
    const att = await this.prisma.requestAttachment.findFirst({
      where: { id: attachmentId, requestId, institutionId: user.institutionId },
    });
    if (!att) throw new NotFoundException('Attachment not found');
    const expiresAt = Math.floor(Date.now() / 1000) + 300; // 5 minutes (Document 3 Section 15)
    const sig = createHmac('sha256', process.env.JWT_ACCESS_SECRET ?? 'dev-secret')
      .update(`${att.storageKey}:${expiresAt}`)
      .digest('hex');

    return {
      url: `${process.env.S3_ENDPOINT ?? 'http://localhost:9000'}/${process.env.S3_BUCKET ?? 'campusconnect-attachments'}/${att.storageKey}?expires=${expiresAt}&sig=${sig}`,
      expiresInSeconds: 300,
      scanStatus: att.scanStatus,
    };
  }
}
