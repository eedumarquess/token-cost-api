import { describe, it, expect, beforeEach, vi } from 'vitest';
import request from 'supertest';
import express from 'express';
import metricsRoutes from '../metrics';
import { getMetrics, resetMetrics, recordRequest } from '../../services/metrics';

const app = express();
app.use(express.json());
app.use('/metrics', metricsRoutes);

describe('GET /metrics', () => {
  beforeEach(() => {
    resetMetrics();
  });

  it('deve retornar métricas vazias quando não há requisições', async () => {
    const response = await request(app).get('/metrics');

    expect(response.status).toBe(200);
    expect(response.body).toHaveProperty('timestamp');
    expect(response.body.totalRequests).toBe(0);
    expect(response.body.totalErrors).toBe(0);
    expect(response.body.endpoints).toEqual([]);
  });

  it('deve retornar métricas após algumas requisições', async () => {
    // Simular algumas requisições
    recordRequest('GET', '/health', 200, 10);
    recordRequest('GET', '/health', 200, 15);
    recordRequest('POST', '/v1/cost/estimate', 200, 50);
    recordRequest('POST', '/v1/cost/estimate', 400, 30);

    const response = await request(app).get('/metrics');

    expect(response.status).toBe(200);
    expect(response.body.totalRequests).toBe(4);
    expect(response.body.totalErrors).toBe(1);
    expect(response.body.endpoints).toHaveLength(2);
    
    // Verificar métricas do endpoint /health
    const healthEndpoint = response.body.endpoints.find(
      (e: any) => e.endpoint === '/health' && e.method === 'GET'
    );
    expect(healthEndpoint).toBeDefined();
    expect(healthEndpoint.totalRequests).toBe(2);
    expect(healthEndpoint.totalErrors).toBe(0);
    expect(healthEndpoint.averageDuration).toBeGreaterThan(0);
    
    // Verificar métricas do endpoint /v1/cost/estimate
    const estimateEndpoint = response.body.endpoints.find(
      (e: any) => e.endpoint === '/v1/cost/estimate' && e.method === 'POST'
    );
    expect(estimateEndpoint).toBeDefined();
    expect(estimateEndpoint.totalRequests).toBe(2);
    expect(estimateEndpoint.totalErrors).toBe(1);
  });

  it('deve calcular percentis corretamente', async () => {
    // Criar array de durações conhecidas para testar percentis
    const durations = [10, 20, 30, 40, 50, 60, 70, 80, 90, 100];
    
    durations.forEach((duration) => {
      recordRequest('GET', '/test', 200, duration);
    });

    const response = await request(app).get('/metrics');

    expect(response.status).toBe(200);
    const endpoint = response.body.endpoints.find(
      (e: any) => e.endpoint === '/test'
    );
    
    expect(endpoint).toBeDefined();
    expect(endpoint.p50).toBe(50); // Mediana
    expect(endpoint.p95).toBeGreaterThanOrEqual(90);
    expect(endpoint.p99).toBeGreaterThanOrEqual(90);
    expect(endpoint.minDuration).toBe(10);
    expect(endpoint.maxDuration).toBe(100);
  });

  it('deve calcular taxa de erro corretamente', async () => {
    // 3 requisições com sucesso, 2 com erro
    recordRequest('GET', '/test', 200, 10);
    recordRequest('GET', '/test', 200, 15);
    recordRequest('GET', '/test', 200, 20);
    recordRequest('GET', '/test', 404, 5);
    recordRequest('GET', '/test', 500, 8);

    const response = await request(app).get('/metrics');

    expect(response.status).toBe(200);
    expect(response.body.totalRequests).toBe(5);
    expect(response.body.totalErrors).toBe(2);
    expect(response.body.errorRate).toBe(40); // 2/5 * 100
    
    const endpoint = response.body.endpoints.find(
      (e: any) => e.endpoint === '/test'
    );
    expect(endpoint.errorRate).toBe(40);
  });

  it('deve incluir status codes no response', async () => {
    recordRequest('GET', '/test', 200, 10);
    recordRequest('GET', '/test', 200, 15);
    recordRequest('GET', '/test', 404, 5);
    recordRequest('GET', '/test', 500, 8);

    const response = await request(app).get('/metrics');

    expect(response.status).toBe(200);
    const endpoint = response.body.endpoints.find(
      (e: any) => e.endpoint === '/test'
    );
    
    expect(endpoint.statusCodes).toEqual({
      200: 2,
      404: 1,
      500: 1,
    });
  });

  it('deve incluir uptime e requestsPerSecond', async () => {
    recordRequest('GET', '/test', 200, 10);

    const response = await request(app).get('/metrics');

    expect(response.status).toBe(200);
    expect(response.body).toHaveProperty('uptime');
    expect(response.body.uptime).toBeGreaterThan(0);
    expect(response.body).toHaveProperty('requestsPerSecond');
    expect(response.body.requestsPerSecond).toBeGreaterThanOrEqual(0);
  });

  it('deve ordenar endpoints por total de requisições', async () => {
    // Criar endpoints com diferentes quantidades de requisições
    for (let i = 0; i < 5; i++) {
      recordRequest('GET', '/endpoint1', 200, 10);
    }
    for (let i = 0; i < 3; i++) {
      recordRequest('GET', '/endpoint2', 200, 10);
    }
    for (let i = 0; i < 10; i++) {
      recordRequest('GET', '/endpoint3', 200, 10);
    }

    const response = await request(app).get('/metrics');

    expect(response.status).toBe(200);
    expect(response.body.endpoints[0].totalRequests).toBe(10); // endpoint3
    expect(response.body.endpoints[1].totalRequests).toBe(5); // endpoint1
    expect(response.body.endpoints[2].totalRequests).toBe(3); // endpoint2
  });
});

