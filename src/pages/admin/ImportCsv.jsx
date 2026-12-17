import { useEffect, useRef, useState } from 'react';
import { AlertCircle, CheckCircle2, Download, FileSpreadsheet, LayoutTemplate, Upload } from 'lucide-react';
import ExcelJS from 'exceljs';

import api, { getErrorMessage } from '../../api/axios.js';

const MAX_SIZE = 2 * 1024 * 1024;
const ALLOWED_EXT = /\.(csv|xlsx)$/i;

// Pilihan kategori template (9 kategori + opsi semua kategori).
const KATEGORI_TEMPLATE = [
  { slug: 'semua', label: 'Semua Kategori' },
  { slug: 'ekonomi-pdrb', label: 'Ekonomi & PDRB' },
  { slug: 'pendidikan', label: 'Pendidikan' },
  { slug: 'demografi', label: 'Demografi' },
  { slug: 'ketenagakerjaan', label: 'Ketenagakerjaan' },
  { slug: 'kemiskinan-sosial', label: 'Kemiskinan & Sosial' },
  { slug: 'distribusi-pdrb', label: 'Distribusi PDRB' },
  { slug: 'ipm-dimensi', label: 'IPM & Dimensi' },
  { slug: 'laju-sektoral', label: 'Laju Sektoral' },
  { slug: 'pdrb-triwulanan', label: 'PDRB Triwulanan' },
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

/** Susun nilai CSV (dengan escaping) dari daftar objek baris. */
function rowsToCsv(rows) {
  const escape = (value) => {
    const teks = value === null || value === undefined ? '' : String(value);
    return /[",\r\n]/.test(teks) ? `"${teks.replace(/"/g, '""')}"` : teks;
  };
  const header = TEMPLATE_COLUMNS.map((col) => col.header).join(',');
  const body = rows.map((row) => TEMPLATE_COLUMNS.map((col) => escape(row[col.key])).join(','));
  return [header, ...body].join('\r\n');
}

export default function ImportCsv() {
  const [file, setFile] = useState(null);
  const [uploading, setUploading] = useState(false);
  const [templateLoading, setTemplateLoading] = useState(false);
  const [hasil, setHasil] = useState(null);
  const [error, setError] = useState('');
  const [kategori, setKategori] = useState('semua');

  const [master, setMaster] = useState([]);
  const [tahunList, setTahunList] = useState([]);
  const [metaLoading, setMetaLoading] = useState(true);

  const inputRef = useRef(null);

  /* Muat master indikator + daftar tahun sekali untuk membangun template & ringkasan. */
  useEffect(() => {
    let aktif = true;
    (async () => {
      try {
        const [masterRes, tahunRes] = await Promise.all([api.get('/indikator/master'), api.get('/tahun')]);
        if (!aktif) return;
        setMaster(masterRes.data.data || []);
        setTahunList((tahunRes.data.data || []).slice().sort((a, b) => a.tahun - b.tahun));
      } catch (err) {
        if (aktif) setError(getErrorMessage(err));
      } finally {
        if (aktif) setMetaLoading(false);
      }
    })();
    return () => {
      aktif = false;
    };
  }, []);

  const kategoriDipilih = KATEGORI_TEMPLATE.find((k) => k.slug === kategori) || KATEGORI_TEMPLATE[0];
  const kategoriData = master.filter((kat) => kategori === 'semua' || kat.slug === kategori);
  const jumlahIndikator = kategoriData.reduce((total, kat) => total + (kat.subIndikator?.length || 0), 0);
  const rentangTahun = tahunList.length
    ? `${tahunList[0].tahun}–${tahunList[tahunList.length - 1].tahun}`
    : '—';
  const sufiksNama = kategori === 'semua' ? 'semua-kategori' : kategori;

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

  /* Bangun satu baris template per indikator untuk setiap tahun pada rentang tahun. */
  function buatBarisTemplate() {
    const tahunDipakai = tahunList.length ? tahunList.map((t) => t.tahun) : [''];
    const baris = [];

    kategoriData.forEach((kat) => {
      (kat.subIndikator || []).forEach((sub) => {
        tahunDipakai.forEach((tahun) => {
          baris.push({
            kategori_slug: kat.slug,
            kategori: kat.nama_kategori,
            nama_indikator: sub.nama_indikator,
            satuan: sub.satuan || '',
            kelompok: sub.kelompok || '',
            tahun,
            nilai: '',
            triwulan: 'Tahunan',
            deskripsi_singkat: sub.deskripsi_singkat || '',
          });
        });
      });
    });

    return baris;
  }

  function pastikanDataSiap() {
    if (metaLoading) {
      setError('Daftar indikator masih dimuat. Coba lagi sebentar.');
      return false;
    }
    if (jumlahIndikator === 0) {
      setError('Kategori yang dipilih belum memiliki indikator.');
      return false;
    }
    return true;
  }

  /* Unduh template .xlsx sesuai kategori & rentang tahun yang dipilih. */
  async function unduhTemplateXlsx() {
    if (!pastikanDataSiap()) return;
    setError('');
    setTemplateLoading(true);
    try {
      const baris = buatBarisTemplate();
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

      baris.forEach((row) => sheet.addRow(row));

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
      unduhBlob(blob, `template-import-${sufiksNama}.xlsx`);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setTemplateLoading(false);
    }
  }

  /* Unduh template .csv (kolom & rentang tahun sama dengan versi .xlsx). */
  function unduhTemplateCsv() {
    if (!pastikanDataSiap()) return;
    setError('');
    const csv = `\uFEFF${rowsToCsv(buatBarisTemplate())}`;
    unduhBlob(new Blob([csv], { type: 'text/csv;charset=utf-8' }), `template-import-${sufiksNama}.csv`);
  }

  async function unggah() {
    if (!file) return;
    setUploading(true);
    setError('');
    setHasil(null);
    try {
      const form = new FormData();
      form.append('file', file);
      if (kategori !== 'semua') form.append('kategori_default', kategori);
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

  return (
    <div className="admin-page admin-page-loose">
      <header className="admin-page-head">
        <div>
          <h2>Import &amp; Template Data</h2>
        </div>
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
        <h3 className="admin-card-title">
          <LayoutTemplate size={17} />
          Pilih Kategori Template
        </h3>

        <div className="pill-scroll">
          <div className="segmented" role="group" aria-label="Pilih kategori template">
            {KATEGORI_TEMPLATE.map((opsi) => (
              <button
                key={opsi.slug}
                type="button"
                className={kategori === opsi.slug ? 'is-active' : ''}
                onClick={() => setKategori(opsi.slug)}
              >
                {opsi.label}
              </button>
            ))}
          </div>
        </div>

        <div className="template-meta">
          <span>
            Kategori terpilih: <strong>{kategoriDipilih.label}</strong>
          </span>
          <span>
            Jumlah indikator: <strong>{metaLoading ? '…' : jumlahIndikator}</strong>
          </span>
          <span>
            Rentang tahun: <strong>{rentangTahun}</strong>
          </span>
        </div>

        <div className="admin-card-actions">
          <button type="button" className="btn btn-primary" onClick={unduhTemplateXlsx} disabled={templateLoading}>
            {templateLoading ? <span className="spinner" /> : <Download size={16} />}
            Download Template (.xlsx)
          </button>
          <button type="button" className="btn btn-ghost" onClick={unduhTemplateCsv} disabled={templateLoading}>
            <Download size={16} />
            Download Template (.csv)
          </button>
        </div>
      </div>

      <div className="card admin-card">
        <h3 className="admin-card-title">
          <Upload size={17} />
          Import Data Excel / CSV
        </h3>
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

        {kategori !== 'semua' && (
          <p className="muted" style={{ marginTop: 12 }}>
            Baris tanpa <code>kategori_slug</code> akan memakai kategori default:{' '}
            <strong>{kategoriDipilih.label}</strong>.
          </p>
        )}

        <div className="admin-card-actions">
          <button type="button" className="btn btn-primary" onClick={unggah} disabled={!file || uploading}>
            {uploading ? <span className="spinner" /> : <Upload size={16} />}
            {uploading ? 'Mengimpor…' : 'Mulai Import'}
          </button>
        </div>
      </div>

      <div className="card admin-card">
        <h3 className="admin-card-title">Panduan Template &amp; Format Kolom</h3>
        <p className="muted">
          Template berisi seluruh indikator kategori terpilih untuk setiap tahun pada rentang tahun yang tersedia.
          Cukup isi kolom <code>nilai</code>, lalu unggah kembali berkas tersebut.
        </p>
        <p className="muted" style={{ marginTop: 8 }}>
          Baris pertama wajib berisi header. Kolom wajib: <code>kategori_slug</code>, <code>nama_indikator</code>,{' '}
          <code>tahun</code>, <code>nilai</code>. Kolom opsional: <code>triwulan</code> (default Tahunan),{' '}
          <code>satuan</code>, <code>kelompok</code>, <code>deskripsi_singkat</code>.
        </p>
        <p className="muted" style={{ marginTop: 8 }}>
          Untuk kategori <strong>PDRB Triwulanan</strong>, sesuaikan kolom <code>triwulan</code> menjadi{' '}
          <code>Q1</code>–<code>Q4</code> (bukan Tahunan). Indikator dan tahun yang belum ada akan dibuat otomatis.
          Nilai kosong atau tanda <code>-</code> disimpan sebagai tanpa data (bukan 0).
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
