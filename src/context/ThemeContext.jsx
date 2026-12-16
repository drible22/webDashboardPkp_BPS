import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';

import api from '../api/axios.js';
import { useAuth } from './AuthContext.jsx';

const THEME_KEY = 'pkp_theme';
const THEMES = ['light', 'dark'];

const ThemeContext = createContext(null);

/** Baca tema tersimpan (localStorage) - default 'light' bila belum ada/tidak valid. */
function readStoredTheme() {
  try {
    const stored = localStorage.getItem(THEME_KEY);
    return THEMES.includes(stored) ? stored : 'light';
  } catch {
    return 'light';
  }
}

function persistTheme(theme) {
  try {
    localStorage.setItem(THEME_KEY, theme);
  } catch {
    /* localStorage tidak tersedia */
  }
}

/** Pasang tema secara global dengan menambah/menghapus class pada <html>. */
function applyTheme(theme) {
  const root = document.documentElement;
  root.classList.toggle('theme-dark', theme === 'dark');
  root.dataset.theme = theme;
  root.style.colorScheme = theme;
}

export function ThemeProvider({ children }) {
  const { token } = useAuth();
  const [theme, setThemeState] = useState(readStoredTheme);

  /* Terapkan tema ke DOM setiap kali berubah (termasuk saat pertama render). */
  useEffect(() => {
    applyTheme(theme);
  }, [theme]);

  /* Saat user login, ambil preferensi dari server agar tema konsisten lintas perangkat. */
  useEffect(() => {
    if (!token) return undefined;

    let aktif = true;
    (async () => {
      try {
        const { data } = await api.get('/preferences');
        const serverTheme = data?.data?.theme_preference;
        if (aktif && THEMES.includes(serverTheme)) {
          setThemeState(serverTheme);
          persistTheme(serverTheme);
        }
      } catch {
        /* Gagal memuat preferensi - tetap gunakan tema lokal. */
      }
    })();

    return () => {
      aktif = false;
    };
  }, [token]);

  /* Ubah tema: simpan lokal (instan) + kirim ke server bila sedang login. */
  const setTheme = useCallback(
    (next) => {
      if (!THEMES.includes(next)) return;
      setThemeState(next);
      persistTheme(next);

      if (token) {
        api.put('/preferences', { theme_preference: next }).catch(() => {
          /* Sinkronisasi gagal - tema lokal tetap dipakai. */
        });
      }
    },
    [token]
  );

  const toggleTheme = useCallback(() => {
    setTheme(theme === 'dark' ? 'light' : 'dark');
  }, [theme, setTheme]);

  const value = useMemo(() => ({ theme, setTheme, toggleTheme }), [theme, setTheme, toggleTheme]);

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

// eslint-disable-next-line react-refresh/only-export-components -- hook dibagikan bersama ThemeProvider
export function useTheme() {
  const context = useContext(ThemeContext);
  if (!context) {
    throw new Error('useTheme harus digunakan di dalam ThemeProvider.');
  }
  return context;
}
