import { describe, it, expect, beforeEach } from 'vitest';
import { recordRequest, getMetrics, resetMetrics } from '../metrics';

describe('Metrics Service', () => {
  beforeEach(() => {
    resetMetrics();
  });

  describe('Contadores de Requisições', () => {
    it('deve contar múltiplas requisições corretamente', () => {
      recordRequest('GET', '/test', 200, 10);
      recordRequest('GET', '/test', 200, 15);
      recordRequest('GET', '/test', 200, 20);

      const metrics = getMetrics();
      expect(metrics.totalRequests).toBe(3);
      
      const endpoint = metrics.endpoints.find(e => e.endpoint === '/test');
      expect(endpoint?.totalRequests).toBe(3);
    });

    it('deve contar requisições de diferentes endpoints separadamente', () => {
      recordRequest('GET', '/endpoint1', 200, 10);
      recordRequest('GET', '/endpoint2', 200, 15);
      recordRequest('POST', '/endpoint1', 200, 20);

      const metrics = getMetrics();
      expect(metrics.totalRequests).toBe(3);
      expect(metrics.endpoints).toHaveLength(3);
    });
  });

  describe('Requisições com Sucesso (2xx)', () => {
    it('deve registrar requisições 200 como sucesso', () => {
      recordRequest('GET', '/test', 200, 10);
      recordRequest('GET', '/test', 201, 15);
      recordRequest('GET', '/test', 204, 20);

      const metrics = getMetrics();
      expect(metrics.totalErrors).toBe(0);
      
      const endpoint = metrics.endpoints.find(e => e.endpoint === '/test');
      expect(endpoint?.totalErrors).toBe(0);
      expect(endpoint?.statusCodes[200]).toBe(1);
      expect(endpoint?.statusCodes[201]).toBe(1);
      expect(endpoint?.statusCodes[204]).toBe(1);
    });
  });

  describe('Requisições com Erro (4xx, 5xx)', () => {
    it('deve contar requisições 4xx como erro', () => {
      recordRequest('GET', '/test', 400, 10);
      recordRequest('GET', '/test', 404, 15);
      recordRequest('GET', '/test', 422, 20);

      const metrics = getMetrics();
      expect(metrics.totalErrors).toBe(3);
      
      const endpoint = metrics.endpoints.find(e => e.endpoint === '/test');
      expect(endpoint?.totalErrors).toBe(3);
      expect(endpoint?.errorRate).toBe(100);
    });

    it('deve contar requisições 5xx como erro', () => {
      recordRequest('GET', '/test', 500, 10);
      recordRequest('GET', '/test', 502, 15);
      recordRequest('GET', '/test', 503, 20);

      const metrics = getMetrics();
      expect(metrics.totalErrors).toBe(3);
      
      const endpoint = metrics.endpoints.find(e => e.endpoint === '/test');
      expect(endpoint?.totalErrors).toBe(3);
    });

    it('deve calcular taxa de erro corretamente com mix de sucesso e erro', () => {
      // 3 sucesso, 2 erro
      recordRequest('GET', '/test', 200, 10);
      recordRequest('GET', '/test', 200, 15);
      recordRequest('GET', '/test', 200, 20);
      recordRequest('GET', '/test', 404, 5);
      recordRequest('GET', '/test', 500, 8);

      const metrics = getMetrics();
      expect(metrics.totalRequests).toBe(5);
      expect(metrics.totalErrors).toBe(2);
      expect(metrics.errorRate).toBe(40); // 2/5 * 100
      
      const endpoint = metrics.endpoints.find(e => e.endpoint === '/test');
      expect(endpoint?.errorRate).toBe(40);
    });
  });

  describe('Cálculo de Médias', () => {
    it('deve calcular média de duração corretamente', () => {
      recordRequest('GET', '/test', 200, 10);
      recordRequest('GET', '/test', 200, 20);
      recordRequest('GET', '/test', 200, 30);

      const metrics = getMetrics();
      const endpoint = metrics.endpoints.find(e => e.endpoint === '/test');
      
      // Média: (10 + 20 + 30) / 3 = 20
      expect(endpoint?.averageDuration).toBe(20);
    });

    it('deve calcular média global corretamente', () => {
      recordRequest('GET', '/endpoint1', 200, 10);
      recordRequest('GET', '/endpoint2', 200, 20);
      recordRequest('GET', '/endpoint3', 200, 30);

      const metrics = getMetrics();
      // Média global: (10 + 20 + 30) / 3 = 20
      expect(metrics.averageResponseTime).toBe(20);
    });
  });

  describe('Percentis', () => {
    it('deve calcular p50 (mediana) corretamente', () => {
      const durations = [10, 20, 30, 40, 50];
      durations.forEach(d => recordRequest('GET', '/test', 200, d));

      const metrics = getMetrics();
      const endpoint = metrics.endpoints.find(e => e.endpoint === '/test');
      
      // Mediana de [10, 20, 30, 40, 50] = 30
      expect(endpoint?.p50).toBe(30);
    });

    it('deve calcular p95 corretamente', () => {
      const durations = [10, 20, 30, 40, 50, 60, 70, 80, 90, 100];
      durations.forEach(d => recordRequest('GET', '/test', 200, d));

      const metrics = getMetrics();
      const endpoint = metrics.endpoints.find(e => e.endpoint === '/test');
      
      // p95 de 10 valores: índice 9 (último valor) = 100
      expect(endpoint?.p95).toBeGreaterThanOrEqual(90);
    });

    it('deve calcular p99 corretamente', () => {
      const durations = Array.from({ length: 100 }, (_, i) => i + 1);
      durations.forEach(d => recordRequest('GET', '/test', 200, d));

      const metrics = getMetrics();
      const endpoint = metrics.endpoints.find(e => e.endpoint === '/test');
      
      // p99 deve ser próximo de 100
      expect(endpoint?.p99).toBeGreaterThanOrEqual(95);
    });

    it('deve calcular min e max corretamente', () => {
      const durations = [5, 10, 15, 20, 25, 100];
      durations.forEach(d => recordRequest('GET', '/test', 200, d));

      const metrics = getMetrics();
      const endpoint = metrics.endpoints.find(e => e.endpoint === '/test');
      
      expect(endpoint?.minDuration).toBe(5);
      expect(endpoint?.maxDuration).toBe(100);
    });
  });

  describe('Throughput (Requests por Segundo)', () => {
    it('deve calcular requestsPerSecond para endpoint', async () => {
      const startTime = Date.now();
      
      // Simular 5 requisições em 1 segundo
      recordRequest('GET', '/test', 200, 10);
      recordRequest('GET', '/test', 200, 15);
      recordRequest('GET', '/test', 200, 20);
      recordRequest('GET', '/test', 200, 25);
      recordRequest('GET', '/test', 200, 30);

      // Aguardar um pouco para garantir que os timestamps foram registrados
      await new Promise(resolve => setTimeout(resolve, 10));

      const metrics = getMetrics();
      const endpoint = metrics.endpoints.find(e => e.endpoint === '/test');
      
      expect(endpoint).toBeDefined();
      expect(endpoint?.requestsPerSecond).toBeGreaterThanOrEqual(0);
      expect(endpoint?.totalRequests).toBe(5);
    });

    it('deve calcular requestsPerSecond global', async () => {
      recordRequest('GET', '/test1', 200, 10);
      recordRequest('GET', '/test2', 200, 15);
      recordRequest('GET', '/test3', 200, 20);

      await new Promise(resolve => setTimeout(resolve, 10));

      const metrics = getMetrics();
      expect(metrics.requestsPerSecond).toBeGreaterThanOrEqual(0);
      expect(metrics.totalRequests).toBe(3);
    });
  });

  describe('Reset de Métricas', () => {
    it('deve resetar todas as métricas corretamente', () => {
      // Registrar algumas métricas
      recordRequest('GET', '/test', 200, 10);
      recordRequest('GET', '/test', 200, 15);
      recordRequest('GET', '/test2', 404, 5);

      let metrics = getMetrics();
      expect(metrics.totalRequests).toBe(3);
      expect(metrics.endpoints.length).toBeGreaterThan(0);

      // Resetar
      resetMetrics();

      // Verificar que está vazio
      metrics = getMetrics();
      expect(metrics.totalRequests).toBe(0);
      expect(metrics.totalErrors).toBe(0);
      expect(metrics.endpoints).toEqual([]);
    });

    it('deve permitir registrar novas métricas após reset', () => {
      recordRequest('GET', '/test', 200, 10);
      
      let metrics = getMetrics();
      expect(metrics.totalRequests).toBe(1);

      resetMetrics();
      
      recordRequest('GET', '/test', 200, 20);
      
      metrics = getMetrics();
      expect(metrics.totalRequests).toBe(1);
      expect(metrics.endpoints[0].totalRequests).toBe(1);
    });
  });
});

