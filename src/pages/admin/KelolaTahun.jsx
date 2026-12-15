import { useCallback, useEffect, useState } from 'react';
import { AlertCircle, CalendarDays, CheckCircle2, Plus, Power, Trash2 } from 'lucide-react';

import api, { getErrorMessage } from '../../api/axios.js';

export default function KelolaTahun() {
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [sukses, setSukses] = useState('');
  const [busyId, setBusyId] = useState(null);

  const [tahunBaru, setTahunBaru] = useState('');
  const [aktifBaru, setAktifBaru] = useState(false);
  const [menambah, setMenambah] = useState(false);

  const muat = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const { data } = await api.get('/tahun');
      setRows(data.data || []);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    muat();
  }, [muat]);

  async function tambah(event) {
    event.preventDefault();
    const tahun = Number(tahunBaru);
    if (!Number.isInteger(tahun) || tahun < 1900 || tahun > 2200) {
      setError('Tahun harus berupa angka antara 1900 dan 2200.');
      return;
    }
    setMenambah(true);
    setError('');
    setSukses('');
    try {
      const { data } = await api.post('/tahun', { tahun, is_active: aktifBaru });
      setSukses(data.message);
      setTahunBaru('');
      setAktifBaru(false);
      await muat();
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setMenambah(false);
    }
  }

  async function ubahStatus(row) {
    setBusyId(row.id);
    setError('');
    setSukses('');
    try {
      const { data } = await api.put(`/tahun/${row.id}`, { is_active: !row.is_active });
      setSukses(data.message);
      await muat();
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setBusyId(null);
    }
  }

  async function hapus(row) {
    const konfirmasi = window.confirm(
      `Hapus tahun ${row.tahun}? Seluruh nilai indikator pada tahun ini juga akan terhapus.`
    );
    if (!konfirmasi) return;

    setBusyId(row.id);
    setError('');
    setSukses('');
    try {
      const { data } = await api.delete(`/tahun/${row.id}`);
      setSukses(data.message);
      await muat();
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="admin-page">
      <header className="admin-page-head">
        <div>
          <h2>Kelola Tahun</h2>
          <p className="muted">
            Menambah, mengaktifkan, atau menghapus tahun data. Hanya satu tahun yang dapat aktif pada satu waktu.
          </p>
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

      <form className="card admin-card inline-form" onSubmit={tambah}>
        <div className="inline-form-fields">
          <div>
            <label className="label" htmlFor="tahun-baru">
              Tambah Tahun
            </label>
            <input
              id="tahun-baru"
              className="input"
              type="number"
              min="1900"
              max="2200"
              value={tahunBaru}
              onChange={(event) => setTahunBaru(event.target.value)}
              placeholder="mis. 2027"
              required
            />
          </div>
          <label className="checkbox">
            <input type="checkbox" checked={aktifBaru} onChange={(event) => setAktifBaru(event.target.checked)} />
            <span>Jadikan tahun aktif</span>
          </label>
        </div>
        <button className="btn btn-primary" type="submit" disabled={menambah}>
          {menambah ? <span className="spinner" /> : <Plus size={16} />}
          Tambah
        </button>
      </form>

      <div className="card admin-card">
        {loading ? (
          <div className="page-loading">
            <span className="spinner" />
            <span>Memuat data tahun…</span>
          </div>
        ) : (
          <div className="table-scroll">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>Tahun</th>
                  <th>Status</th>
                  <th className="text-right">Aksi</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.id}>
                    <td className="nowrap">
                      <CalendarDays size={15} style={{ verticalAlign: '-2px', marginRight: 8 }} />
                      {row.tahun}
                    </td>
                    <td>
                      {row.is_active ? (
                        <span className="badge badge-success">Aktif</span>
                      ) : (
                        <span className="badge badge-muted">Non-aktif</span>
                      )}
                    </td>
                    <td className="text-right nowrap">
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        onClick={() => ubahStatus(row)}
                        disabled={busyId === row.id}
                      >
                        <Power size={14} />
                        {row.is_active ? 'Non-aktifkan' : 'Aktifkan'}
                      </button>
                      <button
                        type="button"
                        className="btn btn-danger btn-sm"
                        onClick={() => hapus(row)}
                        disabled={busyId === row.id}
                      >
                        <Trash2 size={14} />
                        Hapus
                      </button>
                    </td>
                  </tr>
                ))}
                {rows.length === 0 && (
                  <tr>
                    <td colSpan={3} className="text-center muted">
                      Belum ada tahun data.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
