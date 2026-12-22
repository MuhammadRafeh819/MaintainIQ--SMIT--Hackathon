import { env } from '../../config/env.js';
import * as authService from './auth.service.js';

const REFRESH_COOKIE = 'maintainiq_refresh';

// Refresh token lives in an httpOnly cookie: JavaScript cannot read it,
// so an XSS bug cannot steal the long-lived session. The short-lived
// access token stays in memory on the client, never in localStorage.
function setRefreshCookie(res, rawToken) {
  res.cookie(REFRESH_COOKIE, rawToken, {
    httpOnly: true,
    sameSite: env.COOKIE_SAME_SITE,
    secure: env.NODE_ENV === 'production' || env.COOKIE_SAME_SITE === 'none',
    path: '/api/v1/auth',
    maxAge: 7 * 24 * 60 * 60 * 1000,
  });
}

function clearRefreshCookie(res) {
  res.clearCookie(REFRESH_COOKIE, {
    path: '/api/v1/auth',
    sameSite: env.COOKIE_SAME_SITE,
    secure: env.NODE_ENV === 'production' || env.COOKIE_SAME_SITE === 'none',
  });
}

function sendSession(res, session, status = 200) {
  setRefreshCookie(res, session.refreshToken);
  res.status(status).json({ user: session.user, accessToken: session.accessToken });
}

export async function login(req, res) {
  const session = await authService.login(req.body.email, req.body.password);
  sendSession(res, session);
}

export async function refresh(req, res) {
  const session = await authService.refresh(req.cookies?.[REFRESH_COOKIE]);
  sendSession(res, session);
}

export async function logout(req, res) {
  await authService.logout(req.cookies?.[REFRESH_COOKIE]);
  clearRefreshCookie(res);
  res.json({ message: 'Logged out' });
}

export async function me(req, res) {
  res.json({ user: await authService.getMe(req.user.id) });
}

export async function invite(req, res) {
  const result = await authService.createInvite(req.user.id, req.body);
  res.status(201).json(result);
}

export async function acceptInvite(req, res) {
  const session = await authService.acceptInvite(req.body.token, req.body.password);
  sendSession(res, session, 201);
}
