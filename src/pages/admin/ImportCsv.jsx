import { useRef, useState } from 'react';
import { AlertCircle, CheckCircle2, Download, FileSpreadsheet, Upload } from 'lucide-react';
import ExcelJS from 'exceljs';

import api, { getErrorMessage } from '../../api/axios.js';

const MAX_SIZE = 2 * 1024 * 1024;
const ALLOWED_EXT = /\.(csv|xlsx)$/i;

// Delapan kategori utama yang membentuk 67 indikator (sesuai spesifikasi).
const KATEGORI_UTAMA = [
  'ekonomi-pdrb',
  'pendidikan',
  'demografi',
  'ketenagakerjaan',
  'kemiskinan-sosial',
  'distribusi-pdrb',
  'ipm-dimensi',
  'laju-sektoral',
];

const TEMPLATE_COLUMNS = [
  { header: 'kategori_slug', key: 'kategori_slug', width: 20 },
  { header: 'kategori', key: 'kategori', width: 24 },
  { header: 'nama_indikator', key: 'nama_indikator', width: 54 },
  { header: 'satuan', key: 'satuan', width: 16 },
  { header: 'kelompok', key: 'kelompok', width: 40 },
  { header: 'tahun', key: 'tahun', width: 10 },
  { header: 'nilai', key: 'nilai', width: 16 },
  { header: 'triwulan', key: 'triwulan', width: 12 },
  { header: 'deskripsi_singkat', key: 'deskripsi_singkat', width: 56 },
];

const BORDER = {
  top: { style: 'thin', color: { argb: 'FFD0D5DD' } },
  left: { style: 'thin', color: { argb: 'FFD0D5DD' } },
  bottom: { style: 'thin', color: { argb: 'FFD0D5DD' } },
  right: { style: 'thin', color: { argb: 'FFD0D5DD' } },
};

function unduhBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

export default function ImportCsv() {
  const [file, setFile] = useState(null);
  const [uploading, setUploading] = useState(false);
  const [templateLoading, setTemplateLoading] = useState(false);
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
    if (!ALLOWED_EXT.test(berkas.name)) {
      setError('Hanya file dengan ekstensi .csv atau .xlsx yang diizinkan.');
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

  /* Bangun template .xlsx berisi 67 indikator + satuannya (via exceljs). */
  async function unduhTemplate() {
    setError('');
    setTemplateLoading(true);
    try {
      const [masterRes, tahunRes] = await Promise.all([api.get('/indikator/master'), api.get('/tahun')]);

      const semuaKategori = masterRes.data.data || [];
      const kategori = semuaKategori.filter((kat) => KATEGORI_UTAMA.includes(kat.slug));
      const tahunList = (tahunRes.data.data || []).slice().sort((a, b) => a.tahun - b.tahun);
      const tahunAktif =
        (tahunList.find((t) => t.is_active === 1) || tahunList[tahunList.length - 1] || {}).tahun || '';

      const workbook = new ExcelJS.Workbook();
      workbook.creator = 'Dashboard Indikator Pembangunan';
      workbook.created = new Date();

      const sheet = workbook.addWorksheet('Data Indikator');
      sheet.columns = TEMPLATE_COLUMNS;

      const headerRow = sheet.getRow(1);
      headerRow.font = { bold: true, color: { argb: 'FFFFFFFF' } };
      headerRow.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF2F6BFF' } };
      headerRow.alignment = { vertical: 'middle', horizontal: 'left' };
      headerRow.height = 22;

      kategori.forEach((kat) => {
        (kat.subIndikator || []).forEach((sub) => {
          sheet.addRow({
            kategori_slug: kat.slug,
            kategori: kat.nama_kategori,
            nama_indikator: sub.nama_indikator,
            satuan: sub.satuan || '',
            kelompok: sub.kelompok || '',
            tahun: tahunAktif,
            nilai: '',
            triwulan: 'Tahunan',
            deskripsi_singkat: sub.deskripsi_singkat || '',
          });
        });
      });

      sheet.eachRow({ includeEmpty: false }, (row) => {
        row.eachCell({ includeEmpty: true }, (cell) => {
          cell.border = BORDER;
        });
      });
      sheet.views = [{ state: 'frozen', ySplit: 1 }];

      const buffer = await workbook.xlsx.writeBuffer();
      const blob = new Blob([buffer], {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      });
      unduhBlob(blob, 'template-import-indikator.xlsx');
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setTemplateLoading(false);
    }
  }

  return (
    <div className="admin-page">
      <header className="admin-page-head">
        <div>
          <h2>Import &amp; Template Data</h2>
          <p className="muted">
            Unggah data nilai indikator secara massal. Format berkas <strong>.csv</strong> atau{' '}
            <strong>.xlsx</strong> dengan ukuran maksimal 2MB.
          </p>
        </div>
        <button type="button" className="btn btn-ghost btn-sm" onClick={unduhTemplate} disabled={templateLoading}>
          {templateLoading ? <span className="spinner" /> : <Download size={15} />}
          Download Template Excel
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
            {file ? `${(file.size / 1024).toFixed(1)} KB` : 'Pilih file .csv atau .xlsx dari perangkat Anda'}
          </span>
          <input
            ref={inputRef}
            id="file-import"
            className="upload-input"
            type="file"
            accept=".csv,.xlsx,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            onChange={pilihFile}
          />
          <label className="btn" htmlFor="file-import">
            <Upload size={15} />
            Pilih File
          </label>
        </div>

        <div className="admin-card-actions">
          <button type="button" className="btn btn-primary" onClick={unggah} disabled={!file || uploading}>
            {uploading ? <span className="spinner" /> : <Upload size={16} />}
            {uploading ? 'Mengimpor…' : 'Mulai Import'}
          </button>
          <button type="button" className="btn btn-ghost" onClick={unduhTemplate} disabled={templateLoading}>
            {templateLoading ? <span className="spinner" /> : <Download size={16} />}
            Unduh Template (.xlsx)
          </button>
        </div>
      </div>

      <div className="card admin-card">
        <h3 className="admin-card-title">Panduan Template &amp; Format Kolom</h3>
        <p className="muted">
          Klik <strong>Download Template Excel</strong> untuk mengunduh berkas <code>.xlsx</code> yang sudah terisi
          seluruh 67 indikator (8 kategori utama) beserta satuannya. Cukup isi kolom <code>nilai</code> dan{' '}
          <code>tahun</code>, lalu unggah kembali berkas tersebut.
        </p>
        <p className="muted" style={{ marginTop: 8 }}>
          Baris pertama wajib berisi header. Kolom wajib: <code>kategori_slug</code>, <code>nama_indikator</code>,{' '}
          <code>tahun</code>, <code>nilai</code>. Kolom opsional: <code>triwulan</code> (default Tahunan),{' '}
          <code>satuan</code>, <code>kelompok</code>, <code>deskripsi_singkat</code>.
        </p>
        <p className="muted" style={{ marginTop: 8 }}>
          Indikator dan tahun yang belum ada akan dibuat otomatis. Nilai kosong atau tanda <code>-</code> disimpan
          sebagai tanpa data (bukan 0), dan nilai desimal didukung hingga 4 angka di belakang koma.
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
