// Single API client for the whole app.
// Every backend call goes through here so the base URL, JSON handling,
// auth header and error shape live in exactly one place.

const BASE_URL = import.meta.env.VITE_API_URL || '/api/v1';

// Access token lives in memory only — never localStorage (XSS-safe).
// The refresh token is an httpOnly cookie the browser sends by itself.
let accessToken = null;
export const setAccessToken = (token) => {
  accessToken = token;
};

export class ApiError extends Error {
  constructor(status, code, message, fields) {
    super(message);
    this.status = status;
    this.code = code;
    this.fields = fields;
  }
}

async function request(path, options = {}) {
  const isFormData = options.body instanceof FormData;
  const res = await fetch(`${BASE_URL}${path}`, {
    credentials: 'include',
    ...options,
    headers: {
      // FormData sets its own multipart Content-Type with boundary.
      ...(isFormData ? {} : { 'Content-Type': 'application/json' }),
      ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
      ...(options.headers || {}),
    },
  });

  const body = await res.json().catch(() => null);

  if (!res.ok) {
    const err = body?.error || {};
    throw new ApiError(
      res.status,
      err.code || 'UNKNOWN_ERROR',
      err.message || `Request failed (${res.status})`,
      err.fields,
    );
  }

  return body;
}

export const api = {
  get: (path) => request(path),
  post: (path, data) =>
    request(path, { method: 'POST', body: JSON.stringify(data ?? {}) }),
  patch: (path, data) =>
    request(path, { method: 'PATCH', body: JSON.stringify(data ?? {}) }),
  delete: (path) => request(path, { method: 'DELETE' }),
  postForm: (path, formData) =>
    request(path, { method: 'POST', body: formData }),
};
