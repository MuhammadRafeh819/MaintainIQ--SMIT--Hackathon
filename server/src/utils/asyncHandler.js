// Express 4 does not catch async errors by itself.
// Wrap async controllers so thrown ApiErrors reach the error handler.
export const asyncHandler = (fn) => (req, res, next) =>
  Promise.resolve(fn(req, res, next)).catch(next);
