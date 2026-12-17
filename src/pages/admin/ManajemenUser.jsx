import { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Plus,
  Trash2,
  UserCog,
} from 'lucide-react';

import api, { getErrorMessage } from '../../api/axios.js';
import { useAuth } from '../../context/AuthContext.jsx';

const KOLOM_PASSWORD = [
  { key: 'lama', label: 'PASSWORD LAMA', placeholder: 'Masukkan password saat ini' },
  { key: 'baru', label: 'PASSWORD BARU', placeholder: 'Minimal 6 karakter' },
  { key: 'konfirmasi', label: 'KONFIRMASI PASSWORD BARU', placeholder: 'Ulangi password baru' },
];

export default function ManajemenUser() {
  const { user: userAktif } = useAuth();

  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [sukses, setSukses] = useState('');
  const [busyId, setBusyId] = useState(null);
  const [menambah, setMenambah] = useState(false);
  const [form, setForm] = useState({ username: '', password: '', role: 'editor' });

  const [pw, setPw] = useState({ lama: '', baru: '', konfirmasi: '' });
  const [pwTerlihat, setPwTerlihat] = useState({ lama: false, baru: false, konfirmasi: false });
  const [pwBusy, setPwBusy] = useState(false);

  const muat = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const { data } = await api.get('/users');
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
    setMenambah(true);
    setError('');
    setSukses('');
    try {
      const { data } = await api.post('/users', {
        username: form.username.trim(),
        password: form.password,
        role: form.role,
      });
      setSukses(data.message);
      setForm({ username: '', password: '', role: 'editor' });
      await muat();
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setMenambah(false);
    }
  }

  async function ubahRole(row, role) {
    setBusyId(row.id);
    setError('');
    setSukses('');
    try {
      const { data } = await api.put(`/users/${row.id}`, { role });
      setSukses(data.message);
      await muat();
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setBusyId(null);
    }
  }

  async function resetPassword(row) {
    const password = window.prompt(
      `Masukkan password baru untuk "${row.username}" (min. 8 karakter, kombinasi huruf besar, kecil, angka, dan simbol):`
    );
    if (!password) return;

    setBusyId(row.id);
    setError('');
    setSukses('');
    try {
      const { data } = await api.put(`/users/${row.id}`, { password });
      setSukses(data.message);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setBusyId(null);
    }
  }

  async function hapus(row) {
    if (!window.confirm(`Hapus user "${row.username}"? Tindakan ini tidak dapat dibatalkan.`)) return;

    setBusyId(row.id);
    setError('');
    setSukses('');
    try {
      const { data } = await api.delete(`/users/${row.id}`);
      setSukses(data.message);
      await muat();
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setBusyId(null);
    }
  }

  async function ubahPasswordSendiri(event) {
    event.preventDefault();
    setError('');
    setSukses('');

    if (!pw.lama || !pw.baru || !pw.konfirmasi) {
      setError('Semua kolom password wajib diisi.');
      return;
    }
    if (pw.baru.length < 6) {
      setError('Password baru minimal 6 karakter.');
      return;
    }
    if (pw.baru !== pw.konfirmasi) {
      setError('Konfirmasi password baru tidak cocok.');
      return;
    }

    setPwBusy(true);
    try {
      const { data } = await api.put('/users/me/password', {
        password_lama: pw.lama,
        password_baru: pw.baru,
        konfirmasi_password: pw.konfirmasi,
      });
      setSukses(data.message);
      setPw({ lama: '', baru: '', konfirmasi: '' });
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setPwBusy(false);
    }
  }

  return (
    <div className="admin-page">
      <header className="admin-page-head">
        <div>
          <h2>Manajemen User</h2>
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

      <form className="card admin-card" onSubmit={tambah}>
        <h3 className="admin-card-title">
          <UserCog size={17} />
          Tambah User Baru
        </h3>
        <div className="form-grid">
          <div>
            <label className="label" htmlFor="user-baru">
              Username
            </label>
            <input
              id="user-baru"
              className="input"
              value={form.username}
              onChange={(event) => setForm({ ...form, username: event.target.value })}
              placeholder="mis. operator"
              minLength={3}
              maxLength={50}
              required
            />
          </div>
          <div>
            <label className="label" htmlFor="password-baru">
              Password
            </label>
            <input
              id="password-baru"
              className="input"
              type="password"
              value={form.password}
              onChange={(event) => setForm({ ...form, password: event.target.value })}
              placeholder="Min. 8 karakter (A-z, 0-9, simbol)"
              maxLength={200}
              required
            />
          </div>
          <div>
            <label className="label" htmlFor="role-baru">
              Role
            </label>
            <select
              id="role-baru"
              className="select"
              value={form.role}
              onChange={(event) => setForm({ ...form, role: event.target.value })}
            >
              <option value="editor">editor</option>
              <option value="admin">admin</option>
            </select>
          </div>
        </div>
        <div className="admin-card-actions">
          <button className="btn btn-primary" type="submit" disabled={menambah}>
            {menambah ? <span className="spinner" /> : <Plus size={16} />}
            Tambah User
          </button>
        </div>
      </form>

      <div className="card admin-card">
        {loading ? (
          <div className="page-loading">
            <span className="spinner" />
            <span>Memuat daftar user…</span>
          </div>
        ) : (
          <div className="table-scroll">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>Username</th>
                  <th>Role</th>
                  <th>Dibuat</th>
                  <th className="text-right">Aksi</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => {
                  const diri = row.username === userAktif?.username;
                  return (
                    <tr key={row.id}>
                      <td>
                        {row.username}
                        {diri ? <span className="badge badge-muted">Anda</span> : null}
                      </td>
                      <td>
                        <select
                          className="select select-sm"
                          value={row.role}
                          disabled={busyId === row.id}
                          onChange={(event) => ubahRole(row, event.target.value)}
                        >
                          <option value="editor">editor</option>
                          <option value="admin">admin</option>
                        </select>
                      </td>
                      <td className="nowrap muted">
                        {row.created_at ? new Date(row.created_at).toLocaleDateString('id-ID') : '—'}
                      </td>
                      <td className="text-right nowrap">
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          onClick={() => resetPassword(row)}
                          disabled={busyId === row.id}
                        >
                          <KeyRound size={14} />
                          Reset Password
                        </button>
                        <button
                          type="button"
                          className="btn btn-danger btn-sm"
                          onClick={() => hapus(row)}
                          disabled={busyId === row.id || diri}
                          title={diri ? 'Tidak dapat menghapus akun sendiri' : 'Hapus user'}
                        >
                          <Trash2 size={14} />
                          Hapus
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <form className="card admin-card" onSubmit={ubahPasswordSendiri}>
        <h3 className="admin-card-title">
          <Lock size={17} />
          Ubah Password Akun Sendiri
        </h3>

        <div className="form-grid">
          {KOLOM_PASSWORD.map((kolom) => (
            <div key={kolom.key}>
              <label className="label" htmlFor={`pw-${kolom.key}`}>
                {kolom.label}
              </label>
              <div className="pw-field">
                <input
                  id={`pw-${kolom.key}`}
                  className="input"
                  type={pwTerlihat[kolom.key] ? 'text' : 'password'}
                  value={pw[kolom.key]}
                  onChange={(event) => setPw({ ...pw, [kolom.key]: event.target.value })}
                  placeholder={kolom.placeholder}
                  maxLength={200}
                  autoComplete={kolom.key === 'lama' ? 'current-password' : 'new-password'}
                  required
                />
                <button
                  type="button"
                  className="pw-toggle"
                  onClick={() => setPwTerlihat({ ...pwTerlihat, [kolom.key]: !pwTerlihat[kolom.key] })}
                  aria-label={pwTerlihat[kolom.key] ? 'Sembunyikan password' : 'Lihat password'}
                  title={pwTerlihat[kolom.key] ? 'Sembunyikan password' : 'Lihat password'}
                >
                  {pwTerlihat[kolom.key] ? <EyeOff size={15} /> : <Eye size={15} />}
                </button>
              </div>
            </div>
          ))}
        </div>

        <div className="admin-card-actions">
          <button className="btn btn-primary" type="submit" disabled={pwBusy}>
            {pwBusy ? <span className="spinner" /> : <KeyRound size={16} />}
            {pwBusy ? 'Menyimpan…' : 'Perbarui Password'}
          </button>
        </div>
      </form>
    </div>
  );
}
