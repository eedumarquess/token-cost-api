import express from 'express';
import cors from 'cors';
import { config } from './config';
import { logger } from './middleware/logging';
import { metricsMiddleware } from './middleware/metrics';

const app = express();

// Middlewares
app.use(cors());
app.use(express.json());
app.use(metricsMiddleware); // Coletar métricas de todas as requisições
app.use(logger);

// Health check
app.get('/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// Root endpoint
app.get('/', (req, res) => {
  res.json({ 
    name: 'Token Cost API',
    version: '1.0.0',
    status: 'ok',
    timestamp: new Date().toISOString()
  });
});

// Routes
import pricingRoutes from './routes/v1/pricing';
import costRoutes from './routes/v1/cost';
import adminPricingRoutes from './routes/v1/admin/pricing';
import metricsRoutes from './routes/metrics';
import modelsdevRoutes from './routes/v1/modelsdev';
import modelsdevStatusRoutes from './routes/integrations/modelsdev';
app.use('/v1/pricing', pricingRoutes);
app.use('/v1/cost', costRoutes);
app.use('/v1/admin/pricing', adminPricingRoutes);
app.use('/v1/modelsdev', modelsdevRoutes);
app.use('/integrations/modelsdev', modelsdevStatusRoutes);
app.use('/metrics', metricsRoutes);

// Error handler básico
app.use((err: Error, req: express.Request, res: express.Response, next: express.NextFunction) => {
  console.error('Unhandled error:', err);
  res.status(500).json({ error: 'Internal server error' });
});

const PORT = config.port;

app.listen(PORT, () => {
  console.log(`🚀 Server running on port ${PORT}`);
  console.log(`📊 Environment: ${config.nodeEnv}`);
});

