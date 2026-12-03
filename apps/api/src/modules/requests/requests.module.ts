import {
  Body,
  Controller,
  Get,
  Headers,
  Module,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { CommentVisibility } from '@campus-connect/shared-types';
import {
  AddCommentSchema,
  CreateRequestSchema,
  SubmitRequestSchema,
  UpdateRequestSchema,
} from '@campus-connect/validation';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import { AuthenticatedUser, CurrentUser } from '../../common/decorators/auth.decorators';
import { AiModule } from '../ai/ai.module';
import { WorkflowsModule } from '../workflows/workflows.module';
import { RequestsPolicy } from './requests.policy';
import { RequestsService } from './requests.service';

@ApiTags('Requests')
@Controller('requests')
export class RequestsController {
  constructor(private readonly requestsService: RequestsService) {}

  @Post()
  create(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(CreateRequestSchema)) body: any,
  ): Promise<unknown> {
    return this.requestsService.createDraft(user, body);
  }

  @Get()
  list(
    @CurrentUser() user: AuthenticatedUser,
    @Query('status') status?: string,
    @Query('priority') priority?: string,
    @Query('cursor') cursor?: string,
    @Query('limit') limit?: string,
    @Query('scope') scope?: string,
  ) {
    return this.requestsService.listRequests(user, {
      status,
      priority,
      cursor,
      limit: limit ? Number(limit) : undefined,
      scope,
    });
  }

  @Get(':id')
  detail(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string): Promise<unknown> {
    return this.requestsService.getRequestDetail(user, id);
  }

  @Patch(':id')
  update(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(UpdateRequestSchema)) body: any,
  ): Promise<unknown> {
    return this.requestsService.updateDraft(user, id, body);
  }

  @Post(':id/submit')
  submit(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(SubmitRequestSchema)) body: any,
    @Headers('idempotency-key') idempotencyKey?: string,
  ): Promise<unknown> {
    return this.requestsService.submitRequest(user, id, body, idempotencyKey);
  }

  @Post(':id/withdraw')
  withdraw(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string) {
    return this.requestsService.withdrawRequest(user, id);
  }

  @Post(':id/comments')
  comment(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(AddCommentSchema)) body: any,
  ) {
    return this.requestsService.addComment(
      user,
      id,
      body.body,
      body.visibility as CommentVisibility,
    );
  }

  @Post(':id/attachments')
  addAttachment(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() body: { fileName: string; mimeType: string; sizeBytes: number; contentBase64?: string },
  ) {
    return this.requestsService.registerAttachment(user, id, body);
  }

  @Get(':id/attachments/:attachmentId/signed-url')
  getSignedUrl(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Param('attachmentId') attachmentId: string,
  ) {
    return this.requestsService.getSignedAttachmentUrl(user, id, attachmentId);
  }
}

@Module({
  imports: [AiModule, WorkflowsModule],
  controllers: [RequestsController],
  providers: [RequestsService, RequestsPolicy],
  exports: [RequestsService, RequestsPolicy],
})
export class RequestsModule {}
