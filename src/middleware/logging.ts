import { Request, Response, NextFunction } from 'express';
import pino from 'pino';
import pinoHttp from 'pino-http';
import { config } from '../config';

// Logger base
export const pinoLogger = pino({
  level: config.logging.level,
  transport: config.nodeEnv === 'development' ? {
    target: 'pino-pretty',
    options: {
      colorize: true,
    },
  } : undefined,
});

// Função para sanitizar objetos (remover prompt_text)
export function sanitizeForLogging(obj: any): any {
  if (obj === null || obj === undefined) return obj;
  
  if (typeof obj !== 'object') return obj;
  
  if (Array.isArray(obj)) {
    return obj.map(sanitizeForLogging);
  }
  
  const sanitized: any = {};
  for (const [key, value] of Object.entries(obj)) {
    // Redigir prompt_text e variações
    if (key.toLowerCase().includes('prompt') && key.toLowerCase().includes('text')) {
      sanitized[key] = '[REDACTED]';
    } else if (typeof value === 'object' && value !== null) {
      sanitized[key] = sanitizeForLogging(value);
    } else {
      sanitized[key] = value;
    }
  }
  
  return sanitized;
}

// Middleware de logging HTTP
export const logger = pinoHttp({
  logger: pinoLogger,
  serializers: {
    req: (req: Request) => sanitizeForLogging({
      method: req.method,
      url: req.url,
      headers: req.headers,
      body: req.body,
      query: req.query,
    }),
    res: (res: Response) => ({
      statusCode: res.statusCode,
    }),
  },
  customLogLevel: (req: Request, res: Response, err?: Error) => {
    if (res.statusCode >= 400 && res.statusCode < 500) return 'warn';
    if (res.statusCode >= 500 || err) return 'error';
    return 'info';
  },
});

