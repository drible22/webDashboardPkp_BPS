import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  AlertCircle,
  Award,
  Briefcase,
  CalendarRange,
  CheckCircle2,
  ChevronDown,
  CloudUpload,
  Database,
  FileText,
  GraduationCap,
  HeartHandshake,
  Info,
  Loader2,
  PieChart,
  Plus,
  Save,
  Trash2,
  TrendingUp,
  Users,
} from 'lucide-react';

import api, { getErrorMessage } from '../../api/axios.js';

const DEBOUNCE_MS = 1000;

const ICONS = {
  'ekonomi-pdrb': TrendingUp,
  pendidikan: GraduationCap,
  demografi: Users,
  ketenagakerjaan: Briefcase,
  'kemiskinan-sosial': HeartHandshake,
  'distribusi-pdrb': PieChart,
  'ipm-dimensi': Award,
  'laju-sektoral': Activity,
  'pdrb-triwulanan': CalendarRange,
};

const EMPTY = {
  name: '',
  abbreviation: '',
  unit: '',
  description: '',
  formula: '',
  source: '',
};

function payloadOf(item, category) {
  return {
    category: item.category || category,
    name: item.name.trim(),
    abbreviation: item.abbreviation || null,
    unit: item.unit || null,
    description: item.description || null,
    formula: item.formula || null,
    source: item.source || null,
    urutan: Number.isFinite(Number(item.urutan)) ? Number(item.urutan) : 0,
  };
}

function formatJam(date) {
  if (!date) return '';
  return date.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
}

export default function EditPanduan() {
  const [categories, setCategories] = useState([]);
  const [slug, setSlug] = useState('');
  const [items, setItems] = useState([]);

  const [initialLoading, setInitialLoading] = useState(true);
  const [loadingItems, setLoadingItems] = useState(false);
  const [error, setError] = useState('');

  const [expanded, setExpanded] = useState(() => new Set());
  const [status, setStatus] = useState('idle'); // idle | dirty | saving | saved | error
  const [pendingCount, setPendingCount] = useState(0);
  const [pendingKeys, setPendingKeys] = useState(() => new Set());
  const [lastSavedAt, setLastSavedAt] = useState(null);
  const [saveError, setSaveError] = useState('');
  const [toast, setToast] = useState(null);

  const pendingRef = useRef(new Map());
  const timerRef = useRef(new Map());
  const uidRef = useRef(0);
  const tabsRef = useRef(null);

  const syncPending = useCallback(() => {
    setPendingCount(pendingRef.current.size);
    setPendingKeys(new Set(pendingRef.current.keys()));
  }, []);

  const showToast = useCallback((type, message) => {
    setToast({ type, message });
  }, []);

  useEffect(() => {
    if (!toast) return undefined;
    const timer = setTimeout(() => setToast(null), 3200);
    return () => clearTimeout(timer);
  }, [toast]);

  /* ------------------------------ Muat kategori ----------------------------- */
  useEffect(() => {
    let aktif = true;
    (async () => {
      try {
        const { data } = await api.get('/kategori');
        if (!aktif) return;
        const list = data.data || [];
        setCategories(list);
        if (list.length > 0) setSlug(list[0].slug);
      } catch (err) {
        if (aktif) setError(getErrorMessage(err));
      } finally {
        if (aktif) setInitialLoading(false);
      }
    })();
    return () => {
      aktif = false;
    };
  }, []);

  /* ------------------------ Muat panduan ketika tab berubah ------------------------ */
  const muatItems = useCallback(async (targetSlug) => {
    setLoadingItems(true);
    setError('');
    try {
      const { data } = await api.get('/panduan');
      const list = (data.data || [])
        .filter((item) => item.category === targetSlug)
        .sort((a, b) => a.urutan - b.urutan || a.id - b.id)
        .map((item) => ({ ...item, _uid: `id-${item.id}` }));
      setItems(list);
      setExpanded(new Set());
    } catch (err) {
      setError(getErrorMessage(err));
      setItems([]);
    } finally {
      setLoadingItems(false);
    }
  }, []);

  useEffect(() => {
    if (!slug) return;
    timerRef.current.forEach((timer) => clearTimeout(timer));
    timerRef.current.clear();
    pendingRef.current.clear();
    syncPending();
    setStatus('idle');
    setSaveError('');
    muatItems(slug);
  }, [slug, muatItems, syncPending]);

  /* -------- Geser tab kategori agar tab aktif selalu terlihat -------- */
  useEffect(() => {
    const container = tabsRef.current;
    const aktif = container?.querySelector('button.is-active');
    if (!container || !aktif) return;
    const target = aktif.offsetLeft - container.clientWidth / 2 + aktif.clientWidth / 2;
    container.scrollTo({ left: Math.max(0, target), behavior: 'smooth' });
  }, [slug, categories]);

  /* ------------------------------- Simpan satu item ------------------------------- */
  const flushOne = useCallback(
    async (uid) => {
      timerRef.current.delete(uid);
      const item = pendingRef.current.get(uid);
      if (!item) return;

      if (!item.name.trim()) {
        setStatus('dirty');
        return; // nama wajib: tahan sampai diisi
      }

      pendingRef.current.delete(uid);
      syncPending();
      setStatus('saving');

      try {
        if (item.id) {
          await api.put(`/panduan/${item.id}`, payloadOf(item, slug));
        } else {
          const { data } = await api.post('/panduan', payloadOf(item, slug));
          const newId = data?.data?.id;
          setItems((prev) => prev.map((row) => (row._uid === uid ? { ...row, id: newId } : row)));
        }
        setSaveError('');
        setLastSavedAt(new Date());
        setStatus(pendingRef.current.size > 0 ? 'dirty' : 'saved');
      } catch (err) {
        pendingRef.current.set(uid, item);
        syncPending();
        setStatus('error');
        setSaveError(getErrorMessage(err));
        showToast('error', getErrorMessage(err));
      }
    },
    [slug, syncPending, showToast]
  );

  /* -------------------------------- Simpan semua -------------------------------- */
  const simpanSemua = useCallback(async () => {
    timerRef.current.forEach((timer) => clearTimeout(timer));
    timerRef.current.clear();

    const daftar = [...pendingRef.current.entries()];
    if (daftar.length === 0) {
      setStatus('saved');
      setLastSavedAt(new Date());
      return true;
    }

    const tanpaNama = daftar.find(([, item]) => !item.name.trim());
    if (tanpaNama) {
      setStatus('dirty');
      showToast('error', 'Nama indikator wajib diisi sebelum menyimpan.');
      return false;
    }

    setStatus('saving');
    const gagal = [];
    let sukses = 0;

    for (const [uid, item] of daftar) {
      try {
        if (item.id) {
          await api.put(`/panduan/${item.id}`, payloadOf(item, slug));
        } else {
          const { data } = await api.post('/panduan', payloadOf(item, slug));
          const newId = data?.data?.id;
          setItems((prev) => prev.map((row) => (row._uid === uid ? { ...row, id: newId } : row)));
        }
        pendingRef.current.delete(uid);
        sukses += 1;
      } catch (err) {
        gagal.push(uid);
        setSaveError(getErrorMessage(err));
      }
    }

    syncPending();
    if (gagal.length > 0) {
      setStatus('error');
      showToast('error', `${gagal.length} indikator gagal disimpan.`);
      return false;
    }

    setSaveError('');
    setLastSavedAt(new Date());
    setStatus('saved');
    showToast('success', `${sukses} indikator berhasil disimpan.`);
    return true;
  }, [slug, syncPending, showToast]);

  /* ----------------------------- Ubah satu field ----------------------------- */
  const handleChange = useCallback(
    (uid, field, value) => {
      setItems((prev) => {
        const next = prev.map((row) => (row._uid === uid ? { ...row, [field]: value } : row));
        const updated = next.find((row) => row._uid === uid);
        if (updated) {
          pendingRef.current.set(uid, updated);
          const existing = timerRef.current.get(uid);
          if (existing) clearTimeout(existing);
          timerRef.current.set(uid, setTimeout(() => flushOne(uid), DEBOUNCE_MS));
        }
        return next;
      });
      syncPending();
      setStatus('dirty');
    },
    [flushOne, syncPending]
  );

  /* --------------------------------- Toggle item --------------------------------- */
  function toggleItem(uid) {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(uid)) next.delete(uid);
      else next.add(uid);
      return next;
    });
  }

  /* --------------------------------- Tambah item --------------------------------- */
  function tambahIndikator() {
    if (!slug) return;
    uidRef.current += 1;
    const uid = `new-${uidRef.current}`;
    setItems((prev) => [...prev, { ...EMPTY, id: null, category: slug, urutan: prev.length, _uid: uid }]);
    setExpanded((prev) => new Set(prev).add(uid));
  }

  /* --------------------------------- Hapus item --------------------------------- */
  async function hapusItem(uid) {
    const item = items.find((row) => row._uid === uid);
    if (!item) return;

    if (item.id) {
      const yakin = window.confirm(`Hapus indikator "${item.name || 'tanpa nama'}"? Tindakan ini permanen.`);
      if (!yakin) return;
      try {
        await api.delete(`/panduan/${item.id}`);
        showToast('success', 'Indikator berhasil dihapus.');
      } catch (err) {
        showToast('error', getErrorMessage(err));
        return;
      }
    }

    pendingRef.current.delete(uid);
    timerRef.current.delete(uid);
    syncPending();
    setItems((prev) => prev.filter((row) => row._uid !== uid));
  }

  /* --------------------------- Ganti tab kategori --------------------------- */
  async function gantiKategori(next) {
    if (next === slug) return;
    if (pendingRef.current.size > 0) {
      const ok = await simpanSemua();
      if (!ok) return; // tahan bila masih ada yang belum valid
    }
    setSlug(next);
  }

  /* -------- Flush senyap saat meninggalkan halaman (sisa perubahan) -------- */
  useEffect(() => {
    const timers = timerRef.current;
    const pending = pendingRef.current;
    return () => {
      timers.forEach((timer) => clearTimeout(timer));
      timers.clear();
      const sisa = [...pending.values()].filter((item) => item.name.trim());
      pending.clear();
      sisa.forEach((item) => {
        if (item.id) api.put(`/panduan/${item.id}`, payloadOf(item, item.category)).catch(() => {});
      });
    };
  }, []);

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

  if (initialLoading) {
    return (
      <div className="page-loading">
        <span className="spinner" />
        <span>Memuat kategori…</span>
      </div>
    );
  }

  return (
    <div className="admin-page">
      <section className="card panduan-editor">
        <header className="panduan-editor-head">
          <div className="panduan-editor-title">
            <span className="panduan-editor-mark">
              <FileText size={20} />
            </span>
            <div>
              <h2>Edit Penjelasan Indikator</h2>
              <p className="muted">
                Edit nama, deskripsi, formula, dan sumber setiap indikator di Kota Pangkal Pinang
              </p>
            </div>
          </div>
          <div className="panduan-editor-actions">
            <span className="badge-count">{items.length} indikator</span>
            <button
              type="button"
              className="btn btn-success btn-sm"
              onClick={simpanSemua}
              disabled={status === 'saving' || pendingCount === 0}
            >
              <Save size={15} />
              Simpan
            </button>
          </div>
        </header>

        {/* Baris tab kategori (satu baris, geser kiri-kanan) */}
        <div
          ref={tabsRef}
          className="segmented panduan-tabs"
          role="group"
          aria-label="Pilih kategori"
        >
          {categories.map((kategori) => {
            const Icon = ICONS[kategori.slug] || Database;
            return (
              <button
                key={kategori.slug}
                type="button"
                className={`panduan-tab${kategori.slug === slug ? ' is-active' : ''}`}
                onClick={() => gantiKategori(kategori.slug)}
              >
                <Icon size={15} />
                {kategori.nama_kategori}
              </button>
            );
          })}
        </div>

        {/* Baris status auto-save + tombol tambah */}
        <div className="panduan-toolbar">
          <span className={`editor-status tone-${statusInfo.tone}`}>
            {statusInfo.icon}
            <span>{statusInfo.text}</span>
          </span>
          <button type="button" className="btn btn-primary btn-sm" onClick={tambahIndikator}>
            <Plus size={15} />
            Tambah Indikator
          </button>
        </div>

        <div className="panduan-body">
          {error && (
            <div className="alert alert-danger" role="alert">
              <AlertCircle size={16} />
              <span>{error}</span>
            </div>
          )}

          {loadingItems ? (
            <div className="page-loading">
              <span className="spinner" />
              <span>Memuat indikator…</span>
            </div>
          ) : items.length === 0 ? (
            <div className={`alert ${statusInfo.tone === 'error' ? 'alert-danger' : 'alert-info'}`}>
              <Info size={16} />
              <span>Belum ada indikator pada kategori ini. Klik “Tambah Indikator” untuk menambahkan.</span>
            </div>
          ) : (
            <div className="panduan-items">
              {items.map((item, index) => {
                const isOpen = expanded.has(item._uid);
                const menunggu = pendingKeys.has(item._uid);
                return (
                  <article
                    key={item._uid}
                    className={`card panduan-item${isOpen ? ' is-open' : ''}${menunggu ? ' is-pending' : ''}`}
                  >
                    <div className="panduan-item-head">
                      <button
                        type="button"
                        className="panduan-item-toggle"
                        onClick={() => toggleItem(item._uid)}
                        aria-expanded={isOpen}
                      >
                        <span className="panduan-item-num">{index + 1}</span>
                        <span className="panduan-item-title">
                          <strong>{item.name || 'Indikator baru'}</strong>
                          <span className="muted">
                            {item.abbreviation || 'Tanpa singkatan'}
                            {item.unit ? ` · ${item.unit}` : ''}
                          </span>
                        </span>
                        <ChevronDown size={18} className={`panduan-item-chevron${isOpen ? ' is-open' : ''}`} />
                      </button>
                      <button
                        type="button"
                        className="btn btn-ghost btn-icon btn-icon-danger"
                        onClick={() => hapusItem(item._uid)}
                        title="Hapus indikator"
                        aria-label="Hapus indikator"
                      >
                        <Trash2 size={16} />
                      </button>
                    </div>

                    {isOpen && (
                      <div className="panduan-item-body">
                        <div className="form-grid-2">
                          <div className="field">
                            <label className="label" htmlFor={`name-${item._uid}`}>
                              Nama <span className="req">*</span>
                            </label>
                            <input
                              id={`name-${item._uid}`}
                              className="input"
                              type="text"
                              value={item.name}
                              maxLength={200}
                              onChange={(event) => handleChange(item._uid, 'name', event.target.value)}
                              placeholder="Nama lengkap indikator"
                            />
                          </div>
                          <div className="field">
                            <label className="label" htmlFor={`abbr-${item._uid}`}>
                              Singkatan
                            </label>
                            <input
                              id={`abbr-${item._uid}`}
                              className="input"
                              type="text"
                              value={item.abbreviation || ''}
                              maxLength={50}
                              onChange={(event) => handleChange(item._uid, 'abbreviation', event.target.value)}
                              placeholder="mis. PDRB ADHK"
                            />
                          </div>
                          <div className="field">
                            <label className="label" htmlFor={`unit-${item._uid}`}>
                              Satuan
                            </label>
                            <input
                              id={`unit-${item._uid}`}
                              className="input"
                              type="text"
                              value={item.unit || ''}
                              maxLength={50}
                              onChange={(event) => handleChange(item._uid, 'unit', event.target.value)}
                              placeholder="mis. Milyar Rp, %, Tahun"
                            />
                          </div>
                          <div className="field">
                            <label className="label" htmlFor={`source-${item._uid}`}>
                              Sumber
                            </label>
                            <input
                              id={`source-${item._uid}`}
                              className="input"
                              type="text"
                              value={item.source || ''}
                              maxLength={255}
                              onChange={(event) => handleChange(item._uid, 'source', event.target.value)}
                              placeholder="mis. BPS Kota Pangkal Pinang - Publikasi PDRB tahunan"
                            />
                          </div>
                        </div>

                        <div className="field">
                          <label className="label" htmlFor={`desc-${item._uid}`}>
                            Deskripsi <span className="req">*</span>
                          </label>
                          <textarea
                            id={`desc-${item._uid}`}
                            className="textarea"
                            value={item.description || ''}
                            maxLength={5000}
                            onChange={(event) => handleChange(item._uid, 'description', event.target.value)}
                            placeholder="Penjelasan definisi indikator…"
                          />
                        </div>

                        <div className="field">
                          <label className="label" htmlFor={`formula-${item._uid}`}>
                            Formula
                          </label>
                          <textarea
                            id={`formula-${item._uid}`}
                            className="textarea textarea-mono"
                            value={item.formula || ''}
                            maxLength={500}
                            onChange={(event) => handleChange(item._uid, 'formula', event.target.value)}
                            placeholder="mis. PDRB ADHK = Σ (Output sektor × Harga tahun dasar 2010)"
                          />
                        </div>
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </div>
      </section>

      {toast && (
        <div className={`toast toast-${toast.type}`} role="status">
          {toast.type === 'error' ? <AlertCircle size={16} /> : <CheckCircle2 size={16} />}
          <span>{toast.message}</span>
        </div>
      )}
    </div>
  );
}
