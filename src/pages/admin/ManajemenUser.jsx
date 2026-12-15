import { useCallback, useEffect, useState } from 'react';
import { AlertCircle, CheckCircle2, KeyRound, Plus, Trash2, UserCog } from 'lucide-react';

import api, { getErrorMessage } from '../../api/axios.js';
import { useAuth } from '../../context/AuthContext.jsx';

export default function ManajemenUser() {
  const { user: userAktif } = useAuth();

  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [sukses, setSukses] = useState('');
  const [busyId, setBusyId] = useState(null);
  const [menambah, setMenambah] = useState(false);
  const [form, setForm] = useState({ username: '', password: '', role: 'editor' });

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

  return (
    <div className="admin-page">
      <header className="admin-page-head">
        <div>
          <h2>Manajemen User</h2>
          <p className="muted">Kelola akun yang dapat mengakses panel admin beserta hak aksesnya.</p>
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
    </div>
  );
}
