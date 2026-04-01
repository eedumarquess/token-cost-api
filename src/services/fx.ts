import NodeCache from 'node-cache';
import axios from 'axios';
import { config } from '../config';
import { pinoLogger } from '../middleware/logging';

// Cache em memória para taxas de câmbio (TTL: 1 hora padrão)
const fxCache = new NodeCache({
  stdTTL: config.fx.cacheTtl,
  checkperiod: 600, // Verificar expiração a cada 10 minutos
});

const CACHE_KEY_FX_INFO = 'fx_info';

interface ExchangeRateResponse {
  rates: {
    BRL?: number;
  };
  base: string;
  date: string;
}

export interface FxInfo {
  rate: number;
  timestamp: string; // ISO datetime string
  source: string;
}

/**
 * Busca a taxa de câmbio USD/BRL da API externa
 */
async function fetchExchangeRateFromApi(): Promise<FxInfo> {
  try {
    const response = await axios.get<ExchangeRateResponse>(config.fx.apiUrl, {
      timeout: 3600000, // 1 hora de timeout
    });

    const brlRate = response.data.rates?.BRL;

    if (!brlRate || brlRate <= 0) {
      throw new Error('Invalid BRL rate received from API');
    }

    const timestamp = new Date().toISOString();
    const source = 'exchangerate-api';

    pinoLogger.info({ rate: brlRate, timestamp, source }, 'Fetched USD/BRL rate from API');
    
    return {
      rate: brlRate,
      timestamp,
      source,
    };
  } catch (error) {
    pinoLogger.error({ error }, 'Error fetching exchange rate from API');
    throw new Error(`Failed to fetch exchange rate: ${error instanceof Error ? error.message : 'Unknown error'}`);
  }
}

/**
 * Obtém a taxa de câmbio USD/BRL (com cache)
 * 
 * @returns Taxa de câmbio USD/BRL (ex: 5.20 significa 1 USD = 5.20 BRL)
 */
export async function getUsdToBrlRate(): Promise<number> {
  const fxInfo = await getFxInfo();
  return fxInfo.rate;
}

/**
 * Obtém informações completas de FX (rate, timestamp, source) com cache
 * 
 * @returns Informações de FX incluindo taxa, timestamp e fonte
 */
export async function getFxInfo(): Promise<FxInfo> {
  // Tentar buscar do cache
  const cached = fxCache.get<FxInfo>(CACHE_KEY_FX_INFO);
  
  if (cached) {
    pinoLogger.debug({ rate: cached.rate }, 'Using cached USD/BRL rate');
    return cached;
  }

  // Buscar da API
  const fxInfo = await fetchExchangeRateFromApi();
  
  // Armazenar no cache
  fxCache.set(CACHE_KEY_FX_INFO, fxInfo);
  
  return fxInfo;
}

/**
 * Converte um valor de USD para BRL
 * 
 * @param usdAmount Valor em USD
 * @returns Valor em BRL
 */
export async function convertUsdToBrl(usdAmount: number): Promise<number> {
  const rate = await getUsdToBrlRate();
  return usdAmount * rate;
}

/**
 * Invalida o cache de FX (útil para forçar atualização)
 */
export function invalidateFxCache(): void {
  fxCache.del(CACHE_KEY_FX_INFO);
  pinoLogger.info('FX cache invalidated');
}

