import { describe, it, expect, beforeEach, vi } from 'vitest';
import request from 'supertest';
import express from 'express';
import adminPricingRoutes from '../pricing';
import * as pricingService from '../../../../services/pricing';
import prisma from '../../../../database';

// Mock dos serviços
vi.mock('../../../../services/pricing');
vi.mock('../../../../database', () => ({
  default: {
    aiPricing: {
      findUnique: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
      findMany: vi.fn(),
    },
    aiPricingHistory: {
      create: vi.fn(),
      findMany: vi.fn(),
    },
    $transaction: vi.fn((callback) => callback({
      aiPricing: {
        findUnique: vi.fn(),
        create: vi.fn(),
        update: vi.fn(),
      },
      aiPricingHistory: {
        create: vi.fn(),
      },
    })),
  },
}));

const app = express();
app.use(express.json());
app.use('/v1/admin/pricing', adminPricingRoutes);

describe('POST /v1/admin/pricing', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('Validação de Request', () => {
    it('deve retornar 400 se provider estiver faltando', async () => {
      const response = await request(app)
        .post('/v1/admin/pricing')
        .send({
          model: 'gpt-4',
          inputPer1mUsd: 30.0,
          outputPer1mUsd: 60.0,
          pricingVersion: '2024-01',
        });

      expect(response.status).toBe(400);
      expect(response.body.error).toBe('Invalid request');
    });

    it('deve retornar 400 se model estiver faltando', async () => {
      const response = await request(app)
        .post('/v1/admin/pricing')
        .send({
          provider: 'openai',
          inputPer1mUsd: 30.0,
          outputPer1mUsd: 60.0,
          pricingVersion: '2024-01',
        });

      expect(response.status).toBe(400);
      expect(response.body.error).toBe('Invalid request');
    });

    it('deve retornar 400 se inputPer1mUsd for negativo', async () => {
      const response = await request(app)
        .post('/v1/admin/pricing')
        .send({
          provider: 'openai',
          model: 'gpt-4',
          inputPer1mUsd: -10.0,
          outputPer1mUsd: 60.0,
          pricingVersion: '2024-01',
        });

      expect(response.status).toBe(400);
      expect(response.body.error).toBe('Invalid request');
    });

    it('deve criar modelo com sucesso', async () => {
      const mockModel = {
        id: '550e8400-e29b-41d4-a716-446655440000',
        provider: 'openai',
        model: 'gpt-4-turbo-new',
        inputPer1mUsd: 10.0,
        outputPer1mUsd: 30.0,
        visionPerPageUsd: null,
        visionPerImageUsd: null,
        pricingVersion: '2024-01',
        isActive: true,
        updatedAt: new Date(),
        createdAt: new Date(),
      };

      vi.mocked(pricingService.createPricingModel).mockResolvedValue(mockModel);

      const response = await request(app)
        .post('/v1/admin/pricing')
        .send({
          provider: 'openai',
          model: 'gpt-4-turbo-new',
          inputPer1mUsd: 10.0,
          outputPer1mUsd: 30.0,
          pricingVersion: '2024-01',
          isActive: true,
        });

      expect(response.status).toBe(201);
      expect(response.body.id).toBe(mockModel.id);
      expect(response.body.provider).toBe('openai');
      expect(response.body.model).toBe('gpt-4-turbo-new');
    });

    it('deve retornar 409 se modelo já existir', async () => {
      vi.mocked(pricingService.createPricingModel).mockRejectedValue(
        new Error('Modelo já existe: openai/gpt-4')
      );

      const response = await request(app)
        .post('/v1/admin/pricing')
        .send({
          provider: 'openai',
          model: 'gpt-4',
          inputPer1mUsd: 30.0,
          outputPer1mUsd: 60.0,
          pricingVersion: '2024-01',
        });

      expect(response.status).toBe(409);
      expect(response.body.error).toBe('Conflict');
    });
  });
});

describe('PATCH /v1/admin/pricing/:id', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('Validação de Request', () => {
    it('deve retornar 400 se ID não for UUID válido', async () => {
      const response = await request(app)
        .patch('/v1/admin/pricing/invalid-id')
        .send({
          inputPer1mUsd: 15.0,
        });

      expect(response.status).toBe(400);
      expect(response.body.error).toBe('Invalid request');
    });

    it('deve retornar 400 se nenhum campo for fornecido', async () => {
      const response = await request(app)
        .patch('/v1/admin/pricing/550e8400-e29b-41d4-a716-446655440000')
        .send({});

      expect(response.status).toBe(400);
      expect(response.body.error).toBe('Invalid request');
    });

    it('deve atualizar modelo com sucesso', async () => {
      const mockModel = {
        id: '550e8400-e29b-41d4-a716-446655440000',
        provider: 'openai',
        model: 'gpt-4',
        inputPer1mUsd: 15.0,
        outputPer1mUsd: 45.0,
        visionPerPageUsd: null,
        visionPerImageUsd: null,
        pricingVersion: '2024-02',
        isActive: true,
        updatedAt: new Date(),
        createdAt: new Date(),
      };

      vi.mocked(pricingService.updatePricingModel).mockResolvedValue(mockModel);

      const response = await request(app)
        .patch('/v1/admin/pricing/550e8400-e29b-41d4-a716-446655440000')
        .send({
          inputPer1mUsd: 15.0,
          outputPer1mUsd: 45.0,
          pricingVersion: '2024-02',
        });

      expect(response.status).toBe(200);
      expect(response.body.inputPer1mUsd).toBe(15.0);
      expect(response.body.outputPer1mUsd).toBe(45.0);
    });

    it('deve retornar 404 se modelo não existir', async () => {
      vi.mocked(pricingService.updatePricingModel).mockRejectedValue(
        new Error('Modelo não encontrado: 550e8400-e29b-41d4-a716-446655440000')
      );

      const response = await request(app)
        .patch('/v1/admin/pricing/550e8400-e29b-41d4-a716-446655440000')
        .send({
          inputPer1mUsd: 15.0,
        });

      expect(response.status).toBe(404);
      expect(response.body.error).toBe('Not found');
    });
  });
});

describe('DELETE /v1/admin/pricing/:id', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('Validação de Request', () => {
    it('deve retornar 400 se ID não for UUID válido', async () => {
      const response = await request(app)
        .delete('/v1/admin/pricing/invalid-id');

      expect(response.status).toBe(400);
      expect(response.body.error).toBe('Invalid request');
    });

    it('deve desativar modelo com sucesso', async () => {
      const mockModel = {
        id: '550e8400-e29b-41d4-a716-446655440000',
        provider: 'openai',
        model: 'gpt-4',
        inputPer1mUsd: 30.0,
        outputPer1mUsd: 60.0,
        visionPerPageUsd: null,
        visionPerImageUsd: null,
        pricingVersion: '2024-01',
        isActive: false,
        updatedAt: new Date(),
        createdAt: new Date(),
      };

      vi.mocked(pricingService.deactivatePricingModel).mockResolvedValue(mockModel);

      const response = await request(app)
        .delete('/v1/admin/pricing/550e8400-e29b-41d4-a716-446655440000');

      expect(response.status).toBe(200);
      expect(response.body.message).toBe('Modelo desativado com sucesso');
      expect(response.body.model.isActive).toBe(false);
    });

    it('deve retornar 404 se modelo não existir', async () => {
      vi.mocked(pricingService.deactivatePricingModel).mockRejectedValue(
        new Error('Modelo não encontrado: 550e8400-e29b-41d4-a716-446655440000')
      );

      const response = await request(app)
        .delete('/v1/admin/pricing/550e8400-e29b-41d4-a716-446655440000');

      expect(response.status).toBe(404);
      expect(response.body.error).toBe('Not found');
    });

    it('deve retornar 409 se modelo já estiver desativado', async () => {
      vi.mocked(pricingService.deactivatePricingModel).mockRejectedValue(
        new Error('Modelo já está desativado: 550e8400-e29b-41d4-a716-446655440000')
      );

      const response = await request(app)
        .delete('/v1/admin/pricing/550e8400-e29b-41d4-a716-446655440000');

      expect(response.status).toBe(409);
      expect(response.body.error).toBe('Conflict');
    });
  });
});

describe('GET /v1/admin/pricing/history/:id', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('Validação de Request', () => {
    it('deve retornar 400 se ID não for UUID válido', async () => {
      const response = await request(app)
        .get('/v1/admin/pricing/history/invalid-id');

      expect(response.status).toBe(400);
      expect(response.body.error).toBe('Invalid request');
    });

    it('deve retornar histórico com sucesso', async () => {
      const mockHistory = {
        pricingId: '550e8400-e29b-41d4-a716-446655440000',
        provider: 'openai',
        model: 'gpt-4',
        history: [
          {
            id: 'history-1',
            pricingId: '550e8400-e29b-41d4-a716-446655440000',
            provider: 'openai',
            model: 'gpt-4',
            inputPer1mUsd: 15.0,
            outputPer1mUsd: 45.0,
            visionPerPageUsd: null,
            visionPerImageUsd: null,
            pricingVersion: '2024-02',
            isActive: true,
            changeType: 'UPDATE' as const,
            changedBy: null,
            createdAt: new Date('2024-01-15'),
          },
          {
            id: 'history-2',
            pricingId: '550e8400-e29b-41d4-a716-446655440000',
            provider: 'openai',
            model: 'gpt-4',
            inputPer1mUsd: 30.0,
            outputPer1mUsd: 60.0,
            visionPerPageUsd: null,
            visionPerImageUsd: null,
            pricingVersion: '2024-01',
            isActive: true,
            changeType: 'CREATE' as const,
            changedBy: null,
            createdAt: new Date('2024-01-01'),
          },
        ],
      };

      vi.mocked(pricingService.getPricingHistory).mockResolvedValue(mockHistory);

      const response = await request(app)
        .get('/v1/admin/pricing/history/550e8400-e29b-41d4-a716-446655440000');

      expect(response.status).toBe(200);
      expect(response.body.pricingId).toBe(mockHistory.pricingId);
      expect(response.body.history).toHaveLength(2);
      expect(response.body.history[0].changeType).toBe('UPDATE');
      expect(response.body.history[1].changeType).toBe('CREATE');
    });

    it('deve retornar 404 se modelo não existir', async () => {
      vi.mocked(pricingService.getPricingHistory).mockRejectedValue(
        new Error('Modelo não encontrado: 550e8400-e29b-41d4-a716-446655440000')
      );

      const response = await request(app)
        .get('/v1/admin/pricing/history/550e8400-e29b-41d4-a716-446655440000');

      expect(response.status).toBe(404);
      expect(response.body.error).toBe('Not found');
    });
  });
});


