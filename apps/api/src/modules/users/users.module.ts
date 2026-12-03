import { Body, Controller, Get, Injectable, Module, Param, Post, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import * as argon2 from 'argon2';
import { UserRole } from '@campus-connect/shared-types';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../audit/audit.module';
import { AuthenticatedUser, CurrentUser, Roles } from '../../common/decorators/auth.decorators';

export interface CsvImportReport {
  totalRows: number;
  createdCount: number;
  skippedDuplicateCount: number;
  errorCount: number;
  errors: Array<{ row: number; email?: string; reason: string }>;
}

@Injectable()
export class UsersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

  async listUsers(institutionId: string, roleFilter?: string, search?: string) {
    const users = await this.prisma.user.findMany({
      where: {
        institutionId,
        active: true,
        ...(search
          ? {
              OR: [
                { fullName: { contains: search, mode: 'insensitive' } },
                { email: { contains: search, mode: 'insensitive' } },
                { registrationNumber: { contains: search, mode: 'insensitive' } },
              ],
            }
          : {}),
        ...(roleFilter
          ? { userRoles: { some: { role: { code: roleFilter } } } }
          : {}),
      },
      include: {
        department: { select: { id: true, code: true, name: true } },
        userRoles: { include: { role: true } },
      },
      orderBy: { fullName: 'asc' },
      take: 100,
    });

    return users.map((u) => ({
      id: u.id,
      email: u.email,
      fullName: u.fullName,
      registrationNumber: u.registrationNumber,
      department: u.department,
      roles: u.userRoles.map((ur) => ur.role.code),
      emailVerified: u.emailVerified,
      mfaEnabled: u.mfaEnabled,
    }));
  }

  async assignRole(
    institutionId: string,
    actorId: string,
    targetUserId: string,
    body: { roleCode: UserRole; scopeType?: string; scopeId?: string },
  ) {
    const role = await this.prisma.role.findUnique({ where: { code: body.roleCode } });
    if (!role) {
      throw new Error(`Role ${body.roleCode} not found`);
    }
    const existing = await this.prisma.userRoleAssignment.findFirst({
      where: {
        institutionId,
        userId: targetUserId,
        roleId: role.id,
        scopeType: body.scopeType ?? 'INSTITUTION',
      },
    });
    if (existing) return existing;

    const assignment = await this.prisma.userRoleAssignment.create({
      data: {
        institutionId,
        userId: targetUserId,
        roleId: role.id,
        scopeType: body.scopeType ?? 'INSTITUTION',
        scopeId: body.scopeId ?? institutionId,
      },
    });

    await this.auditService.append({
      institutionId,
      actorId,
      entityType: 'USER_ROLE',
      entityId: assignment.id,
      action: 'ROLE_ASSIGNED',
      newValue: { targetUserId, roleCode: body.roleCode },
    });

    return assignment;
  }

  async bulkImportCsv(
    institutionId: string,
    actorId: string,
    csvText: string,
  ): Promise<CsvImportReport> {
    const lines = csvText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length < 2) {
      return { totalRows: 0, createdCount: 0, skippedDuplicateCount: 0, errorCount: 0, errors: [] };
    }

    const headers = lines[0].split(',').map((h) => h.trim().toLowerCase());
    const idx = (name: string) => headers.indexOf(name);
    const report: CsvImportReport = {
      totalRows: lines.length - 1,
      createdCount: 0,
      skippedDuplicateCount: 0,
      errorCount: 0,
      errors: [],
    };

    const roles = await this.prisma.role.findMany();
    const roleByCode = new Map(roles.map((r) => [r.code, r.id]));
    const departments = await this.prisma.department.findMany({ where: { institutionId } });
    const deptByCode = new Map(departments.map((d) => [d.code.toUpperCase(), d.id]));
    const defaultHash = await argon2.hash('CampusTemp@2026!');

    for (let i = 1; i < lines.length; i++) {
      const cols = lines[i].split(',').map((c) => c.trim());
      const email = cols[idx('email')]?.toLowerCase();
      const fullName = cols[idx('fullname')] || cols[idx('full_name')] || cols[idx('name')];
      const regNo = cols[idx('registrationnumber')] || cols[idx('registration_number')] || '';
      const roleCode = (cols[idx('role')] || 'STUDENT').toUpperCase();
      const deptCode = (cols[idx('department')] || '').toUpperCase();

      if (!email || !email.includes('@') || !fullName) {
        report.errorCount++;
        report.errors.push({ row: i + 1, email, reason: 'Missing valid email or fullName' });
        continue;
      }

      const roleId = roleByCode.get(roleCode);
      if (!roleId) {
        report.errorCount++;
        report.errors.push({ row: i + 1, email, reason: `Unknown role: ${roleCode}` });
        continue;
      }

      const existing = await this.prisma.user.findUnique({
        where: { institutionId_email: { institutionId, email } },
      });
      if (existing) {
        report.skippedDuplicateCount++;
        continue;
      }

      const deptId = deptCode ? deptByCode.get(deptCode) ?? null : null;
      const created = await this.prisma.user.create({
        data: {
          institutionId,
          departmentId: deptId,
          email,
          fullName,
          registrationNumber: regNo || null,
          passwordHash: defaultHash,
          emailVerified: true,
        },
      });

      await this.prisma.userRoleAssignment.create({
        data: {
          institutionId,
          userId: created.id,
          roleId,
          scopeType: deptId ? 'DEPARTMENT' : 'INSTITUTION',
          scopeId: deptId ?? institutionId,
        },
      });
      report.createdCount++;
    }

    await this.auditService.append({
      institutionId,
      actorId,
      entityType: 'BULK_IMPORT',
      entityId: institutionId,
      action: 'USERS_CSV_IMPORTED',
      newValue: report,
    });

    return report;
  }
}

@ApiTags('Users')
@Controller('users')
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Get()
  list(
    @CurrentUser() user: AuthenticatedUser,
    @Query('role') role?: string,
    @Query('search') search?: string,
  ) {
    return this.usersService.listUsers(user.institutionId, role, search);
  }

  @Post(':id/roles')
  @Roles(UserRole.IT_ADMIN, UserRole.SUPER_ADMIN)
  assignRole(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') targetUserId: string,
    @Body() body: { roleCode: UserRole; scopeType?: string; scopeId?: string },
  ) {
    return this.usersService.assignRole(user.institutionId, user.userId, targetUserId, body);
  }

  @Post('bulk-import')
  @Roles(UserRole.IT_ADMIN, UserRole.SUPER_ADMIN)
  bulkImport(@CurrentUser() user: AuthenticatedUser, @Body('csv') csv: string) {
    return this.usersService.bulkImportCsv(user.institutionId, user.userId, csv ?? '');
  }
}

@Module({
  controllers: [UsersController],
  providers: [UsersService],
  exports: [UsersService],
})
export class UsersModule {}
