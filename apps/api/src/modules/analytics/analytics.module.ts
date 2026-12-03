import { Controller, Get, Injectable, Module } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { UserRole } from '@campus-connect/shared-types';
import { PrismaService } from '../../prisma/prisma.service';
import { AuthenticatedUser, CurrentUser } from '../../common/decorators/auth.decorators';

@Injectable()
export class AnalyticsService {
  constructor(private readonly prisma: PrismaService) {}

  async getDashboard(user: AuthenticatedUser): Promise<unknown> {
    const isOnlyStudent = user.roles.every((r) => r === UserRole.STUDENT);
    const reqFilter = isOnlyStudent
      ? { institutionId: user.institutionId, studentId: user.userId }
      : { institutionId: user.institutionId };

    const [
      totalRequests,
      pendingApprovals,
      criticalCount,
      upcomingAppointments,
      overdueSteps,
      requestsByCategory,
    ] = await Promise.all([
      this.prisma.request.count({ where: reqFilter }),
      this.prisma.approvalStep.count({
        where: {
          institutionId: user.institutionId,
          status: 'PENDING',
          active: true,
          ...(isOnlyStudent ? { requestId: '__none__' } : {}),
        },
      }),
      this.prisma.request.count({
        where: { ...reqFilter, priority: 'CRITICAL' },
      }),
      this.prisma.appointment.count({
        where: {
          institutionId: user.institutionId,
          status: { in: ['PROPOSED', 'CONFIRMED', 'RESCHEDULED'] },
          ...(isOnlyStudent ? { studentId: user.userId } : {}),
        },
      }),
      this.prisma.approvalStep.findMany({
        where: {
          institutionId: user.institutionId,
          status: 'PENDING',
          active: true,
          dueAt: { lt: new Date() },
        },
        include: {
          assignedUser: { select: { id: true, fullName: true } },
          workflowInstance: {
            include: { request: { select: { id: true, trackingId: true, title: true, priority: true } } },
          },
        },
        take: 15,
      }),
      this.prisma.request.groupBy({
        by: ['categoryId'],
        where: reqFilter,
        _count: { _all: true },
      }),
    ]);

    const categories = await this.prisma.requestCategory.findMany({
      where: { institutionId: user.institutionId },
    });
    const catMap = new Map(categories.map((c) => [c.id, c.name]));

    const resolvedCount = await this.prisma.request.count({
      where: { ...reqFilter, status: { in: ['RESOLVED', 'CLOSED', 'APPOINTMENT_SCHEDULED'] } },
    });

    const resolutionRate = totalRequests > 0 ? Math.round((resolvedCount / totalRequests) * 100) : 0;

    // 12-hour activity buckets for bar chart matching UI design
    const recentRequests = await this.prisma.request.findMany({
      where: reqFilter,
      select: { createdAt: true },
      orderBy: { createdAt: 'desc' },
      take: 200,
    });
    const bucketLabels = ['8AM', '9AM', '10AM', '11AM', '12PM', '1PM', '2PM', '3PM', '4PM', '5PM', '6PM', '7PM'];
    const hourlyActivity = bucketLabels.map((label, idx) => {
      const targetHour = 8 + idx;
      const count = recentRequests.filter((r) => r.createdAt.getHours() === targetHour).length;
      return { label, count };
    });

    return {
      kpis: {
        totalRequests,
        pendingApprovals,
        criticalCount,
        upcomingAppointments,
        resolutionRate,
      },
      hourlyActivity,
      categoryBreakdown: requestsByCategory.map((g) => ({
        categoryName: catMap.get(g.categoryId) ?? 'Other',
        count: g._count._all,
      })),
      overdueEscalations: isOnlyStudent ? [] : overdueSteps,
    };
  }
}

@ApiTags('Analytics')
@Controller('analytics')
export class AnalyticsController {
  constructor(private readonly analyticsService: AnalyticsService) {}

  @Get('dashboard')
  dashboard(@CurrentUser() user: AuthenticatedUser): Promise<unknown> {
    return this.analyticsService.getDashboard(user);
  }
}

@Module({
  controllers: [AnalyticsController],
  providers: [AnalyticsService],
  exports: [AnalyticsService],
})
export class AnalyticsModule {}
