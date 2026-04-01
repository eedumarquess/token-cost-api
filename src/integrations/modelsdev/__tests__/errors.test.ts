import { describe, it, expect } from 'vitest';
import {
  handleModelsDevError,
  isRetryableError,
} from '../errors';
import {
  ModelsDevError,
  ModelsDevAuthenticationError,
  ModelsDevRateLimitError,
  ModelsDevTimeoutError,
  ModelsDevNetworkError,
} from '../../../types/modelsdev';

describe('Error Handling', () => {
  describe('handleModelsDevError', () => {
    it('deve tratar ModelsDevAuthenticationError', () => {
      const error = new ModelsDevAuthenticationError('Auth failed');
      const result = handleModelsDevError(error);

      expect(result.type).toBe('AUTHENTICATION_ERROR');
      expect(result.message).toContain('Authentication failed');
      expect(result.statusCode).toBe(401);
      expect(result.retryable).toBe(false);
    });

    it('deve tratar ModelsDevRateLimitError', () => {
      const error = new ModelsDevRateLimitError('Rate limit', 60);
      const result = handleModelsDevError(error);

      expect(result.type).toBe('RATE_LIMIT_ERROR');
      expect(result.message).toContain('Rate limit');
      expect(result.statusCode).toBe(429);
      expect(result.retryable).toBe(true);
    });

    it('deve tratar ModelsDevTimeoutError', () => {
      const error = new ModelsDevTimeoutError('Timeout');
      const result = handleModelsDevError(error);

      expect(result.type).toBe('TIMEOUT_ERROR');
      expect(result.message).toContain('timeout');
      expect(result.statusCode).toBe(408);
      expect(result.retryable).toBe(true);
    });

    it('deve tratar ModelsDevNetworkError', () => {
      const error = new ModelsDevNetworkError('Network error');
      const result = handleModelsDevError(error);

      expect(result.type).toBe('NETWORK_ERROR');
      expect(result.message).toContain('Network');
      expect(result.retryable).toBe(true);
    });

    it('deve tratar ModelsDevError genérico', () => {
      const error = new ModelsDevError('API error', 500);
      const result = handleModelsDevError(error);

      expect(result.type).toBe('API_ERROR');
      expect(result.message).toBe('API error');
      expect(result.statusCode).toBe(500);
      expect(result.retryable).toBe(true); // 5xx são retryable
    });

    it('deve tratar erro desconhecido', () => {
      const error = new Error('Unknown error');
      const result = handleModelsDevError(error);

      expect(result.type).toBe('UNKNOWN_ERROR');
      expect(result.message).toBe('Unknown error occurred');
      expect(result.retryable).toBe(false);
    });
  });

  describe('isRetryableError', () => {
    it('deve retornar false para erro de autenticação', () => {
      const error = new ModelsDevAuthenticationError();
      expect(isRetryableError(error)).toBe(false);
    });

    it('deve retornar true para erro de rate limit', () => {
      const error = new ModelsDevRateLimitError();
      expect(isRetryableError(error)).toBe(true);
    });

    it('deve retornar true para erro de timeout', () => {
      const error = new ModelsDevTimeoutError();
      expect(isRetryableError(error)).toBe(true);
    });

    it('deve retornar true para erro de rede', () => {
      const error = new ModelsDevNetworkError();
      expect(isRetryableError(error)).toBe(true);
    });

    it('deve retornar false para erro desconhecido', () => {
      const error = new Error('Unknown');
      expect(isRetryableError(error)).toBe(false);
    });
  });
});

