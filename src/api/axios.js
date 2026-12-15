import axios from 'axios';

const TOKEN_KEY = 'pkp_admin_token';
const USER_KEY = 'pkp_admin_user';

/* ------------------------------ Penyimpanan token ------------------------------ */

export function getToken() {
  return localStorage.getItem(TOKEN_KEY);
}

export function setToken(token) {
  localStorage.setItem(TOKEN_KEY, token);
}

export function getStoredUser() {
  try {
    return JSON.parse(localStorage.getItem(USER_KEY) || 'null');
  } catch {
    return null;
  }
}

export function setStoredUser(user) {
  if (user) localStorage.setItem(USER_KEY, JSON.stringify(user));
  else localStorage.removeItem(USER_KEY);
}

export function clearAuth() {
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(USER_KEY);
}

/* --------------------------------- Instance API -------------------------------- */

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || 'http://localhost:5000/api',
  timeout: 20000,
  headers: { 'Content-Type': 'application/json' },
});

// Sisipkan otomatis header Authorization: Bearer <token> pada setiap request.
api.interceptors.request.use((config) => {
  const token = getToken();
  if (token) {
    config.headers = config.headers || {};
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

// Tangani token kedaluwarsa/tidak valid -> logout + redirect ke /login.
api.interceptors.response.use(
  (response) => response,
  (error) => {
    const status = error?.response?.status;
    if (status === 401 || status === 403) {
      clearAuth();
      if (window.location.pathname !== '/login') {
        window.location.replace('/login?expired=1');
      }
    }
    return Promise.reject(error);
  }
);

/** Ambil pesan error yang ramah dari response API. */
export function getErrorMessage(error) {
  const data = error?.response?.data;
  if (data?.message) return data.message;
  if (data?.errors?.length) return data.errors.map((e) => e.message).join(' ');
  if (error?.code === 'ERR_NETWORK') {
    return 'Tidak dapat terhubung ke server API. Pastikan backend sudah berjalan.';
  }
  return error?.message || 'Terjadi kesalahan yang tidak diketahui.';
}

export default api;
