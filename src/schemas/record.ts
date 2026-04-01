import { z } from 'zod';
import {
  CacheStatusSchema,
  CurrencyAmountSchema,
  CostBreakdownSchema,
  CurrencyInfoSchema,
  RoundingSchema,
} from './estimate';

// Schema para usage (tokens e vision)
export const UsageSchema = z.object({
  prompt_tokens: z.number().int().nonnegative('Prompt tokens must be non-negative'),
  completion_tokens: z.number().int().nonnegative('Completion tokens must be non-negative'),
  total_tokens: z.number().int().nonnegative('Total tokens must be non-negative'),
  pages: z.number().int().nonnegative().optional(),
  images: z.number().int().nonnegative().optional(),
}).refine(
  (data) => data.total_tokens === data.prompt_tokens + data.completion_tokens,
  {
    message: 'total_tokens must equal prompt_tokens + completion_tokens',
    path: ['total_tokens'],
  }
);

// Schema de request para record
export const RecordRequestSchema = z.object({
  provider: z.string().min(1, 'Provider is required'),
  model: z.string().min(1, 'Model is required'),
  document_id: z.string().min(1, 'Document ID is required'),
  tenant_id: z.string().min(1, 'Tenant ID is required'),
  
  // Usage obrigatório (com tokens reais do provider)
  usage: UsageSchema,
  
  // Campos opcionais
  cache_status: CacheStatusSchema.optional(),
  retries_used: z.number().int().nonnegative().optional(),
  request_id: z.string().optional(), // Para idempotência
  trace_id: z.string().optional(),
  estimate_id: z.string().optional(), // Para relacionar com estimate
  operation: z.string().min(1).optional(), // Tipo de operação (ex: "extract", "summarize", "translate")
  error_status: z.string().optional(), // SUCCESS, ERROR, TIMEOUT
  error_type: z.string().optional(), // RATE_LIMIT, INVALID_REQUEST, SERVER_ERROR
  error_message: z.string().optional(), // Mensagem de erro
});

// Schema de response para record
export const RecordResponseSchema = z.object({
  record_id: z.string().uuid('Record ID must be a valid UUID'),
  total: CurrencyAmountSchema,
  breakdown: CostBreakdownSchema,
  pricingVersion: z.string(),
  assumptions: z.array(z.string()),
  rounding: RoundingSchema,
  currency: CurrencyInfoSchema,
});

// Tipos TypeScript derivados dos schemas
export type RecordRequest = z.infer<typeof RecordRequestSchema>;
export type RecordResponse = z.infer<typeof RecordResponseSchema>;
export type Usage = z.infer<typeof UsageSchema>;

