import { Body, Controller, Get, Module, Param, Post } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { UserRole } from '@campus-connect/shared-types';
import { AuthenticatedUser, CurrentUser, Roles } from '../../common/decorators/auth.decorators';
import { AiService } from './ai.service';

@ApiTags('AI Intelligence (Advisory Only)')
@Controller('ai')
export class AiController {
  constructor(private readonly aiService: AiService) {}

  @Post('analyze')
  analyze(
    @CurrentUser() user: AuthenticatedUser,
    @Body() body: { requestId: string; text: string },
  ): Promise<unknown> {
    return this.aiService.analyzeRequest(user.institutionId, body.requestId, body.text);
  }

  @Post('draft')
  draft(
    @CurrentUser() user: AuthenticatedUser,
    @Body() body: { requestId: string; text: string; clarificationAnswers?: Record<string, string> },
  ) {
    return this.aiService.generateDraft(
      user.institutionId,
      body.requestId,
      body.text,
      body.clarificationAnswers,
    );
  }

  @Post('drafts/:id/approve')
  confirmDraft(@CurrentUser() user: AuthenticatedUser, @Param('id') draftId: string) {
    return this.aiService.confirmStudentDraft(user.institutionId, user.userId, draftId);
  }

  @Post('recommend-route')
  recommendRoute(
    @CurrentUser() user: AuthenticatedUser,
    @Body() body: { requestId: string; summaryText: string; categorySlug: string },
  ) {
    return this.aiService.recommendRoute(
      user.institutionId,
      body.requestId,
      body.summaryText,
      body.categorySlug,
    );
  }

  @Get('requests/:requestId/executive-summary')
  @Roles(
    UserRole.FACULTY,
    UserRole.TG,
    UserRole.HOD,
    UserRole.IT_SECURITY_HEAD,
    UserRole.GRIEVANCE_OFFICER,
    UserRole.EXAM_CONTROLLER,
    UserRole.VICE_CHAIRMAN,
    UserRole.CHAIRMAN,
  )
  executiveSummary(
    @CurrentUser() user: AuthenticatedUser,
    @Param('requestId') requestId: string,
  ) {
    return this.aiService.getOrCreateExecutiveSummary(user.institutionId, requestId);
  }
}

@Module({
  controllers: [AiController],
  providers: [AiService],
  exports: [AiService],
})
export class AiModule {}
