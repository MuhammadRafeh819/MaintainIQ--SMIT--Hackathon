import { ApiError } from '../utils/ApiError.js';

// Zod validation at the route level: invalid data never reaches controllers.
// Errors come back per-field so forms can highlight exactly what is wrong.
export const validate = (schema) => (req, res, next) => {
  const result = schema.safeParse(req.body);
  if (!result.success) {
    const fields = {};
    for (const issue of result.error.issues) {
      fields[issue.path.join('.') || '_'] = issue.message;
    }
    return next(ApiError.badRequest('Validation failed', fields));
  }
  req.body = result.data;
  next();
};

export const validateQuery = (schema) => (req, res, next) => {
  const result = schema.safeParse(req.query);
  if (!result.success) {
    const fields = {};
    for (const issue of result.error.issues) {
      fields[issue.path.join('.') || '_'] = issue.message;
    }
    return next(ApiError.badRequest('Invalid query parameters', fields));
  }
  req.query = result.data;
  next();
};
