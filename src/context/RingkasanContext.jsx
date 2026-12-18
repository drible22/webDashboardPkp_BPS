import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';

import api, { getErrorMessage } from '../api/axios.js';

/**
 * Ringkasan dashboard publik (/api/ringkasan).
 * Diambil sekali untuk seluruh aplikasi lalu dipakai bersama oleh header publik
 * (subjudul rentang tahun) dan halaman landing (kartu KPI & kartu kategori).
 * Promise di-cache di level modul agar tidak terjadi permintaan ganda
 * (termasuk saat StrictMode memanggil effect dua kali di mode pengembangan).
 */
let ringkasanPromise = null;

function ambilRingkasan() {
  if (!ringkasanPromise) {
    ringkasanPromise = api
      .get('/ringkasan')
      .then((response) => response.data)
      .catch((error) => {
        ringkasanPromise = null;
        throw error;
      });
  }
  return ringkasanPromise;
}

const RingkasanContext = createContext(null);

export function RingkasanProvider({ children }) {
  const [ringkasan, setRingkasan] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const muat = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await ambilRingkasan();
      setRingkasan(data);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let aktif = true;
    (async () => {
      try {
        const data = await ambilRingkasan();
        if (aktif) setRingkasan(data);
      } catch (err) {
        if (aktif) setError(getErrorMessage(err));
      } finally {
        if (aktif) setLoading(false);
      }
    })();
    return () => {
      aktif = false;
    };
  }, []);

  const reload = useCallback(async () => {
    ringkasanPromise = null;
    await muat();
  }, [muat]);

  const value = useMemo(
    () => ({ ringkasan, loading, error, reload }),
    [ringkasan, loading, error, reload]
  );

  return <RingkasanContext.Provider value={value}>{children}</RingkasanContext.Provider>;
}

// eslint-disable-next-line react-refresh/only-export-components -- hook dibagikan bersama RingkasanProvider
export function useRingkasan() {
  const context = useContext(RingkasanContext);
  if (!context) {
    throw new Error('useRingkasan harus digunakan di dalam RingkasanProvider.');
  }
  return context;
}

export default RingkasanContext;
