import dotenv from 'dotenv';

dotenv.config();

export const config = {
  port: parseInt(process.env.PORT || '3000', 10),
  nodeEnv: process.env.NODE_ENV || 'development',
  database: {
    url: process.env.DATABASE_URL || 'postgresql://user:password@localhost:5432/token_cost_db',
  },
  fx: {
    apiKey: process.env.FX_API_KEY || '',
    cacheTtl: parseInt(process.env.FX_CACHE_TTL || '3600', 10), // 1 hora padrão
    apiUrl: 'https://api.exchangerate-api.com/v4/latest/USD', // ExchangeRate-API (gratuito)
  },
  logging: {
    level: process.env.LOG_LEVEL || 'info',
  },
  modelsdev: {
    apiKey: process.env.MODELSDEV_API_KEY || '',
    apiUrl: process.env.MODELSDEV_API_URL || 'https://api.models.dev',
    timeout: parseInt(process.env.MODELSDEV_TIMEOUT || '10000', 10), // 10 segundos padrão
    retries: parseInt(process.env.MODELSDEV_RETRIES || '3', 10), // 3 tentativas padrão
    enabled: process.env.MODELSDEV_ENABLED === 'true', // Desabilitado por padrão
    cacheTtl: parseInt(process.env.MODELSDEV_CACHE_TTL || '86400', 10), // 24 horas padrão (86400 segundos)
  },
} as const;

