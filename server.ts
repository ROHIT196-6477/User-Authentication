import dotenv from 'dotenv';
dotenv.config();

import express, { Request, Response, NextFunction } from 'express';
import cors from 'cors';
import path from 'path';
import bcrypt from 'bcryptjs';
import { createServer as createViteServer } from 'vite';
import { connectDB } from './server/config/db.js';
import authRoutes from './server/routes/authRoutes.js';
import { UserRepository } from './server/models/User.js';

const PORT = Number(process.env.PORT) || 3000;

async function startServer() {
  const app = express();

  // Basic security & parsing middlewares
  app.use(cors({ origin: true, credentials: true }));
  app.use(express.json());
  app.use(express.urlencoded({ extended: true }));

  // Connect to Database (MongoDB Atlas / in-memory fallback)
  await connectDB();

  // Seed default demo user if not already present
  try {
    const existing = await UserRepository.findOne({ email: 'john@example.com' });
    if (!existing) {
      const hashedPassword = await bcrypt.hash('Password123', 10);
      await UserRepository.create({
        name: 'John Doe',
        email: 'john@example.com',
        password: hashedPassword,
        role: 'user',
      });
      console.log('✅ Demo user seeded: john@example.com / Password123 (hashed with bcrypt)');
    }
  } catch (err) {
    console.warn('⚠️ Seeding demo user skipped:', err);
  }

  // Health check endpoint
  app.get('/api/health', (req: Request, res: Response) => {
    res.json({
      status: 'ok',
      service: 'User Authentication API',
      timestamp: new Date().toISOString(),
    });
  });

  // Mount Auth REST API routes
  app.use('/api/auth', authRoutes);

  // Centralized Error Handling Middleware (Bonus Feature)
  app.use((err: any, req: Request, res: Response, next: NextFunction) => {
    console.error('Unhandled API error:', err);
    const statusCode = err.statusCode || err.status || 500;
    res.status(statusCode).json({
      message: err.message || 'Internal Server Error',
      ...(process.env.NODE_ENV !== 'production' ? { stack: err.stack } : {}),
    });
  });

  // Vite middleware for development or static serving for production
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req: Request, res: Response) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`🚀 User Authentication API Server running on port ${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
