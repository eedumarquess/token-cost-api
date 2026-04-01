import { z } from 'zod';

// Schema para criar um novo modelo de preço
export const CreatePricingModelSchema = z.object({
  provider: z.string().min(1, 'Provider é obrigatório'),
  model: z.string().min(1, 'Model é obrigatório'),
  inputPer1mUsd: z.number().positive('Input price deve ser positivo'),
  outputPer1mUsd: z.number().positive('Output price deve ser positivo'),
  visionPerPageUsd: z.number().positive().nullable().optional(),
  visionPerImageUsd: z.number().positive().nullable().optional(),
  pricingVersion: z.string().min(1, 'Pricing version é obrigatória'),
  isActive: z.boolean().default(true),
});

export type CreatePricingModel = z.infer<typeof CreatePricingModelSchema>;

// Schema para atualizar um modelo de preço (todos os campos opcionais exceto os que não podem ser alterados)
export const UpdatePricingModelSchema = z.object({
  inputPer1mUsd: z.number().positive().optional(),
  outputPer1mUsd: z.number().positive().optional(),
  visionPerPageUsd: z.number().positive().nullable().optional(),
  visionPerImageUsd: z.number().positive().nullable().optional(),
  pricingVersion: z.string().min(1).optional(),
  isActive: z.boolean().optional(),
}).refine(
  (data) => Object.keys(data).length > 0,
  { message: 'Pelo menos um campo deve ser fornecido para atualização' }
);

export type UpdatePricingModel = z.infer<typeof UpdatePricingModelSchema>;

// Schema para resposta de criação/atualização
export const PricingModelResponseSchema = z.object({
  id: z.string().uuid(),
  provider: z.string(),
  model: z.string(),
  inputPer1mUsd: z.number(),
  outputPer1mUsd: z.number(),
  visionPerPageUsd: z.number().nullable(),
  visionPerImageUsd: z.number().nullable(),
  pricingVersion: z.string(),
  isActive: z.boolean(),
  updatedAt: z.date(),
  createdAt: z.date(),
});

export type PricingModelResponse = z.infer<typeof PricingModelResponseSchema>;

// Schema para item de histórico
export const PricingHistoryItemSchema = z.object({
  id: z.string().uuid(),
  pricingId: z.string().uuid(),
  provider: z.string(),
  model: z.string(),
  inputPer1mUsd: z.number(),
  outputPer1mUsd: z.number(),
  visionPerPageUsd: z.number().nullable(),
  visionPerImageUsd: z.number().nullable(),
  pricingVersion: z.string(),
  isActive: z.boolean(),
  changeType: z.enum(['CREATE', 'UPDATE', 'DELETE']),
  changedBy: z.string().nullable(),
  createdAt: z.date(),
});

export type PricingHistoryItem = z.infer<typeof PricingHistoryItemSchema>;

// Schema para resposta de histórico
export const PricingHistoryResponseSchema = z.object({
  pricingId: z.string().uuid(),
  provider: z.string(),
  model: z.string(),
  history: z.array(PricingHistoryItemSchema),
});

export type PricingHistoryResponse = z.infer<typeof PricingHistoryResponseSchema>;


