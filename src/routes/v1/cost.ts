import { Router, Request, Response } from 'express';
import { EstimateRequestSchema, EstimateResponseSchema, type EstimateRequest } from '../../schemas/estimate';
import { RecordRequestSchema, RecordResponseSchema, type RecordRequest } from '../../schemas/record';
import { 
  SummaryQueryParamsSchema, 
  ByDocumentQueryParamsSchema,
  TopDocumentsQueryParamsSchema,
  type SummaryQueryParams,
  type ByDocumentQueryParams,
  type TopDocumentsQueryParams,
} from '../../schemas/summary';
import { getPricingModel } from '../../services/pricing';
import { tokenizeText } from '../../services/tokenizer';
import { calculateCostFromTokens } from '../../services/costCalculator';
import { getFxInfo } from '../../services/fx';
import { pinoLogger } from '../../middleware/logging';
import prisma from '../../database';
import crypto from 'crypto';
import { Prisma } from '@prisma/client';

import { modelsdevClient } from '../../integrations/modelsdev';
import { ExternalServiceError } from '../../types/modelsdev';

const router = Router();

/**
 * POST /v1/cost/estimate
 * Estima o custo de uma chamada de IA antes de executá-la
 * 
 * Request body:
 * - provider, model, document_id, tenant_id (obrigatórios)
 * - input_tokens OU prompt_text (pelo menos um)
 * - expected_output_tokens, pages, images, cache_status, retries_planned (opcionais)
 */
router.post('/estimate', async (req: Request, res: Response) => {
  try {
    // 1. Validar request com Zod
    const validationResult = EstimateRequestSchema.safeParse(req.body);
    
    if (!validationResult.success) {
      return res.status(400).json({
        error: 'Invalid request',
        details: validationResult.error.errors,
      });
    }

    const requestData: EstimateRequest = validationResult.data;

    // 2. Validar que modelo existe no catálogo
    const pricingModel = await getPricingModel(requestData.provider, requestData.model);
    
    if (!pricingModel) {
      return res.status(404).json({
        error: 'Model not found',
        message: `Model ${requestData.provider}/${requestData.model} not found in pricing catalog`,
      });
    }

    // 3. Determinar input tokens (tokenizar se necessário)
    let inputTokens = requestData.input_tokens || 0;
    let tokenizationMethod: string | undefined;
    let promptHash: string | undefined;
    let promptChars: number | undefined;

    if (requestData.prompt_text) {
      // Tokenizar texto e descartar imediatamente após
      const promptText = requestData.prompt_text;
      promptChars = promptText.length;
      promptHash = crypto.createHash('sha256').update(promptText).digest('hex');
      
      // Determinar método de tokenização baseado no provider
      if (requestData.provider.toLowerCase() === 'openai') {
        tokenizationMethod = 'tiktoken';
      } else {
        tokenizationMethod = 'fallback-char-estimate';
      }

      inputTokens = await tokenizeText(promptText, requestData.provider, requestData.model);
    }

    // 4. Calcular custo completo
    const outputTokens = requestData.expected_output_tokens || 0;
    const visionPages = requestData.pages || 0;
    const visionImages = requestData.images || 0;
    const retries = requestData.retries_planned || 0;
    const cacheStatus = requestData.cache_status || 'MISS';

    const costResult = await calculateCostFromTokens(
      inputTokens,
      outputTokens,
      pricingModel,
      visionPages,
      visionImages,
      retries
    );

    // 5. Obter informações de FX
    const fxInfo = await getFxInfo();

    // 6. Calcular breakdown detalhado
    const inputCostBrl = costResult.inputCostUsd * fxInfo.rate;
    const outputCostBrl = costResult.outputCostUsd * fxInfo.rate;
    const visionCostBrl = costResult.visionCostUsd * fxInfo.rate;
    
    // Calcular base cost (sem retries)
    const baseCostUsd = costResult.inputCostUsd + costResult.outputCostUsd + costResult.visionCostUsd;
    
    // Calcular retry cost (custo adicional por retries)
    // O calculateCostFromTokens já aplica retries no totalCostUsd
    // Então retryCost = totalCostUsd - baseCostUsd
    const retryCostUsd = retries > 0 ? costResult.totalCostUsd - baseCostUsd : 0;
    const retryCostBrl = retryCostUsd * fxInfo.rate;

    // Calcular cache savings (se cache_status for HIT)
    // Cache hit significa que input tokens não geram custo adicional
    const cacheSavingsUsd = cacheStatus === 'HIT' ? costResult.inputCostUsd : 0;
    const cacheSavingsBrl = cacheSavingsUsd * fxInfo.rate;

    // 7. Formatar response conforme schema
    const breakdown: any = {
      inputCost: {
        usd: Number(costResult.inputCostUsd.toFixed(6)),
        brl: Number(inputCostBrl.toFixed(6)),
      },
      outputCost: {
        usd: Number(costResult.outputCostUsd.toFixed(6)),
        brl: Number(outputCostBrl.toFixed(6)),
      },
      total: {
        usd: Number(costResult.totalCostUsd.toFixed(6)),
        brl: Number(costResult.totalCostBrl.toFixed(6)),
      },
    };

    // Adicionar vision cost se aplicável
    if (visionPages > 0 || visionImages > 0) {
      breakdown.visionCost = {
        total: {
          usd: Number(costResult.visionCostUsd.toFixed(6)),
          brl: Number(visionCostBrl.toFixed(6)),
        },
      };

      if (visionPages > 0 && pricingModel.visionPerPageUsd) {
        const perPageUsd = Number(pricingModel.visionPerPageUsd);
        breakdown.visionCost.perPage = {
          usd: perPageUsd,
          brl: Number((perPageUsd * fxInfo.rate).toFixed(6)),
        };
      }

      if (visionImages > 0 && pricingModel.visionPerImageUsd) {
        const perImageUsd = Number(pricingModel.visionPerImageUsd);
        breakdown.visionCost.perImage = {
          usd: perImageUsd,
          brl: Number((perImageUsd * fxInfo.rate).toFixed(6)),
        };
      }
    }

    // Adicionar retry cost se aplicável
    if (retries > 0) {
      breakdown.retryCost = {
        usd: Number(retryCostUsd.toFixed(6)),
        brl: Number(retryCostBrl.toFixed(6)),
      };
    }

    // Adicionar cache savings se aplicável
    if (cacheStatus === 'HIT') {
      breakdown.cacheSavings = {
        usd: Number(cacheSavingsUsd.toFixed(6)),
        brl: Number(cacheSavingsBrl.toFixed(6)),
      };
    }

    // Construir assumptions
    const assumptions: string[] = [];
    if (tokenizationMethod) {
      assumptions.push(`Tokenization method: ${tokenizationMethod}`);
    }
    if (requestData.expected_output_tokens === undefined) {
      assumptions.push('Output tokens estimated as 0 (not provided)');
    }
    if (cacheStatus === 'HIT') {
      assumptions.push('Cache hit assumed - input tokens may not incur cost');
    }

    const response: any = {
      total: {
        usd: Number(costResult.totalCostUsd.toFixed(6)),
        brl: Number(costResult.totalCostBrl.toFixed(6)),
      },
      breakdown,
      pricingVersion: pricingModel.pricingVersion,
      assumptions,
      rounding: {
        decimals: 6,
        method: 'round',
      },
      currency: {
        base: 'USD' as const,
        returned: ['USD', 'BRL'] as const,
        fxRateUsdBrl: Number(fxInfo.rate.toFixed(6)),
        fxTimestamp: fxInfo.timestamp,
        fxSource: fxInfo.source,
      },
    };

    // Validar response com schema (em desenvolvimento pode ser útil)
    const responseValidation = EstimateResponseSchema.safeParse(response);
    if (!responseValidation.success) {
      pinoLogger.warn({ errors: responseValidation.error.errors }, 'Response validation failed');
    }

    // Log seguro (sem prompt_text)
    pinoLogger.debug(
      {
        provider: requestData.provider,
        model: requestData.model,
        documentId: requestData.document_id,
        tenantId: requestData.tenant_id,
        inputTokens,
        outputTokens,
        totalCostUsd: response.total.usd,
        totalCostBrl: response.total.brl,
        promptHash,
        promptChars,
        tokenizationMethod,
      },
      'Cost estimate calculated successfully'
    );

    return res.json(response);
  } catch (error) {
    pinoLogger.error(
      { error: error instanceof Error ? error.message : 'Unknown error' },
      'Error calculating cost estimate'
    );
    
    return res.status(500).json({
      error: 'Internal server error',
      message: error instanceof Error ? error.message : 'Unknown error',
    });
  }
});

/**
 * POST /v1/cost/record
 * Registra o custo real de uma chamada de IA após executá-la
 * 
 * Request body:
 * - provider, model, document_id, tenant_id (obrigatórios)
 * - usage: { prompt_tokens, completion_tokens, total_tokens, pages?, images? } (obrigatório)
 * - cache_status, retries_used, request_id, trace_id, estimate_id (opcionais)
 */
router.post('/record', async (req: Request, res: Response) => {
  try {
    // 1. Validar request com Zod
    const validationResult = RecordRequestSchema.safeParse(req.body);
    
    if (!validationResult.success) {
      return res.status(400).json({
        error: 'Invalid request',
        details: validationResult.error.errors,
      });
    }

    const requestData: RecordRequest = validationResult.data;

    // 2. Verificar idempotência: se request_id existe, buscar evento existente
    if (requestData.request_id) {
      const existingEvent = await prisma.aiCostEvent.findUnique({
        where: { requestId: requestData.request_id },
      });

      if (existingEvent) {
        // Evento já existe, retornar existente
        pinoLogger.debug(
          {
            requestId: requestData.request_id,
            recordId: existingEvent.id,
          },
          'Record already exists (idempotency)'
        );

        // Formatar response do evento existente
        const existingBreakdown = existingEvent.breakdown as any;
        const totalUsd = typeof existingEvent.totalUsd === 'object' && 'toNumber' in existingEvent.totalUsd
          ? existingEvent.totalUsd.toNumber()
          : Number(existingEvent.totalUsd);
        const totalBrl = typeof existingEvent.totalBrl === 'object' && 'toNumber' in existingEvent.totalBrl
          ? existingEvent.totalBrl.toNumber()
          : Number(existingEvent.totalBrl);
        const fxRate = typeof existingEvent.fxRateUsdBrl === 'object' && 'toNumber' in existingEvent.fxRateUsdBrl
          ? existingEvent.fxRateUsdBrl.toNumber()
          : Number(existingEvent.fxRateUsdBrl);
        
        const response: any = {
          record_id: existingEvent.id,
          total: {
            usd: totalUsd,
            brl: totalBrl,
          },
          breakdown: existingBreakdown,
          pricingVersion: existingEvent.pricingVersion,
          assumptions: ['Record retrieved from existing event (idempotency)'],
          rounding: {
            decimals: 6,
            method: 'round',
          },
          currency: {
            base: 'USD' as const,
            returned: ['USD', 'BRL'] as const,
            fxRateUsdBrl: Number(existingEvent.fxRateUsdBrl),
            fxTimestamp: existingEvent.fxTimestamp.toISOString(),
            fxSource: existingEvent.fxSource,
          },
        };

        return res.status(200).json(response);
      }
    }

    // 3. Validar que modelo existe no catálogo
    const pricingModel = await getPricingModel(requestData.provider, requestData.model);
    
    if (!pricingModel) {
      return res.status(404).json({
        error: 'Model not found',
        message: `Model ${requestData.provider}/${requestData.model} not found in pricing catalog`,
      });
    }

    // 4. Calcular custo completo usando tokens reais do provider
    const inputTokens = requestData.usage.prompt_tokens;
    const outputTokens = requestData.usage.completion_tokens;
    const visionPages = requestData.usage.pages || 0;
    const visionImages = requestData.usage.images || 0;
    const retries = requestData.retries_used || 0;
    const cacheStatus = requestData.cache_status || 'MISS';

    const costResult = await calculateCostFromTokens(
      inputTokens,
      outputTokens,
      pricingModel,
      visionPages,
      visionImages,
      retries
    );

    // 5. Obter informações de FX
    const fxInfo = await getFxInfo();

    // 6. Calcular breakdown detalhado
    const inputCostBrl = costResult.inputCostUsd * fxInfo.rate;
    const outputCostBrl = costResult.outputCostUsd * fxInfo.rate;
    const visionCostBrl = costResult.visionCostUsd * fxInfo.rate;
    
    // Calcular base cost (sem retries)
    const baseCostUsd = costResult.inputCostUsd + costResult.outputCostUsd + costResult.visionCostUsd;
    
    // Calcular retry cost (custo adicional por retries)
    const retryCostUsd = retries > 0 ? costResult.totalCostUsd - baseCostUsd : 0;
    const retryCostBrl = retryCostUsd * fxInfo.rate;

    // Calcular cache savings (se cache_status for HIT)
    const cacheSavingsUsd = cacheStatus === 'HIT' ? costResult.inputCostUsd : 0;
    const cacheSavingsBrl = cacheSavingsUsd * fxInfo.rate;

    // 7. Formatar breakdown para persistência
    const breakdown: any = {
      inputCost: {
        usd: Number(costResult.inputCostUsd.toFixed(6)),
        brl: Number(inputCostBrl.toFixed(6)),
      },
      outputCost: {
        usd: Number(costResult.outputCostUsd.toFixed(6)),
        brl: Number(outputCostBrl.toFixed(6)),
      },
      total: {
        usd: Number(costResult.totalCostUsd.toFixed(6)),
        brl: Number(costResult.totalCostBrl.toFixed(6)),
      },
    };

    // Adicionar vision cost se aplicável
    if (visionPages > 0 || visionImages > 0) {
      breakdown.visionCost = {
        total: {
          usd: Number(costResult.visionCostUsd.toFixed(6)),
          brl: Number(visionCostBrl.toFixed(6)),
        },
      };

      if (visionPages > 0 && pricingModel.visionPerPageUsd) {
        const perPageUsd = Number(pricingModel.visionPerPageUsd);
        breakdown.visionCost.perPage = {
          usd: perPageUsd,
          brl: Number((perPageUsd * fxInfo.rate).toFixed(6)),
        };
      }

      if (visionImages > 0 && pricingModel.visionPerImageUsd) {
        const perImageUsd = Number(pricingModel.visionPerImageUsd);
        breakdown.visionCost.perImage = {
          usd: perImageUsd,
          brl: Number((perImageUsd * fxInfo.rate).toFixed(6)),
        };
      }
    }

    // Adicionar retry cost se aplicável
    if (retries > 0) {
      breakdown.retryCost = {
        usd: Number(retryCostUsd.toFixed(6)),
        brl: Number(retryCostBrl.toFixed(6)),
      };
    }

    // Adicionar cache savings se aplicável
    if (cacheStatus === 'HIT') {
      breakdown.cacheSavings = {
        usd: Number(cacheSavingsUsd.toFixed(6)),
        brl: Number(cacheSavingsBrl.toFixed(6)),
      };
    }

    // 8. Construir assumptions
    const assumptions: string[] = [
      'Tokenization method: record (tokens from provider)',
    ];
    if (cacheStatus === 'HIT') {
      assumptions.push('Cache hit - input tokens may not incur cost');
    }
    if (retries > 0) {
      assumptions.push(`Retries used: ${retries}`);
    }

    // 9. Persistir no banco de dados
    // Usar transação para garantir atomicidade (especialmente para idempotência)
    const costEvent = await prisma.$transaction(async (tx) => {
      // Verificar novamente idempotência dentro da transação
      if (requestData.request_id) {
        const existing = await tx.aiCostEvent.findUnique({
          where: { requestId: requestData.request_id },
        });
        if (existing) {
          return existing;
        }
      }

      // Criar novo evento
      return await tx.aiCostEvent.create({
        data: {
          estimateId: requestData.estimate_id || null,
          requestId: requestData.request_id || null,
          traceId: requestData.trace_id || null,
          tenantId: requestData.tenant_id,
          documentId: requestData.document_id,
          provider: requestData.provider,
          model: requestData.model,
          operation: requestData.operation || null,
          pricingId: pricingModel.id,
          promptTokens: inputTokens,
          completionTokens: outputTokens,
          totalTokens: requestData.usage.total_tokens,
          pages: visionPages > 0 ? visionPages : null,
          images: visionImages > 0 ? visionImages : null,
          retries: retries,
          cacheStatus: cacheStatus,
          totalUsd: costResult.totalCostUsd,
          totalBrl: costResult.totalCostBrl,
          breakdown: breakdown,
          fxRateUsdBrl: fxInfo.rate,
          fxTimestamp: new Date(fxInfo.timestamp),
          fxSource: fxInfo.source,
          promptHash: null, // Record não tem prompt_text
          promptChars: null,
          tokenizationMethod: 'record', // Indica que tokens vieram do provider
          pricingVersion: pricingModel.pricingVersion,
          errorStatus: requestData.error_status || null,
          errorType: requestData.error_type || null,
          errorMessage: requestData.error_message || null,
        },
      });
    });

    // 10. Formatar response
    const response: any = {
      record_id: costEvent.id,
      total: {
        usd: Number(costResult.totalCostUsd.toFixed(6)),
        brl: Number(costResult.totalCostBrl.toFixed(6)),
      },
      breakdown,
      pricingVersion: pricingModel.pricingVersion,
      assumptions,
      rounding: {
        decimals: 6,
        method: 'round',
      },
      currency: {
        base: 'USD' as const,
        returned: ['USD', 'BRL'] as const,
        fxRateUsdBrl: Number(fxInfo.rate.toFixed(6)),
        fxTimestamp: fxInfo.timestamp,
        fxSource: fxInfo.source,
      },
    };

    // Validar response com schema (em desenvolvimento pode ser útil)
    const responseValidation = RecordResponseSchema.safeParse(response);
    if (!responseValidation.success) {
      pinoLogger.warn({ errors: responseValidation.error.errors }, 'Record response validation failed');
    }

    // Log seguro
    pinoLogger.debug(
      {
        provider: requestData.provider,
        model: requestData.model,
        documentId: requestData.document_id,
        tenantId: requestData.tenant_id,
        recordId: costEvent.id,
        requestId: requestData.request_id,
        inputTokens,
        outputTokens,
        totalCostUsd: response.total.usd,
        totalCostBrl: response.total.brl,
      },
      'Cost record created successfully'
    );

    return res.status(201).json(response);
  } catch (error) {
    // Tratar erro de constraint única (idempotência em criação simultânea)
    if (error instanceof Error && error.message.includes('Unique constraint')) {
      pinoLogger.warn(
        { error: error.message, requestId: req.body?.request_id },
        'Idempotency conflict - record may have been created concurrently'
      );
      
      // Tentar buscar o evento que foi criado
      if (req.body?.request_id) {
        try {
          const existingEvent = await prisma.aiCostEvent.findUnique({
            where: { requestId: req.body.request_id },
          });

          if (existingEvent) {
            const existingBreakdown = existingEvent.breakdown as any;
            const totalUsd = typeof existingEvent.totalUsd === 'object' && 'toNumber' in existingEvent.totalUsd
              ? existingEvent.totalUsd.toNumber()
              : Number(existingEvent.totalUsd);
            const totalBrl = typeof existingEvent.totalBrl === 'object' && 'toNumber' in existingEvent.totalBrl
              ? existingEvent.totalBrl.toNumber()
              : Number(existingEvent.totalBrl);
            const fxRate = typeof existingEvent.fxRateUsdBrl === 'object' && 'toNumber' in existingEvent.fxRateUsdBrl
              ? existingEvent.fxRateUsdBrl.toNumber()
              : Number(existingEvent.fxRateUsdBrl);
            
            return res.status(200).json({
              record_id: existingEvent.id,
              total: {
                usd: totalUsd,
                brl: totalBrl,
              },
              breakdown: existingBreakdown,
              pricingVersion: existingEvent.pricingVersion,
              assumptions: ['Record retrieved after concurrent creation'],
              rounding: {
                decimals: 6,
                method: 'round',
              },
              currency: {
                base: 'USD' as const,
                returned: ['USD', 'BRL'] as const,
                fxRateUsdBrl: fxRate,
                fxTimestamp: existingEvent.fxTimestamp.toISOString(),
                fxSource: existingEvent.fxSource,
              },
            });
          }
        } catch (lookupError) {
          pinoLogger.error({ error: lookupError }, 'Error looking up existing record after conflict');
        }
      }

      return res.status(409).json({
        error: 'Conflict',
        message: 'Record may have been created concurrently. Please retry with the same request_id.',
      });
    }

    pinoLogger.error(
      { error: error instanceof Error ? error.message : 'Unknown error' },
      'Error creating cost record'
    );
    
    return res.status(500).json({
      error: 'Internal server error',
      message: error instanceof Error ? error.message : 'Unknown error',
    });
  }
});

/**
 * GET /v1/cost/summary
 * Retorna resumo agregado de custos para dashboard
 * 
 * Query params:
 * - from (ISO datetime, obrigatório)
 * - to (ISO datetime, obrigatório)
 * - tenant_id (opcional)
 * - operation (opcional)
 * - provider (opcional)
 * - model (opcional)
 * - document_id (opcional)
 * - request_id (opcional)
 */
router.get('/summary', async (req: Request, res: Response) => {
  try {
    // 1. Validar query params com Zod
    const validationResult = SummaryQueryParamsSchema.safeParse(req.query);
    
    if (!validationResult.success) {
      return res.status(400).json({
        error: 'Invalid query parameters',
        details: validationResult.error.errors,
      });
    }

    const queryParams: SummaryQueryParams = validationResult.data;
    const fromDate = new Date(queryParams.from);
    const toDate = new Date(queryParams.to);

    // 2. Construir filtros para a query
    const whereClause: Prisma.AiCostEventWhereInput = {
      createdAt: {
        gte: fromDate,
        lte: toDate,
      },
    };

    if (queryParams.tenant_id) {
      whereClause.tenantId = queryParams.tenant_id;
    }
    if (queryParams.operation) {
      whereClause.operation = queryParams.operation;
    }
    if (queryParams.provider) {
      whereClause.provider = queryParams.provider;
    }
    if (queryParams.model) {
      whereClause.model = queryParams.model;
    }
    if (queryParams.document_id) {
      whereClause.documentId = queryParams.document_id;
    }
    if (queryParams.request_id) {
      whereClause.requestId = queryParams.request_id;
    }

    // 3. Buscar totais agregados
    const [totalsResult, eventsForMetrics] = await Promise.all([
      prisma.aiCostEvent.aggregate({
        where: whereClause,
        _sum: {
          totalUsd: true,
          totalBrl: true,
        },
        _count: true,
      }),
      prisma.aiCostEvent.findMany({
        where: whereClause,
        select: {
          cacheStatus: true,
          retries: true,
          errorStatus: true,
          errorType: true,
          promptTokens: true,
          completionTokens: true,
        },
      }),
    ]);

    const totalUsd = totalsResult._sum.totalUsd 
      ? (typeof totalsResult._sum.totalUsd === 'object' && 'toNumber' in totalsResult._sum.totalUsd
          ? totalsResult._sum.totalUsd.toNumber()
          : Number(totalsResult._sum.totalUsd))
      : 0;
    const totalBrl = totalsResult._sum.totalBrl
      ? (typeof totalsResult._sum.totalBrl === 'object' && 'toNumber' in totalsResult._sum.totalBrl
          ? totalsResult._sum.totalBrl.toNumber()
          : Number(totalsResult._sum.totalBrl))
      : 0;
    const totalCount = totalsResult._count;

    // 4. Agrupar por dia usando SQL raw (DATE_TRUNC)
    // Importante: aplicar os mesmos filtros usados no whereClause para manter consistência
    const dailyWhereConditions: Prisma.Sql[] = [
      Prisma.sql`created_at >= ${fromDate}::timestamp`,
      Prisma.sql`created_at <= ${toDate}::timestamp`,
    ];

    if (queryParams.tenant_id) {
      dailyWhereConditions.push(Prisma.sql`tenant_id = ${queryParams.tenant_id}`);
    }
    if (queryParams.operation) {
      dailyWhereConditions.push(Prisma.sql`operation = ${queryParams.operation}`);
    }
    if (queryParams.provider) {
      dailyWhereConditions.push(Prisma.sql`provider = ${queryParams.provider}`);
    }
    if (queryParams.model) {
      dailyWhereConditions.push(Prisma.sql`model = ${queryParams.model}`);
    }
    if (queryParams.document_id) {
      dailyWhereConditions.push(Prisma.sql`document_id = ${queryParams.document_id}`);
    }
    if (queryParams.request_id) {
      dailyWhereConditions.push(Prisma.sql`request_id = ${queryParams.request_id}`);
    }

    const dailyBreakdownRaw = await prisma.$queryRaw<Array<{
      date: string;
      usd_sum: Prisma.Decimal;
      brl_sum: Prisma.Decimal;
      count: bigint;
    }>>(Prisma.sql`
      SELECT
        DATE_TRUNC('day', created_at)::date::text as date,
        SUM(total_usd) as usd_sum,
        SUM(total_brl) as brl_sum,
        COUNT(*)::bigint as count
      FROM ai_cost_events
      WHERE ${Prisma.join(dailyWhereConditions, Prisma.sql` AND `)}
      GROUP BY DATE_TRUNC('day', created_at)
      ORDER BY date ASC
    `);

    const dailyBreakdown = dailyBreakdownRaw.map((row) => ({
      date: row.date,
      usd: typeof row.usd_sum === 'object' && 'toNumber' in row.usd_sum
        ? row.usd_sum.toNumber()
        : Number(row.usd_sum),
      brl: typeof row.brl_sum === 'object' && 'toNumber' in row.brl_sum
        ? row.brl_sum.toNumber()
        : Number(row.brl_sum),
      count: Number(row.count),
    }));

    // 5. Agrupar por provider/model
    const byProviderModelRaw = await prisma.aiCostEvent.groupBy({
      where: whereClause,
      by: ['provider', 'model'],
      _sum: {
        totalUsd: true,
        totalBrl: true,
        promptTokens: true,
        completionTokens: true,
      },
      _count: true,
    });

    const byProviderModel = byProviderModelRaw.map((row) => ({
      provider: row.provider,
      model: row.model,
      usd: row._sum.totalUsd
        ? (typeof row._sum.totalUsd === 'object' && 'toNumber' in row._sum.totalUsd
            ? row._sum.totalUsd.toNumber()
            : Number(row._sum.totalUsd))
        : 0,
      brl: row._sum.totalBrl
        ? (typeof row._sum.totalBrl === 'object' && 'toNumber' in row._sum.totalBrl
            ? row._sum.totalBrl.toNumber()
            : Number(row._sum.totalBrl))
        : 0,
      count: row._count,
      totalTokens: (row._sum.promptTokens || 0) + (row._sum.completionTokens || 0),
    }));

    // 5.1. Agrupar por operação (se houver dados de operação)
    const byOperationRaw = await prisma.aiCostEvent.groupBy({
      where: {
        ...whereClause,
        operation: { not: null },
      },
      by: ['operation'],
      _sum: {
        totalUsd: true,
        totalBrl: true,
        promptTokens: true,
        completionTokens: true,
      },
      _count: true,
    });

    const byOperation = byOperationRaw.map((row) => ({
      operation: row.operation || 'unknown',
      usd: row._sum.totalUsd
        ? (typeof row._sum.totalUsd === 'object' && 'toNumber' in row._sum.totalUsd
            ? row._sum.totalUsd.toNumber()
            : Number(row._sum.totalUsd))
        : 0,
      brl: row._sum.totalBrl
        ? (typeof row._sum.totalBrl === 'object' && 'toNumber' in row._sum.totalBrl
            ? row._sum.totalBrl.toNumber()
            : Number(row._sum.totalBrl))
        : 0,
      count: row._count,
      totalTokens: (row._sum.promptTokens || 0) + (row._sum.completionTokens || 0),
    }));

    // 6. Calcular métricas
    const cacheHits = eventsForMetrics.filter(e => e.cacheStatus === 'HIT').length;
    const cacheHitRate = totalCount > 0 ? cacheHits / totalCount : 0;
    
    const totalRetries = eventsForMetrics.reduce((sum, e) => sum + e.retries, 0);
    const eventsWithRetries = eventsForMetrics.filter(e => e.retries > 0).length;
    const retryRate = totalCount > 0 ? eventsWithRetries / totalCount : 0;

    // 6.1. Calcular métricas de erro por modelo/provider
    const errorEvents = eventsForMetrics.filter(e => e.errorStatus && e.errorStatus !== 'SUCCESS');
    const errorByProviderModel = await prisma.aiCostEvent.groupBy({
      where: {
        ...whereClause,
        errorStatus: { not: null, notIn: ['SUCCESS'] },
      },
      by: ['provider', 'model', 'errorStatus', 'errorType'],
      _count: true,
    });

    const errorMetrics = errorByProviderModel.reduce((acc, row) => {
      const key = `${row.provider}:${row.model}`;
      if (!acc[key]) {
        acc[key] = {
          provider: row.provider,
          model: row.model,
          totalErrors: 0,
          byStatus: {} as Record<string, number>,
          byType: {} as Record<string, number>,
        };
      }
      acc[key].totalErrors += row._count;
      if (row.errorStatus) {
        acc[key].byStatus[row.errorStatus] = (acc[key].byStatus[row.errorStatus] || 0) + row._count;
      }
      if (row.errorType) {
        acc[key].byType[row.errorType] = (acc[key].byType[row.errorType] || 0) + row._count;
      }
      return acc;
    }, {} as Record<string, { provider: string; model: string; totalErrors: number; byStatus: Record<string, number>; byType: Record<string, number> }>);

    const errorMetricsArray = Object.values(errorMetrics).map(metric => ({
      ...metric,
      errorRate: totalCount > 0 ? metric.totalErrors / totalCount : 0,
    }));

    // Calcular totais de tokens
    const totalInputTokens = eventsForMetrics.reduce((sum, e) => sum + (e.promptTokens || 0), 0);
    const totalOutputTokens = eventsForMetrics.reduce((sum, e) => sum + (e.completionTokens || 0), 0);

    // 7. Formatar response
    const response = {
      period: {
        from: queryParams.from,
        to: queryParams.to,
      },
      totals: {
        usd: Number(totalUsd.toFixed(6)),
        brl: Number(totalBrl.toFixed(6)),
      },
      dailyBreakdown,
      byProviderModel,
      byOperation: byOperation.length > 0 ? byOperation : undefined,
      metrics: {
        totalCalls: totalCount,
        totalInputTokens,
        totalOutputTokens,
        cacheHitRate: Number(cacheHitRate.toFixed(4)),
        retryRate: Number(retryRate.toFixed(4)),
        totalErrors: errorEvents.length,
        errorRate: totalCount > 0 ? errorEvents.length / totalCount : 0,
      },
      errorMetrics: errorMetricsArray.length > 0 ? errorMetricsArray : undefined,
    };

    // Log
    pinoLogger.debug(
      {
        from: queryParams.from,
        to: queryParams.to,
        tenantId: queryParams.tenant_id,
        totalCalls: totalCount,
        totalUsd: response.totals.usd,
        totalBrl: response.totals.brl,
      },
      'Cost summary retrieved successfully'
    );

    return res.json(response);
  } catch (error) {
    pinoLogger.error(
      { error: error instanceof Error ? error.message : 'Unknown error' },
      'Error retrieving cost summary'
    );
    
    return res.status(500).json({
      error: 'Internal server error',
      message: error instanceof Error ? error.message : 'Unknown error',
    });
  }
});

/**
 * GET /v1/cost/by-document
 * Retorna visão detalhada de custo para um documento específico
 * 
 * Query params:
 * - document_id (obrigatório)
 */
router.get('/by-document', async (req: Request, res: Response) => {
  try {
    // 1. Validar query params
    const validationResult = ByDocumentQueryParamsSchema.safeParse(req.query);
    
    if (!validationResult.success) {
      return res.status(400).json({
        error: 'Invalid query parameters',
        details: validationResult.error.errors,
      });
    }

    const queryParams: ByDocumentQueryParams = validationResult.data;

    // 2. Buscar todos os eventos do documento (usando índice [documentId, createdAt])
    const events = await prisma.aiCostEvent.findMany({
      where: {
        documentId: queryParams.document_id,
      },
      orderBy: {
        createdAt: 'asc',
      },
      select: {
        id: true,
        provider: true,
        model: true,
        totalUsd: true,
        totalBrl: true,
        createdAt: true,
        promptTokens: true,
        completionTokens: true,
        totalTokens: true,
        retries: true,
        cacheStatus: true,
        pages: true,
        images: true,
        breakdown: true,
      },
    });

    if (events.length === 0) {
      return res.status(404).json({
        error: 'Document not found',
        message: `No cost events found for document_id: ${queryParams.document_id}`,
      });
    }

    // 3. Calcular totais consolidados
    let totalUsd = 0;
    let totalBrl = 0;
    const consolidatedBreakdown: any = {
      inputCost: { usd: 0, brl: 0 },
      outputCost: { usd: 0, brl: 0 },
      total: { usd: 0, brl: 0 },
    };

    let totalRetries = 0;
    let eventsWithRetries = 0;
    let cacheHits = 0;
    let totalPages = 0;
    let totalImages = 0;
    let eventsWithVision = 0;

    // 4. Consolidar breakdown e calcular métricas
    for (const event of events) {
      const eventUsd = typeof event.totalUsd === 'object' && 'toNumber' in event.totalUsd
        ? event.totalUsd.toNumber()
        : Number(event.totalUsd);
      const eventBrl = typeof event.totalBrl === 'object' && 'toNumber' in event.totalBrl
        ? event.totalBrl.toNumber()
        : Number(event.totalBrl);

      totalUsd += eventUsd;
      totalBrl += eventBrl;

      // Consolidar breakdown
      const breakdown = event.breakdown as any;
      if (breakdown?.inputCost) {
        consolidatedBreakdown.inputCost.usd += breakdown.inputCost.usd || 0;
        consolidatedBreakdown.inputCost.brl += breakdown.inputCost.brl || 0;
      }
      if (breakdown?.outputCost) {
        consolidatedBreakdown.outputCost.usd += breakdown.outputCost.usd || 0;
        consolidatedBreakdown.outputCost.brl += breakdown.outputCost.brl || 0;
      }
      if (breakdown?.visionCost?.total) {
        if (!consolidatedBreakdown.visionCost) {
          consolidatedBreakdown.visionCost = { usd: 0, brl: 0 };
        }
        consolidatedBreakdown.visionCost.usd += breakdown.visionCost.total.usd || 0;
        consolidatedBreakdown.visionCost.brl += breakdown.visionCost.total.brl || 0;
      }
      if (breakdown?.retryCost) {
        if (!consolidatedBreakdown.retryCost) {
          consolidatedBreakdown.retryCost = { usd: 0, brl: 0 };
        }
        consolidatedBreakdown.retryCost.usd += breakdown.retryCost.usd || 0;
        consolidatedBreakdown.retryCost.brl += breakdown.retryCost.brl || 0;
      }
      if (breakdown?.cacheSavings) {
        if (!consolidatedBreakdown.cacheSavings) {
          consolidatedBreakdown.cacheSavings = { usd: 0, brl: 0 };
        }
        consolidatedBreakdown.cacheSavings.usd += breakdown.cacheSavings.usd || 0;
        consolidatedBreakdown.cacheSavings.brl += breakdown.cacheSavings.brl || 0;
      }

      // Métricas
      if (event.retries > 0) {
        totalRetries += event.retries;
        eventsWithRetries++;
      }
      if (event.cacheStatus === 'HIT') {
        cacheHits++;
      }
      if (event.pages || event.images) {
        if (event.pages) totalPages += event.pages;
        if (event.images) totalImages += event.images;
        eventsWithVision++;
      }
    }

    consolidatedBreakdown.total.usd = Number(totalUsd.toFixed(6));
    consolidatedBreakdown.total.brl = Number(totalBrl.toFixed(6));

    // Arredondar valores do breakdown
    consolidatedBreakdown.inputCost.usd = Number(consolidatedBreakdown.inputCost.usd.toFixed(6));
    consolidatedBreakdown.inputCost.brl = Number(consolidatedBreakdown.inputCost.brl.toFixed(6));
    consolidatedBreakdown.outputCost.usd = Number(consolidatedBreakdown.outputCost.usd.toFixed(6));
    consolidatedBreakdown.outputCost.brl = Number(consolidatedBreakdown.outputCost.brl.toFixed(6));
    if (consolidatedBreakdown.visionCost) {
      consolidatedBreakdown.visionCost.usd = Number(consolidatedBreakdown.visionCost.usd.toFixed(6));
      consolidatedBreakdown.visionCost.brl = Number(consolidatedBreakdown.visionCost.brl.toFixed(6));
    }
    if (consolidatedBreakdown.retryCost) {
      consolidatedBreakdown.retryCost.usd = Number(consolidatedBreakdown.retryCost.usd.toFixed(6));
      consolidatedBreakdown.retryCost.brl = Number(consolidatedBreakdown.retryCost.brl.toFixed(6));
    }
    if (consolidatedBreakdown.cacheSavings) {
      consolidatedBreakdown.cacheSavings.usd = Number(consolidatedBreakdown.cacheSavings.usd.toFixed(6));
      consolidatedBreakdown.cacheSavings.brl = Number(consolidatedBreakdown.cacheSavings.brl.toFixed(6));
    }

    // 5. Agrupar por provider/model
    const providerModelMap = new Map<string, { provider: string; model: string; usd: number; brl: number; count: number }>();
    
    for (const event of events) {
      const key = `${event.provider}:${event.model}`;
      const eventUsd = typeof event.totalUsd === 'object' && 'toNumber' in event.totalUsd
        ? event.totalUsd.toNumber()
        : Number(event.totalUsd);
      const eventBrl = typeof event.totalBrl === 'object' && 'toNumber' in event.totalBrl
        ? event.totalBrl.toNumber()
        : Number(event.totalBrl);

      if (!providerModelMap.has(key)) {
        providerModelMap.set(key, {
          provider: event.provider,
          model: event.model,
          usd: 0,
          brl: 0,
          count: 0,
        });
      }

      const entry = providerModelMap.get(key)!;
      entry.usd += eventUsd;
      entry.brl += eventBrl;
      entry.count++;
    }

    const byProviderModel = Array.from(providerModelMap.values()).map(entry => ({
      provider: entry.provider,
      model: entry.model,
      usd: Number(entry.usd.toFixed(6)),
      brl: Number(entry.brl.toFixed(6)),
      count: entry.count,
    }));

    // 6. Formatar eventos para response
    const formattedEvents = events.map(event => ({
      id: event.id,
      provider: event.provider,
      model: event.model,
      totalUsd: typeof event.totalUsd === 'object' && 'toNumber' in event.totalUsd
        ? event.totalUsd.toNumber()
        : Number(event.totalUsd),
      totalBrl: typeof event.totalBrl === 'object' && 'toNumber' in event.totalBrl
        ? event.totalBrl.toNumber()
        : Number(event.totalBrl),
      createdAt: event.createdAt.toISOString(),
      promptTokens: event.promptTokens,
      completionTokens: event.completionTokens,
      totalTokens: event.totalTokens,
      retries: event.retries,
      cacheStatus: event.cacheStatus,
      pages: event.pages,
      images: event.images,
    }));

    // 7. Formatar response
    const response: any = {
      documentId: queryParams.document_id,
      totals: {
        usd: Number(totalUsd.toFixed(6)),
        brl: Number(totalBrl.toFixed(6)),
      },
      consolidatedBreakdown,
      events: formattedEvents,
      byProviderModel,
      highlights: {
        retries: {
          total: totalRetries,
          eventsWithRetries,
        },
        cacheHits: {
          total: cacheHits,
          eventsWithCacheHit: cacheHits,
        },
        visionUsage: {
          totalPages,
          totalImages,
          eventsWithVision,
        },
      },
    };

    // Log
    pinoLogger.debug(
      {
        documentId: queryParams.document_id,
        eventCount: events.length,
        totalUsd: response.totals.usd,
        totalBrl: response.totals.brl,
      },
      'Document cost details retrieved successfully'
    );

    return res.json(response);
  } catch (error) {
    pinoLogger.error(
      { error: error instanceof Error ? error.message : 'Unknown error' },
      'Error retrieving document cost details'
    );
    
    return res.status(500).json({
      error: 'Internal server error',
      message: error instanceof Error ? error.message : 'Unknown error',
    });
  }
});

/**
 * GET /v1/cost/top-documents
 * Retorna ranking dos documentos mais caros (outliers)
 * 
 * Query params:
 * - from (ISO datetime, obrigatório)
 * - to (ISO datetime, obrigatório)
 * - tenant_id (opcional)
 * - operation (opcional)
 * - provider (opcional)
 * - model (opcional)
 * - limit (opcional, padrão: 20, máximo: 100)
 */
router.get('/top-documents', async (req: Request, res: Response) => {
  try {
    // 1. Validar query params
    const validationResult = TopDocumentsQueryParamsSchema.safeParse(req.query);
    
    if (!validationResult.success) {
      return res.status(400).json({
        error: 'Invalid query parameters',
        details: validationResult.error.errors,
      });
    }

    const queryParams: TopDocumentsQueryParams = validationResult.data;
    const fromDate = new Date(queryParams.from);
    const toDate = new Date(queryParams.to);

    // 2. Construir filtros para a query
    const whereClause: Prisma.AiCostEventWhereInput = {
      createdAt: {
        gte: fromDate,
        lte: toDate,
      },
    };

    if (queryParams.tenant_id) {
      whereClause.tenantId = queryParams.tenant_id;
    }
    if (queryParams.operation) {
      whereClause.operation = queryParams.operation;
    }
    if (queryParams.provider) {
      whereClause.provider = queryParams.provider;
    }
    if (queryParams.model) {
      whereClause.model = queryParams.model;
    }

    // 3. Agrupar por documento e calcular totais
    const documentsRaw = await prisma.aiCostEvent.groupBy({
      where: whereClause,
      by: ['documentId'],
      _sum: {
        totalUsd: true,
        totalBrl: true,
      },
      _count: true,
    });

    // 4. Ordenar por custo total (USD) e limitar
    const documentsSorted = documentsRaw
      .map((doc) => ({
        documentId: doc.documentId,
        totalUsd: doc._sum.totalUsd
          ? (typeof doc._sum.totalUsd === 'object' && 'toNumber' in doc._sum.totalUsd
              ? doc._sum.totalUsd.toNumber()
              : Number(doc._sum.totalUsd))
          : 0,
        totalBrl: doc._sum.totalBrl
          ? (typeof doc._sum.totalBrl === 'object' && 'toNumber' in doc._sum.totalBrl
              ? doc._sum.totalBrl.toNumber()
              : Number(doc._sum.totalBrl))
          : 0,
        totalCalls: doc._count,
      }))
      .sort((a, b) => b.totalUsd - a.totalUsd)
      .slice(0, queryParams.limit);

    // 5. Para cada documento, buscar breakdown por operação e provider/model
    const documentsWithBreakdown = await Promise.all(
      documentsSorted.map(async (doc) => {
        const docWhereClause: Prisma.AiCostEventWhereInput = {
          ...whereClause,
          documentId: doc.documentId,
        };

        // Breakdown por operação
        const byOperationRaw = await prisma.aiCostEvent.groupBy({
          where: {
            ...docWhereClause,
            operation: { not: null },
          },
          by: ['operation'],
          _sum: {
            totalUsd: true,
            totalBrl: true,
          },
          _count: true,
        });

        const byOperation = byOperationRaw.length > 0
          ? byOperationRaw.map((row) => ({
              operation: row.operation || 'unknown',
              usd: row._sum.totalUsd
                ? (typeof row._sum.totalUsd === 'object' && 'toNumber' in row._sum.totalUsd
                    ? row._sum.totalUsd.toNumber()
                    : Number(row._sum.totalUsd))
                : 0,
              brl: row._sum.totalBrl
                ? (typeof row._sum.totalBrl === 'object' && 'toNumber' in row._sum.totalBrl
                    ? row._sum.totalBrl.toNumber()
                    : Number(row._sum.totalBrl))
                : 0,
              count: row._count,
            }))
          : undefined;

        // Breakdown por provider/model
        const byProviderModelRaw = await prisma.aiCostEvent.groupBy({
          where: docWhereClause,
          by: ['provider', 'model'],
          _sum: {
            totalUsd: true,
            totalBrl: true,
          },
          _count: true,
        });

        const byProviderModel = byProviderModelRaw.map((row) => ({
          provider: row.provider,
          model: row.model,
          usd: row._sum.totalUsd
            ? (typeof row._sum.totalUsd === 'object' && 'toNumber' in row._sum.totalUsd
                ? row._sum.totalUsd.toNumber()
                : Number(row._sum.totalUsd))
            : 0,
          brl: row._sum.totalBrl
            ? (typeof row._sum.totalBrl === 'object' && 'toNumber' in row._sum.totalBrl
                ? row._sum.totalBrl.toNumber()
                : Number(row._sum.totalBrl))
            : 0,
          count: row._count,
        }));

        return {
          documentId: doc.documentId,
          totalUsd: Number(doc.totalUsd.toFixed(6)),
          totalBrl: Number(doc.totalBrl.toFixed(6)),
          totalCalls: doc.totalCalls,
          byOperation,
          byProviderModel,
        };
      })
    );

    // 6. Formatar response
    const response = {
      period: {
        from: queryParams.from,
        to: queryParams.to,
      },
      documents: documentsWithBreakdown,
    };

    // Log
    pinoLogger.debug(
      {
        from: queryParams.from,
        to: queryParams.to,
        tenantId: queryParams.tenant_id,
        operation: queryParams.operation,
        provider: queryParams.provider,
        model: queryParams.model,
        limit: queryParams.limit,
        documentCount: documentsWithBreakdown.length,
      },
      'Top documents retrieved successfully'
    );

    return res.json(response);
  } catch (error) {
    pinoLogger.error(
      { error: error instanceof Error ? error.message : 'Unknown error' },
      'Error retrieving top documents'
    );
    
    return res.status(500).json({
      error: 'Internal server error',
      message: error instanceof Error ? error.message : 'Unknown error',
    });
  }
});

/**
 * GET /v1/cost/compare-prices/:provider/:model
 * Compara preços entre nosso banco de dados e Models.dev
 * 
 * Response:
 * {
 *   "provider": string,
 *   "model": string,
 *   "internal": { preços do nosso banco },
 *   "modelsdev": { preços do Models.dev } | null,
 *   "comparison": { diferenças }
 * }
 */
router.get('/compare-prices/:provider/:model', async (req: Request, res: Response) => {
  try {
    const { provider, model } = req.params;

    // Buscar preço do nosso banco de dados
    let internalPricing = null;
    try {
      internalPricing = await getPricingModel(provider, model);
    } catch (error) {
      pinoLogger.warn({ provider, model, error }, 'Model not found in internal database');
    }

    // Buscar preço do Models.dev (com fallback gracioso)
    let modelsdevPricing = null;
    let modelsdevError = null;
    
    if (modelsdevClient.isEnabled()) {
      try {
        const modelsdevModel = await modelsdevClient.getModel(model);
        modelsdevPricing = {
          provider: modelsdevModel.provider,
          model: modelsdevModel.name || model,
          pricing: modelsdevModel.pricing,
        };
      } catch (error) {
        modelsdevError = error instanceof Error ? error.message : 'Unknown error';
        pinoLogger.warn({ provider, model, error }, 'Error fetching from Models.dev (fallback)');
        // Não bloquear - continuar com dados internos
      }
    }

    // Comparar preços se ambos estiverem disponíveis
    let comparison = null;
    if (internalPricing && modelsdevPricing?.pricing) {
      const internalInput = internalPricing.inputPer1mUsd || 0;
      const internalOutput = internalPricing.outputPer1mUsd || 0;
      const modelsdevInput = modelsdevPricing.pricing.input?.per1mUsd || 0;
      const modelsdevOutput = modelsdevPricing.pricing.output?.per1mUsd || 0;

      comparison = {
        input: {
          internal: internalInput,
          modelsdev: modelsdevInput,
          difference: internalInput - modelsdevInput,
          differencePercent: modelsdevInput > 0 
            ? ((internalInput - modelsdevInput) / modelsdevInput) * 100 
            : null,
        },
        output: {
          internal: internalOutput,
          modelsdev: modelsdevOutput,
          difference: internalOutput - modelsdevOutput,
          differencePercent: modelsdevOutput > 0 
            ? ((internalOutput - modelsdevOutput) / modelsdevOutput) * 100 
            : null,
        },
      };
    }

    return res.json({
      provider,
      model,
      internal: internalPricing ? {
        inputPer1mUsd: internalPricing.inputPer1mUsd,
        outputPer1mUsd: internalPricing.outputPer1mUsd,
        visionPerPageUsd: internalPricing.visionPerPageUsd,
        visionPerImageUsd: internalPricing.visionPerImageUsd,
        pricingVersion: internalPricing.pricingVersion,
      } : null,
      modelsdev: modelsdevPricing,
      comparison,
      errors: {
        internal: internalPricing ? null : 'Model not found in internal database',
        modelsdev: modelsdevError,
      },
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    pinoLogger.error({ error }, 'Error comparing prices');
    
    return res.status(500).json({
      error: 'Internal server error',
      message: error instanceof Error ? error.message : 'Unknown error',
    });
  }
});

export default router;

