import NodeCache from 'node-cache';
import prisma from '../database';
import { PricingModel, PricingResponse } from '../schemas/pricing';
import { config } from '../config';
import { CreatePricingModel, UpdatePricingModel, PricingModelResponse, PricingHistoryResponse } from '../schemas/admin';

// Helper para converter PricingModel para PricingModelResponse (são estruturalmente idênticos)
function toPricingModelResponse(model: PricingModel): PricingModelResponse {
  return model as PricingModelResponse;
}

// Cache em memória para preços (TTL: 1 hora padrão)
const pricingCache = new NodeCache({
  stdTTL: config.fx.cacheTtl, // Reutilizar TTL do FX (1 hora)
  checkperiod: 600, // Verificar expiração a cada 10 minutos
});

const CACHE_KEY = 'pricing_models';

/**
 * Converte um valor Decimal do Prisma para número
 */
function toNumber(value: any): number {
  if (value === null || value === undefined) return value as any;
  if (typeof value === 'number') return value;
  if (typeof value === 'object' && typeof value.toNumber === 'function') {
    return value.toNumber();
  }
  return Number(value);
}

/**
 * Converte um registro do Prisma para o formato do schema Zod
 */
function formatPricingModel(prismaModel: any): PricingModel {
  return {
    id: prismaModel.id,
    provider: prismaModel.provider,
    model: prismaModel.model,
    inputPer1mUsd: toNumber(prismaModel.inputPer1mUsd),
    outputPer1mUsd: toNumber(prismaModel.outputPer1mUsd),
    visionPerPageUsd: prismaModel.visionPerPageUsd ? toNumber(prismaModel.visionPerPageUsd) : null,
    visionPerImageUsd: prismaModel.visionPerImageUsd ? toNumber(prismaModel.visionPerImageUsd) : null,
    pricingVersion: prismaModel.pricingVersion,
    isActive: prismaModel.isActive,
    updatedAt: prismaModel.updatedAt,
    createdAt: prismaModel.createdAt,
  };
}

/**
 * Busca todos os modelos de preço ativos do banco de dados
 */
async function fetchPricingModelsFromDb(filters?: { provider?: string; active?: boolean }): Promise<PricingModel[]> {
  const where: any = {};
  
  if (filters?.provider) {
    where.provider = filters.provider;
  }
  
  if (filters?.active !== undefined) {
    where.isActive = filters.active;
  } else {
    // Por padrão, buscar apenas ativos
    where.isActive = true;
  }

  const prismaModels = await prisma.aiPricing.findMany({
    where,
    orderBy: [
      { provider: 'asc' },
      { model: 'asc' },
    ],
  });

  return prismaModels.map(formatPricingModel);
}

/**
 * Busca todos os modelos de preço (com cache)
 */
export async function getAllPricingModels(filters?: { provider?: string; active?: boolean }): Promise<PricingResponse> {
  // Gerar chave de cache baseada nos filtros
  const cacheKey = filters 
    ? `${CACHE_KEY}_${JSON.stringify(filters)}`
    : CACHE_KEY;

  // Tentar buscar do cache
  const cached = pricingCache.get<PricingModel[]>(cacheKey);
  
  if (cached) {
    // Buscar versão do primeiro modelo (todos devem ter a mesma versão)
    const pricingVersion = cached.length > 0 ? cached[0].pricingVersion : '2024-01';
    
    return {
      pricingVersion,
      models: cached,
    };
  }

  // Buscar do banco
  const models = await fetchPricingModelsFromDb(filters);
  
  // Armazenar no cache
  if (models.length > 0) {
    pricingCache.set(cacheKey, models);
  }

  const pricingVersion = models.length > 0 ? models[0].pricingVersion : '2024-01';

  return {
    pricingVersion,
    models,
  };
}

/**
 * Busca um modelo específico por provider e model
 */
export async function getPricingModel(provider: string, model: string): Promise<PricingModel | null> {
  const allModels = await getAllPricingModels({ active: true });
  const found = allModels.models.find(
    (m) => m.provider === provider && m.model === model
  );
  
  return found || null;
}

/**
 * Invalida o cache de preços (útil quando preços são atualizados)
 */
export function invalidatePricingCache(): void {
  pricingCache.flushAll();
}

/**
 * Cria um novo modelo de preço
 */
export async function createPricingModel(data: CreatePricingModel): Promise<PricingModelResponse> {
  // Verificar se já existe um modelo com mesmo provider e model
  const existing = await prisma.aiPricing.findUnique({
    where: {
      provider_model: {
        provider: data.provider,
        model: data.model,
      },
    },
  });

  if (existing) {
    throw new Error(`Modelo já existe: ${data.provider}/${data.model}`);
  }

  // Criar modelo e histórico em transação
  const result = await prisma.$transaction(async (tx) => {
    const pricing = await tx.aiPricing.create({
      data: {
        provider: data.provider,
        model: data.model,
        inputPer1mUsd: data.inputPer1mUsd,
        outputPer1mUsd: data.outputPer1mUsd,
        visionPerPageUsd: data.visionPerPageUsd ?? null,
        visionPerImageUsd: data.visionPerImageUsd ?? null,
        pricingVersion: data.pricingVersion,
        isActive: data.isActive ?? true,
      },
    });

    // Criar registro de histórico
    await tx.aiPricingHistory.create({
      data: {
        pricingId: pricing.id,
        provider: pricing.provider,
        model: pricing.model,
        inputPer1mUsd: pricing.inputPer1mUsd,
        outputPer1mUsd: pricing.outputPer1mUsd,
        visionPerPageUsd: pricing.visionPerPageUsd,
        visionPerImageUsd: pricing.visionPerImageUsd,
        pricingVersion: pricing.pricingVersion,
        isActive: pricing.isActive,
        changeType: 'CREATE',
        changedBy: null, // TODO: Adicionar quando autenticação estiver implementada
      },
    });

    return pricing;
  });

  // Invalidar cache
  invalidatePricingCache();

  return toPricingModelResponse(formatPricingModel(result));
}

/**
 * Atualiza um modelo de preço existente
 */
export async function updatePricingModel(id: string, data: UpdatePricingModel): Promise<PricingModelResponse> {
  // Verificar se o modelo existe
  const existing = await prisma.aiPricing.findUnique({
    where: { id },
  });

  if (!existing) {
    throw new Error(`Modelo não encontrado: ${id}`);
  }

  // Preparar dados de atualização
  const updateData: any = {};
  if (data.inputPer1mUsd !== undefined) updateData.inputPer1mUsd = data.inputPer1mUsd;
  if (data.outputPer1mUsd !== undefined) updateData.outputPer1mUsd = data.outputPer1mUsd;
  if (data.visionPerPageUsd !== undefined) updateData.visionPerPageUsd = data.visionPerPageUsd;
  if (data.visionPerImageUsd !== undefined) updateData.visionPerImageUsd = data.visionPerImageUsd;
  if (data.pricingVersion !== undefined) updateData.pricingVersion = data.pricingVersion;
  if (data.isActive !== undefined) updateData.isActive = data.isActive;

  // Atualizar modelo e criar histórico em transação
  const result = await prisma.$transaction(async (tx) => {
    const updated = await tx.aiPricing.update({
      where: { id },
      data: updateData,
    });

    // Criar registro de histórico
    await tx.aiPricingHistory.create({
      data: {
        pricingId: updated.id,
        provider: updated.provider,
        model: updated.model,
        inputPer1mUsd: updated.inputPer1mUsd,
        outputPer1mUsd: updated.outputPer1mUsd,
        visionPerPageUsd: updated.visionPerPageUsd,
        visionPerImageUsd: updated.visionPerImageUsd,
        pricingVersion: updated.pricingVersion,
        isActive: updated.isActive,
        changeType: 'UPDATE',
        changedBy: null, // TODO: Adicionar quando autenticação estiver implementada
      },
    });

    return updated;
  });

  // Invalidar cache
  invalidatePricingCache();

  return toPricingModelResponse(formatPricingModel(result));
}

/**
 * Desativa um modelo de preço (soft delete)
 */
export async function deactivatePricingModel(id: string): Promise<PricingModelResponse> {
  // Verificar se o modelo existe
  const existing = await prisma.aiPricing.findUnique({
    where: { id },
  });

  if (!existing) {
    throw new Error(`Modelo não encontrado: ${id}`);
  }

  if (!existing.isActive) {
    throw new Error(`Modelo já está desativado: ${id}`);
  }

  // Desativar modelo e criar histórico em transação
  const result = await prisma.$transaction(async (tx) => {
    const updated = await tx.aiPricing.update({
      where: { id },
      data: { isActive: false },
    });

    // Criar registro de histórico
    await tx.aiPricingHistory.create({
      data: {
        pricingId: updated.id,
        provider: updated.provider,
        model: updated.model,
        inputPer1mUsd: updated.inputPer1mUsd,
        outputPer1mUsd: updated.outputPer1mUsd,
        visionPerPageUsd: updated.visionPerPageUsd,
        visionPerImageUsd: updated.visionPerImageUsd,
        pricingVersion: updated.pricingVersion,
        isActive: false,
        changeType: 'DELETE',
        changedBy: null, // TODO: Adicionar quando autenticação estiver implementada
      },
    });

    return updated;
  });

  // Invalidar cache
  invalidatePricingCache();

  return toPricingModelResponse(formatPricingModel(result));
}

/**
 * Busca histórico de mudanças de um modelo de preço
 */
export async function getPricingHistory(id: string): Promise<PricingHistoryResponse> {
  // Verificar se o modelo existe
  const pricing = await prisma.aiPricing.findUnique({
    where: { id },
  });

  if (!pricing) {
    throw new Error(`Modelo não encontrado: ${id}`);
  }

  // Buscar histórico
  const history = await prisma.aiPricingHistory.findMany({
    where: { pricingId: id },
    orderBy: { createdAt: 'desc' },
  });

  return {
    pricingId: pricing.id,
    provider: pricing.provider,
    model: pricing.model,
    history: history.map((item) => ({
      id: item.id,
      pricingId: item.pricingId,
      provider: item.provider,
      model: item.model,
      inputPer1mUsd: toNumber(item.inputPer1mUsd),
      outputPer1mUsd: toNumber(item.outputPer1mUsd),
      visionPerPageUsd: item.visionPerPageUsd ? toNumber(item.visionPerPageUsd) : null,
      visionPerImageUsd: item.visionPerImageUsd ? toNumber(item.visionPerImageUsd) : null,
      pricingVersion: item.pricingVersion,
      isActive: item.isActive,
      changeType: item.changeType as 'CREATE' | 'UPDATE' | 'DELETE',
      changedBy: item.changedBy,
      createdAt: item.createdAt,
    })),
  };
}

