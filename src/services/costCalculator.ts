import { PricingModel } from '../schemas/pricing';
import { getUsdToBrlRate, convertUsdToBrl } from './fx';
import { tokenizeText } from './tokenizer';
import { pinoLogger } from '../middleware/logging';

export interface CostCalculationInput {
  provider: string;
  model: string;
  inputText?: string;
  outputText?: string;
  visionPages?: number;
  visionImages?: number;
  retries?: number;
  cacheHits?: number;
}

export interface CostCalculationResult {
  inputTokens: number;
  outputTokens: number;
  totalTokens: number;
  inputCostUsd: number;
  outputCostUsd: number;
  visionCostUsd: number;
  totalCostUsd: number;
  totalCostBrl: number;
  exchangeRate: number;
  pricingModel: PricingModel;
}

/**
 * Calcula o custo de uma requisição de IA
 * 
 * @param input Dados da requisição (textos, vision, retries, etc.)
 * @param pricingModel Modelo de preço do catálogo
 * @returns Resultado do cálculo com custos em USD e BRL
 */
export async function calculateCost(
  input: CostCalculationInput,
  pricingModel: PricingModel
): Promise<CostCalculationResult> {
  const {
    inputText = '',
    outputText = '',
    visionPages = 0,
    visionImages = 0,
    retries = 0,
    cacheHits = 0,
  } = input;

  // 1. Tokenizar textos
  let inputTokens = 0;
  let outputTokens = 0;

  if (inputText) {
    inputTokens = await tokenizeText(inputText, input.provider, input.model);
  }

  if (outputText) {
    outputTokens = await tokenizeText(outputText, input.provider, input.model);
  }

  // 2. Calcular custo de tokens (input + output)
  // Preços são por 1M tokens, então dividimos por 1.000.000
  const inputCostUsd = (inputTokens / 1_000_000) * pricingModel.inputPer1mUsd;
  const outputCostUsd = (outputTokens / 1_000_000) * pricingModel.outputPer1mUsd;

  // 3. Calcular custo de vision (se aplicável)
  let visionCostUsd = 0;
  
  if (visionPages > 0 && pricingModel.visionPerPageUsd) {
    visionCostUsd += visionPages * pricingModel.visionPerPageUsd;
  }

  if (visionImages > 0 && pricingModel.visionPerImageUsd) {
    visionCostUsd += visionImages * pricingModel.visionPerImageUsd;
  }

  // 4. Aplicar retries (cada retry repete o custo)
  // Nota: Retries geralmente não cobram tokens novamente se usar cache,
  // mas vamos considerar o pior caso (sem cache)
  const retryMultiplier = retries > 0 ? 1 + retries : 1;
  
  // Aplicar multiplicador apenas se não houver cache hits
  // (assumindo que cache hits não geram custo adicional)
  const effectiveRetries = cacheHits > 0 ? 0 : retries;
  const effectiveRetryMultiplier = effectiveRetries > 0 ? 1 + effectiveRetries : 1;

  // 5. Calcular custo total em USD
  const baseCostUsd = inputCostUsd + outputCostUsd + visionCostUsd;
  const totalCostUsd = baseCostUsd * effectiveRetryMultiplier;

  // 6. Converter para BRL
  const exchangeRate = await getUsdToBrlRate();
  const totalCostBrl = await convertUsdToBrl(totalCostUsd);

  const result: CostCalculationResult = {
    inputTokens,
    outputTokens,
    totalTokens: inputTokens + outputTokens,
    inputCostUsd,
    outputCostUsd,
    visionCostUsd,
    totalCostUsd,
    totalCostBrl,
    exchangeRate,
    pricingModel,
  };

  // Log seguro (sem conteúdo dos textos)
  pinoLogger.debug(
    {
      provider: input.provider,
      model: input.model,
      inputTokens,
      outputTokens,
      visionPages,
      visionImages,
      retries,
      cacheHits,
      totalCostUsd,
      totalCostBrl,
    },
    'Cost calculated successfully'
  );

  return result;
}

/**
 * Calcula o custo estimado sem tokenizar textos reais
 * Útil para estimativas rápidas quando não temos os textos
 * 
 * @param inputTokens Número estimado de tokens de input
 * @param outputTokens Número estimado de tokens de output
 * @param pricingModel Modelo de preço do catálogo
 * @param visionPages Número de páginas de vision (opcional)
 * @param visionImages Número de imagens de vision (opcional)
 * @param retries Número de retries (opcional)
 * @returns Resultado do cálculo com custos em USD e BRL
 */
export async function calculateCostFromTokens(
  inputTokens: number,
  outputTokens: number,
  pricingModel: PricingModel,
  visionPages: number = 0,
  visionImages: number = 0,
  retries: number = 0
): Promise<CostCalculationResult> {
  // Calcular custo de tokens
  const inputCostUsd = (inputTokens / 1_000_000) * pricingModel.inputPer1mUsd;
  const outputCostUsd = (outputTokens / 1_000_000) * pricingModel.outputPer1mUsd;

  // Calcular custo de vision
  let visionCostUsd = 0;
  
  if (visionPages > 0 && pricingModel.visionPerPageUsd) {
    visionCostUsd += visionPages * pricingModel.visionPerPageUsd;
  }

  if (visionImages > 0 && pricingModel.visionPerImageUsd) {
    visionCostUsd += visionImages * pricingModel.visionPerImageUsd;
  }

  // Aplicar retries
  const retryMultiplier = retries > 0 ? 1 + retries : 1;
  const baseCostUsd = inputCostUsd + outputCostUsd + visionCostUsd;
  const totalCostUsd = baseCostUsd * retryMultiplier;

  // Converter para BRL
  const exchangeRate = await getUsdToBrlRate();
  const totalCostBrl = await convertUsdToBrl(totalCostUsd);

  return {
    inputTokens,
    outputTokens,
    totalTokens: inputTokens + outputTokens,
    inputCostUsd,
    outputCostUsd,
    visionCostUsd,
    totalCostUsd,
    totalCostBrl,
    exchangeRate,
    pricingModel,
  };
}

