import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ZodSchema } from 'zod';
import {
  DraftGenerationSchema,
  ExecutiveSummarySchema,
  RequestAnalysisSchema,
  RouteRecommendationSchema,
} from '@campus-connect/validation';
import { ConfidentialityLevel } from '@campus-connect/shared-types';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../audit/audit.module';
import {
  delimitUntrustedInput,
  evaluateDeterministicRiskRules,
  maxPriority,
  redactSensitiveText,
} from './ai.safety';
import {
  DeterministicMockLlmProvider,
  GeminiLlmProvider,
  LlmProvider,
} from './ai.providers';

@Injectable()
export class AiService {
  private readonly provider: LlmProvider;
  private readonly fallbackProvider = new DeterministicMockLlmProvider();

  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {
    this.provider =
      process.env.AI_PROVIDER === 'gemini' && process.env.GEMINI_API_KEY
        ? new GeminiLlmProvider()
        : this.fallbackProvider;
  }

  /**
   * Validates LLM output against strict Zod schema with up to 2 retries,
   * falling back to deterministic/manual output on failure (SRS-F-034).
   */
  async runWithZodRetry<T>(
    schema: ZodSchema<T>,
    fn: () => Promise<unknown>,
    fallbackFn: () => Promise<unknown>,
  ): Promise<{ data: T; usedFallback: boolean }> {
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        const raw = await fn();
        const parsed = schema.safeParse(raw);
        if (parsed.success) {
          return { data: parsed.data, usedFallback: false };
        }
      } catch {
        // retry
      }
    }
    const fbRaw = await fallbackFn();
    const fbParsed = schema.parse(fbRaw);
    return { data: fbParsed, usedFallback: true };
  }

  async analyzeRequest(institutionId: string, requestId: string, rawText: string): Promise<any> {
    const reqRecord = await this.prisma.request.findFirst({
      where: { id: requestId, institutionId },
    });
    if (!reqRecord) throw new NotFoundException('Request not found');

    const redacted = redactSensitiveText(rawText);
    const delimited = delimitUntrustedInput(redacted);
    const risk = evaluateDeterministicRiskRules(rawText);

    const { data, usedFallback } = await this.runWithZodRetry(
      RequestAnalysisSchema,
      () => this.provider.analyzeRequest(delimited),
      () => this.fallbackProvider.analyzeRequest(delimited),
    );

    const finalPriority = maxPriority(data.priority, risk.priorityFloor);
    const mergedFlags = Array.from(new Set([...data.riskFlags, ...risk.riskFlags]));

    const saved = await this.prisma.aiAnalysis.create({
      data: {
        institutionId,
        requestId,
        categorySlug: risk.suggestedCategorySlug ?? data.categorySlug,
        aiPriority: data.priority,
        deterministicPriority: risk.priorityFloor,
        finalPriority,
        summary: data.summary,
        extractedFacts: data.extractedFacts,
        missingInformation: data.missingInformation,
        clarifyingQuestions: data.clarifyingQuestions,
        recommendedAuthorityRole: data.recommendedAuthorityRole,
        routingReasoning: data.routingReasoning,
        confidenceScore: data.confidenceScore,
        confidentialitySuggested:
          risk.confidentialityFloor === ConfidentialityLevel.CONFIDENTIAL
            ? ConfidentialityLevel.CONFIDENTIAL
            : data.confidentialitySuggested,
        riskFlags: mergedFlags,
        modelName: usedFallback ? this.fallbackProvider.name : this.provider.name,
        modelVersion: usedFallback ? this.fallbackProvider.version : this.provider.version,
        redactedPromptPreview: redacted.slice(0, 500),
      },
    });

    await this.auditService.append({
      institutionId,
      entityType: 'AI_ANALYSIS',
      entityId: saved.id,
      action: 'AI_REQUEST_ANALYZED',
      newValue: {
        requestId,
        categorySlug: saved.categorySlug,
        finalPriority,
        recommendedAuthorityRole: saved.recommendedAuthorityRole,
      },
    });

    return saved;
  }

  async generateDraft(
    institutionId: string,
    requestId: string,
    rawText: string,
    clarificationAnswers?: Record<string, string>,
  ) {
    const reqRecord = await this.prisma.request.findFirst({
      where: { id: requestId, institutionId },
    });
    if (!reqRecord) throw new NotFoundException('Request not found');

    const redacted = redactSensitiveText(rawText);
    const delimited = delimitUntrustedInput(redacted);

    const { data } = await this.runWithZodRetry(
      DraftGenerationSchema,
      () => this.provider.generateDraft(delimited, clarificationAnswers),
      () => this.fallbackProvider.generateDraft(delimited, clarificationAnswers),
    );

    const latestDraft = await this.prisma.aiDraft.findFirst({
      where: { requestId },
      orderBy: { version: 'desc' },
    });
    const nextVersion = (latestDraft?.version ?? 0) + 1;

    const draft = await this.prisma.aiDraft.create({
      data: {
        institutionId,
        requestId,
        version: nextVersion,
        formalTitle: data.formalTitle,
        formalBody: data.formalBody,
        confirmedByStudent: false,
      },
    });

    return draft;
  }

  /**
   * SRS Section 16: Confirms the student's draft ONLY. Never approves an institutional request.
   */
  async confirmStudentDraft(institutionId: string, studentId: string, draftId: string) {
    const draft = await this.prisma.aiDraft.findFirst({
      where: { id: draftId, institutionId },
      include: { request: true },
    });
    if (!draft) throw new NotFoundException('Draft not found');
    if (draft.request.studentId !== studentId) {
      throw new ForbiddenException('Only the authoring student may confirm their draft');
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      const confirmed = await tx.aiDraft.update({
        where: { id: draftId },
        data: { confirmedByStudent: true, confirmedAt: new Date() },
      });
      await tx.request.update({
        where: { id: draft.requestId },
        data: {
          title: draft.formalTitle,
          formalBody: draft.formalBody,
          status: 'READY_FOR_SUBMISSION',
        },
      });
      return confirmed;
    });

    return updated;
  }

  async recommendRoute(institutionId: string, requestId: string, summaryText: string, categorySlug: string) {
    const { data } = await this.runWithZodRetry(
      RouteRecommendationSchema,
      () => this.provider.recommendRoute(summaryText, categorySlug),
      () => this.fallbackProvider.recommendRoute(summaryText, categorySlug),
    );

    return this.prisma.aiRecommendation.create({
      data: {
        institutionId,
        requestId,
        recommendedAuthorityRole: data.recommendedAuthorityRole,
        alternativeAuthorityRole: data.alternativeAuthorityRole,
        reasoningSummary: data.reasoningSummary,
        confidenceScore: data.confidenceScore,
        advisoryOnly: true,
      },
    });
  }

  async getOrCreateExecutiveSummary(institutionId: string, requestId: string) {
    const reqRecord = await this.prisma.request.findFirst({
      where: { id: requestId, institutionId },
    });
    if (!reqRecord) throw new NotFoundException('Request not found');

    const latestAnalysis = await this.prisma.aiAnalysis.findFirst({
      where: { requestId, institutionId },
      orderBy: { createdAt: 'desc' },
    });

    if (latestAnalysis?.executiveSummary) {
      return {
        ...(latestAnalysis.executiveSummary as Record<string, unknown>),
        advisoryNotice: 'AI summary is advisory only. Decision authority belongs exclusively to authenticated humans.',
      };
    }

    const body = reqRecord.formalBody || reqRecord.originalDescription;
    const category = await this.prisma.requestCategory.findUnique({ where: { id: reqRecord.categoryId } });

    const { data } = await this.runWithZodRetry(
      ExecutiveSummarySchema,
      () => this.provider.summarizeForAuthority(redactSensitiveText(body), category?.slug ?? 'academic'),
      () =>
        this.fallbackProvider.summarizeForAuthority(
          redactSensitiveText(body),
          category?.slug ?? 'academic',
        ),
    );

    if (latestAnalysis) {
      await this.prisma.aiAnalysis.update({
        where: { id: latestAnalysis.id },
        data: { executiveSummary: data },
      });
    }

    return {
      ...data,
      advisoryNotice: 'AI summary is advisory only. Decision authority belongs exclusively to authenticated humans.',
    };
  }
}
