import { Router, Request, Response } from 'express';
import { getMetrics } from '../services/metrics';
import { pinoLogger } from '../middleware/logging';

const router = Router();

/**
 * GET /metrics
 * Retorna métricas agregadas da API
 * 
 * Métricas disponíveis:
 * - Total de requisições
 * - Total de erros
 * - Tempo médio de resposta
 * - Requests por segundo
 * - Taxa de erro
 * - Uptime
 * - Métricas por endpoint (total, erros, média, p50, p95, p99, min, max, req/s)
 */
router.get('/', async (req: Request, res: Response) => {
  try {
    const metrics = getMetrics();

    return res.json({
      timestamp: new Date().toISOString(),
      ...metrics,
    });
  } catch (error) {
    pinoLogger.error({ error }, 'Error fetching metrics');
    
    return res.status(500).json({
      error: 'Internal server error',
      message: error instanceof Error ? error.message : 'Unknown error',
    });
  }
});

export default router;

