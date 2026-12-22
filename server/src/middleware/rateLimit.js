import { rateLimit as expressRateLimit } from 'express-rate-limit';
import { ApiError } from '../utils/ApiError.js';

// Battle-tested limiter for public endpoints. In-memory store is
// fine for one instance; Redis store when scaling out (parked).
export function rateLimit({ windowMs, max, message, skipSuccessfulRequests = false }) {
  return expressRateLimit({
    windowMs,
    limit: max,
    skipSuccessfulRequests,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    handler: (req, res, next) =>
      next(
        new ApiError(
          429,
          'RATE_LIMITED',
          message || 'Too many requests, please try again later',
        ),
      ),
  });
}
