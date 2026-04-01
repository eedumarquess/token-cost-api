/**
 * Rotas para integração com Models.dev
 */

import { Router, Request, Response } from 'express';
import { modelsdevClient } from '../../integrations/modelsdev';
import { ExternalServiceError } from '../../types/modelsdev';
import { pinoLogger } from '../../middleware/logging';

const router = Router();

/**
 * GET /v1/modelsdev/models
 * Lista todos os modelos disponíveis no Models.dev
 * 
 * Response:
 * {
 *   "models": ModelsDevModel[],
 *   "total": number,
 *   "source": "modelsdev"
 * }
 */
router.get('/models', async (req: Request, res: Response) => {
  try {
    const response = await modelsdevClient.listModels();

    return res.json({
      models: response.models || [],
      total: response.models?.length || 0,
      source: 'modelsdev',
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    pinoLogger.error({ error }, 'Error fetching models from Models.dev');

    // Fallback gracioso - não bloquear outras funcionalidades
    if (error instanceof ExternalServiceError) {
      return res.status(503).json({
        error: 'Models.dev service unavailable',
        message: error.message,
        fallback: true,
        models: [],
        total: 0,
      });
    }

    return res.status(500).json({
      error: 'Internal server error',
      message: error instanceof Error ? error.message : 'Unknown error',
      models: [],
      total: 0,
    });
  }
});

export default router;

