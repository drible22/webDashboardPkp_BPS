import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  CloudUpload,
  Filter,
  Info,
  Loader2,
  Pencil,
  Plus,
  RefreshCw,
  Save,
  Settings2,
  Trash2,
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

// Pola input angka: opsional minus, opsional maks 4 angka desimal (titik/koma).
const INPUT_PATTERN = /^-?\d*([.,]\d{0,4})?$/;
// Toleransi pembandingan total Distribusi PDRB terhadap 100%.
const TOTAL_TOLERANCE = 0.005;

const EMPTY_FORM = { id: null, nama_indikator: '', satuan: '', deskripsi_singkat: '', urutan: '' };

function keyOf(subId, tahunId) {
  return `${subId}:${tahunId}`;
}

function formatJam(date) {
  if (!date) return '';
  return date.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
}

function angkaDari(raw) {
  if (raw === undefined || raw === null || raw === '') return null;
  const num = Number(String(raw).replace(',', '.'));
  return Number.isFinite(num) ? num : null;
}

export default function IndikatorEditor() {
  const { slug } = useParams();

  const [detail, setDetail] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [triwulan, setTriwulan] = useState('Tahunan');
  const [yearFilter, setYearFilter] = useState('all');

  const [values, setValues] = useState({});
  const [status, setStatus] = useState('idle'); // idle | dirty | saving | saved | error
  const [pendingCount, setPendingCount] = useState(0);
  const [pendingKeys, setPendingKeys] = useState(() => new Set());
  const [lastSavedAt, setLastSavedAt] = useState(null);
  const [saveError, setSaveError] = useState('');

  // Panel kelola daftar indikator (CRUD sub_indikator).
  const [showManage, setShowManage] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [savingSub, setSavingSub] = useState(false);
  const [subError, setSubError] = useState('');
  const [subNotice, setSubNotice] = useState('');

  const pendingRef = useRef(new Map());
  const timerRef = useRef(new Map());

  /* Samakan state tampilan dengan isi antrean (aman dibaca saat render). */
  const syncPending = useCallback(() => {
    setPendingCount(pendingRef.current.size);
    setPendingKeys(new Set(pendingRef.current.keys()));
  }, []);

  const isTriwulanan = detail?.kategori?.slug === 'pdrb-triwulanan';
  const isDistribusi = detail?.kategori?.slug === 'distribusi-pdrb';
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
  const flushOne = useCallback(
    async (key) => {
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
    },
    [syncPending]
  );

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

  const yearsAll = useMemo(
    () => (detail?.tahunList || []).slice().sort((a, b) => b.tahun - a.tahun),
    [detail]
  );
  const years = useMemo(
    () => (yearFilter === 'all' ? yearsAll : yearsAll.filter((y) => String(y.id) === yearFilter)),
    [yearsAll, yearFilter]
  );
  const subIndikator = useMemo(() => detail?.subIndikator || [], [detail]);

  /* --- Total akumulasi real-time (khusus kategori Distribusi PDRB) --- */
  const totals = useMemo(() => {
    if (!isDistribusi) return [];
    return yearsAll.map((tahun) => {
      let total = 0;
      let filled = 0;
      subIndikator.forEach((sub) => {
        const num = angkaDari(values[keyOf(sub.id, tahun.id)]);
        if (num === null) return;
        total += num;
        filled += 1;
      });
      const lengkap = filled === subIndikator.length && subIndikator.length > 0;
      const tepat = lengkap && Math.abs(total - 100) < TOTAL_TOLERANCE;
      return { tahunId: tahun.id, tahun: tahun.tahun, total, filled, count: subIndikator.length, tepat };
    });
  }, [isDistribusi, yearsAll, subIndikator, values]);

  const adaTotalBermasalah = totals.some((t) => !t.tepat);

  /* ------------------- CRUD sub-indikator (kelola daftar) ------------------ */
  function resetForm() {
    setForm(EMPTY_FORM);
    setSubError('');
  }

  function editSub(sub) {
    setShowManage(true);
    setSubNotice('');
    setSubError('');
    setForm({
      id: sub.id,
      nama_indikator: sub.nama_indikator || '',
      satuan: sub.satuan || '',
      deskripsi_singkat: sub.deskripsi_singkat || '',
      urutan: sub.urutan ?? '',
    });
  }

  async function simpanSub(event) {
    event.preventDefault();
    if (!form.nama_indikator.trim()) {
      setSubError('Nama indikator wajib diisi.');
      return;
    }
    setSavingSub(true);
    setSubError('');
    setSubNotice('');
    try {
      if (form.id) {
        await api.put(`/sub-indikator/${form.id}`, {
          nama_indikator: form.nama_indikator.trim(),
          satuan: form.satuan.trim(),
          deskripsi_singkat: form.deskripsi_singkat.trim(),
          urutan: form.urutan === '' ? undefined : Number(form.urutan),
        });
        setSubNotice('Indikator berhasil diperbarui.');
      } else {
        await api.post('/sub-indikator', {
          kategori_slug: slug,
          nama_indikator: form.nama_indikator.trim(),
          satuan: form.satuan.trim(),
          deskripsi_singkat: form.deskripsi_singkat.trim(),
          urutan: form.urutan === '' ? undefined : Number(form.urutan),
        });
        setSubNotice('Indikator baru berhasil ditambahkan.');
      }
      resetForm();
      await muatData();
    } catch (err) {
      setSubError(getErrorMessage(err));
    } finally {
      setSavingSub(false);
    }
  }

  async function hapusSub(sub) {
    if (!window.confirm(`Hapus indikator "${sub.nama_indikator}" beserta seluruh nilainya?`)) return;
    setSubError('');
    setSubNotice('');
    try {
      await api.delete(`/sub-indikator/${sub.id}`);
      if (form.id === sub.id) resetForm();
      setSubNotice('Indikator berhasil dihapus.');
      await muatData();
    } catch (err) {
      setSubError(getErrorMessage(err));
    }
  }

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
            {subIndikator.length} indikator · {yearsAll.length} tahun · Masukkan angka langsung pada tabel, perubahan
            tersimpan otomatis.
          </p>
        </div>
        <button type="button" className="btn btn-ghost btn-sm" onClick={muatData} title="Muat ulang dari server">
          <RefreshCw size={15} />
          Muat ulang
        </button>
      </header>

      <div className="editor-filters">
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

        <label className="filter-field">
          <Filter size={14} />
          <span>Tahun</span>
          <select value={yearFilter} onChange={(event) => setYearFilter(event.target.value)}>
            <option value="all">Semua tahun ({yearsAll.length})</option>
            {yearsAll.map((tahun) => (
              <option key={tahun.id} value={String(tahun.id)}>
                {tahun.tahun}
                {tahun.is_active ? ' (aktif)' : ''}
              </option>
            ))}
          </select>
        </label>
      </div>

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
          <span>Belum ada indikator pada kategori ini. Tambahkan melalui panel &ldquo;Kelola Daftar Indikator&rdquo;.</span>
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
                          <div className="matrix-input-group">
                            <input
                              className="matrix-input"
                              type="text"
                              inputMode="decimal"
                              value={values[key] ?? ''}
                              onChange={(event) => handleChange(sub.id, tahun.id, event.target.value)}
                              placeholder="—"
                              aria-label={`${sub.nama_indikator} ${tahun.tahun}`}
                            />
                            {sub.satuan ? <span className="matrix-input-unit">{sub.satuan}</span> : null}
                          </div>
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

      {isDistribusi && subIndikator.length > 0 && (
        <div className="card total-panel">
          <div className="total-panel-head">
            <h3>Total Akumulasi Distribusi PDRB</h3>
            <span className="muted">Idealnya 100% untuk setiap tahun</span>
          </div>
          <div className="total-chips">
            {totals.map((item) => (
              <div key={item.tahunId} className={`total-chip tone-${item.tepat ? 'ok' : 'warn'}`}>
                <span className="total-year">{item.tahun}</span>
                <span className="total-value">{item.total.toFixed(2)}%</span>
                <span className="total-note">
                  {item.tepat
                    ? 'Tepat 100%'
                    : item.filled < item.count
                      ? `${item.filled}/${item.count} terisi`
                      : '≠ 100%'}
                </span>
              </div>
            ))}
          </div>
          {adaTotalBermasalah && (
            <p className="total-warn">
              <AlertTriangle size={14} />
              Total akumulasi pada tahun bertanda kuning belum tepat 100%. Periksa kembali nilai ke-17 sektor.
            </p>
          )}
        </div>
      )}

      <p className="muted editor-hint">
        <Info size={14} /> Nilai kosong akan disimpan sebagai tidak ada data. Gunakan tanda minus (-) untuk nilai
        negatif dan maksimal 4 angka desimal.
      </p>

      <section className="card manage-card">
        <button
          type="button"
          className="manage-toggle"
          onClick={() => setShowManage((open) => !open)}
          aria-expanded={showManage}
        >
          <span className="manage-toggle-title">
            <Settings2 size={16} />
            Kelola Daftar Indikator
            <span className="badge badge-muted">{subIndikator.length}</span>
          </span>
          <ChevronDown size={16} className={showManage ? 'is-open' : ''} />
        </button>

        {showManage && (
          <div className="manage-body">
            {subError && (
              <div className="alert alert-danger" role="alert">
                <AlertCircle size={16} />
                <span>{subError}</span>
              </div>
            )}
            {subNotice && (
              <div className="alert alert-success" role="status">
                <CheckCircle2 size={16} />
                <span>{subNotice}</span>
              </div>
            )}

            <form className="manage-form" onSubmit={simpanSub}>
              <div className="manage-form-row">
                <label>
                  Nama indikator <span className="req">*</span>
                  <input
                    type="text"
                    value={form.nama_indikator}
                    maxLength={200}
                    placeholder="mis. Laju Pertumbuhan Ekonomi"
                    onChange={(event) => setForm((prev) => ({ ...prev, nama_indikator: event.target.value }))}
                  />
                </label>
                <label>
                  Satuan
                  <input
                    type="text"
                    value={form.satuan}
                    maxLength={50}
                    placeholder="%, jiwa, Rp, Tahun, Indeks…"
                    onChange={(event) => setForm((prev) => ({ ...prev, satuan: event.target.value }))}
                  />
                </label>
                <label className="manage-urutan">
                  Urutan
                  <input
                    type="number"
                    min="0"
                    max="9999"
                    value={form.urutan}
                    placeholder="auto"
                    onChange={(event) => setForm((prev) => ({ ...prev, urutan: event.target.value }))}
                  />
                </label>
              </div>
              <label>
                Deskripsi singkat
                <input
                  type="text"
                  value={form.deskripsi_singkat}
                  maxLength={255}
                  placeholder="Penjelasan singkat indikator (opsional)"
                  onChange={(event) => setForm((prev) => ({ ...prev, deskripsi_singkat: event.target.value }))}
                />
              </label>
              <div className="manage-form-actions">
                <button type="submit" className="btn btn-primary btn-sm" disabled={savingSub}>
                  {savingSub ? <span className="spinner" /> : form.id ? <Save size={15} /> : <Plus size={15} />}
                  {form.id ? 'Perbarui Indikator' : 'Tambah Indikator'}
                </button>
                {form.id && (
                  <button type="button" className="btn btn-ghost btn-sm" onClick={resetForm}>
                    Batal
                  </button>
                )}
              </div>
            </form>

            <ul className="manage-list">
              {subIndikator.map((sub) => (
                <li key={sub.id} className={form.id === sub.id ? 'is-editing' : ''}>
                  <div className="manage-item-info">
                    <strong>{sub.nama_indikator}</strong>
                    <span className="unit-pill">{sub.satuan || 'tanpa satuan'}</span>
                    <span className="manage-item-order">#{sub.urutan}</span>
                  </div>
                  <div className="manage-item-actions">
                    <button type="button" className="btn btn-ghost btn-icon" title="Ubah" onClick={() => editSub(sub)}>
                      <Pencil size={15} />
                    </button>
                    <button
                      type="button"
                      className="btn btn-ghost btn-icon btn-icon-danger"
                      title="Hapus"
                      onClick={() => hapusSub(sub)}
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>
    </div>
  );
}
