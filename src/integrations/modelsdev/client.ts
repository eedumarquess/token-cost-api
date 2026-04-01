/**
 * Cliente base para integração com Models.dev API
 * 
 * Este cliente fornece funcionalidades básicas:
 * - Autenticação via API Key
 * - Retry automático
 * - Tratamento de erros específicos
 * - Timeout configurável
 */

import axios, { AxiosInstance, AxiosRequestConfig, AxiosError } from 'axios';
import NodeCache from 'node-cache';
import { config } from '../../config';
import { pinoLogger } from '../../middleware/logging';
import {
  ModelsDevClientConfig,
  ModelsDevError,
  ModelsDevAuthenticationError,
  ModelsDevRateLimitError,
  ModelsDevTimeoutError,
  ModelsDevNetworkError,
  RetryResult,
  ModelsDevListModelsResponse,
  ModelsDevGetModelResponse,
  ModelsDevModel,
  ExternalServiceError,
} from '../../types/modelsdev';

/**
 * Cliente para comunicação com Models.dev API
 */
export class ModelsDevClient {
  private axiosInstance: AxiosInstance;
  private config: ModelsDevClientConfig;
  private cache: NodeCache;

  constructor(clientConfig?: Partial<ModelsDevClientConfig>) {
    this.config = {
      apiKey: clientConfig?.apiKey || config.modelsdev.apiKey,
      apiUrl: clientConfig?.apiUrl || config.modelsdev.apiUrl,
      timeout: clientConfig?.timeout || config.modelsdev.timeout,
      retries: clientConfig?.retries || config.modelsdev.retries,
      defaultHeaders: clientConfig?.defaultHeaders || {},
    };

    // Validar configuração
    if (!this.config.apiKey) {
      pinoLogger.warn('Models.dev API key not configured - running in degraded mode');
    }

    // Criar cache com TTL de 24 horas (configurável)
    const cacheTtl = config.modelsdev.cacheTtl || 86400; // 24 horas padrão
    this.cache = new NodeCache({
      stdTTL: cacheTtl,
      checkperiod: 3600, // Verificar expiração a cada 1 hora
    });

    // Criar instância do Axios
    this.axiosInstance = axios.create({
      baseURL: this.config.apiUrl,
      timeout: this.config.timeout,
      headers: {
        'Content-Type': 'application/json',
        ...this.config.defaultHeaders,
        ...(this.config.apiKey && { Authorization: `Bearer ${this.config.apiKey}` }),
      },
    });

    // Interceptor de request para logging
    this.axiosInstance.interceptors.request.use(
      (requestConfig) => {
        pinoLogger.debug(
          {
            method: requestConfig.method,
            url: requestConfig.url,
            baseURL: requestConfig.baseURL,
          },
          'Models.dev API request'
        );
        return requestConfig;
      },
      (error) => {
        pinoLogger.error({ error }, 'Models.dev API request error');
        return Promise.reject(error);
      }
    );

    // Interceptor de response para logging e tratamento de erros
    this.axiosInstance.interceptors.response.use(
      (response) => {
        pinoLogger.debug(
          {
            status: response.status,
            url: response.config.url,
          },
          'Models.dev API response'
        );
        return response;
      },
      (error: AxiosError) => {
        const modelsDevError = this.handleAxiosError(error);
        pinoLogger.error(
          {
            error: modelsDevError,
            status: error.response?.status,
            url: error.config?.url,
          },
          'Models.dev API error'
        );
        return Promise.reject(modelsDevError);
      }
    );
  }

  /**
   * Converte erro do Axios para ModelsDevError
   */
  private handleAxiosError(error: AxiosError): ModelsDevError {
    // Timeout
    if (error.code === 'ECONNABORTED' || error.message.includes('timeout')) {
      return new ModelsDevTimeoutError('Request timeout', error);
    }

    // Erro de rede
    if (error.code === 'ECONNREFUSED' || error.code === 'ENOTFOUND' || !error.response) {
      return new ModelsDevNetworkError('Network error', error);
    }

    const status = error.response?.status;
    const data = error.response?.data;

    // Rate limit
    if (status === 429) {
      const retryAfter = error.response?.headers['retry-after']
        ? parseInt(error.response.headers['retry-after'], 10)
        : undefined;
      return new ModelsDevRateLimitError('Rate limit exceeded', retryAfter, data);
    }

    // Autenticação
    if (status === 401 || status === 403) {
      return new ModelsDevAuthenticationError('Authentication failed', data);
    }

    // Outros erros da API
    const message = (data as any)?.message || error.message || 'API error';
    return new ModelsDevError(message, status, data, error);
  }

  /**
   * Executa uma requisição com retry automático
   */
  async request<T = any>(
    method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE',
    endpoint: string,
    data?: any,
    options?: AxiosRequestConfig & { retries?: number }
  ): Promise<T> {
    const maxAttempts = ((options?.retries ?? this.config.retries) || 0) + 1;
    let lastError: ModelsDevError | undefined;

    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      try {
        const response = await this.axiosInstance.request<T>({
          method,
          url: endpoint,
          data,
          ...options,
        });

        return response.data;
      } catch (error) {
        lastError = error as ModelsDevError;

        // Não fazer retry para erros de autenticação
        if (error instanceof ModelsDevAuthenticationError) {
          throw error;
        }

        // Não fazer retry para erros de rate limit (a menos que tenha retryAfter)
        if (error instanceof ModelsDevRateLimitError) {
          if (error.retryAfter && attempt < maxAttempts) {
            pinoLogger.warn(
              { attempt, retryAfter: error.retryAfter },
              'Rate limited, waiting before retry'
            );
            await this.sleep(error.retryAfter * 1000);
            continue;
          }
          throw error;
        }

        // Para outros erros, fazer retry com backoff exponencial
        if (attempt < maxAttempts) {
          const backoffMs = Math.min(1000 * Math.pow(2, attempt - 1), 10000); // Max 10s
          const errorMessage = error instanceof Error ? error.message : 'Unknown error';
          pinoLogger.warn(
            { attempt, maxAttempts, backoffMs, error: errorMessage },
            'Request failed, retrying'
          );
          await this.sleep(backoffMs);
          continue;
        }
      }
    }

    // Se chegou aqui, todas as tentativas falharam
    throw lastError || new ModelsDevError('Request failed after retries');
  }

  /**
   * GET request
   */
  async get<T = any>(endpoint: string, options?: AxiosRequestConfig): Promise<T> {
    return this.request<T>('GET', endpoint, undefined, options);
  }

  /**
   * POST request
   */
  async post<T = any>(endpoint: string, data?: any, options?: AxiosRequestConfig): Promise<T> {
    return this.request<T>('POST', endpoint, data, options);
  }

  /**
   * PUT request
   */
  async put<T = any>(endpoint: string, data?: any, options?: AxiosRequestConfig): Promise<T> {
    return this.request<T>('PUT', endpoint, data, options);
  }

  /**
   * PATCH request
   */
  async patch<T = any>(endpoint: string, data?: any, options?: AxiosRequestConfig): Promise<T> {
    return this.request<T>('PATCH', endpoint, data, options);
  }

  /**
   * DELETE request
   */
  async delete<T = any>(endpoint: string, options?: AxiosRequestConfig): Promise<T> {
    return this.request<T>('DELETE', endpoint, undefined, options);
  }

  /**
   * Utilitário para sleep
   */
  private sleep(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  /**
   * Verifica se a integração está habilitada e configurada
   * Funciona sem API key (modo degradado) - retorna true se habilitado via config
   */
  isEnabled(): boolean {
    // Se MODELSDEV_ENABLED=true, funciona mesmo sem API key (modo degradado)
    if (config.modelsdev.enabled) {
      return true;
    }
    // Se não está explicitamente habilitado, só funciona com API key
    return !!this.config.apiKey;
  }

  /**
   * Lista todos os modelos disponíveis
   * Usa cache para reduzir chamadas à API
   */
  async listModels(): Promise<ModelsDevListModelsResponse> {
    const cacheKey = 'modelsdev:list:all';

    // Tentar buscar do cache
    const cached = this.cache.get<ModelsDevListModelsResponse>(cacheKey);
    if (cached) {
      pinoLogger.debug({ count: cached.models?.length }, 'Using cached models list');
      return cached;
    }

    // Se não está habilitado, retornar erro
    if (!this.isEnabled()) {
      throw new ExternalServiceError(
        'Models.dev integration is not enabled. Set MODELSDEV_ENABLED=true or provide MODELSDEV_API_KEY',
        'modelsdev'
      );
    }

    try {
      // A API do Models.dev pode ter diferentes endpoints, tentar o mais comum
      const response = await this.get<ModelsDevListModelsResponse | ModelsDevModel[]>('/models');
      
      // Normalizar resposta (pode vir como array ou objeto com models)
      let modelsResponse: ModelsDevListModelsResponse;
      if (Array.isArray(response)) {
        modelsResponse = { models: response };
      } else {
        modelsResponse = response as ModelsDevListModelsResponse;
      }

      // Armazenar no cache
      this.cache.set(cacheKey, modelsResponse);
      pinoLogger.info({ count: modelsResponse.models?.length }, 'Fetched models from Models.dev API');

      return modelsResponse;
    } catch (error) {
      // Se houver erro de rede/timeout, tentar usar cache se disponível
      const staleCache = this.cache.get<ModelsDevListModelsResponse>(cacheKey);
      if (staleCache) {
        pinoLogger.warn({ error: error instanceof Error ? error.message : 'Unknown error' }, 'API error, using stale cache');
        return staleCache;
      }

      // Converter erro para ExternalServiceError
      if (error instanceof ModelsDevError) {
        throw new ExternalServiceError(
          error.message,
          'modelsdev',
          error.statusCode,
          error
        );
      }

      throw new ExternalServiceError(
        'Failed to fetch models from Models.dev',
        'modelsdev',
        undefined,
        error instanceof Error ? error : new Error(String(error))
      );
    }
  }

  /**
   * Busca um modelo específico por ID
   * Usa cache para reduzir chamadas à API
   */
  async getModel(modelId: string): Promise<ModelsDevModel> {
    const cacheKey = `modelsdev:model:${modelId}`;

    // Tentar buscar do cache
    const cached = this.cache.get<ModelsDevModel>(cacheKey);
    if (cached) {
      pinoLogger.debug({ modelId }, 'Using cached model');
      return cached;
    }

    // Se não está habilitado, retornar erro
    if (!this.isEnabled()) {
      throw new ExternalServiceError(
        'Models.dev integration is not enabled. Set MODELSDEV_ENABLED=true or provide MODELSDEV_API_KEY',
        'modelsdev'
      );
    }

    try {
      // Buscar modelo específico
      const response = await this.get<ModelsDevGetModelResponse | ModelsDevModel>(`/models/${modelId}`);
      
      // Normalizar resposta (pode vir como objeto model ou diretamente o modelo)
      let model: ModelsDevModel;
      if ('model' in response) {
        model = (response as ModelsDevGetModelResponse).model;
      } else {
        model = response as ModelsDevModel;
      }

      // Armazenar no cache
      this.cache.set(cacheKey, model);
      pinoLogger.info({ modelId, name: model.name }, 'Fetched model from Models.dev API');

      return model;
    } catch (error) {
      // Se houver erro de rede/timeout, tentar usar cache se disponível
      const staleCache = this.cache.get<ModelsDevModel>(cacheKey);
      if (staleCache) {
        pinoLogger.warn({ modelId, error: error instanceof Error ? error.message : 'Unknown error' }, 'API error, using stale cache');
        return staleCache;
      }

      // Converter erro para ExternalServiceError
      if (error instanceof ModelsDevError) {
        throw new ExternalServiceError(
          error.message,
          'modelsdev',
          error.statusCode,
          error
        );
      }

      throw new ExternalServiceError(
        `Failed to fetch model ${modelId} from Models.dev`,
        'modelsdev',
        undefined,
        error instanceof Error ? error : new Error(String(error))
      );
    }
  }

  /**
   * Limpa o cache manualmente
   */
  clearCache(): void {
    this.cache.flushAll();
    pinoLogger.info('Models.dev cache cleared');
  }
}

/**
 * Instância singleton do cliente
 */
let clientInstance: ModelsDevClient | null = null;

/**
 * Obtém ou cria instância do cliente
 */
export function getModelsDevClient(): ModelsDevClient {
  if (!clientInstance) {
    clientInstance = new ModelsDevClient();
  }
  return clientInstance;
}

/**
 * Reseta a instância do cliente (útil para testes)
 */
export function resetModelsDevClient(): void {
  clientInstance = null;
}

/**
 * Instância singleton exportada como modelsdevClient
 */
export const modelsdevClient = getModelsDevClient();

