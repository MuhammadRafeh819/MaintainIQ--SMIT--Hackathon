import { createContext, useContext, useEffect, useState } from 'react';
import { api, setAccessToken } from '../lib/api.js';

const AuthContext = createContext(null);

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
    api
      .post('/auth/refresh')
      .then(applySession)
      .catch(() => setUser(null))
      .finally(() => setLoading(false));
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
