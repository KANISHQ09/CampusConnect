import { Body, Controller, Get, Injectable, Module, Param, Post } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { UserRole } from '@campus-connect/shared-types';
import { PrismaService } from '../../prisma/prisma.service';
import { AuthenticatedUser, CurrentUser, Roles } from '../../common/decorators/auth.decorators';

export interface ResolvedChainNode {
  userId: string;
  fullName: string;
  email: string;
  roles: UserRole[];
  relationshipType: string;
}

@Injectable()
export class HierarchyService {
  constructor(private readonly prisma: PrismaService) {}

  async getActiveReportingChain(institutionId: string, userId: string): Promise<ResolvedChainNode[]> {
    const now = new Date();
    const chain: ResolvedChainNode[] = [];
    const visited = new Set<string>([userId]);
    let currentId = userId;

    for (let depth = 0; depth < 6; depth++) {
      const rel = await this.prisma.reportingRelationship.findFirst({
        where: {
          institutionId,
          subordinateId: currentId,
          active: true,
          validFrom: { lte: now },
          OR: [{ validUntil: null }, { validUntil: { gte: now } }],
        },
        include: {
          supervisor: {
            include: { userRoles: { include: { role: true } } },
          },
        },
      });
      if (!rel || visited.has(rel.supervisorId)) break;

      visited.add(rel.supervisorId);
      chain.push({
        userId: rel.supervisor.id,
        fullName: rel.supervisor.fullName,
        email: rel.supervisor.email,
        roles: rel.supervisor.userRoles.map((ur) => ur.role.code as UserRole),
        relationshipType: rel.relationshipType,
      });
      currentId = rel.supervisorId;
    }

    return chain;
  }

  async resolveAuthorityForRole(
    institutionId: string,
    studentId: string,
    targetRole: UserRole,
    excludeUserIds: Set<string> = new Set(),
  ): Promise<{ userId: string; fullName: string; role: UserRole } | null> {
    // 1. Prefer the student's active reporting chain (TG -> HOD -> VC -> Chairman)
    const chain = await this.getActiveReportingChain(institutionId, studentId);
    for (const node of chain) {
      if (node.roles.includes(targetRole) && !excludeUserIds.has(node.userId)) {
        return { userId: node.userId, fullName: node.fullName, role: targetRole };
      }
    }

    // 2. Fallback to specialist / institution-wide role registry (independent of hierarchy per SRS-F-012)
    const candidates = await this.prisma.user.findMany({
      where: {
        institutionId,
        active: true,
        userRoles: { some: { role: { code: targetRole } } },
      },
      orderBy: { createdAt: 'asc' },
    });

    for (const c of candidates) {
      if (!excludeUserIds.has(c.id)) {
        return { userId: c.id, fullName: c.fullName, role: targetRole };
      }
    }

    return null;
  }

  async upsertRelationship(
    institutionId: string,
    body: {
      subordinateId: string;
      supervisorId: string;
      relationshipType: string;
      validFrom?: string;
      validUntil?: string | null;
    },
  ) {
    return this.prisma.reportingRelationship.create({
      data: {
        institutionId,
        subordinateId: body.subordinateId,
        supervisorId: body.supervisorId,
        relationshipType: body.relationshipType,
        validFrom: body.validFrom ? new Date(body.validFrom) : new Date(),
        validUntil: body.validUntil ? new Date(body.validUntil) : null,
      },
    });
  }

  async listSpecialists(institutionId: string) {
    const specialistRoles = [
      UserRole.IT_SECURITY_HEAD,
      UserRole.GRIEVANCE_OFFICER,
      UserRole.EXAM_CONTROLLER,
      UserRole.VICE_CHAIRMAN,
      UserRole.CHAIRMAN,
    ];
    return this.prisma.user.findMany({
      where: {
        institutionId,
        active: true,
        userRoles: { some: { role: { code: { in: specialistRoles } } } },
      },
      select: {
        id: true,
        fullName: true,
        email: true,
        userRoles: { include: { role: true } },
      },
    });
  }
}

@ApiTags('Hierarchy')
@Controller('hierarchy')
export class HierarchyController {
  constructor(private readonly hierarchyService: HierarchyService) {}

  @Get('users/:userId')
  getChain(@CurrentUser() user: AuthenticatedUser, @Param('userId') targetUserId: string) {
    return this.hierarchyService.getActiveReportingChain(user.institutionId, targetUserId);
  }

  @Get('specialists')
  listSpecialists(@CurrentUser() user: AuthenticatedUser) {
    return this.hierarchyService.listSpecialists(user.institutionId);
  }

  @Post('relationships')
  @Roles(UserRole.IT_ADMIN, UserRole.SUPER_ADMIN)
  upsert(@CurrentUser() user: AuthenticatedUser, @Body() body: any) {
    return this.hierarchyService.upsertRelationship(user.institutionId, body);
  }
}

@Module({
  controllers: [HierarchyController],
  providers: [HierarchyService],
  exports: [HierarchyService],
})
export class HierarchyModule {}
