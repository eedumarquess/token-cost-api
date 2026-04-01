/**
 * Utilitários para tratamento de erros da API Models.dev
 */

import {
  ModelsDevError,
  ModelsDevErrorType,
  getModelsDevErrorType,
} from '../../types/modelsdev';
import { pinoLogger } from '../../middleware/logging';

/**
 * Trata erro da API Models.dev e retorna mensagem amigável
 */
export function handleModelsDevError(error: unknown): {
  message: string;
  type: ModelsDevErrorType;
  statusCode?: number;
  retryable: boolean;
} {
  if (!(error instanceof ModelsDevError)) {
    pinoLogger.error({ error }, 'Unknown error in Models.dev integration');
    return {
      message: 'Unknown error occurred',
      type: 'UNKNOWN_ERROR',
      retryable: false,
    };
  }

  const type = getModelsDevErrorType(error);
  let retryable = false;

  switch (type) {
    case 'AUTHENTICATION_ERROR':
      return {
        message: 'Authentication failed. Please check your API key.',
        type,
        statusCode: error.statusCode,
        retryable: false,
      };

    case 'RATE_LIMIT_ERROR':
      return {
        message: 'Rate limit exceeded. Please try again later.',
        type,
        statusCode: error.statusCode,
        retryable: true,
      };

    case 'TIMEOUT_ERROR':
      return {
        message: 'Request timeout. The API took too long to respond.',
        type,
        statusCode: error.statusCode,
        retryable: true,
      };

    case 'NETWORK_ERROR':
      return {
        message: 'Network error. Please check your connection.',
        type,
        retryable: true,
      };

    case 'API_ERROR':
      return {
        message: error.message || 'API error occurred',
        type,
        statusCode: error.statusCode,
        retryable: !!(error.statusCode && error.statusCode >= 500),
      };

    default:
      return {
        message: error.message || 'Unknown error occurred',
        type,
        statusCode: error.statusCode,
        retryable: false,
      };
  }
}

/**
 * Verifica se um erro é retryable
 */
export function isRetryableError(error: unknown): boolean {
  if (!(error instanceof ModelsDevError)) {
    return false;
  }

  const { retryable } = handleModelsDevError(error);
  return retryable;
}

