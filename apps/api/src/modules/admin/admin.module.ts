import { Body, Controller, Get, Injectable, Module, Post } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { UserRole } from '@campus-connect/shared-types';
import { PrismaService } from '../../prisma/prisma.service';
import { AuthenticatedUser, CurrentUser, Roles } from '../../common/decorators/auth.decorators';
import { AuditService } from '../audit/audit.module';

@Injectable()
export class AdminService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

  getPolicies(institutionId: string): Promise<unknown> {
    return this.prisma.institutionPolicy.findMany({
      where: { institutionId },
      include: { versions: { orderBy: { version: 'desc' }, take: 3 } },
    });
  }

  async publishPolicyVersion(
    institutionId: string,
    actorId: string,
    body: { policyId: string; rulesJson: Record<string, unknown> },
  ): Promise<unknown> {
    const latest = await this.prisma.policyVersion.findFirst({
      where: { policyId: body.policyId },
      orderBy: { version: 'desc' },
    });
    const nextVersion = (latest?.version ?? 0) + 1;
    const created = await this.prisma.policyVersion.create({
      data: {
        policyId: body.policyId,
        version: nextVersion,
        rulesJson: body.rulesJson as any,
      },
    });
    await this.auditService.append({
      institutionId,
      actorId,
      entityType: 'POLICY_VERSION',
      entityId: created.id,
      action: 'POLICY_PUBLISHED',
      newValue: { version: nextVersion },
    });
    return created;
  }

  async createWorkflowDefinition(
    institutionId: string,
    actorId: string,
    body: { code: string; name: string; categorySlug: string; stagesJson: unknown[] },
  ): Promise<unknown> {
    const latest = await this.prisma.workflowDefinition.findFirst({
      where: { institutionId, code: body.code },
      orderBy: { version: 'desc' },
    });
    const nextVersion = (latest?.version ?? 0) + 1;
    const created = await this.prisma.workflowDefinition.create({
      data: {
        institutionId,
        code: body.code,
        name: body.name,
        categorySlug: body.categorySlug,
        stagesJson: body.stagesJson as any,
        version: nextVersion,
      },
    });
    await this.auditService.append({
      institutionId,
      actorId,
      entityType: 'WORKFLOW_DEFINITION',
      entityId: created.id,
      action: 'WORKFLOW_DEFINITION_CREATED',
      newValue: { code: body.code, version: nextVersion },
    });
    return created;
  }
}

@ApiTags('Admin')
@Controller('admin')
export class AdminController {
  constructor(private readonly adminService: AdminService) {}

  @Get('policies')
  @Roles(UserRole.IT_ADMIN, UserRole.SUPER_ADMIN, UserRole.VICE_CHAIRMAN, UserRole.CHAIRMAN)
  policies(@CurrentUser() user: AuthenticatedUser): Promise<unknown> {
    return this.adminService.getPolicies(user.institutionId);
  }

  @Post('policies')
  @Roles(UserRole.IT_ADMIN, UserRole.SUPER_ADMIN)
  publishPolicy(@CurrentUser() user: AuthenticatedUser, @Body() body: any): Promise<unknown> {
    return this.adminService.publishPolicyVersion(user.institutionId, user.userId, body);
  }

  @Post('workflows')
  @Roles(UserRole.IT_ADMIN, UserRole.SUPER_ADMIN)
  createWorkflow(@CurrentUser() user: AuthenticatedUser, @Body() body: any): Promise<unknown> {
    return this.adminService.createWorkflowDefinition(user.institutionId, user.userId, body);
  }
}

@Module({
  controllers: [AdminController],
  providers: [AdminService],
})
export class AdminModule {}
