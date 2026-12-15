import { useEffect, useState } from 'react';
import { AlertCircle, CheckCircle2, Info, Save } from 'lucide-react';

import api, { getErrorMessage } from '../../api/axios.js';

const MAKS_KARAKTER = 20000;

export default function EditPenjelasan() {
  const [categories, setCategories] = useState([]);
  const [slug, setSlug] = useState('');
  const [penjelasan, setPenjelasan] = useState('');
  const [tersimpan, setTersimpan] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [sukses, setSukses] = useState('');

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
        if (aktif) setLoading(false);
      }
    })();
    return () => {
      aktif = false;
    };
  }, []);

  useEffect(() => {
    const kategori = categories.find((item) => item.slug === slug);
    const teks = kategori?.penjelasan || '';
    setPenjelasan(teks);
    setTersimpan(teks);
    setSukses('');
    setError('');
  }, [slug, categories]);

  const berubah = penjelasan !== tersimpan;
  const kategoriAktif = categories.find((item) => item.slug === slug);

  async function simpan() {
    setSaving(true);
    setError('');
    setSukses('');
    try {
      const { data } = await api.put(`/kategori/${slug}/penjelasan`, { penjelasan });
      setTersimpan(data.penjelasan ?? penjelasan);
      setPenjelasan(data.penjelasan ?? penjelasan);
      setCategories((prev) =>
        prev.map((item) => (item.slug === slug ? { ...item, penjelasan: data.penjelasan ?? penjelasan } : item))
      );
      setSukses('Penjelasan berhasil disimpan.');
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return (
      <div className="page-loading">
        <span className="spinner" />
        <span>Memuat kategori…</span>
      </div>
    );
  }

  return (
    <div className="admin-page">
      <header className="admin-page-head">
        <div>
          <h2>Edit Penjelasan Indikator</h2>
          <p className="muted">Teks penjelasan ditampilkan pada kotak “Penjelasan Indikator” di dashboard publik.</p>
        </div>
      </header>

      {error && (
        <div className="alert alert-danger" role="alert">
          <AlertCircle size={16} />
          <span>{error}</span>
        </div>
      )}
      {sukses && (
        <div className="alert alert-success" role="status">
          <CheckCircle2 size={16} />
          <span>{sukses}</span>
        </div>
      )}

      <div className="card admin-card">
        <div className="field">
          <label className="label" htmlFor="kategori">
            Kategori Indikator
          </label>
          <select
            id="kategori"
            className="select"
            value={slug}
            onChange={(event) => setSlug(event.target.value)}
          >
            {categories.map((kategori) => (
              <option key={kategori.slug} value={kategori.slug}>
                {kategori.nama_kategori}
              </option>
            ))}
          </select>
        </div>

        <div className="field">
          <label className="label" htmlFor="penjelasan">
            Penjelasan {kategoriAktif ? `— ${kategoriAktif.nama_kategori}` : ''}
          </label>
          <textarea
            id="penjelasan"
            className="textarea"
            value={penjelasan}
            maxLength={MAKS_KARAKTER}
            onChange={(event) => setPenjelasan(event.target.value)}
            placeholder="Tuliskan penjelasan singkat mengenai kategori indikator ini…"
          />
          <div className="field-foot">
            <span className="muted">
              {penjelasan.length.toLocaleString('id-ID')} / {MAKS_KARAKTER.toLocaleString('id-ID')} karakter
            </span>
            <span className="muted">
              {berubah ? 'Ada perubahan belum disimpan' : 'Tidak ada perubahan'}
            </span>
          </div>
        </div>

        <div className="alert alert-info">
          <Info size={16} />
          <span>Tag HTML akan otomatis dibersihkan oleh server demi keamanan. Gunakan teks biasa.</span>
        </div>

        <div className="admin-card-actions">
          <button type="button" className="btn btn-primary" onClick={simpan} disabled={saving || !berubah}>
            {saving ? <span className="spinner" /> : <Save size={16} />}
            {saving ? 'Menyimpan…' : 'Simpan Penjelasan'}
          </button>
        </div>
      </div>
    </div>
  );
}
