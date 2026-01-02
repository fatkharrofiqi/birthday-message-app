import express, { type Express } from 'express';
import { errorHandler, notFoundHandler } from '@/middleware/errorHandler';
import userRoutes from '@/routes/userRoutes';

const app: Express = express();

// Middleware
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Health check
app.get('/health', (_req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// Routes
app.use('/user', userRoutes);

// Error handling
app.use(notFoundHandler);
app.use(errorHandler);

export default app;
