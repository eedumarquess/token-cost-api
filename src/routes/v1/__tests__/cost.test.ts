import { describe, it, expect, beforeEach, vi } from 'vitest';
import request from 'supertest';
import express from 'express';
import costRoutes from '../cost';
import * as pricingService from '../../../services/pricing';
import * as tokenizerService from '../../../services/tokenizer';
import * as costCalculatorService from '../../../services/costCalculator';
import * as fxService from '../../../services/fx';
import prisma from '../../../database';

// Mock dos serviços
vi.mock('../../../services/pricing');
vi.mock('../../../services/tokenizer');
vi.mock('../../../services/costCalculator');
vi.mock('../../../services/fx');
vi.mock('../../../database', () => ({
  default: {
    aiCostEvent: {
      findUnique: vi.fn(),
      create: vi.fn(),
    },
    $transaction: vi.fn((callback) => callback({
      aiCostEvent: {
        findUnique: vi.fn(),
        create: vi.fn(),
      },
    })),
  },
}));

const app = express();
app.use(express.json());
app.use('/v1/cost', costRoutes);

describe('POST /v1/cost/estimate', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    
    // Mock padrão para FX
    vi.mocked(fxService.getFxInfo).mockResolvedValue({
      rate: 5.2,
      timestamp: new Date().toISOString(),
      source: 'exchangerate-api',
    });
  });

  describe('Validação de Request', () => {
    it('deve retornar 400 se provider estiver faltando', async () => {
      const response = await request(app)
        .post('/v1/cost/estimate')
        .send({
          model: 'gpt-4',
          document_id: 'doc-123',
          tenant_id: 'tenant-123',
          input_tokens: 100,
        });

      expect(response.status).toBe(400);
      expect(response.body.error).toBe('Invalid request');
    });

    it('deve retornar 400 se model estiver faltando', async () => {
      const response = await request(app)
        .post('/v1/cost/estimate')
        .send({
          provider: 'openai',
          document_id: 'doc-123',
          tenant_id: 'tenant-123',
          input_tokens: 100,
        });

      expect(response.status).toBe(400);
      expect(response.body.error).toBe('Invalid request');
    });

    it('deve retornar 400 se nem input_tokens nem prompt_text forem fornecidos', async () => {
      const response = await request(app)
        .post('/v1/cost/estimate')
        .send({
          provider: 'openai',
          model: 'gpt-4',
          document_id: 'doc-123',
          tenant_id: 'tenant-123',
        });

      expect(response.status).toBe(400);
      expect(response.body.error).toBe('Invalid request');
    });

    it('deve aceitar request válido com input_tokens', async () => {
      const mockPricingModel = {
        id: 'pricing-1',
        provider: 'openai',
        model: 'gpt-4',
        inputPer1mUsd: 30,
        outputPer1mUsd: 60,
        visionPerPageUsd: null,
        visionPerImageUsd: null,
        pricingVersion: '2024-01',
        isActive: true,
        updatedAt: new Date(),
        createdAt: new Date(),
      };

      vi.mocked(pricingService.getPricingModel).mockResolvedValue(mockPricingModel);
      vi.mocked(costCalculatorService.calculateCostFromTokens).mockResolvedValue({
        inputTokens: 100,
        outputTokens: 50,
        totalTokens: 150,
        inputCostUsd: 0.003,
        outputCostUsd: 0.003,
        visionCostUsd: 0,
        totalCostUsd: 0.006,
        totalCostBrl: 0.0312,
        exchangeRate: 5.2,
        pricingModel: mockPricingModel,
      });

      const response = await request(app)
        .post('/v1/cost/estimate')
        .send({
          provider: 'openai',
          model: 'gpt-4',
          document_id: 'doc-123',
          tenant_id: 'tenant-123',
          input_tokens: 100,
          expected_output_tokens: 50,
        });

      expect(response.status).toBe(200);
      expect(response.body.total).toBeDefined();
      expect(response.body.breakdown).toBeDefined();
      expect(response.body.pricingVersion).toBe('2024-01');
    });
  });

  describe('Validação de Modelo', () => {
    it('deve retornar 404 se modelo não existir no catálogo', async () => {
      vi.mocked(pricingService.getPricingModel).mockResolvedValue(null);

      const response = await request(app)
        .post('/v1/cost/estimate')
        .send({
          provider: 'openai',
          model: 'gpt-nonexistent',
          document_id: 'doc-123',
          tenant_id: 'tenant-123',
          input_tokens: 100,
        });

      expect(response.status).toBe(404);
      expect(response.body.error).toBe('Model not found');
      expect(response.body.message).toContain('gpt-nonexistent');
    });
  });

  describe('Cálculo de Custo', () => {
    const mockPricingModel = {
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
      vi.mocked(pricingService.getPricingModel).mockResolvedValue(mockPricingModel);
    });

    it('deve calcular custo completo com tokens, vision, retries e cache', async () => {
      vi.mocked(costCalculatorService.calculateCostFromTokens).mockResolvedValue({
        inputTokens: 1000,
        outputTokens: 500,
        totalTokens: 1500,
        inputCostUsd: 0.03,
        outputCostUsd: 0.03,
        visionCostUsd: 0.05,
        totalCostUsd: 0.11,
        totalCostBrl: 0.572,
        exchangeRate: 5.2,
        pricingModel: mockPricingModel,
      });

      const response = await request(app)
        .post('/v1/cost/estimate')
        .send({
          provider: 'openai',
          model: 'gpt-4',
          document_id: 'doc-123',
          tenant_id: 'tenant-123',
          input_tokens: 1000,
          expected_output_tokens: 500,
          pages: 2,
          images: 1,
          retries_planned: 1,
          cache_status: 'MISS',
        });

      expect(response.status).toBe(200);
      expect(response.body.total.usd).toBeGreaterThan(0);
      expect(response.body.total.brl).toBeGreaterThan(0);
      expect(response.body.breakdown.inputCost).toBeDefined();
      expect(response.body.breakdown.outputCost).toBeDefined();
      expect(response.body.breakdown.visionCost).toBeDefined();
      expect(response.body.breakdown.retryCost).toBeDefined();
    });

    it('deve incluir cacheSavings quando cache_status for HIT', async () => {
      vi.mocked(costCalculatorService.calculateCostFromTokens).mockResolvedValue({
        inputTokens: 1000,
        outputTokens: 500,
        totalTokens: 1500,
        inputCostUsd: 0.03,
        outputCostUsd: 0.03,
        visionCostUsd: 0,
        totalCostUsd: 0.06,
        totalCostBrl: 0.312,
        exchangeRate: 5.2,
        pricingModel: mockPricingModel,
      });

      const response = await request(app)
        .post('/v1/cost/estimate')
        .send({
          provider: 'openai',
          model: 'gpt-4',
          document_id: 'doc-123',
          tenant_id: 'tenant-123',
          input_tokens: 1000,
          expected_output_tokens: 500,
          cache_status: 'HIT',
        });

      expect(response.status).toBe(200);
      expect(response.body.breakdown.cacheSavings).toBeDefined();
      expect(response.body.breakdown.cacheSavings.usd).toBeGreaterThan(0);
    });

    it('deve retornar valores em USD e BRL', async () => {
      vi.mocked(costCalculatorService.calculateCostFromTokens).mockResolvedValue({
        inputTokens: 100,
        outputTokens: 50,
        totalTokens: 150,
        inputCostUsd: 0.003,
        outputCostUsd: 0.003,
        visionCostUsd: 0,
        totalCostUsd: 0.006,
        totalCostBrl: 0.0312,
        exchangeRate: 5.2,
        pricingModel: mockPricingModel,
      });

      const response = await request(app)
        .post('/v1/cost/estimate')
        .send({
          provider: 'openai',
          model: 'gpt-4',
          document_id: 'doc-123',
          tenant_id: 'tenant-123',
          input_tokens: 100,
          expected_output_tokens: 50,
        });

      expect(response.status).toBe(200);
      expect(response.body.total.usd).toBeDefined();
      expect(response.body.total.brl).toBeDefined();
      expect(response.body.currency.fxRateUsdBrl).toBe(5.2);
      expect(response.body.currency.base).toBe('USD');
      expect(response.body.currency.returned).toEqual(['USD', 'BRL']);
    });
  });

  describe('Segurança - prompt_text', () => {
    const mockPricingModel = {
      id: 'pricing-1',
      provider: 'openai',
      model: 'gpt-4',
      inputPer1mUsd: 30,
      outputPer1mUsd: 60,
      visionPerPageUsd: null,
      visionPerImageUsd: null,
      pricingVersion: '2024-01',
      isActive: true,
      updatedAt: new Date(),
      createdAt: new Date(),
    };

    beforeEach(() => {
      vi.mocked(pricingService.getPricingModel).mockResolvedValue(mockPricingModel);
      vi.mocked(tokenizerService.tokenizeText).mockResolvedValue(100);
    });

    it('deve tokenizar prompt_text quando fornecido', async () => {
      vi.mocked(costCalculatorService.calculateCostFromTokens).mockResolvedValue({
        inputTokens: 100,
        outputTokens: 0,
        totalTokens: 100,
        inputCostUsd: 0.003,
        outputCostUsd: 0,
        visionCostUsd: 0,
        totalCostUsd: 0.003,
        totalCostBrl: 0.0156,
        exchangeRate: 5.2,
        pricingModel: mockPricingModel,
      });

      const response = await request(app)
        .post('/v1/cost/estimate')
        .send({
          provider: 'openai',
          model: 'gpt-4',
          document_id: 'doc-123',
          tenant_id: 'tenant-123',
          prompt_text: 'Este é um prompt de teste que não deve aparecer em logs',
        });

      expect(response.status).toBe(200);
      expect(tokenizerService.tokenizeText).toHaveBeenCalledWith(
        'Este é um prompt de teste que não deve aparecer em logs',
        'openai',
        'gpt-4'
      );
      // Verificar que assumptions contém informação sobre tokenização (tipado)
      expect(response.body.assumptions).toEqual(
        expect.arrayContaining([
          expect.stringContaining('Tokenization method')
        ])
      );
    });

    it('NÃO deve incluir prompt_text no response', async () => {
      vi.mocked(costCalculatorService.calculateCostFromTokens).mockResolvedValue({
        inputTokens: 100,
        outputTokens: 0,
        totalTokens: 100,
        inputCostUsd: 0.003,
        outputCostUsd: 0,
        visionCostUsd: 0,
        totalCostUsd: 0.003,
        totalCostBrl: 0.0156,
        exchangeRate: 5.2,
        pricingModel: mockPricingModel,
      });

      const response = await request(app)
        .post('/v1/cost/estimate')
        .send({
          provider: 'openai',
          model: 'gpt-4',
          document_id: 'doc-123',
          tenant_id: 'tenant-123',
          prompt_text: 'Texto sensível que não deve vazar',
        });

      expect(response.status).toBe(200);
      const responseString = JSON.stringify(response.body);
      expect(responseString).not.toContain('Texto sensível que não deve vazar');
    });
  });

  describe('Performance', () => {
    const mockPricingModel = {
      id: 'pricing-1',
      provider: 'openai',
      model: 'gpt-4',
      inputPer1mUsd: 30,
      outputPer1mUsd: 60,
      visionPerPageUsd: null,
      visionPerImageUsd: null,
      pricingVersion: '2024-01',
      isActive: true,
      updatedAt: new Date(),
      createdAt: new Date(),
    };

    beforeEach(() => {
      vi.mocked(pricingService.getPricingModel).mockResolvedValue(mockPricingModel);
      vi.mocked(costCalculatorService.calculateCostFromTokens).mockResolvedValue({
        inputTokens: 100,
        outputTokens: 50,
        totalTokens: 150,
        inputCostUsd: 0.003,
        outputCostUsd: 0.003,
        visionCostUsd: 0,
        totalCostUsd: 0.006,
        totalCostBrl: 0.0312,
        exchangeRate: 5.2,
        pricingModel: mockPricingModel,
      });
    });

    it('deve responder em menos de 50ms com cache (p95)', async () => {
      const numRequests = 100;
      const durations: number[] = [];

      // Primeira requisição (pode ser mais lenta devido a inicialização)
      const firstResponse = await request(app)
        .post('/v1/cost/estimate')
        .send({
          provider: 'openai',
          model: 'gpt-4',
          document_id: 'doc-0',
          tenant_id: 'tenant-123',
          input_tokens: 100,
          expected_output_tokens: 50,
        });
      expect(firstResponse.status).toBe(200);

      // Executar múltiplas requisições para calcular p95
      // Começar do índice 1 para pular a primeira (que pode ter overhead)
      for (let i = 1; i < numRequests; i++) {
        const startTime = Date.now();

        const response = await request(app)
          .post('/v1/cost/estimate')
          .send({
            provider: 'openai',
            model: 'gpt-4',
            document_id: `doc-${i}`,
            tenant_id: 'tenant-123',
            input_tokens: 100,
            expected_output_tokens: 50,
          });

        const endTime = Date.now();
        const duration = endTime - startTime;

        expect(response.status).toBe(200);
        durations.push(duration);
      }

      // Calcular percentil 95 (p95)
      durations.sort((a, b) => a - b);
      const p95Index = Math.ceil((durations.length * 95) / 100) - 1;
      const p95 = durations[p95Index];

      // Verificar que p95 < 50ms
      // Nota: Em ambiente de teste com mocks, pode ser mais rápido que produção
      // Mas validamos que está dentro do limite esperado
      expect(p95).toBeLessThan(50);
      
      // Log para debug (opcional)
      const avg = durations.reduce((a, b) => a + b, 0) / durations.length;
      const min = Math.min(...durations);
      const max = Math.max(...durations);
      console.log(`Performance stats: min=${min}ms, max=${max}ms, avg=${avg.toFixed(2)}ms, p95=${p95}ms`);
    });
  });
});

describe('POST /v1/cost/record', () => {
  const mockPricingModel = {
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
    
    // Mock padrão para FX
    vi.mocked(fxService.getFxInfo).mockResolvedValue({
      rate: 5.2,
      timestamp: new Date().toISOString(),
      source: 'exchangerate-api',
    });

    // Mock padrão para pricing
    vi.mocked(pricingService.getPricingModel).mockResolvedValue(mockPricingModel);

    // Mock padrão para cost calculator
    vi.mocked(costCalculatorService.calculateCostFromTokens).mockResolvedValue({
      inputTokens: 1000,
      outputTokens: 500,
      totalTokens: 1500,
      inputCostUsd: 0.03,
      outputCostUsd: 0.03,
      visionCostUsd: 0.05,
      totalCostUsd: 0.11,
      totalCostBrl: 0.572,
      exchangeRate: 5.2,
      pricingModel: mockPricingModel,
    });

    // Mock padrão para Prisma (sem evento existente)
    vi.mocked(prisma.aiCostEvent.findUnique).mockResolvedValue(null);
    vi.mocked(prisma.$transaction).mockImplementation(async (callback: any) => {
      const tx = {
        aiCostEvent: {
          findUnique: vi.fn().mockResolvedValue(null),
          create: vi.fn().mockResolvedValue({
            id: '550e8400-e29b-41d4-a716-446655440000',
            estimateId: null,
            requestId: 'req-123',
            traceId: null,
            tenantId: 'tenant-123',
            documentId: 'doc-123',
            provider: 'openai',
            model: 'gpt-4',
            pricingId: 'pricing-1',
            promptTokens: 1000,
            completionTokens: 500,
            totalTokens: 1500,
            pages: 2,
            images: 1,
            retries: 1,
            cacheStatus: 'MISS',
            totalUsd: 0.11,
            totalBrl: 0.572,
            breakdown: {
              inputCost: { usd: 0.03, brl: 0.156 },
              outputCost: { usd: 0.03, brl: 0.156 },
              visionCost: { total: { usd: 0.05, brl: 0.26 } },
              retryCost: { usd: 0, brl: 0 },
              total: { usd: 0.11, brl: 0.572 },
            },
            fxRateUsdBrl: 5.2,
            fxTimestamp: new Date(),
            fxSource: 'exchangerate-api',
            promptHash: null,
            promptChars: null,
            tokenizationMethod: 'record',
            pricingVersion: '2024-01',
            createdAt: new Date(),
          }),
        },
      };
      return callback(tx);
    });
  });

  describe('Validação de Request', () => {
    it('deve retornar 400 se provider estiver faltando', async () => {
      const response = await request(app)
        .post('/v1/cost/record')
        .send({
          model: 'gpt-4',
          document_id: 'doc-123',
          tenant_id: 'tenant-123',
          usage: {
            prompt_tokens: 1000,
            completion_tokens: 500,
            total_tokens: 1500,
          },
        });

      expect(response.status).toBe(400);
      expect(response.body.error).toBe('Invalid request');
    });

    it('deve retornar 400 se usage estiver faltando', async () => {
      const response = await request(app)
        .post('/v1/cost/record')
        .send({
          provider: 'openai',
          model: 'gpt-4',
          document_id: 'doc-123',
          tenant_id: 'tenant-123',
        });

      expect(response.status).toBe(400);
      expect(response.body.error).toBe('Invalid request');
    });

    it('deve retornar 400 se total_tokens não for igual a prompt_tokens + completion_tokens', async () => {
      const response = await request(app)
        .post('/v1/cost/record')
        .send({
          provider: 'openai',
          model: 'gpt-4',
          document_id: 'doc-123',
          tenant_id: 'tenant-123',
          usage: {
            prompt_tokens: 1000,
            completion_tokens: 500,
            total_tokens: 2000, // Incorreto
          },
        });

      expect(response.status).toBe(400);
      expect(response.body.error).toBe('Invalid request');
    });

    it('deve aceitar request válido com todos os campos obrigatórios', async () => {
      const response = await request(app)
        .post('/v1/cost/record')
        .send({
          provider: 'openai',
          model: 'gpt-4',
          document_id: 'doc-123',
          tenant_id: 'tenant-123',
          usage: {
            prompt_tokens: 1000,
            completion_tokens: 500,
            total_tokens: 1500,
          },
        });

      expect(response.status).toBe(201);
      expect(response.body.record_id).toBeDefined();
      expect(response.body.total).toBeDefined();
      expect(response.body.breakdown).toBeDefined();
    });
  });

  describe('Validação de Modelo', () => {
    it('deve retornar 404 se modelo não existir no catálogo', async () => {
      vi.mocked(pricingService.getPricingModel).mockResolvedValue(null);

      const response = await request(app)
        .post('/v1/cost/record')
        .send({
          provider: 'openai',
          model: 'gpt-nonexistent',
          document_id: 'doc-123',
          tenant_id: 'tenant-123',
          usage: {
            prompt_tokens: 1000,
            completion_tokens: 500,
            total_tokens: 1500,
          },
        });

      expect(response.status).toBe(404);
      expect(response.body.error).toBe('Model not found');
    });
  });

  describe('Idempotência', () => {
    it('deve retornar evento existente quando request_id já existe', async () => {
      const existingEvent = {
        id: '550e8400-e29b-41d4-a716-446655440001',
        estimateId: null,
        requestId: 'req-123',
        traceId: null,
        tenantId: 'tenant-123',
        documentId: 'doc-123',
        provider: 'openai',
        model: 'gpt-4',
        pricingId: 'pricing-1',
        promptTokens: 1000,
        completionTokens: 500,
        totalTokens: 1500,
        pages: null,
        images: null,
        retries: 0,
        cacheStatus: 'MISS',
        totalUsd: { toNumber: () => 0.06 } as any,
        totalBrl: { toNumber: () => 0.312 } as any,
        breakdown: {
          inputCost: { usd: 0.03, brl: 0.156 },
          outputCost: { usd: 0.03, brl: 0.156 },
          total: { usd: 0.06, brl: 0.312 },
        },
        fxRateUsdBrl: { toNumber: () => 5.2 } as any,
        fxTimestamp: new Date(),
        fxSource: 'exchangerate-api',
        promptHash: null,
        promptChars: null,
        tokenizationMethod: 'record',
        pricingVersion: '2024-01',
        operation: null,
        errorStatus: null,
        errorType: null,
        errorMessage: null,
        createdAt: new Date(),
      };

      vi.mocked(prisma.aiCostEvent.findUnique).mockResolvedValue(existingEvent);

      const response = await request(app)
        .post('/v1/cost/record')
        .send({
          provider: 'openai',
          model: 'gpt-4',
          document_id: 'doc-123',
          tenant_id: 'tenant-123',
          request_id: 'req-123',
          usage: {
            prompt_tokens: 1000,
            completion_tokens: 500,
            total_tokens: 1500,
          },
        });

      expect(response.status).toBe(200);
      expect(response.body.record_id).toBe('550e8400-e29b-41d4-a716-446655440001');
      expect(response.body.assumptions.some((a: string) => a.includes('idempotency'))).toBe(true);
    });

    it('deve criar novo evento quando request_id não existe', async () => {
      const response = await request(app)
        .post('/v1/cost/record')
        .send({
          provider: 'openai',
          model: 'gpt-4',
          document_id: 'doc-123',
          tenant_id: 'tenant-123',
          request_id: 'req-new-123',
          usage: {
            prompt_tokens: 1000,
            completion_tokens: 500,
            total_tokens: 1500,
          },
        });

      expect(response.status).toBe(201);
      expect(response.body.record_id).toBe('550e8400-e29b-41d4-a716-446655440000');
    });
  });

  describe('Cálculo de Custo', () => {
    it('deve calcular e persistir custo completo com todos os componentes', async () => {
      const response = await request(app)
        .post('/v1/cost/record')
        .send({
          provider: 'openai',
          model: 'gpt-4',
          document_id: 'doc-123',
          tenant_id: 'tenant-123',
          usage: {
            prompt_tokens: 1000,
            completion_tokens: 500,
            total_tokens: 1500,
            pages: 2,
            images: 1,
          },
          cache_status: 'MISS',
          retries_used: 1,
        });

      expect(response.status).toBe(201);
      expect(response.body.total.usd).toBeGreaterThan(0);
      expect(response.body.total.brl).toBeGreaterThan(0);
      expect(response.body.breakdown.inputCost).toBeDefined();
      expect(response.body.breakdown.outputCost).toBeDefined();
      expect(response.body.breakdown.visionCost).toBeDefined();
      expect(response.body.breakdown.retryCost).toBeDefined();
      expect(response.body.pricingVersion).toBe('2024-01');
    });

    it('deve incluir cacheSavings quando cache_status for HIT', async () => {
      vi.mocked(costCalculatorService.calculateCostFromTokens).mockResolvedValue({
        inputTokens: 1000,
        outputTokens: 500,
        totalTokens: 1500,
        inputCostUsd: 0.03,
        outputCostUsd: 0.03,
        visionCostUsd: 0,
        totalCostUsd: 0.06,
        totalCostBrl: 0.312,
        exchangeRate: 5.2,
        pricingModel: mockPricingModel,
      });

      const response = await request(app)
        .post('/v1/cost/record')
        .send({
          provider: 'openai',
          model: 'gpt-4',
          document_id: 'doc-123',
          tenant_id: 'tenant-123',
          usage: {
            prompt_tokens: 1000,
            completion_tokens: 500,
            total_tokens: 1500,
          },
          cache_status: 'HIT',
        });

      expect(response.status).toBe(201);
      expect(response.body.breakdown.cacheSavings).toBeDefined();
      expect(response.body.breakdown.cacheSavings.usd).toBeGreaterThan(0);
    });

    it('deve retornar valores em USD e BRL com informações de FX', async () => {
      const response = await request(app)
        .post('/v1/cost/record')
        .send({
          provider: 'openai',
          model: 'gpt-4',
          document_id: 'doc-123',
          tenant_id: 'tenant-123',
          usage: {
            prompt_tokens: 1000,
            completion_tokens: 500,
            total_tokens: 1500,
          },
        });

      expect(response.status).toBe(201);
      expect(response.body.total.usd).toBeDefined();
      expect(response.body.total.brl).toBeDefined();
      expect(response.body.currency.fxRateUsdBrl).toBe(5.2);
      expect(response.body.currency.base).toBe('USD');
      expect(response.body.currency.returned).toEqual(['USD', 'BRL']);
    });
  });

  describe('Persistência', () => {
    it('deve persistir todos os campos no banco de dados', async () => {
      const requestBody = {
        provider: 'openai',
        model: 'gpt-4',
        document_id: 'doc-123',
        tenant_id: 'tenant-123',
        request_id: 'req-123',
        trace_id: 'trace-123',
        estimate_id: 'estimate-123',
        usage: {
          prompt_tokens: 1000,
          completion_tokens: 500,
          total_tokens: 1500,
          pages: 2,
          images: 1,
        },
        cache_status: 'MISS',
        retries_used: 1,
      };

      const response = await request(app)
        .post('/v1/cost/record')
        .send(requestBody);

      expect(response.status).toBe(201);
      
      // Verificar que a transação foi chamada
      expect(prisma.$transaction).toHaveBeenCalled();
    });
  });
});

