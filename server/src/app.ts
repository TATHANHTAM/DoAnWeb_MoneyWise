import cookieParser from 'cookie-parser';
import cors from 'cors';
import express from 'express';
import { checkOrigin, isAllowedOrigin } from './middleware/auth';
import { errorHandler, sendError } from './middleware/response';
import { apiRouter } from './routes';

export function createApp() {
  const app = express();
  app.disable('x-powered-by');

  app.use(
    cors({
      origin(origin, callback) {
        if (!origin) {
          callback(null, true);
          return;
        }
        if (isAllowedOrigin(origin)) {
          callback(null, true);
          return;
        }
        callback(null, false);
      },
      credentials: true,
      methods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization'],
    })
  );

  app.use(express.json({ limit: '256kb' }));
  app.use(cookieParser());
  app.use(checkOrigin);

  app.use('/api', apiRouter);

  app.use((_req, res) => {
    sendError(res, 404, 'NOT_FOUND', 'Đường dẫn API không tồn tại');
  });

  app.use(errorHandler);
  return app;
}
