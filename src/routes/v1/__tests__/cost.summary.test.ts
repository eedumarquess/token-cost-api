import { beforeEach, describe, expect, it, vi } from 'vitest';
import express from 'express';
import request from 'supertest';
import costRoutes from '../cost';

const { mockPrisma } = vi.hoisted(() => ({
  mockPrisma: {
    aiCostEvent: {
      aggregate: vi.fn(),
      findMany: vi.fn(),
      groupBy: vi.fn(),
      findUnique: vi.fn(),
      create: vi.fn(),
    },
    $queryRaw: vi.fn(),
    $transaction: vi.fn(),
  },
}));

vi.mock('../../../database', () => ({
  default: mockPrisma,
}));

vi.mock('../../../middleware/logging', () => ({
  pinoLogger: {
    debug: vi.fn(),
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
  },
}));

vi.mock('../../../integrations/modelsdev', () => ({
  modelsdevClient: {
    isEnabled: vi.fn(() => false),
    getModel: vi.fn(),
  },
}));

const app = express();
app.use(express.json());
app.use('/v1/cost', costRoutes);

const decimal = (value: number) => ({ toNumber: () => value }) as any;

describe('GET /v1/cost/summary', () => {
  beforeEach(() => {
    vi.clearAllMocks();

    mockPrisma.aiCostEvent.aggregate.mockResolvedValue({
      _sum: {
        totalUsd: decimal(10),
        totalBrl: decimal(50),
      },
      _count: 1,
    });

    mockPrisma.aiCostEvent.findMany.mockResolvedValue([
      {
        cacheStatus: 'MISS',
        retries: 0,
        errorStatus: null,
        errorType: null,
        promptTokens: 100,
        completionTokens: 50,
      },
    ]);

    mockPrisma.aiCostEvent.groupBy
      .mockResolvedValueOnce([
        {
          provider: 'openai',
          model: 'gpt-4',
          _sum: {
            totalUsd: decimal(10),
            totalBrl: decimal(50),
            promptTokens: 100,
            completionTokens: 50,
          },
          _count: 1,
        },
      ])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([]);

    mockPrisma.$queryRaw.mockImplementation(async (query: any) => {
      const text = Array.isArray(query?.strings) ? query.strings.join(' ') : String(query);
      const hasAllFilters =
        text.includes('provider =') &&
        text.includes('model =') &&
        text.includes('operation =') &&
        text.includes('document_id =') &&
        text.includes('request_id =');

      if (hasAllFilters) {
        return [
          {
            date: '2024-01-01',
            usd_sum: decimal(10),
            brl_sum: decimal(50),
            count: 1n,
          },
        ];
      }

      return [
        {
          date: '2024-01-01',
          usd_sum: decimal(15),
          brl_sum: decimal(75),
          count: 2n,
        },
      ];
    });
  });

  it('aplica todos os filtros na query de dailyBreakdown', async () => {
    const response = await request(app)
      .get('/v1/cost/summary')
      .query({
        from: '2024-01-01T00:00:00.000Z',
        to: '2024-01-31T23:59:59.999Z',
        provider: 'openai',
        model: 'gpt-4',
        operation: 'extract',
        document_id: 'doc-1',
        request_id: 'req-1',
      });

    expect(response.status).toBe(200);
    expect(response.body.totals.usd).toBe(10);
    expect(response.body.dailyBreakdown).toEqual([
      {
        date: '2024-01-01',
        usd: 10,
        brl: 50,
        count: 1,
      },
    ]);
    expect(mockPrisma.$queryRaw).toHaveBeenCalledTimes(1);
  });
});
