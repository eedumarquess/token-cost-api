import { z } from 'zod';
import { CurrencyAmountSchema } from './estimate';

// Schema para query params do GET /v1/cost/summary
export const SummaryQueryParamsSchema = z.object({
  from: z.string().datetime('from must be a valid ISO datetime string'),
  to: z.string().datetime('to must be a valid ISO datetime string'),
  tenant_id: z.string().min(1).optional(),
  operation: z.string().min(1).optional(),
  provider: z.string().min(1).optional(),
  model: z.string().min(1).optional(),
  document_id: z.string().min(1).optional(),
  request_id: z.string().min(1).optional(),
}).refine(
  (data) => {
    const fromDate = new Date(data.from);
    const toDate = new Date(data.to);
    return fromDate <= toDate;
  },
  {
    message: 'from date must be before or equal to to date',
    path: ['from'],
  }
);

// Schema para breakdown diário
export const DailyBreakdownSchema = z.object({
  date: z.string(), // ISO date string (YYYY-MM-DD)
  usd: z.number().nonnegative(),
  brl: z.number().nonnegative(),
  count: z.number().int().nonnegative(),
});

// Schema para breakdown por provider/model
export const ProviderModelBreakdownSchema = z.object({
  provider: z.string(),
  model: z.string(),
  usd: z.number().nonnegative(),
  brl: z.number().nonnegative(),
  count: z.number().int().nonnegative(),
  totalTokens: z.number().int().nonnegative().optional(),
});

// Schema para breakdown por operação
export const OperationBreakdownSchema = z.object({
  operation: z.string(),
  usd: z.number().nonnegative(),
  brl: z.number().nonnegative(),
  count: z.number().int().nonnegative(),
  totalTokens: z.number().int().nonnegative().optional(),
});

// Schema para métricas de erro
export const ErrorMetricsSchema = z.object({
  provider: z.string(),
  model: z.string(),
  totalErrors: z.number().int().nonnegative(),
  errorRate: z.number().min(0).max(1),
  byStatus: z.record(z.string(), z.number().int().nonnegative()),
  byType: z.record(z.string(), z.number().int().nonnegative()),
});

// Schema para métricas
export const SummaryMetricsSchema = z.object({
  totalCalls: z.number().int().nonnegative(),
  totalInputTokens: z.number().int().nonnegative().optional(),
  totalOutputTokens: z.number().int().nonnegative().optional(),
  cacheHitRate: z.number().min(0).max(1), // 0.0 a 1.0 (0% a 100%)
  retryRate: z.number().min(0).max(1), // 0.0 a 1.0 (0% a 100%)
  totalErrors: z.number().int().nonnegative().optional(),
  errorRate: z.number().min(0).max(1).optional(),
});

// Schema de response para GET /v1/cost/summary
export const SummaryResponseSchema = z.object({
  period: z.object({
    from: z.string().datetime(),
    to: z.string().datetime(),
  }),
  totals: CurrencyAmountSchema,
  dailyBreakdown: z.array(DailyBreakdownSchema),
  byProviderModel: z.array(ProviderModelBreakdownSchema),
  byOperation: z.array(OperationBreakdownSchema).optional(),
  metrics: SummaryMetricsSchema,
  errorMetrics: z.array(ErrorMetricsSchema).optional(),
});

// Schema para query params do GET /v1/cost/by-document
export const ByDocumentQueryParamsSchema = z.object({
  document_id: z.string().min(1, 'document_id is required'),
});

// Schema para evento individual no by-document
export const CostEventSchema = z.object({
  id: z.string().uuid(),
  provider: z.string(),
  model: z.string(),
  totalUsd: z.number().nonnegative(),
  totalBrl: z.number().nonnegative(),
  createdAt: z.string().datetime(),
  promptTokens: z.number().int().nonnegative(),
  completionTokens: z.number().int().nonnegative(),
  totalTokens: z.number().int().nonnegative(),
  retries: z.number().int().nonnegative(),
  cacheStatus: z.string(),
  pages: z.number().int().nonnegative().nullable(),
  images: z.number().int().nonnegative().nullable(),
});

// Schema para breakdown consolidado
export const ConsolidatedBreakdownSchema = z.object({
  inputCost: CurrencyAmountSchema,
  outputCost: CurrencyAmountSchema,
  visionCost: CurrencyAmountSchema.optional(),
  retryCost: CurrencyAmountSchema.optional(),
  cacheSavings: CurrencyAmountSchema.optional(),
  total: CurrencyAmountSchema,
});

// Schema para highlights
export const HighlightsSchema = z.object({
  retries: z.object({
    total: z.number().int().nonnegative(),
    eventsWithRetries: z.number().int().nonnegative(),
  }),
  cacheHits: z.object({
    total: z.number().int().nonnegative(),
    eventsWithCacheHit: z.number().int().nonnegative(),
  }),
  visionUsage: z.object({
    totalPages: z.number().int().nonnegative(),
    totalImages: z.number().int().nonnegative(),
    eventsWithVision: z.number().int().nonnegative(),
  }),
});

// Schema de response para GET /v1/cost/by-document
export const ByDocumentResponseSchema = z.object({
  documentId: z.string(),
  totals: CurrencyAmountSchema,
  consolidatedBreakdown: ConsolidatedBreakdownSchema,
  events: z.array(CostEventSchema),
  byProviderModel: z.array(ProviderModelBreakdownSchema),
  highlights: HighlightsSchema,
});

// Tipos TypeScript derivados dos schemas
export type SummaryQueryParams = z.infer<typeof SummaryQueryParamsSchema>;
export type SummaryResponse = z.infer<typeof SummaryResponseSchema>;
export type ByDocumentQueryParams = z.infer<typeof ByDocumentQueryParamsSchema>;
export type ByDocumentResponse = z.infer<typeof ByDocumentResponseSchema>;
export type DailyBreakdown = z.infer<typeof DailyBreakdownSchema>;
export type ProviderModelBreakdown = z.infer<typeof ProviderModelBreakdownSchema>;
export type SummaryMetrics = z.infer<typeof SummaryMetricsSchema>;
export type CostEvent = z.infer<typeof CostEventSchema>;
export type ConsolidatedBreakdown = z.infer<typeof ConsolidatedBreakdownSchema>;
export type Highlights = z.infer<typeof HighlightsSchema>;
export type OperationBreakdown = z.infer<typeof OperationBreakdownSchema>;
export type ErrorMetrics = z.infer<typeof ErrorMetricsSchema>;

// Schema para query params do GET /v1/cost/top-documents
export const TopDocumentsQueryParamsSchema = z.object({
  from: z.string().datetime('from must be a valid ISO datetime string'),
  to: z.string().datetime('to must be a valid ISO datetime string'),
  tenant_id: z.string().min(1).optional(),
  operation: z.string().min(1).optional(),
  provider: z.string().min(1).optional(),
  model: z.string().min(1).optional(),
  limit: z.coerce.number().int().positive().max(100).optional().default(20),
}).refine(
  (data) => {
    const fromDate = new Date(data.from);
    const toDate = new Date(data.to);
    return fromDate <= toDate;
  },
  {
    message: 'from date must be before or equal to to date',
    path: ['from'],
  }
);

// Schema para breakdown por operação no top-documents (reutiliza OperationBreakdownSchema acima)

// Schema para documento no top-documents
export const TopDocumentSchema = z.object({
  documentId: z.string(),
  totalUsd: z.number().nonnegative(),
  totalBrl: z.number().nonnegative(),
  totalCalls: z.number().int().nonnegative(),
  byOperation: z.array(OperationBreakdownSchema).optional(),
  byProviderModel: z.array(ProviderModelBreakdownSchema),
});

// Schema de response para GET /v1/cost/top-documents
export const TopDocumentsResponseSchema = z.object({
  period: z.object({
    from: z.string().datetime(),
    to: z.string().datetime(),
  }),
  documents: z.array(TopDocumentSchema),
});

// Tipos TypeScript derivados dos schemas
export type TopDocumentsQueryParams = z.infer<typeof TopDocumentsQueryParamsSchema>;
export type TopDocumentsResponse = z.infer<typeof TopDocumentsResponseSchema>;
export type TopDocument = z.infer<typeof TopDocumentSchema>;

