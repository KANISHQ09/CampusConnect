import { Body, Controller, Get, Headers, Ip, Module, Param, Post, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { ApprovalDecision, UserRole } from '@campus-connect/shared-types';
import { ApprovalDecisionSchema } from '@campus-connect/validation';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import { AuthenticatedUser, CurrentUser, Roles } from '../../common/decorators/auth.decorators';
import { ApprovalsService } from './approvals.service';

@ApiTags('Approvals (Human Decision System)')
@Controller('approvals')
export class ApprovalsController {
  constructor(private readonly approvalsService: ApprovalsService) {}

  @Get('inbox')
  @Roles(
    UserRole.FACULTY,
    UserRole.TG,
    UserRole.HOD,
    UserRole.IT_SECURITY_HEAD,
    UserRole.GRIEVANCE_OFFICER,
    UserRole.EXAM_CONTROLLER,
    UserRole.VICE_CHAIRMAN,
    UserRole.CHAIRMAN,
    UserRole.IT_ADMIN,
  )
  inbox(@CurrentUser() user: AuthenticatedUser, @Query('status') status?: string): Promise<unknown> {
    return this.approvalsService.getInbox(user.institutionId, user.userId, status ?? 'PENDING');
  }

  @Post(':stepId/decide')
  @Roles(
    UserRole.FACULTY,
    UserRole.TG,
    UserRole.HOD,
    UserRole.IT_SECURITY_HEAD,
    UserRole.GRIEVANCE_OFFICER,
    UserRole.EXAM_CONTROLLER,
    UserRole.VICE_CHAIRMAN,
    UserRole.CHAIRMAN,
    UserRole.IT_ADMIN,
  )
  decide(
    @CurrentUser() user: AuthenticatedUser,
    @Param('stepId') stepId: string,
    @Body(new ZodValidationPipe(ApprovalDecisionSchema)) body: any,
    @Headers('idempotency-key') idempotencyKey: string | undefined,
    @Ip() ip: string,
  ): Promise<unknown> {
    return this.approvalsService.decideStep({
      institutionId: user.institutionId,
      stepId,
      actorId: user.userId,
      actorName: user.fullName,
      actorRoles: user.roles,
      decision: body.decision as ApprovalDecision,
      remarks: body.remarks,
      reassignToUserId: body.reassignToUserId,
      expectedVersion: body.expectedVersion,
      idempotencyKey,
      ipAddress: ip,
    });
  }
}

@Module({
  controllers: [ApprovalsController],
  providers: [ApprovalsService],
  exports: [ApprovalsService],
})
export class ApprovalsModule {}
