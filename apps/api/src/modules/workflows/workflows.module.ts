import { Controller, Get, Injectable, Module, Param } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Prisma } from '@campus-connect/database';
import { CommentVisibility, PriorityLevel, RequestStatus } from '@campus-connect/shared-types';
import { PrismaService } from '../../prisma/prisma.service';
import { AuthenticatedUser, CurrentUser } from '../../common/decorators/auth.decorators';
import { AuditService } from '../audit/audit.module';
import { RoutingModule, RoutingService } from '../routing/routing.module';

@Injectable()
export class WorkflowsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly routingService: RoutingService,
    private readonly auditService: AuditService,
  ) {}

  async startWorkflowForRequest(requestId: string, institutionId: string) {
    const reqRecord = await this.prisma.request.findFirst({
      where: { id: requestId, institutionId },
      include: { category: true },
    });
    if (!reqRecord) {
      throw new Error('Request not found for workflow start');
    }

    const resolution = await this.routingService.resolveRoute({
      institutionId,
      studentId: reqRecord.studentId,
      categorySlug: reqRecord.category.slug,
      priority: reqRecord.priority as PriorityLevel,
      confidentiality: reqRecord.confidentiality,
      requestedAuthorityRole: reqRecord.requestedAuthorityRole,
      respondentUserId: reqRecord.respondentUserId,
    });

    if (!resolution.workflowDefinitionId || resolution.steps.length === 0) {
      await this.prisma.request.update({
        where: { id: requestId },
        data: { status: RequestStatus.UNDER_REVIEW },
      });
      return { resolution, instance: null };
    }

    const minStageOrder = Math.min(...resolution.steps.map((s) => s.stageOrder));

    const instance = await this.prisma.$transaction(async (tx: Prisma.TransactionClient) => {
      const createdInstance = await tx.workflowInstance.create({
        data: {
          institutionId,
          requestId,
          workflowDefinitionId: resolution.workflowDefinitionId,
          status: 'ACTIVE',
          currentStageOrder: minStageOrder,
          resolvedRouteSummary: resolution as unknown as Prisma.InputJsonValue,
        },
      });

      const now = Date.now();
      for (const step of resolution.steps) {
        const isFirstStage = step.stageOrder === minStageOrder;
        await tx.approvalStep.create({
          data: {
            institutionId,
            workflowInstanceId: createdInstance.id,
            requestId,
            stageOrder: step.stageOrder,
            stageName: step.stageName,
            executionMode: step.executionMode,
            assignedUserId: step.assignedUserId,
            assignedRole: step.assignedRole,
            status: 'PENDING',
            active: isFirstStage,
            dueAt: new Date(now + step.slaHours * 3600 * 1000),
          },
        });
      }

      await tx.request.update({
        where: { id: requestId },
        data: {
          status: resolution.usedFallbackAdmin
            ? RequestStatus.UNDER_REVIEW
            : RequestStatus.AWAITING_APPROVAL,
        },
      });

      await tx.requestTimelineEvent.create({
        data: {
          institutionId,
          requestId,
          eventType: 'WORKFLOW_STARTED',
          title: 'Workflow & Routing Resolved',
          description: `Policy engine created ${resolution.steps.length} approval stage(s) via ${resolution.workflowCode}.`,
          visibility: CommentVisibility.STUDENT_VISIBLE,
        },
      });

      // Content-safe notifications to first active step assignees
      const firstStageSteps = resolution.steps.filter((s) => s.stageOrder === minStageOrder);
      for (const activeStep of firstStageSteps) {
        await tx.notification.create({
          data: {
            institutionId,
            userId: activeStep.assignedUserId,
            channel: 'IN_APP',
            priority: reqRecord.priority === 'CRITICAL' ? 'CRITICAL' : 'NORMAL',
            title: 'New Approval Step Assigned',
            body: `Request ${reqRecord.trackingId} requires your review (${activeStep.stageName}). Sign in to view details.`,
            linkPath: `/requests/${reqRecord.id}`,
          },
        });
      }

      // Parallel safety notification for critical/security incidents (awareness only, NOT an approval)
      for (const responder of resolution.criticalResponders) {
        await tx.notification.create({
          data: {
            institutionId,
            userId: responder.userId,
            channel: 'IN_APP',
            priority: 'CRITICAL',
            title: 'CRITICAL Security / Safety Alert',
            body: `Urgent ${reqRecord.category.slug} request ${reqRecord.trackingId} flagged for immediate awareness.`,
            linkPath: `/requests/${reqRecord.id}`,
          },
        });
      }

      await tx.outboxEvent.create({
        data: {
          institutionId,
          aggregateType: 'WORKFLOW_INSTANCE',
          aggregateId: createdInstance.id,
          eventType: 'WorkflowStarted',
          payload: {
            requestId,
            trackingId: reqRecord.trackingId,
            priority: reqRecord.priority,
            criticalResponderIds: resolution.criticalResponders.map((r) => r.userId),
          },
        },
      });

      await this.auditService.append(
        {
          institutionId,
          actorRole: 'POLICY_ENGINE',
          entityType: 'WORKFLOW_INSTANCE',
          entityId: createdInstance.id,
          action: 'WORKFLOW_RESOLVED',
          newValue: {
            workflowCode: resolution.workflowCode,
            steps: resolution.steps.map((s) => ({
              stageOrder: s.stageOrder,
              assignedRole: s.assignedRole,
              coiSubstituted: s.coiSubstituted,
            })),
          },
        },
        tx,
      );

      return createdInstance;
    });

    return { resolution, instance };
  }

  async getDefinitions(institutionId: string) {
    return this.prisma.workflowDefinition.findMany({
      where: { institutionId, active: true },
      orderBy: { name: 'asc' },
    });
  }

  async getInstanceForRequest(institutionId: string, requestId: string) {
    return this.prisma.workflowInstance.findFirst({
      where: { institutionId, requestId },
      include: {
        definition: true,
        steps: {
          orderBy: { stageOrder: 'asc' },
          include: {
            assignedUser: { select: { id: true, fullName: true, email: true } },
          },
        },
      },
    });
  }
}

@ApiTags('Workflows')
@Controller('workflows')
export class WorkflowsController {
  constructor(private readonly workflowsService: WorkflowsService) {}

  @Get('definitions')
  listDefinitions(@CurrentUser() user: AuthenticatedUser) {
    return this.workflowsService.getDefinitions(user.institutionId);
  }

  @Get('request/:requestId')
  getForRequest(@CurrentUser() user: AuthenticatedUser, @Param('requestId') requestId: string) {
    return this.workflowsService.getInstanceForRequest(user.institutionId, requestId);
  }
}

@Module({
  imports: [RoutingModule],
  controllers: [WorkflowsController],
  providers: [WorkflowsService],
  exports: [WorkflowsService],
})
export class WorkflowsModule {}
