import { createContext, useContext, useEffect, useState } from 'react';
import { api, setAccessToken } from '../lib/api.js';

const AuthContext = createContext(null);

// Single-flight bootstrap refresh, shared at module level.
//
// Why: React StrictMode double-invokes effects in dev, and a remount
// can re-run this effect while the first refresh is still in flight.
// The server ROTATES the refresh token and treats reuse of a revoked
// token as theft — revoking every session. Two parallel
// /auth/refresh calls with the same cookie therefore killed the
// session on page refresh. Sharing one promise across mounts means
// exactly one refresh request fires; every mount awaits the same one.
//
// The promise is cleared once it settles (StrictMode's second effect
// runs synchronously, long before the network settles, so it still
// joins the same flight) — a later genuine remount, e.g. after
// logout, must not resurrect a stale resolved session.
let bootstrapPromise = null;

function bootstrapSession() {
  if (!bootstrapPromise) {
    bootstrapPromise = api.post('/auth/refresh').finally(() => {
      bootstrapPromise = null;
    });
  }
  return bootstrapPromise;
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  const applySession = (session) => {
    setAccessToken(session.accessToken);
    setUser(session.user);
  };

  // On page load the in-memory access token is gone, but the httpOnly
  // refresh cookie survives — trade it for a fresh session silently.
  useEffect(() => {
    let active = true;
    bootstrapSession()
      .then((session) => {
        if (active) applySession(session);
      })
      .catch(() => {
        if (active) setUser(null);
      })
      .finally(() => {
        // Only the still-mounted instance resolves the loading state,
        // and only once the shared refresh has actually settled.
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const login = async (email, password) => {
    const session = await api.post('/auth/login', { email, password });
    applySession(session);
    return session.user;
  };

  const acceptInvite = async (token, password) => {
    const session = await api.post('/auth/accept-invite', { token, password });
    applySession(session);
    return session.user;
  };

  const refreshUser = async () => {
    const data = await api.get('/auth/me');
    setUser(data.user);
    return data.user;
  };

  const logout = async () => {
    await api.post('/auth/logout').catch(() => {});
    bootstrapPromise = null;
    setAccessToken(null);
    setUser(null);
  };

  return (
    <AuthContext.Provider
      value={{ user, loading, login, logout, acceptInvite, refreshUser }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);
