import pino from 'pino';
import { env } from '../config/env.js';

// Structured JSON logs in production, readable in development.
// Never log secrets, tokens, or request bodies.
export const logger = pino({
  level: env.NODE_ENV === 'production' ? 'info' : 'debug',
  redact: ['req.headers.authorization', 'req.headers.cookie'],
});
