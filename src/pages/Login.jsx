import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, BarChart3, LogIn, Lock, ShieldCheck, User } from 'lucide-react';

import { useAuth } from '../context/AuthContext.jsx';
import ThemeToggle from '../components/ThemeToggle.jsx';
import { getErrorMessage } from '../api/axios.js';
import './admin/admin.css';

export default function Login() {
  const { login, isAuthenticated } = useAuth();
  const navigate = useNavigate();

  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const sesiBerakhir = new URLSearchParams(window.location.search).get('expired') === '1';

  useEffect(() => {
    if (isAuthenticated) navigate('/admin', { replace: true });
  }, [isAuthenticated, navigate]);

  async function handleSubmit(event) {
    event.preventDefault();
    setError('');
    setLoading(true);
    try {
      await login(username.trim(), password);
      navigate('/admin', { replace: true });
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="login-shell">
      <div className="login-card card">
        <div className="login-head">
          <span className="login-mark">
            <BarChart3 size={24} />
          </span>
          <h1>Panel Admin</h1>
          <p className="muted">Dashboard Indikator Pembangunan</p>
        </div>

        {sesiBerakhir && (
          <div className="alert alert-warning" role="status">
            <ShieldCheck size={16} />
            <span>Sesi Anda telah berakhir. Silakan login kembali.</span>
          </div>
        )}

        {error && (
          <div className="alert alert-danger" role="alert">
            <Lock size={16} />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} noValidate>
          <div className="field">
            <label className="label" htmlFor="username">
              Username
            </label>
            <div className="input-with-icon">
              <User size={16} />
              <input
                id="username"
                className="input"
                type="text"
                autoComplete="username"
                value={username}
                onChange={(event) => setUsername(event.target.value)}
                placeholder="Masukkan username"
                maxLength={50}
                required
              />
            </div>
          </div>

          <div className="field">
            <label className="label" htmlFor="password">
              Password
            </label>
            <div className="input-with-icon">
              <Lock size={16} />
              <input
                id="password"
                className="input"
                type="password"
                autoComplete="current-password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                placeholder="Masukkan password"
                maxLength={200}
                required
              />
            </div>
          </div>

          <button className="btn btn-primary login-submit" type="submit" disabled={loading}>
            {loading ? <span className="spinner" /> : <LogIn size={16} />}
            {loading ? 'Memproses…' : 'Masuk'}
          </button>
        </form>

        <div className="login-foot">
          <Link className="btn btn-ghost btn-sm" to="/">
            <ArrowLeft size={15} />
            Kembali ke Dashboard Publik
          </Link>
          <ThemeToggle />
        </div>
      </div>
    </div>
  );
}
