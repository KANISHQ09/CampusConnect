import { Controller, Get, Injectable, Module, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { createHash } from 'crypto';
import { Prisma } from '@campus-connect/database';
import { UserRole } from '@campus-connect/shared-types';
import { PrismaService } from '../../prisma/prisma.service';
import { AuthenticatedUser, CurrentUser, Roles } from '../../common/decorators/auth.decorators';

export interface AppendAuditParams {
  institutionId: string;
  actorId?: string | null;
  actorRole?: string | null;
  entityType: string;
  entityId: string;
  action: string;
  oldValue?: unknown;
  newValue?: unknown;
  ipAddress?: string | null;
  requestId?: string | null;
}

@Injectable()
export class AuditService {
  constructor(private readonly prisma: PrismaService) {}

  computeHash(prevHash: string, params: AppendAuditParams, timestampIso: string): string {
    const payload = JSON.stringify({
      prevHash,
      institutionId: params.institutionId,
      actorId: params.actorId ?? null,
      entityType: params.entityType,
      entityId: params.entityId,
      action: params.action,
      newValue: params.newValue ?? null,
      timestampIso,
    });
    return createHash('sha256').update(payload).digest('hex');
  }

  async append(params: AppendAuditParams, tx?: Prisma.TransactionClient) {
    const db = tx ?? this.prisma;
    const latest = await db.auditLog.findFirst({
      where: { institutionId: params.institutionId },
      orderBy: { createdAt: 'desc' },
      select: { hash: true },
    });
    const prevHash = latest?.hash ?? '0'.repeat(64);
    const now = new Date();
    const hash = this.computeHash(prevHash, params, now.toISOString());

    return db.auditLog.create({
      data: {
        institutionId: params.institutionId,
        actorId: params.actorId ?? null,
        actorRole: params.actorRole ?? null,
        entityType: params.entityType,
        entityId: params.entityId,
        action: params.action,
        oldValue: (params.oldValue as Prisma.InputJsonValue) ?? undefined,
        newValue: (params.newValue as Prisma.InputJsonValue) ?? undefined,
        ipAddress: params.ipAddress ?? null,
        requestId: params.requestId ?? null,
        prevHash,
        hash,
        createdAt: now,
      },
    });
  }

  async queryLogs(
    institutionId: string,
    opts: { entityType?: string; entityId?: string; limit?: number; cursor?: string },
  ) {
    const take = Math.min(opts.limit ?? 50, 100);
    const items = await this.prisma.auditLog.findMany({
      where: {
        institutionId,
        ...(opts.entityType ? { entityType: opts.entityType } : {}),
        ...(opts.entityId ? { entityId: opts.entityId } : {}),
      },
      orderBy: { createdAt: 'desc' },
      take: take + 1,
      ...(opts.cursor ? { cursor: { id: opts.cursor }, skip: 1 } : {}),
      include: {
        actor: { select: { id: true, fullName: true, email: true } },
      },
    });

    const hasMore = items.length > take;
    const trimmed = hasMore ? items.slice(0, take) : items;
    return {
      items: trimmed,
      nextCursor: hasMore ? trimmed[trimmed.length - 1].id : null,
      hasMore,
    };
  }

  async verifyChain(institutionId: string): Promise<{ valid: boolean; checkedCount: number }> {
    const logs = await this.prisma.auditLog.findMany({
      where: { institutionId },
      orderBy: { createdAt: 'asc' },
    });
    for (let i = 1; i < logs.length; i++) {
      if (logs[i].prevHash !== logs[i - 1].hash) {
        return { valid: false, checkedCount: i + 1 };
      }
    }
    return { valid: true, checkedCount: logs.length };
  }
}

@ApiTags('Audit')
@Controller('admin/audit-logs')
export class AuditController {
  constructor(private readonly auditService: AuditService) {}

  @Get()
  @Roles(UserRole.IT_ADMIN, UserRole.SUPER_ADMIN, UserRole.VICE_CHAIRMAN, UserRole.CHAIRMAN)
  list(
    @CurrentUser() user: AuthenticatedUser,
    @Query('entityType') entityType?: string,
    @Query('entityId') entityId?: string,
    @Query('limit') limit?: string,
    @Query('cursor') cursor?: string,
  ) {
    return this.auditService.queryLogs(user.institutionId, {
      entityType,
      entityId,
      limit: limit ? Number(limit) : undefined,
      cursor,
    });
  }

  @Get('verify-chain')
  @Roles(UserRole.IT_ADMIN, UserRole.SUPER_ADMIN)
  verify(@CurrentUser() user: AuthenticatedUser) {
    return this.auditService.verifyChain(user.institutionId);
  }
}

@Module({
  controllers: [AuditController],
  providers: [AuditService],
  exports: [AuditService],
})
export class AuditModule {}
