import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { PrismaModule } from './prisma/prisma.module';
import { JwtAuthGuard, RolesGuard, TenantGuard } from './common/guards/auth.guards';
import { AuditModule } from './modules/audit/audit.module';
import { AuthModule } from './modules/auth/auth.module';
import { OrganizationModule } from './modules/organization/organization.module';
import { UsersModule } from './modules/users/users.module';
import { HierarchyModule } from './modules/hierarchy/hierarchy.module';
import { AiModule } from './modules/ai/ai.module';
import { RoutingModule } from './modules/routing/routing.module';
import { WorkflowsModule } from './modules/workflows/workflows.module';
import { ApprovalsModule } from './modules/approvals/approvals.module';
import { RequestsModule } from './modules/requests/requests.module';
import { AvailabilityModule } from './modules/availability/availability.module';
import { AppointmentsModule } from './modules/appointments/appointments.module';
import { NotificationsModule } from './modules/notifications/notifications.module';
import { AnalyticsModule } from './modules/analytics/analytics.module';
import { AdminModule } from './modules/admin/admin.module';
import { IntegrationsModule } from './modules/integrations/integrations.module';

@Module({
  imports: [
    ThrottlerModule.forRoot([
      {
        ttl: 60000,
        limit: 120,
      },
    ]),
    PrismaModule,
    AuditModule,
    AuthModule,
    OrganizationModule,
    UsersModule,
    HierarchyModule,
    AiModule,
    RoutingModule,
    WorkflowsModule,
    ApprovalsModule,
    RequestsModule,
    AvailabilityModule,
    AppointmentsModule,
    NotificationsModule,
    AnalyticsModule,
    AdminModule,
    IntegrationsModule,
  ],
  providers: [
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    { provide: APP_GUARD, useClass: RolesGuard },
    { provide: APP_GUARD, useClass: TenantGuard },
  ],
})
export class AppModule {}
