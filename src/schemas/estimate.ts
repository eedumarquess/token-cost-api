import { z } from 'zod';

// Cache status enum
export const CacheStatusSchema = z.enum(['HIT', 'MISS', 'BYPASS']);

// Schema de request para estimate
export const EstimateRequestSchema = z.object({
  provider: z.string().min(1, 'Provider is required'),
  model: z.string().min(1, 'Model is required'),
  document_id: z.string().min(1, 'Document ID is required'),
  tenant_id: z.string().min(1, 'Tenant ID is required'),
  
  // Entrada de tokens: input_tokens OU prompt_text (não ambos obrigatórios)
  input_tokens: z.number().int().nonnegative().optional(),
  prompt_text: z.string().optional(),
  
  // Campos opcionais
  expected_output_tokens: z.number().int().nonnegative().optional(),
  pages: z.number().int().nonnegative().optional(),
  images: z.number().int().nonnegative().optional(),
  cache_status: CacheStatusSchema.optional(),
  retries_planned: z.number().int().nonnegative().optional(),
  operation: z.string().min(1).optional(), // Tipo de operação (ex: "extract", "summarize", "translate")
}).refine(
  (data) => data.input_tokens !== undefined || data.prompt_text !== undefined,
  {
    message: 'Either input_tokens or prompt_text must be provided',
    path: ['input_tokens'],
  }
);

// Schema para valores monetários (USD e BRL)
export const CurrencyAmountSchema = z.object({
  usd: z.number().nonnegative(),
  brl: z.number().nonnegative(),
});

// Schema para breakdown de vision cost
export const VisionCostBreakdownSchema = z.object({
  perPage: CurrencyAmountSchema.optional(),
  perImage: CurrencyAmountSchema.optional(),
  total: CurrencyAmountSchema,
});

// Schema para breakdown completo de custos
export const CostBreakdownSchema = z.object({
  inputCost: CurrencyAmountSchema,
  outputCost: CurrencyAmountSchema,
  visionCost: VisionCostBreakdownSchema.optional(),
  retryCost: CurrencyAmountSchema.optional(),
  cacheSavings: CurrencyAmountSchema.optional(),
  total: CurrencyAmountSchema,
});

// Schema para informações de câmbio
export const CurrencyInfoSchema = z.object({
  base: z.literal('USD'),
  returned: z.array(z.enum(['USD', 'BRL'])),
  fxRateUsdBrl: z.number().positive(),
  fxTimestamp: z.string().datetime(),
  fxSource: z.string(),
});

// Schema para rounding
export const RoundingSchema = z.object({
  decimals: z.number().int().nonnegative(),
  method: z.enum(['round', 'floor', 'ceil']),
});

// Schema de response para estimate
export const EstimateResponseSchema = z.object({
  total: CurrencyAmountSchema,
  breakdown: CostBreakdownSchema,
  pricingVersion: z.string(),
  assumptions: z.array(z.string()),
  rounding: RoundingSchema,
  currency: CurrencyInfoSchema,
});

// Tipos TypeScript derivados dos schemas
export type EstimateRequest = z.infer<typeof EstimateRequestSchema>;
export type EstimateResponse = z.infer<typeof EstimateResponseSchema>;
export type CurrencyAmount = z.infer<typeof CurrencyAmountSchema>;
export type CostBreakdown = z.infer<typeof CostBreakdownSchema>;
export type CurrencyInfo = z.infer<typeof CurrencyInfoSchema>;
export type Rounding = z.infer<typeof RoundingSchema>;
export type CacheStatus = z.infer<typeof CacheStatusSchema>;

