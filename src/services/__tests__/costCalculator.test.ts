import { describe, it, expect, beforeEach, vi } from 'vitest';
import { calculateCost, calculateCostFromTokens } from '../costCalculator';
import { PricingModel } from '../../schemas/pricing';
import * as fxService from '../fx';
import * as tokenizerService from '../tokenizer';

// Mock das dependências
vi.mock('../fx');
vi.mock('../tokenizer');
vi.mock('../../middleware/logging', () => ({
  pinoLogger: {
    debug: vi.fn(),
  },
}));

describe('costCalculator', () => {
  const mockPricingModel: PricingModel = {
    id: 'pricing-1',
    provider: 'openai',
    model: 'gpt-4',
    inputPer1mUsd: 30,
    outputPer1mUsd: 60,
    visionPerPageUsd: 0.01,
    visionPerImageUsd: 0.02,
    pricingVersion: '2024-01',
    isActive: true,
    updatedAt: new Date(),
    createdAt: new Date(),
  };

  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(fxService.getUsdToBrlRate).mockResolvedValue(5.2);
    vi.mocked(fxService.convertUsdToBrl).mockImplementation(async (usd: number) => usd * 5.2);
  });

  describe('calculateCostFromTokens', () => {
    it('deve calcular custo básico com input e output tokens', async () => {
      const result = await calculateCostFromTokens(
        1000, // inputTokens
        500,  // outputTokens
        mockPricingModel
      );

      expect(result.inputTokens).toBe(1000);
      expect(result.outputTokens).toBe(500);
      expect(result.totalTokens).toBe(1500);
      
      // Input: (1000 / 1_000_000) * 30 = 0.03
      expect(result.inputCostUsd).toBeCloseTo(0.03, 5);
      // Output: (500 / 1_000_000) * 60 = 0.03
      expect(result.outputCostUsd).toBeCloseTo(0.03, 5);
      // Total: 0.03 + 0.03 = 0.06
      expect(result.totalCostUsd).toBeCloseTo(0.06, 5);
      // BRL: 0.06 * 5.2 = 0.312
      expect(result.totalCostBrl).toBeCloseTo(0.312, 5);
      expect(result.exchangeRate).toBe(5.2);
      expect(result.pricingModel).toEqual(mockPricingModel);
    });

    it('deve calcular custo com vision pages', async () => {
      const result = await calculateCostFromTokens(
        1000,
        500,
        mockPricingModel,
        2, // visionPages
        0  // visionImages
      );

      // Vision: 2 * 0.01 = 0.02
      expect(result.visionCostUsd).toBeCloseTo(0.02, 5);
      // Total: 0.03 + 0.03 + 0.02 = 0.08
      expect(result.totalCostUsd).toBeCloseTo(0.08, 5);
    });

    it('deve calcular custo com vision images', async () => {
      const result = await calculateCostFromTokens(
        1000,
        500,
        mockPricingModel,
        0, // visionPages
        3  // visionImages
      );

      // Vision: 3 * 0.02 = 0.06
      expect(result.visionCostUsd).toBeCloseTo(0.06, 5);
      // Total: 0.03 + 0.03 + 0.06 = 0.12
      expect(result.totalCostUsd).toBeCloseTo(0.12, 5);
    });

    it('deve calcular custo com vision pages e images', async () => {
      const result = await calculateCostFromTokens(
        1000,
        500,
        mockPricingModel,
        2, // visionPages
        3  // visionImages
      );

      // Vision: (2 * 0.01) + (3 * 0.02) = 0.02 + 0.06 = 0.08
      expect(result.visionCostUsd).toBeCloseTo(0.08, 5);
      // Total: 0.03 + 0.03 + 0.08 = 0.14
      expect(result.totalCostUsd).toBeCloseTo(0.14, 5);
    });

    it('deve calcular custo com retries', async () => {
      const result = await calculateCostFromTokens(
        1000,
        500,
        mockPricingModel,
        0, // visionPages
        0, // visionImages
        2  // retries
      );

      // Base: 0.03 + 0.03 = 0.06
      // Retry multiplier: 1 + 2 = 3
      // Total: 0.06 * 3 = 0.18
      expect(result.totalCostUsd).toBeCloseTo(0.18, 5);
    });

    it('deve calcular custo com todos os componentes (tokens, vision, retries)', async () => {
      const result = await calculateCostFromTokens(
        2000, // inputTokens
        1000, // outputTokens
        mockPricingModel,
        2,    // visionPages
        1,    // visionImages
        1    // retries
      );

      // Input: (2000 / 1_000_000) * 30 = 0.06
      expect(result.inputCostUsd).toBeCloseTo(0.06, 5);
      // Output: (1000 / 1_000_000) * 60 = 0.06
      expect(result.outputCostUsd).toBeCloseTo(0.06, 5);
      // Vision: (2 * 0.01) + (1 * 0.02) = 0.04
      expect(result.visionCostUsd).toBeCloseTo(0.04, 5);
      // Base: 0.06 + 0.06 + 0.04 = 0.16
      // Retry multiplier: 1 + 1 = 2
      // Total: 0.16 * 2 = 0.32
      expect(result.totalCostUsd).toBeCloseTo(0.32, 5);
    });

    it('deve ignorar vision quando pricing model não tem visionPerPageUsd', async () => {
      const modelWithoutVision: PricingModel = {
        ...mockPricingModel,
        visionPerPageUsd: null,
        visionPerImageUsd: null,
      };

      const result = await calculateCostFromTokens(
        1000,
        500,
        modelWithoutVision,
        2, // visionPages (deve ser ignorado)
        1  // visionImages (deve ser ignorado)
      );

      expect(result.visionCostUsd).toBe(0);
      expect(result.totalCostUsd).toBeCloseTo(0.06, 5);
    });

    it('deve converter corretamente para BRL', async () => {
      const result = await calculateCostFromTokens(
        1000,
        500,
        mockPricingModel
      );

      expect(fxService.getUsdToBrlRate).toHaveBeenCalled();
      expect(fxService.convertUsdToBrl).toHaveBeenCalledWith(0.06);
      expect(result.totalCostBrl).toBeCloseTo(0.312, 5);
    });
  });

  describe('calculateCost', () => {
    beforeEach(() => {
      vi.mocked(tokenizerService.tokenizeText).mockResolvedValue(100);
    });

    it('deve calcular custo com tokenização de inputText', async () => {
      const result = await calculateCost(
        {
          provider: 'openai',
          model: 'gpt-4',
          inputText: 'Test input text',
        },
        mockPricingModel
      );

      expect(tokenizerService.tokenizeText).toHaveBeenCalledWith(
        'Test input text',
        'openai',
        'gpt-4'
      );
      expect(result.inputTokens).toBe(100);
      expect(result.outputTokens).toBe(0);
    });

    it('deve calcular custo com tokenização de outputText', async () => {
      const result = await calculateCost(
        {
          provider: 'openai',
          model: 'gpt-4',
          outputText: 'Test output text',
        },
        mockPricingModel
      );

      expect(tokenizerService.tokenizeText).toHaveBeenCalledWith(
        'Test output text',
        'openai',
        'gpt-4'
      );
      expect(result.inputTokens).toBe(0);
      expect(result.outputTokens).toBe(100);
    });

    it('deve calcular custo com tokenização de inputText e outputText', async () => {
      vi.mocked(tokenizerService.tokenizeText)
        .mockResolvedValueOnce(200) // input
        .mockResolvedValueOnce(150); // output

      const result = await calculateCost(
        {
          provider: 'openai',
          model: 'gpt-4',
          inputText: 'Test input text',
          outputText: 'Test output text',
        },
        mockPricingModel
      );

      expect(tokenizerService.tokenizeText).toHaveBeenCalledTimes(2);
      expect(result.inputTokens).toBe(200);
      expect(result.outputTokens).toBe(150);
      expect(result.totalTokens).toBe(350);
    });

    it('deve calcular custo completo com todos os parâmetros', async () => {
      vi.mocked(tokenizerService.tokenizeText)
        .mockResolvedValueOnce(1000) // input
        .mockResolvedValueOnce(500); // output

      const result = await calculateCost(
        {
          provider: 'openai',
          model: 'gpt-4',
          inputText: 'Test input',
          outputText: 'Test output',
          visionPages: 2,
          visionImages: 1,
          retries: 1,
          cacheHits: 0,
        },
        mockPricingModel
      );

      expect(result.inputTokens).toBe(1000);
      expect(result.outputTokens).toBe(500);
      expect(result.visionCostUsd).toBeCloseTo(0.04, 5); // (2 * 0.01) + (1 * 0.02)
      // Base: 0.03 + 0.03 + 0.04 = 0.10
      // Retry multiplier: 1 + 1 = 2
      // Total: 0.10 * 2 = 0.20
      expect(result.totalCostUsd).toBeCloseTo(0.20, 5);
    });

    it('deve ignorar retries quando há cacheHits', async () => {
      vi.mocked(tokenizerService.tokenizeText)
        .mockResolvedValueOnce(1000) // input
        .mockResolvedValueOnce(500); // output

      const result = await calculateCost(
        {
          provider: 'openai',
          model: 'gpt-4',
          inputText: 'Test input',
          outputText: 'Test output',
          retries: 2,
          cacheHits: 1, // Com cache hits, retries não devem ser aplicados
        },
        mockPricingModel
      );

      // Base: 0.03 + 0.03 = 0.06
      // Com cacheHits, effectiveRetries = 0, então não multiplica
      expect(result.totalCostUsd).toBeCloseTo(0.06, 5);
    });

    it('deve calcular corretamente quando não há textos', async () => {
      const result = await calculateCost(
        {
          provider: 'openai',
          model: 'gpt-4',
          visionPages: 1,
        },
        mockPricingModel
      );

      expect(tokenizerService.tokenizeText).not.toHaveBeenCalled();
      expect(result.inputTokens).toBe(0);
      expect(result.outputTokens).toBe(0);
      expect(result.visionCostUsd).toBeCloseTo(0.01, 5);
    });
  });
});

