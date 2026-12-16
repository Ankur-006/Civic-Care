import http from 'http';
import { Server as SocketServer } from 'socket.io';
import jwt from 'jsonwebtoken';
import { env } from './config/env.js';
import { logger } from './config/logger.js';
import { initDatabase } from './config/db.js';
import { seedDatabase } from './config/seedRunner.js';
import { createApp } from './app.js';
import { setSocketServer } from './services/notificationService.js';
import { startBackgroundWorker } from './jobs/backgroundWorker.js';

async function bootstrap() {
  await initDatabase();
  await seedDatabase();

  const app = createApp();
  const server = http.createServer(app);

  const io = new SocketServer(server, {
    cors: {
      origin: [env.frontendUrl, 'http://localhost:5173', 'http://127.0.0.1:5173'],
      credentials: true,
    },
  });

  io.on('connection', (socket) => {
    const token = socket.handshake.auth?.token;
    if (token) {
      try {
        const decoded = jwt.verify(token, env.jwtSecret);
        if (decoded?.sub) {
          socket.join(`user:${decoded.sub}`);
        }
      } catch {
        // anonymous listener allowed for public map updates
      }
    }
  });

  setSocketServer(io);
  startBackgroundWorker(60000);

  server.on('error', (err) => {
    if (err.code === 'EADDRINUSE') {
      logger.error(`Port ${env.port} is already in use by another process. Run "npm run dev" from the root folder to auto-select a free port, or set PORT in .env.`, {
        port: env.port,
      });
      process.exit(1);
    }
    throw err;
  });

  server.listen(env.port, () => {
    logger.info(`CivicCare backend running on port ${env.port}`, {
      docs: `http://localhost:${env.port}/api/docs`,
    });
  });
}

bootstrap().catch((err) => {
  logger.error('Failed to start CivicCare server', { error: err.message, stack: err.stack });
  process.exit(1);
});

