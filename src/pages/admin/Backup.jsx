import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Database,
  Download,
  FileJson,
  RotateCcw,
  ShieldCheck,
  Upload,
} from 'lucide-react';

import api, { getErrorMessage } from '../../api/axios.js';

const MAX_RESTORE_SIZE = 25 * 1024 * 1024; // 25MB, selaras dengan batas parser server.

function angka(value) {
  return typeof value === 'number' ? value.toLocaleString('id-ID') : '—';
}

function waktuLengkap(iso) {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

/** Cek struktur minimum berkas backup JSON sebelum dikirim ke server. */
function validasiPayload(payload) {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    return 'Berkas tidak berisi objek JSON yang valid.';
  }
  const tabel = payload.tabel;
  if (!tabel || typeof tabel !== 'object' || Array.isArray(tabel)) {
    return 'Berkas backup tidak mengenali bagian "tabel". Pastikan berkas berasal dari fitur Download Backup JSON.';
  }
  const wajib = ['kategori_indikator', 'sub_indikator', 'tahun_data', 'nilai_indikator'];
  const hilang = wajib.filter((nama) => !Array.isArray(tabel[nama]));
  if (hilang.length > 0) {
    return `Berkas backup tidak lengkap. Tabel tidak ditemukan: ${hilang.join(', ')}.`;
  }
  return '';
}

export default function Backup() {
  const [info, setInfo] = useState(null);
  const [infoLoading, setInfoLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [sukses, setSukses] = useState('');

  const [berkasRestore, setBerkasRestore] = useState(null);
  const [restoreError, setRestoreError] = useState('');
  const [seret, setSeret] = useState(false);
  const [memulihkan, setMemulihkan] = useState(false);

  const restoreInputRef = useRef(null);

  const muatInfo = useCallback(async () => {
    setInfoLoading(true);
    try {
      const { data } = await api.get('/backup/info');
      setInfo(data.data);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setInfoLoading(false);
    }
  }, []);

  useEffect(() => {
    muatInfo();
  }, [muatInfo]);

  async function unduhBackup() {
    setBusy(true);
    setError('');
    setSukses('');
    try {
      const response = await api.get('/backup', { responseType: 'blob' });
      const blobUrl = URL.createObjectURL(response.data);
      const stamp = new Date().toISOString().slice(0, 10);

      const anchor = document.createElement('a');
      anchor.href = blobUrl;
      anchor.download = `backup-indikator-pangkalpinang-${stamp}.json`;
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

  /** Baca & validasi berkas JSON yang dipilih/di-drop. */
  async function prosesBerkas(berkas) {
    setRestoreError('');
    setSukses('');

    if (!berkas) return;
    if (!/\.json$/i.test(berkas.name)) {
      setBerkasRestore(null);
      setRestoreError('Hanya berkas .json hasil backup yang diterima.');
      return;
    }
    if (berkas.size > MAX_RESTORE_SIZE) {
      setBerkasRestore(null);
      setRestoreError('Ukuran berkas melebihi batas maksimal 25MB.');
      return;
    }

    try {
      const teks = await berkas.text();
      const payload = JSON.parse(teks);
      const pesan = validasiPayload(payload);
      if (pesan) {
        setBerkasRestore(null);
        setRestoreError(pesan);
        return;
      }

      const tabel = payload.tabel;
      setBerkasRestore({
        nama: berkas.name,
        ukuran: berkas.size,
        payload,
        ringkasan: {
          aplikasi: payload.aplikasi || '—',
          dieksporPada: payload.dieksporPada || null,
          dieksporOleh: payload.dieksporOleh?.username || '—',
          kategori: tabel.kategori_indikator.length,
          indikator: tabel.sub_indikator.length,
          tahun: tabel.tahun_data.length,
          nilai: tabel.nilai_indikator.length,
          panduan: Array.isArray(tabel.indicator_guides) ? tabel.indicator_guides.length : 0,
        },
      });
    } catch {
      setBerkasRestore(null);
      setRestoreError('Berkas bukan JSON yang valid, gagal dibaca.');
    }
  }

  function saatDrop(event) {
    event.preventDefault();
    setSeret(false);
    prosesBerkas(event.dataTransfer.files?.[0]);
  }

  function pilihBerkas(event) {
    prosesBerkas(event.target.files?.[0]);
    event.target.value = '';
  }

  function batalkanPilihan() {
    setBerkasRestore(null);
    setRestoreError('');
  }

  async function pulihkan() {
    if (!berkasRestore) return;
    const yakin = window.confirm(
      'PERINGATAN: seluruh data indikator aktif (kategori, tahun, nilai, dan panduan) akan DIGANTI dengan isi berkas backup.\n\nLanjutkan proses restore?'
    );
    if (!yakin) return;

    setMemulihkan(true);
    setError('');
    setSukses('');
    try {
      const { data } = await api.post('/backup/restore', berkasRestore.payload);
      const r = data.data || {};
      setSukses(
        `${data.message} (${angka(r.kategori)} kategori, ${angka(r.indikator)} indikator, ${angka(r.tahun)} tahun, ${angka(r.nilai)} nilai).`
      );
      setBerkasRestore(null);
      if (restoreInputRef.current) restoreInputRef.current.value = '';
      await muatInfo();
    } catch (err) {
      setRestoreError(getErrorMessage(err));
    } finally {
      setMemulihkan(false);
    }
  }

  return (
    <div className="admin-page admin-page-loose">
      <header className="admin-page-head">
        <div>
          <h2>Backup &amp; Restore</h2>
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

      {/* Bagian 1 — Backup Data (Export JSON) */}
      <div className="card admin-card">
        <div className="backup-hero">
          <span className="backup-icon">
            <Database size={26} />
          </span>
          <div>
            <h3 className="admin-card-title">Backup Data (Export JSON)</h3>
            <p className="muted">
              Full Backup: seluruh data indikator, daftar tahun aktif, metadata penjelasan indikator, dan data
              terkini di database.
            </p>
          </div>
        </div>

        <div className="backup-note">
          <span>
            Metadata penjelasan: <strong>{infoLoading ? '…' : angka(info?.panduan)}</strong> indikator
          </span>
          <span>
            Tahun aktif: <strong>{infoLoading || !info ? '…' : info.tahun.aktif ?? '—'}</strong>
          </span>
          <span>
            Terakhir diperbarui: <strong>{infoLoading ? '…' : waktuLengkap(info?.terakhirDiperbarui)}</strong>
          </span>
        </div>

        <div className="alert alert-info">
          <ShieldCheck size={16} />
          <span>
            Backup mencakup kategori, indikator, tahun, nilai, dan panduan indikator. Data user (password) tidak ikut
            dicadangkan. Simpan berkas backup di tempat yang aman.
          </span>
        </div>

        <div className="admin-card-actions">
          <button type="button" className="btn btn-primary" onClick={unduhBackup} disabled={busy}>
            {busy ? <span className="spinner" /> : <Download size={16} />}
            {busy ? 'Menyiapkan berkas…' : 'Download Backup JSON'}
          </button>
        </div>
      </div>

      {/* Bagian 2 — Restore Data (Import JSON) */}
      <div className="card admin-card">
        <div className="backup-hero">
          <span className="backup-icon">
            <RotateCcw size={26} />
          </span>
          <div>
            <h3 className="admin-card-title">Restore Data (Import JSON)</h3>
            <p className="muted">
              Unggah berkas backup <strong>.json</strong> untuk mengembalikan seluruh data indikator.
            </p>
          </div>
        </div>

        <div className="alert alert-warning">
          <AlertTriangle size={16} />
          <span>
            Proses restore akan <strong>mengganti/menimpa seluruh data aktif</strong> (kategori, indikator, tahun,
            nilai, dan panduan) dengan isi berkas backup, lalu disinkronkan ke database. Pastikan berkas backup
            benar sebelum melanjutkan.
          </span>
        </div>

        <div
          className={`restore-zone${seret ? ' is-drag' : ''}`}
          onDragOver={(event) => {
            event.preventDefault();
            setSeret(true);
          }}
          onDragLeave={() => setSeret(false)}
          onDrop={saatDrop}
        >
          <FileJson size={34} />
          <p>Seret &amp; lepas berkas .json di sini</p>
          <span className="muted">atau pilih berkas dari perangkat Anda (maks. 25MB)</span>
          <input
            ref={restoreInputRef}
            id="file-restore"
            className="upload-input"
            type="file"
            accept=".json,application/json"
            onChange={pilihBerkas}
          />
          <label className="btn" htmlFor="file-restore">
            <Upload size={15} />
            Pilih File .json
          </label>
        </div>

        {restoreError && (
          <div className="alert alert-danger" role="alert" style={{ marginTop: 12 }}>
            <AlertCircle size={16} />
            <span>{restoreError}</span>
          </div>
        )}

        {berkasRestore && (
          <div className="restore-preview">
            <div className="restore-preview-head">
              <FileJson size={16} />
              <strong>{berkasRestore.nama}</strong>
              <span className="badge badge-muted">{(berkasRestore.ukuran / 1024).toFixed(1)} KB</span>
            </div>
            <ul className="restore-preview-list">
              <li>Aplikasi: {berkasRestore.ringkasan.aplikasi}</li>
              <li>Diekspor: {waktuLengkap(berkasRestore.ringkasan.dieksporPada)}</li>
              <li>Oleh: {berkasRestore.ringkasan.dieksporOleh}</li>
              <li>Kategori: {angka(berkasRestore.ringkasan.kategori)}</li>
              <li>Indikator: {angka(berkasRestore.ringkasan.indikator)}</li>
              <li>Tahun: {angka(berkasRestore.ringkasan.tahun)}</li>
              <li>Nilai: {angka(berkasRestore.ringkasan.nilai)}</li>
              <li>Panduan: {angka(berkasRestore.ringkasan.panduan)}</li>
            </ul>
            <div className="admin-card-actions">
              <button type="button" className="btn btn-ghost" onClick={batalkanPilihan} disabled={memulihkan}>
                Batal
              </button>
              <button type="button" className="btn btn-danger" onClick={pulihkan} disabled={memulihkan}>
                {memulihkan ? <span className="spinner" /> : <RotateCcw size={16} />}
                {memulihkan ? 'Memulihkan…' : 'Pulihkan Data'}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
