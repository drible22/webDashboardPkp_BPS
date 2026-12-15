import { useRef, useState } from 'react';
import { AlertCircle, CheckCircle2, Download, FileSpreadsheet, Upload } from 'lucide-react';

import api, { getErrorMessage } from '../../api/axios.js';

const MAX_SIZE = 2 * 1024 * 1024;

const TEMPLATE = [
  'kategori_slug,nama_indikator,tahun,triwulan,nilai,satuan,deskripsi_singkat',
  'ekonomi-pdrb,PDRB Atas Dasar Harga Berlaku,2025,Tahunan,25610000,Juta Rupiah,Nilai tambah bruto',
  'ekonomi-pdrb,Laju Pertumbuhan Ekonomi,2025,Tahunan,5.10,Persen,Pertumbuhan PDRB ADHK',
  'pdrb-triwulanan,PDRB Triwulanan ADHB,2025,Q1,6120000,Juta Rupiah,PDRB triwulanan ADHB',
].join('\n');

export default function ImportCsv() {
  const [file, setFile] = useState(null);
  const [uploading, setUploading] = useState(false);
  const [hasil, setHasil] = useState(null);
  const [error, setError] = useState('');
  const inputRef = useRef(null);

  function pilihFile(event) {
    setError('');
    setHasil(null);
    const berkas = event.target.files?.[0];

    if (!berkas) {
      setFile(null);
      return;
    }
    if (!/\.csv$/i.test(berkas.name)) {
      setError('Hanya file dengan ekstensi .csv yang diizinkan.');
      setFile(null);
      event.target.value = '';
      return;
    }
    if (berkas.size > MAX_SIZE) {
      setError('Ukuran file melebihi batas maksimal 2MB.');
      setFile(null);
      event.target.value = '';
      return;
    }
    setFile(berkas);
  }

  async function unggah() {
    if (!file) return;
    setUploading(true);
    setError('');
    setHasil(null);
    try {
      const form = new FormData();
      form.append('file', file);
      const { data } = await api.post('/import-csv', form, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      setHasil(data);
      setFile(null);
      if (inputRef.current) inputRef.current.value = '';
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setUploading(false);
    }
  }

  function unduhTemplate() {
    const blob = new Blob([`\uFEFF${TEMPLATE}`], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = 'template-import-indikator.csv';
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="admin-page">
      <header className="admin-page-head">
        <div>
          <h2>Import CSV</h2>
          <p className="muted">
            Unggah data nilai indikator secara massal. Hanya file <strong>.csv</strong> dengan ukuran maksimal 2MB.
          </p>
        </div>
        <button type="button" className="btn btn-ghost btn-sm" onClick={unduhTemplate}>
          <Download size={15} />
          Unduh Template
        </button>
      </header>

      {error && (
        <div className="alert alert-danger" role="alert">
          <AlertCircle size={16} />
          <span>{error}</span>
        </div>
      )}

      {hasil && (
        <div className="alert alert-success" role="status">
          <CheckCircle2 size={16} />
          <div>
            <strong>{hasil.message}</strong>
            <div className="muted">
              Total baris: {hasil.total} · Berhasil: {hasil.berhasil} · Gagal: {hasil.gagal}
            </div>
          </div>
        </div>
      )}

      <div className="card admin-card">
        <div className="upload-zone">
          <FileSpreadsheet size={34} />
          <p>{file ? file.name : 'Belum ada file dipilih'}</p>
          <span className="muted">
            {file ? `${(file.size / 1024).toFixed(1)} KB` : 'Pilih file .csv dari perangkat Anda'}
          </span>
          <input
            ref={inputRef}
            id="file-csv"
            className="upload-input"
            type="file"
            accept=".csv,text/csv"
            onChange={pilihFile}
          />
          <label className="btn" htmlFor="file-csv">
            <Upload size={15} />
            Pilih File CSV
          </label>
        </div>

        <div className="admin-card-actions">
          <button type="button" className="btn btn-primary" onClick={unggah} disabled={!file || uploading}>
            {uploading ? <span className="spinner" /> : <Upload size={16} />}
            {uploading ? 'Mengimpor…' : 'Mulai Import'}
          </button>
        </div>
      </div>

      <div className="card admin-card">
        <h3 className="admin-card-title">Format Kolom CSV</h3>
        <p className="muted">
          Baris pertama harus berisi header. Kolom wajib: <code>kategori_slug</code>, <code>nama_indikator</code>,{' '}
          <code>tahun</code>, <code>nilai</code>. Kolom opsional: <code>triwulan</code> (default Tahunan),{' '}
          <code>satuan</code>, <code>deskripsi_singkat</code>.
        </p>
        <p className="muted" style={{ marginTop: 8 }}>
          Sub-indikator dan tahun yang belum ada akan dibuat otomatis. Nilai kosong akan disimpan sebagai tanpa data.
        </p>
      </div>

      {hasil?.errors?.length > 0 && (
        <div className="card admin-card">
          <h3 className="admin-card-title">Baris yang Gagal ({hasil.gagal})</h3>
          <div className="table-scroll">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>Baris</th>
                  <th>Keterangan</th>
                </tr>
              </thead>
              <tbody>
                {hasil.errors.map((item) => (
                  <tr key={`${item.baris}-${item.pesan}`}>
                    <td className="nowrap">#{item.baris}</td>
                    <td>{item.pesan}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
