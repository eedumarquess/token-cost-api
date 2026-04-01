import { describe, it, expect, beforeEach, vi } from 'vitest';
import { getPricingModel, getAllPricingModels, invalidatePricingCache } from '../pricing';
import prisma from '../../database';
import { PricingModel } from '../../schemas/pricing';

// Mock do Prisma
vi.mock('../../database', () => ({
  default: {
    aiPricing: {
      findMany: vi.fn(),
    },
  },
}));

// Mock do NodeCache (simulado através do comportamento do serviço)
describe('pricing', () => {
  const mockPricingModels: PricingModel[] = [
    {
      id: 'pricing-1',
      provider: 'openai',
      model: 'gpt-4',
      inputPer1mUsd: 30,
      outputPer1mUsd: 60,
      visionPerPageUsd: 0.01,
      visionPerImageUsd: 0.02,
      pricingVersion: '2024-01',
      isActive: true,
      updatedAt: new Date('2024-01-01'),
      createdAt: new Date('2024-01-01'),
    },
    {
      id: 'pricing-2',
      provider: 'openai',
      model: 'gpt-3.5-turbo',
      inputPer1mUsd: 0.5,
      outputPer1mUsd: 1.5,
      visionPerPageUsd: null,
      visionPerImageUsd: null,
      pricingVersion: '2024-01',
      isActive: true,
      updatedAt: new Date('2024-01-01'),
      createdAt: new Date('2024-01-01'),
    },
    {
      id: 'pricing-3',
      provider: 'anthropic',
      model: 'claude-3-opus',
      inputPer1mUsd: 15,
      outputPer1mUsd: 75,
      visionPerPageUsd: null,
      visionPerImageUsd: null,
      pricingVersion: '2024-01',
      isActive: true,
      updatedAt: new Date('2024-01-01'),
      createdAt: new Date('2024-01-01'),
    },
    {
      id: 'pricing-4',
      provider: 'openai',
      model: 'gpt-4-inactive',
      inputPer1mUsd: 30,
      outputPer1mUsd: 60,
      visionPerPageUsd: null,
      visionPerImageUsd: null,
      pricingVersion: '2024-01',
      isActive: false,
      updatedAt: new Date('2024-01-01'),
      createdAt: new Date('2024-01-01'),
    },
  ];

  const mockPrismaModels = mockPricingModels.map((model) => ({
    ...model,
    inputPer1mUsd: { toNumber: () => model.inputPer1mUsd } as any,
    outputPer1mUsd: { toNumber: () => model.outputPer1mUsd } as any,
    visionPerPageUsd: model.visionPerPageUsd ? { toNumber: () => model.visionPerPageUsd } as any : null,
    visionPerImageUsd: model.visionPerImageUsd ? { toNumber: () => model.visionPerImageUsd } as any : null,
  }));

  beforeEach(() => {
    vi.clearAllMocks();
    // Limpar cache antes de cada teste
    invalidatePricingCache();
  });

  describe('getAllPricingModels', () => {
    it('deve retornar todos os modelos ativos quando não há filtros', async () => {
      vi.mocked(prisma.aiPricing.findMany).mockResolvedValue(
        mockPrismaModels.filter(m => m.isActive) as any
      );

      const result = await getAllPricingModels();

      expect(prisma.aiPricing.findMany).toHaveBeenCalledWith({
        where: { isActive: true },
        orderBy: [
          { provider: 'asc' },
          { model: 'asc' },
        ],
      });
      expect(result.models).toHaveLength(3); // Apenas ativos
      expect(result.pricingVersion).toBe('2024-01');
    });

    it('deve filtrar por provider quando fornecido', async () => {
      vi.mocked(prisma.aiPricing.findMany).mockResolvedValue(
        mockPrismaModels.filter(m => m.provider === 'openai' && m.isActive) as any
      );

      const result = await getAllPricingModels({ provider: 'openai' });

      expect(prisma.aiPricing.findMany).toHaveBeenCalledWith({
        where: { provider: 'openai', isActive: true },
        orderBy: [
          { provider: 'asc' },
          { model: 'asc' },
        ],
      });
      expect(result.models.every(m => m.provider === 'openai')).toBe(true);
    });

    it('deve incluir modelos inativos quando active=false', async () => {
      vi.mocked(prisma.aiPricing.findMany).mockResolvedValue(mockPrismaModels as any);

      const result = await getAllPricingModels({ active: false });

      expect(prisma.aiPricing.findMany).toHaveBeenCalledWith({
        where: { isActive: false },
        orderBy: [
          { provider: 'asc' },
          { model: 'asc' },
        ],
      });
      expect(result.models.length).toBeGreaterThan(0);
    });

    it('deve usar cache após primeira chamada', async () => {
      vi.mocked(prisma.aiPricing.findMany).mockResolvedValue(
        mockPrismaModels.filter(m => m.isActive) as any
      );

      // Primeira chamada
      const result1 = await getAllPricingModels();
      expect(prisma.aiPricing.findMany).toHaveBeenCalledTimes(1);

      // Segunda chamada (deve usar cache)
      const result2 = await getAllPricingModels();
      expect(prisma.aiPricing.findMany).toHaveBeenCalledTimes(1); // Não chamou novamente

      expect(result1.models).toEqual(result2.models);
    });

    it('deve retornar versão padrão quando não há modelos', async () => {
      vi.mocked(prisma.aiPricing.findMany).mockResolvedValue([]);

      const result = await getAllPricingModels();

      expect(result.models).toEqual([]);
      expect(result.pricingVersion).toBe('2024-01');
    });
  });

  describe('getPricingModel', () => {
    beforeEach(() => {
      vi.mocked(prisma.aiPricing.findMany).mockResolvedValue(
        mockPrismaModels.filter(m => m.isActive) as any
      );
    });

    it('deve retornar modelo quando encontrado', async () => {
      const result = await getPricingModel('openai', 'gpt-4');

      expect(result).not.toBeNull();
      expect(result?.provider).toBe('openai');
      expect(result?.model).toBe('gpt-4');
      expect(result?.inputPer1mUsd).toBe(30);
    });

    it('deve retornar null quando modelo não encontrado', async () => {
      const result = await getPricingModel('openai', 'gpt-nonexistent');

      expect(result).toBeNull();
    });

    it('deve retornar null quando provider não encontrado', async () => {
      const result = await getPricingModel('nonexistent', 'gpt-4');

      expect(result).toBeNull();
    });

    it('deve retornar null para modelo inativo', async () => {
      const result = await getPricingModel('openai', 'gpt-4-inactive');

      expect(result).toBeNull(); // Porque apenas modelos ativos são retornados
    });

    it('deve usar cache de getAllPricingModels', async () => {
      // Primeira chamada
      await getPricingModel('openai', 'gpt-4');
      expect(prisma.aiPricing.findMany).toHaveBeenCalledTimes(1);

      // Segunda chamada (deve usar cache)
      await getPricingModel('openai', 'gpt-3.5-turbo');
      expect(prisma.aiPricing.findMany).toHaveBeenCalledTimes(1); // Não chamou novamente
    });
  });

  describe('invalidatePricingCache', () => {
    it('deve limpar cache e forçar nova busca no banco', async () => {
      vi.mocked(prisma.aiPricing.findMany).mockResolvedValue(
        mockPrismaModels.filter(m => m.isActive) as any
      );

      // Primeira chamada
      await getAllPricingModels();
      expect(prisma.aiPricing.findMany).toHaveBeenCalledTimes(1);

      // Invalidar cache
      invalidatePricingCache();

      // Segunda chamada (deve buscar do banco novamente)
      await getAllPricingModels();
      expect(prisma.aiPricing.findMany).toHaveBeenCalledTimes(2);
    });
  });
});

