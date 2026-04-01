import { Request, Response, NextFunction } from 'express';
import { recordRequest } from '../services/metrics';

/**
 * Middleware de coleta de métricas
 * 
 * Coleta:
 * - Tempo de resposta
 * - Status code
 * - Método HTTP
 * - Path da requisição
 * 
 * Deve ser registrado ANTES das rotas para capturar todas as requisições
 */
export function metricsMiddleware(req: Request, res: Response, next: NextFunction): void {
  const startTime = Date.now();
  const method = req.method;
  const path = req.path || req.url;

  // Interceptar o evento 'finish' para garantir que a resposta foi enviada
  res.on('finish', () => {
    const duration = Date.now() - startTime;
    const statusCode = res.statusCode;

    // Registrar métrica
    recordRequest(method, path, statusCode, duration);
  });

  next();
}

