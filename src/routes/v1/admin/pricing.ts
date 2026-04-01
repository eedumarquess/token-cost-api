import { Router, Request, Response } from 'express';
import {
  createPricingModel,
  updatePricingModel,
  deactivatePricingModel,
  getPricingHistory,
} from '../../../services/pricing';
import {
  CreatePricingModelSchema,
  UpdatePricingModelSchema,
} from '../../../schemas/admin';
import { pinoLogger } from '../../../middleware/logging';

const router = Router();

/**
 * POST /v1/admin/pricing
 * Cria um novo modelo de preço
 */
router.post('/', async (req: Request, res: Response) => {
  try {
    // Validar request body
    const validationResult = CreatePricingModelSchema.safeParse(req.body);

    if (!validationResult.success) {
      return res.status(400).json({
        error: 'Invalid request',
        details: validationResult.error.errors,
      });
    }

    const data = validationResult.data;

    // Criar modelo
    const result = await createPricingModel(data);

    return res.status(201).json(result);
  } catch (error) {
    pinoLogger.error({ error }, 'Error creating pricing model');

    if (error instanceof Error) {
      // Erro de modelo já existente
      if (error.message.includes('já existe')) {
        return res.status(409).json({
          error: 'Conflict',
          message: error.message,
        });
      }
    }

    return res.status(500).json({
      error: 'Internal server error',
      message: error instanceof Error ? error.message : 'Unknown error',
    });
  }
});

/**
 * PATCH /v1/admin/pricing/:id
 * Atualiza um modelo de preço existente
 */
router.patch('/:id', async (req: Request, res: Response) => {
  try {
    const { id } = req.params;

    // Validar UUID
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) {
      return res.status(400).json({
        error: 'Invalid request',
        message: 'ID deve ser um UUID válido',
      });
    }

    // Validar request body
    const validationResult = UpdatePricingModelSchema.safeParse(req.body);

    if (!validationResult.success) {
      return res.status(400).json({
        error: 'Invalid request',
        details: validationResult.error.errors,
      });
    }

    const data = validationResult.data;

    // Atualizar modelo
    const result = await updatePricingModel(id, data);

    return res.json(result);
  } catch (error) {
    pinoLogger.error({ error }, 'Error updating pricing model');

    if (error instanceof Error) {
      // Erro de modelo não encontrado
      if (error.message.includes('não encontrado')) {
        return res.status(404).json({
          error: 'Not found',
          message: error.message,
        });
      }
    }

    return res.status(500).json({
      error: 'Internal server error',
      message: error instanceof Error ? error.message : 'Unknown error',
    });
  }
});

/**
 * DELETE /v1/admin/pricing/:id
 * Desativa um modelo de preço (soft delete)
 */
router.delete('/:id', async (req: Request, res: Response) => {
  try {
    const { id } = req.params;

    // Validar UUID
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) {
      return res.status(400).json({
        error: 'Invalid request',
        message: 'ID deve ser um UUID válido',
      });
    }

    // Desativar modelo
    const result = await deactivatePricingModel(id);

    return res.json({
      message: 'Modelo desativado com sucesso',
      model: result,
    });
  } catch (error) {
    pinoLogger.error({ error }, 'Error deactivating pricing model');

    if (error instanceof Error) {
      // Erro de modelo não encontrado
      if (error.message.includes('não encontrado')) {
        return res.status(404).json({
          error: 'Not found',
          message: error.message,
        });
      }

      // Erro de modelo já desativado
      if (error.message.includes('já está desativado')) {
        return res.status(409).json({
          error: 'Conflict',
          message: error.message,
        });
      }
    }

    return res.status(500).json({
      error: 'Internal server error',
      message: error instanceof Error ? error.message : 'Unknown error',
    });
  }
});

/**
 * GET /v1/admin/pricing/history/:id
 * Busca histórico de mudanças de um modelo de preço
 */
router.get('/history/:id', async (req: Request, res: Response) => {
  try {
    const { id } = req.params;

    // Validar UUID
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) {
      return res.status(400).json({
        error: 'Invalid request',
        message: 'ID deve ser um UUID válido',
      });
    }

    // Buscar histórico
    const result = await getPricingHistory(id);

    return res.json(result);
  } catch (error) {
    pinoLogger.error({ error }, 'Error fetching pricing history');

    if (error instanceof Error) {
      // Erro de modelo não encontrado
      if (error.message.includes('não encontrado')) {
        return res.status(404).json({
          error: 'Not found',
          message: error.message,
        });
      }
    }

    return res.status(500).json({
      error: 'Internal server error',
      message: error instanceof Error ? error.message : 'Unknown error',
    });
  }
});

export default router;


