import { describe, it, expect } from 'vitest';
import {
  ModelsDevError,
  ModelsDevAuthenticationError,
  ModelsDevRateLimitError,
  ModelsDevTimeoutError,
  ModelsDevNetworkError,
  getModelsDevErrorType,
} from '../modelsdev';

describe('Models.dev Types', () => {
  describe('ModelsDevError', () => {
    it('deve criar erro básico', () => {
      const error = new ModelsDevError('Test error', 400);
      expect(error).toBeInstanceOf(Error);
      expect(error).toBeInstanceOf(ModelsDevError);
      expect(error.message).toBe('Test error');
      expect(error.statusCode).toBe(400);
      expect(error.name).toBe('ModelsDevError');
    });

    it('deve incluir response e originalError', () => {
      const originalError = new Error('Original');
      const response = { data: 'test' };
      const error = new ModelsDevError('Test', 500, response, originalError);

      expect(error.response).toBe(response);
      expect(error.originalError).toBe(originalError);
    });
  });

  describe('ModelsDevAuthenticationError', () => {
    it('deve criar erro de autenticação', () => {
      const error = new ModelsDevAuthenticationError('Auth failed');
      expect(error).toBeInstanceOf(ModelsDevError);
      expect(error).toBeInstanceOf(ModelsDevAuthenticationError);
      expect(error.statusCode).toBe(401);
      expect(error.name).toBe('ModelsDevAuthenticationError');
    });
  });

  describe('ModelsDevRateLimitError', () => {
    it('deve criar erro de rate limit', () => {
      const error = new ModelsDevRateLimitError('Rate limit', 60);
      expect(error).toBeInstanceOf(ModelsDevError);
      expect(error).toBeInstanceOf(ModelsDevRateLimitError);
      expect(error.statusCode).toBe(429);
      expect(error.retryAfter).toBe(60);
      expect(error.name).toBe('ModelsDevRateLimitError');
    });
  });

  describe('ModelsDevTimeoutError', () => {
    it('deve criar erro de timeout', () => {
      const originalError = new Error('Timeout');
      const error = new ModelsDevTimeoutError('Request timeout', originalError);
      expect(error).toBeInstanceOf(ModelsDevError);
      expect(error).toBeInstanceOf(ModelsDevTimeoutError);
      expect(error.statusCode).toBe(408);
      expect(error.originalError).toBe(originalError);
      expect(error.name).toBe('ModelsDevTimeoutError');
    });
  });

  describe('ModelsDevNetworkError', () => {
    it('deve criar erro de rede', () => {
      const originalError = new Error('Network');
      const error = new ModelsDevNetworkError('Network error', originalError);
      expect(error).toBeInstanceOf(ModelsDevError);
      expect(error).toBeInstanceOf(ModelsDevNetworkError);
      expect(error.originalError).toBe(originalError);
      expect(error.name).toBe('ModelsDevNetworkError');
    });
  });

  describe('getModelsDevErrorType', () => {
    it('deve identificar AUTHENTICATION_ERROR', () => {
      const error = new ModelsDevAuthenticationError();
      expect(getModelsDevErrorType(error)).toBe('AUTHENTICATION_ERROR');
    });

    it('deve identificar RATE_LIMIT_ERROR', () => {
      const error = new ModelsDevRateLimitError();
      expect(getModelsDevErrorType(error)).toBe('RATE_LIMIT_ERROR');
    });

    it('deve identificar TIMEOUT_ERROR', () => {
      const error = new ModelsDevTimeoutError();
      expect(getModelsDevErrorType(error)).toBe('TIMEOUT_ERROR');
    });

    it('deve identificar NETWORK_ERROR', () => {
      const error = new ModelsDevNetworkError();
      expect(getModelsDevErrorType(error)).toBe('NETWORK_ERROR');
    });

    it('deve identificar API_ERROR para status 4xx/5xx', () => {
      const error = new ModelsDevError('Error', 500);
      expect(getModelsDevErrorType(error)).toBe('API_ERROR');
    });

    it('deve identificar UNKNOWN_ERROR para outros casos', () => {
      const error = new ModelsDevError('Error');
      expect(getModelsDevErrorType(error)).toBe('UNKNOWN_ERROR');
    });
  });
});

