import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import {
  AlertCircle,
  CheckCircle2,
  CloudUpload,
  Info,
  Loader2,
  RefreshCw,
  Save,
} from 'lucide-react';

import api, { getErrorMessage } from '../../api/axios.js';

const DEBOUNCE_MS = 1000;
const TRIWULAN_TABS = [
  { value: 'Tahunan', label: 'Tahunan' },
  { value: 'Q1', label: 'Q1' },
  { value: 'Q2', label: 'Q2' },
  { value: 'Q3', label: 'Q3' },
  { value: 'Q4', label: 'Q4' },
];

// Pola input angka: opsional minus, opsional maks 2 angka desimal (titik/koma).
const INPUT_PATTERN = /^-?\d*([.,]\d{0,2})?$/;

function keyOf(subId, tahunId) {
  return `${subId}:${tahunId}`;
}

function formatJam(date) {
  if (!date) return '';
  return date.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
}

export default function IndikatorEditor() {
  const { slug } = useParams();

  const [detail, setDetail] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [triwulan, setTriwulan] = useState('Tahunan');

  const [values, setValues] = useState({});
  const [status, setStatus] = useState('idle'); // idle | dirty | saving | saved | error
  const [pendingCount, setPendingCount] = useState(0);
  const [pendingKeys, setPendingKeys] = useState(() => new Set());
  const [lastSavedAt, setLastSavedAt] = useState(null);
  const [saveError, setSaveError] = useState('');

  const pendingRef = useRef(new Map());
  const timerRef = useRef(new Map());

  /* Samakan state tampilan dengan isi antrean (aman dibaca saat render). */
  const syncPending = useCallback(() => {
    setPendingCount(pendingRef.current.size);
    setPendingKeys(new Set(pendingRef.current.keys()));
  }, []);

  const isTriwulanan = detail?.kategori?.slug === 'pdrb-triwulanan';
  const activeTriwulan = isTriwulanan ? triwulan : 'Tahunan';

  /* ------------------------------- Muat data ------------------------------- */
  const muatData = useCallback(async () => {
    if (!slug) return;
    setLoading(true);
    setError('');
    try {
      const { data } = await api.get(`/indikator/${slug}`);
      setDetail(data);
    } catch (err) {
      setError(getErrorMessage(err));
      setDetail(null);
    } finally {
      setLoading(false);
    }
  }, [slug]);

  useEffect(() => {
    muatData();
  }, [muatData]);

  /* ----- Sinkronkan nilai dari server setiap detail/triwulan berubah ----- */
  useEffect(() => {
    const map = {};
    (detail?.nilai || []).forEach((row) => {
      if (row.triwulan !== activeTriwulan) return;
      map[keyOf(row.sub_indikator_id, row.tahun_id)] =
        row.nilai === null || row.nilai === undefined ? '' : String(Number(row.nilai));
    });

    // Bersihkan antrean & timer lama (berganti kategori / tab triwulan).
    timerRef.current.forEach((timer) => clearTimeout(timer));
    timerRef.current.clear();
    pendingRef.current.clear();

    setValues(map);
    syncPending();
    setStatus('idle');
    setSaveError('');
  }, [detail, activeTriwulan, syncPending]);

  /* ---------------------------- Simpan satu sel ---------------------------- */
  const flushOne = useCallback(async (key) => {
    timerRef.current.delete(key);
    const payload = pendingRef.current.get(key);
    if (!payload) return;

    pendingRef.current.delete(key);
    syncPending();
    setStatus('saving');

    try {
      await api.put('/indikator/nilai', payload);
      setSaveError('');
      setLastSavedAt(new Date());
      setStatus(pendingRef.current.size > 0 ? 'dirty' : 'saved');
    } catch (err) {
      pendingRef.current.set(key, payload);
      syncPending();
      setStatus('error');
      setSaveError(getErrorMessage(err));
    }
  }, [syncPending]);

  /* ------------------------ Simpan semua perubahan ------------------------ */
  const simpanSekarang = useCallback(async () => {
    timerRef.current.forEach((timer) => clearTimeout(timer));
    timerRef.current.clear();

    const items = [...pendingRef.current.values()];
    if (items.length === 0) {
      setStatus('saved');
      setLastSavedAt(new Date());
      return;
    }

    pendingRef.current.clear();
    syncPending();
    setStatus('saving');

    try {
      await api.put('/indikator/nilai', { items });
      setSaveError('');
      setLastSavedAt(new Date());
      setStatus('saved');
    } catch (err) {
      items.forEach((item) => pendingRef.current.set(keyOf(item.sub_indikator_id, item.tahun_id), item));
      syncPending();
      setStatus('error');
      setSaveError(getErrorMessage(err));
    }
  }, [syncPending]);

  /* --------------------------- Perubahan input --------------------------- */
  const handleChange = useCallback(
    (subId, tahunId, raw) => {
      if (!INPUT_PATTERN.test(raw)) return;

      const key = keyOf(subId, tahunId);
      setValues((prev) => ({ ...prev, [key]: raw }));

      const trimmed = raw.trim();
      let nilai;
      if (trimmed === '') {
        nilai = null;
      } else {
        const num = Number(trimmed.replace(',', '.'));
        if (!Number.isFinite(num)) return; // mis. baru mengetik "-"
        if (Math.abs(num) >= 1e13) return;
        nilai = num;
      }

      pendingRef.current.set(key, {
        sub_indikator_id: subId,
        tahun_id: tahunId,
        triwulan: activeTriwulan,
        nilai,
      });
      syncPending();

      const existing = timerRef.current.get(key);
      if (existing) clearTimeout(existing);
      timerRef.current.set(key, setTimeout(() => flushOne(key), DEBOUNCE_MS));

      setStatus('dirty');
    },
    [activeTriwulan, flushOne, syncPending]
  );

  /* --------- Peringatan & flush senyap saat meninggalkan halaman --------- */
  useEffect(() => {
    // Simpan referensi Map (identitasnya stabil) agar aman dipakai di cleanup.
    const timers = timerRef.current;
    const pending = pendingRef.current;

    function beforeUnload(event) {
      if (pending.size > 0) {
        event.preventDefault();
        event.returnValue = '';
      }
    }
    window.addEventListener('beforeunload', beforeUnload);

    return () => {
      window.removeEventListener('beforeunload', beforeUnload);
      timers.forEach((timer) => clearTimeout(timer));
      timers.clear();

      const sisa = [...pending.values()];
      pending.clear();
      if (sisa.length > 0) {
        api.put('/indikator/nilai', { items: sisa }).catch(() => {});
      }
    };
  }, []);

  function gantiTriwulan(next) {
    if (next === triwulan) return;
    simpanSekarang();
    setTriwulan(next);
  }

  const years = useMemo(
    () => (detail?.tahunList || []).slice().sort((a, b) => b.tahun - a.tahun),
    [detail]
  );
  const subIndikator = detail?.subIndikator || [];

  const statusInfo = useMemo(() => {
    switch (status) {
      case 'saving':
        return { icon: <Loader2 size={15} className="spin" />, text: 'Menyimpan…', tone: 'saving' };
      case 'dirty':
        return {
          icon: <CloudUpload size={15} />,
          text: `${pendingCount} perubahan menunggu disimpan (auto-save 1 detik)…`,
          tone: 'dirty',
        };
      case 'saved':
        return {
          icon: <CheckCircle2 size={15} />,
          text: lastSavedAt ? `Tersimpan pukul ${formatJam(lastSavedAt)}` : 'Tersimpan',
          tone: 'saved',
        };
      case 'error':
        return { icon: <AlertCircle size={15} />, text: `Gagal menyimpan: ${saveError}`, tone: 'error' };
      default:
        return { icon: <CheckCircle2 size={15} />, text: 'Tersinkron dengan server', tone: 'idle' };
    }
  }, [status, pendingCount, lastSavedAt, saveError]);

  if (loading) {
    return (
      <div className="page-loading">
        <span className="spinner" />
        <span>Memuat data indikator…</span>
      </div>
    );
  }

  if (error) {
    return (
      <div className="admin-page">
        <div className="alert alert-danger" role="alert">
          <AlertCircle size={16} />
          <span>{error}</span>
        </div>
        <button type="button" className="btn btn-primary" onClick={muatData}>
          <RefreshCw size={15} />
          Coba lagi
        </button>
      </div>
    );
  }

  return (
    <div className="admin-page">
      <header className="admin-page-head">
        <div>
          <h2>{detail?.kategori?.nama_kategori || 'Indikator'}</h2>
          <p className="muted">
            {subIndikator.length} sub-indikator · {years.length} tahun · Masukkan angka langsung pada tabel, perubahan
            tersimpan otomatis.
          </p>
        </div>
        <button type="button" className="btn btn-ghost btn-sm" onClick={muatData} title="Muat ulang dari server">
          <RefreshCw size={15} />
          Muat ulang
        </button>
      </header>

      {isTriwulanan && (
        <div className="segmented tab-segmented" role="group" aria-label="Pilih triwulan">
          {TRIWULAN_TABS.map((tab) => (
            <button
              key={tab.value}
              type="button"
              className={tab.value === triwulan ? 'is-active' : ''}
              onClick={() => gantiTriwulan(tab.value)}
            >
              {tab.label}
            </button>
          ))}
        </div>
      )}

      <div className={`editor-toolbar card tone-${statusInfo.tone}`}>
        <span className="editor-status">
          {statusInfo.icon}
          <span>{statusInfo.text}</span>
        </span>
        <button
          type="button"
          className="btn btn-primary btn-sm"
          onClick={simpanSekarang}
          disabled={status === 'saving' || (pendingCount === 0 && status !== 'dirty')}
        >
          <Save size={15} />
          Simpan Sekarang
        </button>
      </div>

      {subIndikator.length === 0 ? (
        <div className="alert alert-info">
          <Info size={16} />
          <span>Belum ada sub-indikator pada kategori ini. Tambahkan sub-indikator atau import melalui CSV.</span>
        </div>
      ) : (
        <div className="matrix-card card">
          <div className="matrix-scroll">
            <table className="matrix-table">
              <thead>
                <tr>
                  <th className="matrix-corner">Tahun</th>
                  {subIndikator.map((sub) => (
                    <th key={sub.id}>
                      <span className="matrix-th-name">{sub.nama_indikator}</span>
                      {sub.satuan ? <span className="matrix-th-unit">{sub.satuan}</span> : null}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {years.map((tahun) => (
                  <tr key={tahun.id} className={tahun.is_active ? 'is-current' : ''}>
                    <th className="matrix-row-head">
                      <span>{tahun.tahun}</span>
                      {tahun.is_active ? <span className="badge badge-success">Aktif</span> : null}
                    </th>
                    {subIndikator.map((sub) => {
                      const key = keyOf(sub.id, tahun.id);
                      const menunggu = pendingKeys.has(key);
                      return (
                        <td key={key} className={menunggu ? 'is-pending' : ''}>
                          <input
                            className="matrix-input"
                            type="text"
                            inputMode="decimal"
                            value={values[key] ?? ''}
                            onChange={(event) => handleChange(sub.id, tahun.id, event.target.value)}
                            placeholder="—"
                            aria-label={`${sub.nama_indikator} ${tahun.tahun}`}
                          />
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <p className="muted editor-hint">
        <Info size={14} /> Nilai kosong akan disimpan sebagai tidak ada data. Gunakan tanda minus (-) untuk nilai
        negatif dan maksimal 2 angka desimal.
      </p>
    </div>
  );
}
