import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import {
  AlertCircle,
  CalendarRange,
  CheckCircle2,
  ChevronDown,
  Clock,
  CloudUpload,
  Database,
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

const TRIWULAN_TABS = [
  { value: 'Tahunan', label: 'Tahunan' },
  { value: 'Q1', label: 'Q1' },
  { value: 'Q2', label: 'Q2' },
  { value: 'Q3', label: 'Q3' },
  { value: 'Q4', label: 'Q4' },
];

// Pilihan interval auto-save (jeda sebelum perubahan sel dikirim ke server).
const INTERVAL_OPTIONS = [
  { value: 1000, label: '1 detik' },
  { value: 5000, label: '5 detik' },
  { value: 30000, label: '30 detik' },
  { value: 60000, label: '1 menit' },
  { value: 120000, label: '2 menit' },
  { value: 300000, label: '5 menit' },
];

// Pola input angka: opsional minus, opsional maks 4 angka desimal (titik/koma).
const INPUT_PATTERN = /^-?\d*([.,]\d{0,4})?$/;

const EMPTY_FORM = {
  id: null,
  nama_indikator: '',
  satuan: '',
  kelompok: '',
  deskripsi_singkat: '',
  urutan: '',
};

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
  const [yearFilter, setYearFilter] = useState('all');
  const [saveInterval, setSaveInterval] = useState(1000);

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
  const inputRefs = useRef(new Map());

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
      timerRef.current.set(key, setTimeout(() => flushOne(key), saveInterval));

      setStatus('dirty');
    },
    [activeTriwulan, flushOne, saveInterval, syncPending]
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
    () => (detail?.tahunList || []).slice().sort((a, b) => a.tahun - b.tahun),
    [detail]
  );
  const years = useMemo(
    () => (yearFilter === 'all' ? yearsAll : yearsAll.filter((y) => String(y.id) === yearFilter)),
    [yearsAll, yearFilter]
  );
  /* Rentang tahun (mis. 2014–2026) + jumlah tahun, dipakai kartu ringkasan. */
  const rentangTahun = useMemo(() => {
    if (yearsAll.length === 0) return { teks: '—', jumlah: 0 };
    const awal = yearsAll[0].tahun;
    const akhir = yearsAll[yearsAll.length - 1].tahun;
    return { teks: awal === akhir ? `${awal}` : `${awal}–${akhir}`, jumlah: yearsAll.length };
  }, [yearsAll]);
  /* Label interval auto-save aktif (untuk teks status). */
  const saveIntervalLabel = useMemo(
    () => INTERVAL_OPTIONS.find((opt) => opt.value === saveInterval)?.label || '1 detik',
    [saveInterval]
  );
  const subIndikator = useMemo(() => detail?.subIndikator || [], [detail]);

  /* Kelompokkan baris indikator per seksi `kelompok` (urutan tetap). */
  const sections = useMemo(() => {
    const groups = [];
    subIndikator.forEach((sub, rowIdx) => {
      const nama = sub.kelompok || '';
      let last = groups[groups.length - 1];
      if (!last || last.kelompok !== nama) {
        last = { kelompok: nama, items: [] };
        groups.push(last);
      }
      last.items.push({ sub, rowIdx });
    });
    return groups;
  }, [subIndikator]);

  /* ---------------- Navigasi keyboard antar sel (spreadsheet) ---------------- */
  function handleKeyDown(event, rowIdx, colIdx) {
    let nextRow = rowIdx;
    let nextCol = colIdx;
    switch (event.key) {
      case 'ArrowUp':
        nextRow -= 1;
        break;
      case 'ArrowDown':
      case 'Enter':
        nextRow += 1;
        break;
      case 'ArrowLeft':
        nextCol -= 1;
        break;
      case 'ArrowRight':
        nextCol += 1;
        break;
      default:
        return;
    }
    if (nextRow < 0 || nextRow >= subIndikator.length || nextCol < 0 || nextCol >= years.length) return;
    event.preventDefault();
    const target = inputRefs.current.get(keyOf(subIndikator[nextRow].id, years[nextCol].id));
    if (target) {
      target.focus();
      target.select();
    }
  }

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
      kelompok: sub.kelompok || '',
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
          kelompok: form.kelompok.trim(),
          deskripsi_singkat: form.deskripsi_singkat.trim(),
          urutan: form.urutan === '' ? undefined : Number(form.urutan),
        });
        setSubNotice('Indikator berhasil diperbarui.');
      } else {
        await api.post('/sub-indikator', {
          kategori_slug: slug,
          nama_indikator: form.nama_indikator.trim(),
          satuan: form.satuan.trim(),
          kelompok: form.kelompok.trim(),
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
          text: `${pendingCount} perubahan menunggu disimpan (auto-save ${saveIntervalLabel})…`,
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
  }, [status, pendingCount, lastSavedAt, saveError, saveIntervalLabel]);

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
      {/* Tingkat 1 — Header utama halaman + aksi global */}
      <header className="admin-page-head editor-page-head">
        <div className="editor-page-head-main">
          <h2>Editor Database</h2>
        </div>
        <div className="admin-page-head-actions">
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={muatData}
            title="Muat ulang data dari server"
          >
            <RefreshCw size={15} />
            Muat ulang
          </button>
          <button
            type="button"
            className="btn btn-success btn-sm"
            onClick={simpanSekarang}
            disabled={status === 'saving' || (pendingCount === 0 && status !== 'dirty')}
          >
            <Save size={15} />
            Simpan Semua
          </button>
        </div>
      </header>

      {/* Tingkat 2 — Kartu ringkasan statistik */}
      <div className="editor-stats">
        <div className="stat-card">
          <span className="stat-icon">
            <Database size={16} />
          </span>
          <div className="stat-body">
            <strong className="stat-value">{subIndikator.length}</strong>
            <span className="stat-label">Total Indikator</span>
          </div>
        </div>

        <label className="stat-card stat-card-filter" title="Klik untuk memfilter tahun">
          <span className="stat-icon">
            <CalendarRange size={16} />
          </span>
          <div className="stat-body">
            <select
              className="stat-select"
              value={yearFilter}
              onChange={(event) => setYearFilter(event.target.value)}
              aria-label="Filter tahun"
            >
              <option value="all">
                {rentangTahun.teks} ({rentangTahun.jumlah})
              </option>
              {yearsAll.map((tahun) => (
                <option key={tahun.id} value={String(tahun.id)}>
                  {tahun.tahun}
                  {tahun.is_active ? ' (aktif)' : ''}
                </option>
              ))}
            </select>
            <span className="stat-label">Rentang Tahun</span>
          </div>
        </label>

        <div className={`stat-card${pendingCount > 0 ? ' is-dirty' : ''}`}>
          <span className="stat-icon">
            <Pencil size={16} />
          </span>
          <div className="stat-body">
            <strong className="stat-value">{pendingCount}</strong>
            <span className="stat-label">Belum Disimpan</span>
          </div>
        </div>

        <div className="stat-card">
          <span className="stat-icon">
            <Clock size={16} />
          </span>
          <div className="stat-body">
            <strong className="stat-value">{lastSavedAt ? formatJam(lastSavedAt) : '—'}</strong>
            <span className="stat-label">Terakhir Disimpan</span>
          </div>
        </div>
      </div>

      {/* Tingkat 3 — Bar status auto-save & simpan cepat */}
      <div className={`editor-actionbar tone-${statusInfo.tone}`}>
        <span className="editor-status">
          {statusInfo.icon}
          <span>AUTO-SAVE: {statusInfo.text}</span>
        </span>
        <div className="editor-actionbar-actions">
          <label className="filter-field filter-field-sm">
            <span>Simpan dalam</span>
            <select value={saveInterval} onChange={(event) => setSaveInterval(Number(event.target.value))}>
              {INTERVAL_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </label>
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
      </div>

      {subIndikator.length === 0 ? (
        <div className="alert alert-info">
          <Info size={16} />
          <span>Belum ada indikator pada kategori ini. Tambahkan melalui panel &ldquo;Kelola Daftar Indikator&rdquo;.</span>
        </div>
      ) : (
        <div className="matrix-card card">
          {/* Tingkat 4 — Kepala card tabel: judul kategori + daftar + tab triwulan */}
          <div className="matrix-card-head">
            <div className="matrix-card-head-main">
              <h3>{detail?.kategori?.nama_kategori || 'Indikator'}</h3>
            </div>
            <div className="matrix-card-head-side">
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
              <span className="badge badge-count">{subIndikator.length} Indikator</span>
            </div>
          </div>
          <div className="matrix-scroll">
            <table className="matrix-table">
              <thead>
                <tr>
                  <th className="matrix-corner">Indikator</th>
                  {years.map((tahun) => (
                    <th key={tahun.id} className={`col-year${tahun.is_active ? ' is-current' : ''}`}>
                      {tahun.tahun}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {sections.map((section, sectionIdx) => (
                  <Fragment key={section.kelompok || `section-${sectionIdx}`}>
                    {section.kelompok ? (
                      <tr className="matrix-section">
                        <th className="matrix-section-head" scope="colgroup" colSpan={years.length + 1}>
                          {section.kelompok}
                        </th>
                      </tr>
                    ) : null}
                    {section.items.map(({ sub, rowIdx }) => (
                      <tr key={sub.id}>
                        <th className="matrix-row-head" scope="row">
                          <span className="row-head-name" title={sub.nama_indikator}>
                            {sub.nama_indikator}
                          </span>
                          {sub.deskripsi_singkat ? (
                            <span className="row-head-desc" title={sub.deskripsi_singkat}>
                              {sub.deskripsi_singkat}
                            </span>
                          ) : null}
                          <span className="unit-pill row-head-unit">{sub.satuan || '-'}</span>
                        </th>
                        {years.map((tahun, colIdx) => {
                          const key = keyOf(sub.id, tahun.id);
                          const menunggu = pendingKeys.has(key);
                          return (
                            <td
                              key={key}
                              className={`col-year${menunggu ? ' is-pending' : ''}${
                                tahun.is_active ? ' is-current' : ''
                              }`}
                            >
                              <input
                                ref={(el) => {
                                  if (el) inputRefs.current.set(key, el);
                                  else inputRefs.current.delete(key);
                                }}
                                className="matrix-input"
                                type="text"
                                inputMode="decimal"
                                value={values[key] ?? ''}
                                onChange={(event) => handleChange(sub.id, tahun.id, event.target.value)}
                                onKeyDown={(event) => handleKeyDown(event, rowIdx, colIdx)}
                                onFocus={(event) => event.target.select()}
                                placeholder="-"
                                aria-label={`${sub.nama_indikator} ${tahun.tahun}`}
                              />
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </Fragment>
                ))}
              </tbody>
            </table>
          </div>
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
                Kelompok / seksi <span className="muted">(opsional)</span>
                <input
                  type="text"
                  value={form.kelompok}
                  maxLength={150}
                  placeholder="mis. Nilai PDRB Triwulanan Atas Dasar Harga Berlaku"
                  onChange={(event) => setForm((prev) => ({ ...prev, kelompok: event.target.value }))}
                />
              </label>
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
                    {sub.kelompok ? <span className="manage-item-group">{sub.kelompok}</span> : null}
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
