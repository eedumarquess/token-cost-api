/**
 * Rotas de integração com Models.dev
 */

import { Router, Request, Response } from 'express';
import { modelsdevClient } from '../../integrations/modelsdev';
import { pinoLogger } from '../../middleware/logging';

const router = Router();

/**
 * GET /integrations/modelsdev/status
 * Verifica o status da integração Models.dev
 * 
 * Response:
 * {
 *   "enabled": boolean,
 *   "status": "available" | "unavailable" | "degraded",
 *   "message": string
 * }
 */
router.get('/status', (req: Request, res: Response) => {
  try {
    const isEnabled = modelsdevClient.isEnabled();
    
    let status: 'available' | 'unavailable' | 'degraded' = 'unavailable';
    let message = 'Models.dev integration is not enabled';

    if (isEnabled) {
      // Verificar se tem API key configurada
      const hasApiKey = !!process.env.MODELSDEV_API_KEY?.trim();
      
      if (hasApiKey) {
        status = 'available';
        message = 'Models.dev integration is active';
      } else {
        status = 'degraded';
        message = 'Models.dev integration is enabled but API key is not configured (degraded mode)';
      }
    }

    return res.json({
      enabled: isEnabled,
      status,
      message,
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    pinoLogger.error({ error }, 'Error checking Models.dev status');
    
    return res.status(500).json({
      enabled: false,
      status: 'unavailable',
      message: 'Error checking integration status',
      error: error instanceof Error ? error.message : 'Unknown error',
    });
  }
});

export default router;

