import { z } from 'zod';

// Schema para um modelo de preço individual
export const PricingModelSchema = z.object({
  id: z.string().uuid(),
  provider: z.string(),
  model: z.string(),
  inputPer1mUsd: z.number().positive(),
  outputPer1mUsd: z.number().positive(),
  visionPerPageUsd: z.number().positive().nullable(),
  visionPerImageUsd: z.number().positive().nullable(),
  pricingVersion: z.string(),
  isActive: z.boolean(),
  updatedAt: z.date(),
  createdAt: z.date(),
});

// Schema para a resposta do endpoint de pricing
export const PricingResponseSchema = z.object({
  pricingVersion: z.string(),
  models: z.array(PricingModelSchema),
});

// Tipos TypeScript derivados dos schemas
export type PricingModel = z.infer<typeof PricingModelSchema>;
export type PricingResponse = z.infer<typeof PricingResponseSchema>;

// Schema para query params do endpoint
export const PricingQuerySchema = z.object({
  provider: z.string().optional(),
  active: z.string().transform((val) => val === 'true').optional(),
});

export type PricingQuery = z.infer<typeof PricingQuerySchema>;

