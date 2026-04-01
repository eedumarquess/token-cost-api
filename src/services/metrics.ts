/**
 * Serviço de métricas em memória
 * Coleta métricas básicas de performance da API
 */

interface RequestMetric {
  timestamp: number;
  method: string;
  path: string;
  statusCode: number;
  duration: number; // em milissegundos
}

interface EndpointMetrics {
  totalRequests: number;
  totalErrors: number;
  totalDuration: number; // soma de todas as durações
  durations: number[]; // array de durações para calcular percentis
  statusCodes: Record<number, number>; // contagem por status code
  lastRequestAt: number | null;
  firstRequestAt: number | null;
}

interface AggregatedMetrics {
  endpoint: string;
  method: string;
  totalRequests: number;
  totalErrors: number;
  errorRate: number; // porcentagem
  averageDuration: number; // ms
  p50: number; // percentil 50 (mediana)
  p95: number; // percentil 95
  p99: number; // percentil 99
  minDuration: number;
  maxDuration: number;
  requestsPerSecond: number;
  statusCodes: Record<number, number>;
  lastRequestAt: string | null;
  firstRequestAt: string | null;
}

interface GlobalMetrics {
  totalRequests: number;
  totalErrors: number;
  averageResponseTime: number;
  requestsPerSecond: number;
  errorRate: number;
  uptime: number; // segundos desde o início
  endpoints: AggregatedMetrics[];
}

// Armazenamento em memória
const metrics: Map<string, EndpointMetrics> = new Map();
const requestHistory: RequestMetric[] = [];
const startTime = Date.now();

// Limitar histórico para evitar consumo excessivo de memória
const MAX_HISTORY_SIZE = 10000;

/**
 * Gera chave única para endpoint (method + path normalizado)
 */
function getEndpointKey(method: string, path: string): string {
  // Normalizar path removendo IDs dinâmicos (ex: /v1/admin/pricing/:id -> /v1/admin/pricing/:id)
  // Por enquanto, vamos usar o path completo para mais granularidade
  // Futuramente pode ser melhorado para agrupar por padrão
  return `${method.toUpperCase()}:${path}`;
}

/**
 * Registra uma métrica de requisição
 */
export function recordRequest(
  method: string,
  path: string,
  statusCode: number,
  duration: number
): void {
  const key = getEndpointKey(method, path);
  const now = Date.now();

  // Obter ou criar métricas do endpoint
  let endpointMetrics = metrics.get(key);
  if (!endpointMetrics) {
    endpointMetrics = {
      totalRequests: 0,
      totalErrors: 0,
      totalDuration: 0,
      durations: [],
      statusCodes: {},
      lastRequestAt: null,
      firstRequestAt: null,
    };
    metrics.set(key, endpointMetrics);
  }

  // Atualizar métricas
  endpointMetrics.totalRequests++;
  endpointMetrics.totalDuration += duration;
  endpointMetrics.durations.push(duration);
  
  // Limitar array de durações para evitar consumo excessivo de memória
  if (endpointMetrics.durations.length > 1000) {
    // Manter apenas os últimos 1000 valores
    endpointMetrics.durations = endpointMetrics.durations.slice(-1000);
  }

  // Contar status codes
  endpointMetrics.statusCodes[statusCode] = (endpointMetrics.statusCodes[statusCode] || 0) + 1;

  // Contar erros (4xx e 5xx)
  if (statusCode >= 400) {
    endpointMetrics.totalErrors++;
  }

  // Atualizar timestamps
  if (!endpointMetrics.firstRequestAt) {
    endpointMetrics.firstRequestAt = now;
  }
  endpointMetrics.lastRequestAt = now;

  // Adicionar ao histórico
  requestHistory.push({
    timestamp: now,
    method,
    path,
    statusCode,
    duration,
  });

  // Limitar histórico
  if (requestHistory.length > MAX_HISTORY_SIZE) {
    requestHistory.shift(); // Remove o mais antigo
  }
}

/**
 * Calcula percentil de um array ordenado
 */
function calculatePercentile(sortedArray: number[], percentile: number): number {
  if (sortedArray.length === 0) return 0;
  if (sortedArray.length === 1) return sortedArray[0];

  const index = Math.ceil((percentile / 100) * sortedArray.length) - 1;
  return sortedArray[Math.max(0, Math.min(index, sortedArray.length - 1))];
}

/**
 * Calcula requests por segundo baseado no tempo decorrido
 */
function calculateRequestsPerSecond(
  totalRequests: number,
  firstRequestAt: number | null,
  lastRequestAt: number | null
): number {
  if (!firstRequestAt || !lastRequestAt || totalRequests === 0) return 0;
  
  const timeWindowSeconds = (lastRequestAt - firstRequestAt) / 1000;
  if (timeWindowSeconds === 0) return 0;
  
  return totalRequests / timeWindowSeconds;
}

/**
 * Obtém métricas agregadas de um endpoint
 */
function getEndpointAggregatedMetrics(
  key: string,
  endpointMetrics: EndpointMetrics
): AggregatedMetrics {
  const [method, path] = key.split(':', 2);
  const sortedDurations = [...endpointMetrics.durations].sort((a, b) => a - b);

  const averageDuration =
    endpointMetrics.totalRequests > 0
      ? endpointMetrics.totalDuration / endpointMetrics.totalRequests
      : 0;

  const errorRate =
    endpointMetrics.totalRequests > 0
      ? (endpointMetrics.totalErrors / endpointMetrics.totalRequests) * 100
      : 0;

  const requestsPerSecond = calculateRequestsPerSecond(
    endpointMetrics.totalRequests,
    endpointMetrics.firstRequestAt,
    endpointMetrics.lastRequestAt
  );

  return {
    endpoint: path,
    method,
    totalRequests: endpointMetrics.totalRequests,
    totalErrors: endpointMetrics.totalErrors,
    errorRate: Number(errorRate.toFixed(2)),
    averageDuration: Number(averageDuration.toFixed(2)),
    p50: Number(calculatePercentile(sortedDurations, 50).toFixed(2)),
    p95: Number(calculatePercentile(sortedDurations, 95).toFixed(2)),
    p99: Number(calculatePercentile(sortedDurations, 99).toFixed(2)),
    minDuration: sortedDurations.length > 0 ? Math.min(...sortedDurations) : 0,
    maxDuration: sortedDurations.length > 0 ? Math.max(...sortedDurations) : 0,
    requestsPerSecond: Number(requestsPerSecond.toFixed(2)),
    statusCodes: { ...endpointMetrics.statusCodes },
    lastRequestAt: endpointMetrics.lastRequestAt
      ? new Date(endpointMetrics.lastRequestAt).toISOString()
      : null,
    firstRequestAt: endpointMetrics.firstRequestAt
      ? new Date(endpointMetrics.firstRequestAt).toISOString()
      : null,
  };
}

/**
 * Obtém todas as métricas agregadas
 */
export function getMetrics(): GlobalMetrics {
  const now = Date.now();
  const uptime = (now - startTime) / 1000; // segundos

  // Calcular métricas globais
  let totalRequests = 0;
  let totalErrors = 0;
  let totalDuration = 0;

  const endpoints: AggregatedMetrics[] = [];

  for (const [key, endpointMetrics] of metrics.entries()) {
    totalRequests += endpointMetrics.totalRequests;
    totalErrors += endpointMetrics.totalErrors;
    totalDuration += endpointMetrics.totalDuration;

    endpoints.push(getEndpointAggregatedMetrics(key, endpointMetrics));
  }

  // Ordenar endpoints por total de requisições (mais usado primeiro)
  endpoints.sort((a, b) => b.totalRequests - a.totalRequests);

  const averageResponseTime =
    totalRequests > 0 ? totalDuration / totalRequests : 0;

  const errorRate = totalRequests > 0 ? (totalErrors / totalRequests) * 100 : 0;

  // Calcular requests por segundo global
  const globalRequestsPerSecond = uptime > 0 ? totalRequests / uptime : 0;

  return {
    totalRequests,
    totalErrors,
    averageResponseTime: Number(averageResponseTime.toFixed(2)),
    requestsPerSecond: Number(globalRequestsPerSecond.toFixed(2)),
    errorRate: Number(errorRate.toFixed(2)),
    uptime: Number(uptime.toFixed(2)),
    endpoints,
  };
}

/**
 * Reseta todas as métricas (útil para testes)
 */
export function resetMetrics(): void {
  metrics.clear();
  requestHistory.length = 0;
}

