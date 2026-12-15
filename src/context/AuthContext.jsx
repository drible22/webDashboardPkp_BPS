import { createContext, useCallback, useContext, useMemo, useState } from 'react';
import api, {
  clearAuth,
  getStoredUser,
  getToken,
  setStoredUser,
  setToken,
} from '../api/axios.js';

const AuthContext = createContext(null);

/** Periksa apakah JWT sudah kedaluwarsa (decode payload tanpa verifikasi). */
function isTokenExpired(token) {
  if (!token) return true;
  try {
    const payload = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    const decoded = JSON.parse(decodeURIComponent(escape(atob(payload))));
    if (!decoded.exp) return false;
    return decoded.exp * 1000 <= Date.now();
  } catch {
    return true;
  }
}

function readInitialToken() {
  const token = getToken();
  if (token && !isTokenExpired(token)) return token;
  clearAuth();
  return null;
}

export function AuthProvider({ children }) {
  const [token, setTokenState] = useState(readInitialToken);
  const [user, setUser] = useState(() => getStoredUser());

  const login = useCallback(async (username, password) => {
    const { data } = await api.post('/auth/login', { username, password });
    setToken(data.token);
    setStoredUser(data.user);
    setTokenState(data.token);
    setUser(data.user);
    return data;
  }, []);

  const logout = useCallback(() => {
    clearAuth();
    setTokenState(null);
    setUser(null);
  }, []);

  const value = useMemo(
    () => ({ token, user, isAuthenticated: Boolean(token), login, logout }),
    [token, user, login, logout]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

// eslint-disable-next-line react-refresh/only-export-components -- hook dibagikan bersama AuthProvider
export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth harus digunakan di dalam AuthProvider.');
  }
  return context;
}
