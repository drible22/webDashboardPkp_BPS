import { useState } from 'react';
import { AlertCircle, CheckCircle2, Database, Download, ShieldCheck } from 'lucide-react';

import api, { getErrorMessage } from '../../api/axios.js';

export default function Backup() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [sukses, setSukses] = useState('');

  async function unduhBackup() {
    setBusy(true);
    setError('');
    setSukses('');
    try {
      const response = await api.get('/backup', { responseType: 'blob' });
      const blobUrl = URL.createObjectURL(response.data);
      const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-');

      const anchor = document.createElement('a');
      anchor.href = blobUrl;
      anchor.download = `backup-indikator-${stamp}.json`;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(blobUrl);

      setSukses('Backup berhasil diunduh.');
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="admin-page">
      <header className="admin-page-head">
        <div>
          <h2>Backup Data</h2>
          <p className="muted">Export seluruh data indikator ke dalam satu berkas JSON.</p>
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
        <div className="backup-hero">
          <span className="backup-icon">
            <Database size={26} />
          </span>
          <div>
            <h3 className="admin-card-title">Export Backup JSON</h3>
            <p className="muted">
              Backup mencakup tabel kategori, sub-indikator, tahun, nilai indikator, user (tanpa password), dan audit
              log terakhir.
            </p>
          </div>
        </div>

        <div className="alert alert-info">
          <ShieldCheck size={16} />
          <span>Endpoint backup terproteksi login. Pastikan Anda menyimpan berkas backup di tempat yang aman.</span>
        </div>

        <div className="admin-card-actions">
          <button type="button" className="btn btn-primary" onClick={unduhBackup} disabled={busy}>
            {busy ? <span className="spinner" /> : <Download size={16} />}
            {busy ? 'Menyiapkan berkas…' : 'Unduh Backup JSON'}
          </button>
        </div>
      </div>
    </div>
  );
}
