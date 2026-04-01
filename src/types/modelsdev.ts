/**
 * Types e interfaces para integração com Models.dev API
 */

/**
 * Configuração de autenticação
 */
export interface ModelsDevAuth {
  apiKey: string;
}

/**
 * Opções de requisição para a API
 */
export interface ModelsDevRequestOptions {
  timeout?: number;
  retries?: number;
  headers?: Record<string, string>;
}

/**
 * Resposta genérica da API
 */
export interface ModelsDevResponse<T = any> {
  data: T;
  status: number;
  statusText: string;
  headers?: Record<string, string>;
}

/**
 * Erro da API Models.dev
 */
export class ModelsDevError extends Error {
  constructor(
    message: string,
    public statusCode?: number,
    public response?: any,
    public originalError?: Error
  ) {
    super(message);
    this.name = 'ModelsDevError';
    Object.setPrototypeOf(this, ModelsDevError.prototype);
  }
}

/**
 * Erro de autenticação
 */
export class ModelsDevAuthenticationError extends ModelsDevError {
  constructor(message: string = 'Authentication failed', response?: any) {
    super(message, 401, response);
    this.name = 'ModelsDevAuthenticationError';
    Object.setPrototypeOf(this, ModelsDevAuthenticationError.prototype);
  }
}

/**
 * Erro de rate limit
 */
export class ModelsDevRateLimitError extends ModelsDevError {
  constructor(
    message: string = 'Rate limit exceeded',
    public retryAfter?: number,
    response?: any
  ) {
    super(message, 429, response);
    this.name = 'ModelsDevRateLimitError';
    Object.setPrototypeOf(this, ModelsDevRateLimitError.prototype);
  }
}

/**
 * Erro de timeout
 */
export class ModelsDevTimeoutError extends ModelsDevError {
  constructor(message: string = 'Request timeout', originalError?: Error) {
    super(message, 408, undefined, originalError);
    this.name = 'ModelsDevTimeoutError';
    Object.setPrototypeOf(this, ModelsDevTimeoutError.prototype);
  }
}

/**
 * Erro de rede/conexão
 */
export class ModelsDevNetworkError extends ModelsDevError {
  constructor(message: string = 'Network error', originalError?: Error) {
    super(message, undefined, undefined, originalError);
    this.name = 'ModelsDevNetworkError';
    Object.setPrototypeOf(this, ModelsDevNetworkError.prototype);
  }
}

/**
 * Tipo para identificar diferentes tipos de erros
 */
export type ModelsDevErrorType =
  | 'AUTHENTICATION_ERROR'
  | 'RATE_LIMIT_ERROR'
  | 'TIMEOUT_ERROR'
  | 'NETWORK_ERROR'
  | 'API_ERROR'
  | 'UNKNOWN_ERROR';

/**
 * Utilitário para identificar tipo de erro
 */
export function getModelsDevErrorType(error: ModelsDevError): ModelsDevErrorType {
  if (error instanceof ModelsDevAuthenticationError) return 'AUTHENTICATION_ERROR';
  if (error instanceof ModelsDevRateLimitError) return 'RATE_LIMIT_ERROR';
  if (error instanceof ModelsDevTimeoutError) return 'TIMEOUT_ERROR';
  if (error instanceof ModelsDevNetworkError) return 'NETWORK_ERROR';
  if (error.statusCode && error.statusCode >= 400) return 'API_ERROR';
  return 'UNKNOWN_ERROR';
}

/**
 * Configuração do cliente
 */
export interface ModelsDevClientConfig {
  apiKey: string;
  apiUrl: string;
  timeout?: number;
  retries?: number;
  defaultHeaders?: Record<string, string>;
}

/**
 * Resultado de retry
 */
export interface RetryResult<T> {
  success: boolean;
  data?: T;
  error?: ModelsDevError;
  attempts: number;
}

/**
 * Erro de serviço externo (wrapper genérico)
 */
export class ExternalServiceError extends Error {
  constructor(
    message: string,
    public service: string,
    public statusCode?: number,
    public originalError?: Error
  ) {
    super(message);
    this.name = 'ExternalServiceError';
    Object.setPrototypeOf(this, ExternalServiceError.prototype);
  }
}

/**
 * Pricing de um modelo
 */
export interface ModelsDevPricing {
  input?: {
    per1mTokens?: number;
    per1mUsd?: number;
  };
  output?: {
    per1mTokens?: number;
    per1mUsd?: number;
  };
  vision?: {
    perPage?: number;
    perImage?: number;
  };
}

/**
 * Modelo da API Models.dev
 */
export interface ModelsDevModel {
  id: string;
  name: string;
  provider: string;
  pricing?: ModelsDevPricing;
  contextWindow?: number;
  maxOutputTokens?: number;
  supportsVision?: boolean;
  supportsFunctionCalling?: boolean;
  [key: string]: any; // Para campos adicionais da API
}

/**
 * Resposta da API ao listar modelos
 */
export interface ModelsDevListModelsResponse {
  models: ModelsDevModel[];
  total?: number;
  [key: string]: any; // Para campos adicionais da API
}

/**
 * Resposta da API ao buscar um modelo específico
 */
export interface ModelsDevGetModelResponse {
  model: ModelsDevModel;
  [key: string]: any; // Para campos adicionais da API
}

