import { Router, Request, Response } from 'express';
import { getAllPricingModels } from '../../services/pricing';
import { PricingQuerySchema } from '../../schemas/pricing';
import { pinoLogger } from '../../middleware/logging';

const router = Router();

/**
 * GET /v1/pricing/models
 * Lista todos os modelos de preço ativos
 * 
 * Query params opcionais:
 * - provider: Filtrar por provider (ex: "openai", "anthropic")
 * - active: Filtrar por status ativo (true/false, padrão: true)
 */
router.get('/models', async (req: Request, res: Response) => {
  try {
    // Validar e parsear query params
    const queryResult = PricingQuerySchema.safeParse(req.query);
    
    if (!queryResult.success) {
      return res.status(400).json({
        error: 'Invalid query parameters',
        details: queryResult.error.errors,
      });
    }

    const filters = {
      provider: queryResult.data.provider,
      active: queryResult.data.active ?? true, // Padrão: apenas ativos
    };

    // Buscar modelos
    const result = await getAllPricingModels(filters);

    return res.json(result);
  } catch (error) {
    pinoLogger.error({ error }, 'Error fetching pricing models');
    
    return res.status(500).json({
      error: 'Internal server error',
      message: error instanceof Error ? error.message : 'Unknown error',
    });
  }
});

export default router;

