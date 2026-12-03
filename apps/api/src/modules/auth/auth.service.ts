import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as argon2 from 'argon2';
import { createHash, randomBytes, randomUUID } from 'crypto';
import { authenticator } from 'otplib';
import { PRIVILEGED_ROLES, UserRole } from '@campus-connect/shared-types';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../audit/audit.module';
import { AuthenticatedUser } from '../../common/decorators/auth.decorators';

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    private readonly auditService: AuditService,
  ) {}

  private hashToken(raw: string): string {
    return createHash('sha256').update(raw).digest('hex');
  }

  async register(input: {
    institutionCode: string;
    campusCode?: string;
    departmentCode?: string;
    email: string;
    password: string;
    fullName: string;
    registrationNumber: string;
    dpdpConsentAccepted: boolean;
  }) {
    const institution = await this.prisma.institution.findUnique({
      where: { code: input.institutionCode },
    });
    if (!institution) {
      throw new BadRequestException('Invalid institution code');
    }

    const existing = await this.prisma.user.findUnique({
      where: { institutionId_email: { institutionId: institution.id, email: input.email } },
    });
    if (existing) {
      throw new ConflictException('Email is already registered in this institution');
    }

    const campus = input.campusCode
      ? await this.prisma.campus.findUnique({
          where: { institutionId_code: { institutionId: institution.id, code: input.campusCode } },
        })
      : null;

    const department = input.departmentCode
      ? await this.prisma.department.findUnique({
          where: {
            institutionId_code: { institutionId: institution.id, code: input.departmentCode },
          },
        })
      : null;

    const studentRole = await this.prisma.role.findUnique({ where: { code: UserRole.STUDENT } });
    if (!studentRole) {
      throw new BadRequestException('Student role is not configured');
    }

    const passwordHash = await argon2.hash(input.password);
    const verifyToken = randomBytes(24).toString('hex');

    const user = await this.prisma.$transaction(async (tx) => {
      const created = await tx.user.create({
        data: {
          institutionId: institution.id,
          campusId: campus?.id ?? null,
          departmentId: department?.id ?? null,
          email: input.email.toLowerCase(),
          passwordHash,
          fullName: input.fullName,
          registrationNumber: input.registrationNumber,
          emailVerifyToken: verifyToken,
          emailVerified: false,
        },
      });

      await tx.userRoleAssignment.create({
        data: {
          institutionId: institution.id,
          userId: created.id,
          roleId: studentRole.id,
          scopeType: 'INSTITUTION',
          scopeId: institution.id,
        },
      });

      await tx.consentRecord.create({
        data: {
          institutionId: institution.id,
          userId: created.id,
          purpose: 'INSTITUTIONAL_GRIEVANCE_AND_APPOINTMENT_PROCESSING',
          policyVersion: 'DPDP-2023-v1',
          accepted: input.dpdpConsentAccepted,
        },
      });

      await this.auditService.append(
        {
          institutionId: institution.id,
          actorId: created.id,
          actorRole: UserRole.STUDENT,
          entityType: 'USER',
          entityId: created.id,
          action: 'USER_REGISTERED',
          newValue: { email: created.email, registrationNumber: created.registrationNumber },
        },
        tx,
      );

      return created;
    });

    return {
      id: user.id,
      email: user.email,
      fullName: user.fullName,
      emailVerified: user.emailVerified,
      verificationTokenPreview: process.env.NODE_ENV === 'production' ? undefined : verifyToken,
    };
  }

  async verifyEmail(token: string) {
    const user = await this.prisma.user.findFirst({ where: { emailVerifyToken: token } });
    if (!user) {
      throw new BadRequestException('Invalid or expired verification token');
    }
    await this.prisma.user.update({
      where: { id: user.id },
      data: { emailVerified: true, emailVerifyToken: null },
    });
    return { verified: true };
  }

  async login(input: { email: string; password: string; totpCode?: string }, ipAddress?: string) {
    const user = await this.prisma.user.findFirst({
      where: { email: input.email.toLowerCase(), active: true },
      include: {
        userRoles: {
          include: {
            role: {
              include: { permissions: true },
            },
          },
        },
      },
    });

    if (!user) {
      throw new UnauthorizedException('Invalid credentials');
    }

    if (user.lockedUntil && user.lockedUntil > new Date()) {
      throw new ForbiddenException('Account temporarily locked due to failed attempts');
    }

    const validPassword = await argon2.verify(user.passwordHash, input.password);
    if (!validPassword) {
      const nextCount = user.failedLoginCount + 1;
      const lockedUntil = nextCount >= 5 ? new Date(Date.now() + 15 * 60 * 1000) : null;
      await this.prisma.user.update({
        where: { id: user.id },
        data: { failedLoginCount: nextCount, lockedUntil },
      });
      await this.auditService.append({
        institutionId: user.institutionId,
        actorId: user.id,
        entityType: 'AUTH',
        entityId: user.id,
        action: 'LOGIN_FAILED',
        ipAddress,
        newValue: { failedLoginCount: nextCount },
      });
      throw new UnauthorizedException('Invalid credentials');
    }

    const roles = user.userRoles.map((ur) => ur.role.code as UserRole);
    const permissions = Array.from(
      new Set(user.userRoles.flatMap((ur) => ur.role.permissions.map((p) => p.permission))),
    );

    if (user.mfaEnabled) {
      if (!input.totpCode) {
        return { mfaRequired: true };
      }
      if (!user.mfaSecretEncrypted || !authenticator.verify({ token: input.totpCode, secret: user.mfaSecretEncrypted })) {
        throw new UnauthorizedException('Invalid TOTP code');
      }
    }

    await this.prisma.user.update({
      where: { id: user.id },
      data: { failedLoginCount: 0, lockedUntil: null },
    });

    const authUser: AuthenticatedUser = {
      userId: user.id,
      institutionId: user.institutionId,
      campusId: user.campusId,
      departmentId: user.departmentId,
      email: user.email,
      fullName: user.fullName,
      roles,
      permissions,
    };

    const accessToken = await this.jwtService.signAsync(authUser, {
      secret: process.env.JWT_ACCESS_SECRET ?? 'dev-access-secret-change-in-production-32chars',
      expiresIn: process.env.JWT_ACCESS_EXPIRES_IN ?? '15m',
    });

    const rawRefresh = randomBytes(48).toString('hex');
    const familyId = randomUUID();
    await this.prisma.refreshToken.create({
      data: {
        userId: user.id,
        familyId,
        tokenHash: this.hashToken(rawRefresh),
        expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
      },
    });

    await this.auditService.append({
      institutionId: user.institutionId,
      actorId: user.id,
      actorRole: roles[0] ?? 'USER',
      entityType: 'AUTH',
      entityId: user.id,
      action: 'LOGIN_SUCCESS',
      ipAddress,
    });

    const requiresMfaEnrollment =
      !user.mfaEnabled && roles.some((r) => PRIVILEGED_ROLES.has(r));

    return {
      mfaRequired: false,
      requiresMfaEnrollment,
      accessToken,
      refreshToken: rawRefresh,
      user: {
        id: user.id,
        institutionId: user.institutionId,
        campusId: user.campusId,
        departmentId: user.departmentId,
        email: user.email,
        fullName: user.fullName,
        registrationNumber: user.registrationNumber,
        roles,
        mfaEnabled: user.mfaEnabled,
        emailVerified: user.emailVerified,
      },
    };
  }

  async refresh(rawRefresh: string) {
    const tokenHash = this.hashToken(rawRefresh);
    const existing = await this.prisma.refreshToken.findUnique({
      where: { tokenHash },
      include: {
        user: {
          include: {
            userRoles: { include: { role: { include: { permissions: true } } } },
          },
        },
      },
    });

    if (!existing || existing.expiresAt < new Date()) {
      throw new UnauthorizedException('Invalid or expired refresh token');
    }

    // Reuse detection: revoke entire token family (SRS Section 7)
    if (existing.revokedAt) {
      await this.prisma.refreshToken.updateMany({
        where: { familyId: existing.familyId },
        data: { revokedAt: new Date() },
      });
      throw new UnauthorizedException('Refresh token reuse detected; session revoked');
    }

    const newRawRefresh = randomBytes(48).toString('hex');
    const newRecord = await this.prisma.$transaction(async (tx) => {
      const created = await tx.refreshToken.create({
        data: {
          userId: existing.userId,
          familyId: existing.familyId,
          tokenHash: this.hashToken(newRawRefresh),
          expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
        },
      });
      await tx.refreshToken.update({
        where: { id: existing.id },
        data: { revokedAt: new Date(), replacedBy: created.id },
      });
      return created;
    });

    const roles = existing.user.userRoles.map((ur) => ur.role.code as UserRole);
    const permissions = Array.from(
      new Set(existing.user.userRoles.flatMap((ur) => ur.role.permissions.map((p) => p.permission))),
    );
    const authUser: AuthenticatedUser = {
      userId: existing.user.id,
      institutionId: existing.user.institutionId,
      campusId: existing.user.campusId,
      departmentId: existing.user.departmentId,
      email: existing.user.email,
      fullName: existing.user.fullName,
      roles,
      permissions,
    };

    const accessToken = await this.jwtService.signAsync(authUser, {
      secret: process.env.JWT_ACCESS_SECRET ?? 'dev-access-secret-change-in-production-32chars',
      expiresIn: process.env.JWT_ACCESS_EXPIRES_IN ?? '15m',
    });

    return { accessToken, refreshToken: newRawRefresh, tokenId: newRecord.id };
  }

  async logout(rawRefresh?: string) {
    if (!rawRefresh) return { loggedOut: true };
    const tokenHash = this.hashToken(rawRefresh);
    await this.prisma.refreshToken.updateMany({
      where: { tokenHash },
      data: { revokedAt: new Date() },
    });
    return { loggedOut: true };
  }

  async setupMfa(userId: string) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new UnauthorizedException();
    const secret = authenticator.generateSecret();
    const otpauthUrl = authenticator.keyuri(user.email, 'CampusConnect', secret);
    await this.prisma.user.update({
      where: { id: userId },
      data: { mfaSecretEncrypted: secret },
    });
    return { secret, otpauthUrl };
  }

  async enableMfa(userId: string, totpCode: string) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user || !user.mfaSecretEncrypted) {
      throw new BadRequestException('MFA setup has not been initiated');
    }
    const ok = authenticator.verify({ token: totpCode, secret: user.mfaSecretEncrypted });
    if (!ok) {
      throw new BadRequestException('Invalid TOTP code');
    }
    await this.prisma.user.update({
      where: { id: userId },
      data: { mfaEnabled: true },
    });
    return { mfaEnabled: true };
  }

  async getMe(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: {
        institution: { select: { id: true, code: true, name: true } },
        campus: { select: { id: true, code: true, name: true } },
        department: { select: { id: true, code: true, name: true } },
        userRoles: { include: { role: true } },
      },
    });
    if (!user) throw new UnauthorizedException();
    return {
      id: user.id,
      institutionId: user.institutionId,
      institution: user.institution,
      campus: user.campus,
      department: user.department,
      email: user.email,
      fullName: user.fullName,
      registrationNumber: user.registrationNumber,
      roles: user.userRoles.map((ur) => ur.role.code),
      mfaEnabled: user.mfaEnabled,
      emailVerified: user.emailVerified,
    };
  }
}
