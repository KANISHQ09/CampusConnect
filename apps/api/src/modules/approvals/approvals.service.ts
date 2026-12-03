import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@campus-connect/database';
import {
  ApprovalDecision,
  ApprovalStepStatus,
  CommentVisibility,
  RequestStatus,
} from '@campus-connect/shared-types';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../audit/audit.module';

@Injectable()
export class ApprovalsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

  async getInbox(institutionId: string, userId: string, statusFilter = 'PENDING') {
    const steps = await this.prisma.approvalStep.findMany({
      where: {
        institutionId,
        assignedUserId: userId,
        ...(statusFilter === 'PENDING' ? { status: ApprovalStepStatus.PENDING, active: true } : {}),
      },
      include: {
        workflowInstance: {
          include: {
            request: {
              include: {
                student: { select: { id: true, fullName: true, registrationNumber: true } },
                category: { select: { slug: true, name: true } },
                aiAnalyses: { orderBy: { createdAt: 'desc' }, take: 1 },
              },
            },
          },
        },
      },
      orderBy: [{ dueAt: 'asc' }, { createdAt: 'desc' }],
    });

    const priorityWeight: Record<string, number> = { CRITICAL: 4, HIGH: 3, MEDIUM: 2, LOW: 1 };
    return steps.sort((a, b) => {
      const pa = priorityWeight[a.workflowInstance.request.priority] ?? 0;
      const pb = priorityWeight[b.workflowInstance.request.priority] ?? 0;
      if (pb !== pa) return pb - pa;
      return a.dueAt.getTime() - b.dueAt.getTime();
    });
  }

  /**
   * Engine 3 — Human Decision System.
   * Strict invariants (SRS-F-050 .. SRS-F-056):
   * - Only the authenticated assigned human user may decide an active PENDING step.
   * - Atomic optimistic concurrency check on `version` prevents concurrent double-approvals.
   * - Rejection or return halts subsequent stages immediately.
   */
  async decideStep(params: {
    institutionId: string;
    stepId: string;
    actorId: string;
    actorName: string;
    actorRoles: string[];
    decision: ApprovalDecision;
    remarks?: string;
    reassignToUserId?: string;
    expectedVersion: number;
    idempotencyKey?: string;
    ipAddress?: string;
  }) {
    if (params.idempotencyKey) {
      const existingIdem = await this.prisma.idempotencyKey.findUnique({
        where: {
          userId_endpoint_key: {
            userId: params.actorId,
            endpoint: `approval:${params.stepId}`,
            key: params.idempotencyKey,
          },
        },
      });
      if (existingIdem) {
        return existingIdem.responseBody;
      }
    }

    if (
      (params.decision === ApprovalDecision.REJECT ||
        params.decision === ApprovalDecision.RETURN_FOR_CLARIFICATION) &&
      (!params.remarks || params.remarks.trim().length < 5)
    ) {
      throw new BadRequestException('Mandatory remarks are required for reject or return');
    }

    const result = await this.prisma.$transaction(async (tx: Prisma.TransactionClient) => {
      const step = await tx.approvalStep.findFirst({
        where: { id: params.stepId, institutionId: params.institutionId },
        include: { workflowInstance: { include: { request: true } } },
      });

      if (!step) {
        throw new NotFoundException('Approval step not found');
      }

      if (step.assignedUserId !== params.actorId) {
        throw new ForbiddenException('Only the assigned authenticated human may decide this step');
      }

      if (!step.active || step.status !== ApprovalStepStatus.PENDING) {
        throw new ConflictException('Step is not active or has already been decided');
      }

      const nextStatus =
        params.decision === ApprovalDecision.APPROVE
          ? ApprovalStepStatus.APPROVED
          : params.decision === ApprovalDecision.REJECT
            ? ApprovalStepStatus.REJECTED
            : params.decision === ApprovalDecision.RETURN_FOR_CLARIFICATION
              ? ApprovalStepStatus.RETURNED
              : ApprovalStepStatus.REASSIGNED;

      // Atomic optimistic concurrency update (SRS-F-052)
      const updatedCount = await tx.approvalStep.updateMany({
        where: {
          id: step.id,
          version: params.expectedVersion,
          status: ApprovalStepStatus.PENDING,
          active: true,
          assignedUserId: params.actorId,
        },
        data: {
          status: nextStatus,
          active: false,
          decision: params.decision,
          remarks: params.remarks ?? null,
          decidedById: params.actorId,
          decidedAt: new Date(),
          version: { increment: 1 },
        },
      });

      if (updatedCount.count !== 1) {
        throw new ConflictException('Concurrent modification detected on approval step');
      }

      const reqRecord = step.workflowInstance.request;
      let newRequestStatus: RequestStatus = reqRecord.status as RequestStatus;

      if (params.decision === ApprovalDecision.APPROVE) {
        const remainingInStage = await tx.approvalStep.count({
          where: {
            workflowInstanceId: step.workflowInstanceId,
            stageOrder: step.stageOrder,
            status: ApprovalStepStatus.PENDING,
          },
        });

        if (remainingInStage === 0) {
          const nextStageSteps = await tx.approvalStep.findMany({
            where: {
              workflowInstanceId: step.workflowInstanceId,
              stageOrder: { gt: step.stageOrder },
              status: ApprovalStepStatus.PENDING,
            },
            orderBy: { stageOrder: 'asc' },
          });

          if (nextStageSteps.length > 0) {
            const nextOrder = nextStageSteps[0].stageOrder;
            const toActivate = nextStageSteps.filter((s) => s.stageOrder === nextOrder);
            await tx.approvalStep.updateMany({
              where: { id: { in: toActivate.map((s) => s.id) } },
              data: { active: true },
            });
            await tx.workflowInstance.update({
              where: { id: step.workflowInstanceId },
              data: { currentStageOrder: nextOrder },
            });
            newRequestStatus = RequestStatus.AWAITING_APPROVAL;

            for (const s of toActivate) {
              await tx.notification.create({
                data: {
                  institutionId: params.institutionId,
                  userId: s.assignedUserId,
                  channel: 'IN_APP',
                  priority: reqRecord.priority === 'CRITICAL' ? 'CRITICAL' : 'NORMAL',
                  title: 'Approval Stage Activated',
                  body: `Request ${reqRecord.trackingId} has progressed to ${s.stageName}.`,
                  linkPath: `/requests/${reqRecord.id}`,
                },
              });
            }
          } else {
            await tx.workflowInstance.update({
              where: { id: step.workflowInstanceId },
              data: { status: 'COMPLETED', completedAt: new Date() },
            });
            newRequestStatus = RequestStatus.APPOINTMENT_PENDING;
          }
        }
      } else if (params.decision === ApprovalDecision.REJECT) {
        // Rejection halts subsequent stages (SRS-F-054)
        await tx.workflowInstance.update({
          where: { id: step.workflowInstanceId },
          data: { status: 'HALTED' },
        });
        newRequestStatus = RequestStatus.REJECTED;
      } else if (params.decision === ApprovalDecision.RETURN_FOR_CLARIFICATION) {
        await tx.workflowInstance.update({
          where: { id: step.workflowInstanceId },
          data: { status: 'HALTED' },
        });
        newRequestStatus = RequestStatus.NEEDS_CLARIFICATION;
      } else if (params.decision === ApprovalDecision.REASSIGN && params.reassignToUserId) {
        if (params.reassignToUserId === reqRecord.respondentUserId) {
          throw new ForbiddenException('Cannot reassign to a conflicted respondent user');
        }
        const targetUser = await tx.user.findFirst({
          where: { id: params.reassignToUserId, institutionId: params.institutionId, active: true },
          include: { userRoles: { include: { role: true } } },
        });
        if (!targetUser) {
          throw new BadRequestException('Reassignment target user not found in institution');
        }
        await tx.approvalStep.create({
          data: {
            institutionId: params.institutionId,
            workflowInstanceId: step.workflowInstanceId,
            requestId: step.requestId,
            stageOrder: step.stageOrder,
            stageName: `${step.stageName} (Reassigned)`,
            executionMode: step.executionMode,
            assignedUserId: targetUser.id,
            assignedRole: targetUser.userRoles[0]?.role.code ?? step.assignedRole,
            status: ApprovalStepStatus.PENDING,
            active: true,
            dueAt: step.dueAt,
          },
        });
        newRequestStatus = RequestStatus.AWAITING_APPROVAL;
      }

      await tx.request.update({
        where: { id: reqRecord.id },
        data: { status: newRequestStatus },
      });

      await tx.requestTimelineEvent.create({
        data: {
          institutionId: params.institutionId,
          requestId: reqRecord.id,
          eventType: `STEP_${params.decision}`,
          title: `${step.stageName}: ${params.decision}`,
          description: params.remarks
            ? `${params.actorName} decided ${params.decision}. Remarks: ${params.remarks}`
            : `${params.actorName} decided ${params.decision}.`,
          actorId: params.actorId,
          actorName: params.actorName,
          actorRole: step.assignedRole,
          visibility: CommentVisibility.STUDENT_VISIBLE,
        },
      });

      // Content-safe notification to student
      await tx.notification.create({
        data: {
          institutionId: params.institutionId,
          userId: reqRecord.studentId,
          channel: 'IN_APP',
          priority: 'NORMAL',
          title: 'Request Status Updated',
          body: `Your request ${reqRecord.trackingId} is now ${newRequestStatus}.`,
          linkPath: `/requests/${reqRecord.id}`,
        },
      });

      await this.auditService.append(
        {
          institutionId: params.institutionId,
          actorId: params.actorId,
          actorRole: params.actorRoles[0] ?? step.assignedRole,
          entityType: 'APPROVAL_STEP',
          entityId: step.id,
          action: `APPROVAL_${params.decision}`,
          oldValue: { status: step.status, version: step.version },
          newValue: { status: nextStatus, remarks: params.remarks, requestStatus: newRequestStatus },
          ipAddress: params.ipAddress,
        },
        tx,
      );

      await tx.outboxEvent.create({
        data: {
          institutionId: params.institutionId,
          aggregateType: 'APPROVAL_STEP',
          aggregateId: step.id,
          eventType: `ApprovalStep${params.decision}`,
          payload: {
            stepId: step.id,
            requestId: reqRecord.id,
            decision: params.decision,
            newRequestStatus,
          },
        },
      });

      const response = {
        stepId: step.id,
        decision: params.decision,
        stepStatus: nextStatus,
        requestStatus: newRequestStatus,
      };

      if (params.idempotencyKey) {
        await tx.idempotencyKey.create({
          data: {
            institutionId: params.institutionId,
            userId: params.actorId,
            endpoint: `approval:${params.stepId}`,
            key: params.idempotencyKey,
            responseCode: 200,
            responseBody: response,
          },
        });
      }

      return response;
    });

    return result;
  }
}
