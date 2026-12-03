import { Injectable, Module } from '@nestjs/common';
import {
  PriorityLevel,
  StageExecutionMode,
  UserRole,
  WorkflowStageDefinition,
} from '@campus-connect/shared-types';
import { PrismaService } from '../../prisma/prisma.service';
import { HierarchyModule, HierarchyService } from '../hierarchy/hierarchy.module';

export interface ResolvedStageStep {
  stageOrder: number;
  stageName: string;
  executionMode: StageExecutionMode;
  assignedUserId: string;
  assignedUserName: string;
  assignedRole: UserRole;
  slaHours: number;
  allowAppointmentAfter: boolean;
  coiSubstituted: boolean;
  coiReason?: string;
}

export interface RouteResolutionResult {
  workflowDefinitionId: string;
  workflowCode: string;
  steps: ResolvedStageStep[];
  criticalResponders: Array<{ userId: string; fullName: string; role: UserRole }>;
  usedFallbackAdmin: boolean;
  warnings: string[];
}

@Injectable()
export class RoutingService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly hierarchyService: HierarchyService,
  ) {}

  async resolveRoute(params: {
    institutionId: string;
    studentId: string;
    categorySlug: string;
    priority: PriorityLevel;
    confidentiality: string;
    requestedAuthorityRole?: string | null;
    respondentUserId?: string | null;
  }): Promise<RouteResolutionResult> {
    const warnings: string[] = [];

    // 1. Load institution policy (latest published version)
    const policy = await this.prisma.institutionPolicy.findFirst({
      where: { institutionId: params.institutionId, active: true },
      include: { versions: { orderBy: { version: 'desc' }, take: 1 } },
    });
    const rules = (policy?.versions[0]?.rulesJson as Record<string, any>) ?? {};
    const categoryWorkflowMap: Record<string, string> = rules.categoryWorkflowMap ?? {};

    // Student-selected authority is treated strictly as a preference (SRS-F-041)
    if (params.requestedAuthorityRole) {
      warnings.push(
        `Student requested ${params.requestedAuthorityRole}; deterministic policy enforces institutional stages.`,
      );
    }

    const preferredCode = categoryWorkflowMap[params.categorySlug];
    let wfDef = preferredCode
      ? await this.prisma.workflowDefinition.findFirst({
          where: { institutionId: params.institutionId, code: preferredCode, active: true },
          orderBy: { version: 'desc' },
        })
      : null;

    if (!wfDef) {
      wfDef = await this.prisma.workflowDefinition.findFirst({
        where: {
          institutionId: params.institutionId,
          categorySlug: params.categorySlug,
          active: true,
        },
        orderBy: { version: 'desc' },
      });
    }

    if (!wfDef) {
      wfDef = await this.prisma.workflowDefinition.findFirst({
        where: { institutionId: params.institutionId, active: true },
        orderBy: { version: 'desc' },
      });
    }

    const excludedIds = new Set<string>([params.studentId]);
    if (params.respondentUserId) {
      excludedIds.add(params.respondentUserId);
    }

    const resolvedSteps: ResolvedStageStep[] = [];
    let usedFallbackAdmin = false;

    const stages = ((wfDef?.stagesJson as unknown) as WorkflowStageDefinition[]) ?? [];

    for (const stage of stages) {
      let assigned = await this.hierarchyService.resolveAuthorityForRole(
        params.institutionId,
        params.studentId,
        stage.targetRole,
        excludedIds,
      );

      let coiSubstituted = false;
      let coiReason: string | undefined;

      // Check if the normal chain authority was excluded due to Conflict of Interest (SRS-F-042)
      if (!assigned && params.respondentUserId) {
        const escalationOrder: UserRole[] = [
          UserRole.VICE_CHAIRMAN,
          UserRole.GRIEVANCE_OFFICER,
          UserRole.CHAIRMAN,
          UserRole.IT_ADMIN,
        ];
        for (const nextRole of escalationOrder) {
          const substitute = await this.hierarchyService.resolveAuthorityForRole(
            params.institutionId,
            params.studentId,
            nextRole,
            excludedIds,
          );
          if (substitute) {
            assigned = substitute;
            coiSubstituted = true;
            coiReason = `Original ${stage.targetRole} excluded due to Conflict of Interest; substituted ${substitute.role}.`;
            warnings.push(coiReason);
            break;
          }
        }
      } else if (assigned && params.respondentUserId) {
        // Verify whether the primary chain holder WAS the respondent so we record COI transparency
        const rawChain = await this.hierarchyService.getActiveReportingChain(
          params.institutionId,
          params.studentId,
        );
        const conflictedNode = rawChain.find(
          (n) => n.roles.includes(stage.targetRole) && n.userId === params.respondentUserId,
        );
        if (conflictedNode) {
          coiSubstituted = true;
          coiReason = `Conflict of Interest detected: ${conflictedNode.fullName} excluded from route.`;
          warnings.push(coiReason);
        }
      }

      if (!assigned) {
        // Fallback administrator inbox (SRS-F-045)
        const fallbackRole = (rules.fallbackAdminRole as UserRole) ?? UserRole.IT_ADMIN;
        assigned = await this.hierarchyService.resolveAuthorityForRole(
          params.institutionId,
          params.studentId,
          fallbackRole,
          new Set([params.studentId]),
        );
        usedFallbackAdmin = true;
        warnings.push(`No eligible ${stage.targetRole} found; routed to fallback admin inbox.`);
      }

      if (assigned) {
        resolvedSteps.push({
          stageOrder: stage.stageOrder,
          stageName: stage.name,
          executionMode: stage.mode,
          assignedUserId: assigned.userId,
          assignedUserName: assigned.fullName,
          assignedRole: assigned.role,
          slaHours: stage.slaHours,
          allowAppointmentAfter: stage.allowAppointmentAfter,
          coiSubstituted,
          coiReason,
        });
      }
    }

    // Parallel safety path for critical / cybersecurity incidents (SRS-F-044)
    const criticalResponders: Array<{ userId: string; fullName: string; role: UserRole }> = [];
    if (params.priority === PriorityLevel.CRITICAL || params.categorySlug === 'cybersecurity') {
      const responderRoles: UserRole[] = rules.criticalResponders ?? [
        UserRole.IT_SECURITY_HEAD,
        UserRole.VICE_CHAIRMAN,
      ];
      for (const rRole of responderRoles) {
        const responder = await this.hierarchyService.resolveAuthorityForRole(
          params.institutionId,
          params.studentId,
          rRole,
          excludedIds,
        );
        if (responder && !criticalResponders.some((cr) => cr.userId === responder.userId)) {
          criticalResponders.push(responder);
        }
      }
    }

    return {
      workflowDefinitionId: wfDef?.id ?? '',
      workflowCode: wfDef?.code ?? 'FALLBACK-ADMIN',
      steps: resolvedSteps,
      criticalResponders,
      usedFallbackAdmin,
      warnings,
    };
  }
}

@Module({
  imports: [HierarchyModule],
  providers: [RoutingService],
  exports: [RoutingService],
})
export class RoutingModule {}
