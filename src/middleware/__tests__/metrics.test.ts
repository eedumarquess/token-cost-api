import { describe, it, expect, beforeEach, vi } from 'vitest';
import { Request, Response, NextFunction } from 'express';
import { metricsMiddleware } from '../metrics';
import { getMetrics, resetMetrics } from '../../services/metrics';

describe('metricsMiddleware', () => {
  let mockRequest: Partial<Request>;
  let mockResponse: Partial<Response>;
  let mockNext: NextFunction;

  beforeEach(() => {
    resetMetrics();
    
    mockRequest = {
      method: 'GET',
      path: '/test',
      url: '/test',
    };

    mockResponse = {
      statusCode: 200,
      on: vi.fn((event: string, callback: () => void) => {
        if (event === 'finish') {
          // Simular que finish foi chamado
          setTimeout(callback, 0);
        }
        return mockResponse as Response;
      }),
    };

    mockNext = vi.fn() as unknown as NextFunction;
  });

  it('deve chamar next() imediatamente', () => {
    metricsMiddleware(
      mockRequest as Request,
      mockResponse as Response,
      mockNext
    );

    expect(mockNext).toHaveBeenCalledTimes(1);
  });

  it('deve registrar métrica quando resposta é finalizada', async () => {
    metricsMiddleware(
      mockRequest as Request,
      mockResponse as Response,
      mockNext
    );

    // Simular evento finish
    const finishCallback = (mockResponse.on as any).mock.calls.find(
      (call: any[]) => call[0] === 'finish'
    )?.[1];

    if (finishCallback) {
      finishCallback();
    }

    // Aguardar um pouco para garantir que a métrica foi registrada
    await new Promise((resolve) => setTimeout(resolve, 10));

    const metrics = getMetrics();
    expect(metrics.totalRequests).toBeGreaterThan(0);
  });

  it('deve registrar método e path corretos', async () => {
    mockRequest = {
      ...mockRequest,
      method: 'POST',
      path: '/v1/cost/estimate',
      url: '/v1/cost/estimate',
    };

    metricsMiddleware(
      mockRequest as Request,
      mockResponse as Response,
      mockNext
    );

    const finishCallback = (mockResponse.on as any).mock.calls.find(
      (call: any[]) => call[0] === 'finish'
    )?.[1];

    if (finishCallback) {
      finishCallback();
    }

    await new Promise((resolve) => setTimeout(resolve, 10));

    const metrics = getMetrics();
    const endpoint = metrics.endpoints.find(
      (e) => e.method === 'POST' && e.endpoint === '/v1/cost/estimate'
    );
    expect(endpoint).toBeDefined();
  });

  it('deve registrar status code correto', async () => {
    // Usar path único para este teste
    const testRequest: Partial<Request> = {
      method: 'GET',
      path: '/test-status-code',
      url: '/test-status-code',
    };
    
    // Criar novo mock response para este teste
    const testResponse: Partial<Response> = {
      statusCode: 404,
      on: vi.fn((event: string, callback: () => void) => {
        if (event === 'finish') {
          setTimeout(callback, 0);
        }
        return testResponse as Response;
      }),
    };

    metricsMiddleware(
      testRequest as Request,
      testResponse as Response,
      mockNext
    );

    const finishCallback = (testResponse.on as any).mock.calls.find(
      (call: any[]) => call[0] === 'finish'
    )?.[1];

    if (finishCallback) {
      finishCallback();
    }

    await new Promise((resolve) => setTimeout(resolve, 10));

    const metrics = getMetrics();
    const endpoint = metrics.endpoints.find(
      (e) => e.method === 'GET' && e.endpoint === '/test-status-code'
    );
    expect(endpoint).toBeDefined();
    // Verificar que o status code 404 foi registrado
    expect(endpoint?.statusCodes[404]).toBeGreaterThanOrEqual(1);
    // Verificar que foi contado como erro
    expect(endpoint?.totalErrors).toBeGreaterThanOrEqual(1);
  });
});

