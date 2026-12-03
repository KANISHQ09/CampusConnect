import { z } from 'zod';
import {
  ConfidentialityLevel,
  PriorityLevel,
  UserRole,
} from '@campus-connect/shared-types';

/**
 * Strict Zod schema for Engine 1 (AI Intelligence) analysis output.
 * Never includes approval, rejection, or access-grant fields (SRS-F-034, SRS-F-035).
 */
export const RequestAnalysisSchema = z
  .object({
    categorySlug: z.string().min(2).max(64),
    priority: z.nativeEnum(PriorityLevel),
    summary: z.string().min(10).max(600),
    extractedFacts: z.array(z.string().min(2).max(300)).max(12),
    missingInformation: z.array(z.string().min(2).max(300)).max(10),
    clarifyingQuestions: z.array(z.string().min(5).max(300)).max(5),
    recommendedAuthorityRole: z.nativeEnum(UserRole),
    routingReasoning: z.string().min(10).max(500),
    confidenceScore: z.number().min(0).max(1),
    confidentialitySuggested: z.nativeEnum(ConfidentialityLevel),
    riskFlags: z.array(z.string().min(2).max(120)).max(10),
  })
  .strict();

export type RequestAnalysisOutput = z.infer<typeof RequestAnalysisSchema>;

export const DraftGenerationSchema = z
  .object({
    formalTitle: z.string().min(8).max(180),
    formalBody: z.string().min(30).max(5000),
    suggestedCategorySlug: z.string().min(2).max(64),
  })
  .strict();

export type DraftGenerationOutput = z.infer<typeof DraftGenerationSchema>;

export const RouteRecommendationSchema = z
  .object({
    recommendedAuthorityRole: z.nativeEnum(UserRole),
    alternativeAuthorityRole: z.nativeEnum(UserRole).nullable(),
    reasoningSummary: z.string().min(10).max(600),
    confidenceScore: z.number().min(0).max(1),
    advisoryOnly: z.literal(true),
  })
  .strict();

export type RouteRecommendationOutput = z.infer<typeof RouteRecommendationSchema>;

export const ExecutiveSummarySchema = z
  .object({
    threeLineSummary: z.string().min(15).max(600),
    keyFacts: z.array(z.string().min(2).max(250)).min(1).max(6),
    missingEvidence: z.array(z.string().min(2).max(250)).max(5),
    suggestedNextAction: z.string().min(5).max(300),
  })
  .strict();

export type ExecutiveSummaryOutput = z.infer<typeof ExecutiveSummarySchema>;
