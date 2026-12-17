import { Router } from 'express';
import multer from 'multer';
import ExcelJS from 'exceljs';

import pool from '../config/db.js';
import { verifyToken } from '../middleware/auth.js';
import { recordAudit } from '../utils/audit.js';
import { getClientIp } from '../utils/sanitize.js';
import { csvToObjects } from '../utils/csv.js';

const router = Router();

const MAX_FILE_SIZE = 2 * 1024 * 1024; // 2MB
const MAX_ROWS = 5000;
const TRIWULAN = ['Tahunan', 'Q1', 'Q2', 'Q3', 'Q4'];
const REQUIRED_COLUMNS = ['kategori_slug', 'nama_indikator', 'tahun', 'nilai'];
// Token pada kolom nilai yang dianggap "belum ada data" dan disimpan sebagai NULL.
const NULL_VALUE_TOKENS = new Set(['', '-', '–', '—', 'n/a', 'na', 'n.a.', 'null']);
const ALLOWED_EXT = /\.(csv|xlsx)$/i;

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_FILE_SIZE, files: 1 },
  fileFilter(_req, file, cb) {
    // Hanya izinkan ekstensi .csv atau .xlsx (validasi sebelum diproses).
    if (!ALLOWED_EXT.test(file.originalname)) {
      cb(new Error('ONLY_ALLOWED_EXT'));
      return;
    }
    cb(null, true);
  },
});

/** Wrapper multer agar error (ukuran/tipe file) dikembalikan sebagai JSON. */
function uploadSingleFile(req, res, next) {
  upload.single('file')(req, res, (err) => {
    if (!err) return next();
    if (err.code === 'LIMIT_FILE_SIZE') {
      return res.status(413).json({ message: 'Ukuran file melebihi batas maksimal 2MB.' });
    }
    if (err.message === 'ONLY_ALLOWED_EXT') {
      return res.status(400).json({ message: 'Tipe file tidak diizinkan. Hanya file .csv atau .xlsx yang diterima.' });
    }
    return res.status(400).json({ message: 'Gagal memproses unggahan file.' });
  });
}

/** Normalisasi nilai sel Excel (teks rumit, tanggal, angka) menjadi string. */
function normalizeCell(value) {
  if (value === null || value === undefined) return '';
  if (value instanceof Date) return value.toISOString();
  if (typeof value === 'object') {
    if (typeof value.text === 'string') return value.text;
    if (value.result !== undefined) return String(value.result);
    if (Array.isArray(value.richText)) return value.richText.map((t) => t.text).join('');
    return '';
  }
  return String(value);
}

/** Ubah worksheet pertama file .xlsx menjadi { headers, records } (mirip csvToObjects). */
async function xlsxToObjects(buffer) {
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(buffer);
  const sheet = workbook.worksheets[0];
  if (!sheet) return { headers: [], records: [] };

  const rows = [];
  sheet.eachRow({ includeEmpty: false }, (row) => {
    const cells = [];
    for (let c = 1; c <= sheet.columnCount; c += 1) {
      cells.push(normalizeCell(row.getCell(c).value));
    }
    rows.push(cells);
  });

  if (rows.length === 0) return { headers: [], records: [] };

  const headers = rows[0].map((h) => String(h).trim().toLowerCase());
  const records = rows.slice(1).map((cells) => {
    const obj = {};
    headers.forEach((header, index) => {
      obj[header] = (cells[index] ?? '').toString().trim();
    });
    return obj;
  });

  return { headers, records };
}

/**
 * POST /api/import-csv  (PROTECTED JWT)
 * Import nilai indikator dari file CSV atau XLSX (maks 2MB).
 *
 * Format kolom (baris pertama = header):
 *   kategori_slug, nama_indikator, tahun, nilai, triwulan?, satuan?, kelompok?, deskripsi_singkat?
 */
router.post('/import-csv', verifyToken, uploadSingleFile, async (req, res) => {
  if (!req.file || !req.file.buffer) {
    return res.status(400).json({ message: 'File (CSV/XLSX) wajib diunggah (field name: "file").' });
  }

  let headers;
  let records;
  try {
    if (/\.xlsx$/i.test(req.file.originalname)) {
      ({ headers, records } = await xlsxToObjects(req.file.buffer));
    } else {
      const text = req.file.buffer.toString('utf8').replace(/^\uFEFF/, '');
      ({ headers, records } = csvToObjects(text));
    }
  } catch (parseError) {
    console.error('[import] parse error:', parseError.message);
    return res.status(400).json({ message: 'Gagal membaca berkas. Pastikan format CSV/XLSX sesuai.' });
  }

  if (headers.length === 0 || records.length === 0) {
    return res.status(400).json({ message: 'Berkas kosong atau tidak memiliki data.' });
  }

  const missing = REQUIRED_COLUMNS.filter((col) => !headers.includes(col));
  if (missing.length > 0) {
    return res.status(400).json({
      message: `Kolom wajib tidak ditemukan: ${missing.join(', ')}.`,
      kolomDitemukan: headers,
    });
  }

  if (records.length > MAX_ROWS) {
    return res.status(400).json({ message: `Jumlah baris melebihi batas maksimal ${MAX_ROWS} baris.` });
  }

  const ip = getClientIp(req);
  // Kategori default (dari pemilih "Pilih Kategori Template") dipakai saat
  // kolom kategori_slug pada sebuah baris dikosongkan.
  const slugDefault =
    typeof req.body?.kategori_default === 'string'
      ? req.body.kategori_default.trim().toLowerCase()
      : '';
  const kategoriCache = new Map();
  const subCache = new Map();
  const tahunCache = new Map();
  const errors = [];
  let berhasil = 0;

  const connection = await pool.getConnection();
  try {
    // Muat cache awal.
    const [kategoriRows] = await connection.execute('SELECT id, slug FROM kategori_indikator');
    kategoriRows.forEach((r) => kategoriCache.set(r.slug, r.id));

    const [tahunRows] = await connection.execute('SELECT id, tahun FROM tahun_data');
    tahunRows.forEach((r) => tahunCache.set(Number(r.tahun), r.id));

    const [subRows] = await connection.execute('SELECT id, kategori_id, nama_indikator FROM sub_indikator');
    subRows.forEach((r) => subCache.set(`${r.kategori_id}::${r.nama_indikator.toLowerCase()}`, r.id));

    await connection.beginTransaction();

    for (let i = 0; i < records.length; i += 1) {
      const row = records[i];
      const lineNo = i + 2; // +2 => sesuai nomor baris pada file (header = baris 1)

      try {
        const slug = (row.kategori_slug || '').trim().toLowerCase() || slugDefault;
        const namaIndikator = (row.nama_indikator || '').trim();
        const tahun = Number((row.tahun || '').toString().trim());
        const triwulanRaw = (row.triwulan || 'Tahunan').trim();
        const triwulan = TRIWULAN.includes(
          triwulanRaw.charAt(0).toUpperCase() + triwulanRaw.slice(1).toLowerCase()
        )
          ? triwulanRaw.charAt(0).toUpperCase() + triwulanRaw.slice(1).toLowerCase()
          : 'Tahunan';

        if (!slug || !namaIndikator || !Number.isInteger(tahun)) {
          throw new Error('kategori_slug, nama_indikator, dan tahun wajib diisi dengan benar');
        }

        const kategoriId = kategoriCache.get(slug);
        if (!kategoriId) throw new Error(`kategori_slug "${slug}" tidak ditemukan`);

        // Sub-indikator: cari atau buat baru.
        const subKey = `${kategoriId}::${namaIndikator.toLowerCase()}`;
        let subId = subCache.get(subKey);
        if (!subId) {
          const [ins] = await connection.execute(
            `INSERT INTO sub_indikator (kategori_id, nama_indikator, deskripsi_singkat, satuan, kelompok, urutan)
             VALUES (?, ?, ?, ?, ?, ?)`,
            [
              kategoriId,
              namaIndikator,
              (row.deskripsi_singkat || '').trim() || null,
              (row.satuan || '').trim() || null,
              (row.kelompok || '').trim() || null,
              999,
            ]
          );
          subId = ins.insertId;
          subCache.set(subKey, subId);
        }

        // Tahun: cari atau buat baru.
        let tahunId = tahunCache.get(tahun);
        if (!tahunId) {
          const [ins] = await connection.execute(
            'INSERT INTO tahun_data (tahun, is_active) VALUES (?, 0)',
            [tahun]
          );
          tahunId = ins.insertId;
          tahunCache.set(tahun, tahunId);
        }

        // Nilai: kosong atau tanda "-" -> NULL (data belum rilis), selain itu wajib numerik.
        let nilai = null;
        const rawNilai = (row.nilai || '').toString().trim();
        if (!NULL_VALUE_TOKENS.has(rawNilai.toLowerCase())) {
          const num = Number(rawNilai);
          if (!Number.isFinite(num)) throw new Error(`nilai "${rawNilai}" bukan angka`);
          if (Math.abs(num) >= 1e13) throw new Error('nilai melebihi batas maksimum 15 digit');
          nilai = Number(num.toFixed(4));
        }

        await connection.execute(
          `INSERT INTO nilai_indikator (sub_indikator_id, tahun_id, triwulan, nilai)
           VALUES (?, ?, ?, ?)
           ON DUPLICATE KEY UPDATE nilai = VALUES(nilai), updated_at = CURRENT_TIMESTAMP`,
          [subId, tahunId, triwulan, nilai]
        );
        berhasil += 1;
      } catch (rowError) {
        errors.push({ baris: lineNo, pesan: rowError.message });
      }
    }

    await connection.commit();
  } catch (error) {
    await connection.rollback();
    console.error('[import-csv] error:', error.message);
    return res.status(500).json({ message: 'Gagal memproses import.' });
  } finally {
    connection.release();
  }

  await recordAudit({
    userId: req.user.id,
    aksi: 'IMPORT_CSV',
    detail: `Import data "${req.file.originalname}" - berhasil: ${berhasil}, gagal: ${errors.length}`,
    ip,
  });

  return res.json({
    message: `Import selesai. ${berhasil} baris berhasil, ${errors.length} baris gagal.`,
    total: records.length,
    berhasil,
    gagal: errors.length,
    errors: errors.slice(0, 50),
  });
});

export default router;
