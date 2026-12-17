import { Router } from 'express';

import pool from '../config/db.js';
import { verifyToken } from '../middleware/auth.js';
import { recordAudit } from '../utils/audit.js';
import { getClientIp } from '../utils/sanitize.js';

const router = Router();

const VERSI_BACKUP = '1.0.0';

// Batas aman jumlah baris nilai yang boleh dipulihkan dalam sekali restore.
const MAX_RESTORE_NILAI = 200000;
// Ukuran potongan bulk insert agar query tidak terlalu panjang.
const INSERT_CHUNK = 400;

/** Bulk insert sederhana (dipakai saat restore) dengan pemotongan per-chunk. */
async function batchInsert(connection, table, columns, rows) {
  if (rows.length === 0) return;
  const placeholdersSatuBaris = `(${columns.map(() => '?').join(', ')})`;

  for (let i = 0; i < rows.length; i += INSERT_CHUNK) {
    const slice = rows.slice(i, i + INSERT_CHUNK);
    const placeholders = slice.map(() => placeholdersSatuBaris).join(', ');
    await connection.execute(
      `INSERT INTO ${table} (${columns.join(', ')}) VALUES ${placeholders}`,
      slice.flat()
    );
  }
}

/**
 * GET /api/backup  (PROTECTED JWT)
 * Export seluruh data sebagai file JSON terproteksi login.
 * Kolom password pada tabel users TIDAK disertakan.
 */
router.get('/backup', verifyToken, async (req, res) => {
  try {
    const [users] = await pool.execute(
      'SELECT id, username, role, created_at FROM users ORDER BY id ASC'
    );
    const [kategori] = await pool.execute(
      'SELECT id, slug, nama_kategori, penjelasan, urutan FROM kategori_indikator ORDER BY urutan ASC'
    );
    const [subIndikator] = await pool.execute(
      `SELECT id, kategori_id, nama_indikator, deskripsi_singkat, satuan, kelompok, urutan
         FROM sub_indikator ORDER BY id ASC`
    );
    const [tahun] = await pool.execute(
      'SELECT id, tahun, is_active FROM tahun_data ORDER BY tahun ASC'
    );
    const [nilai] = await pool.execute(
      `SELECT id, sub_indikator_id, tahun_id, triwulan, nilai, updated_at
         FROM nilai_indikator ORDER BY id ASC`
    );
    const [panduan] = await pool.execute(
      `SELECT id, category, name, abbreviation, unit, description, formula, source, urutan
         FROM indicator_guides ORDER BY category ASC, urutan ASC, id ASC`
    );
    const [audit] = await pool.execute(
      `SELECT id, user_id, aksi, detail, ip_address, created_at
         FROM audit_logs ORDER BY id DESC LIMIT 2000`
    );

    const payload = {
      aplikasi: 'Dashboard Indikator Pembangunan Kota Pangkal Pinang',
      versi: VERSI_BACKUP,
      dieksporPada: new Date().toISOString(),
      dieksporOleh: { id: req.user.id, username: req.user.username, role: req.user.role },
      tabel: {
        users,
        kategori_indikator: kategori,
        sub_indikator: subIndikator,
        tahun_data: tahun,
        nilai_indikator: nilai,
        indicator_guides: panduan,
        audit_logs: audit,
      },
    };

    await recordAudit({
      userId: req.user.id,
      aksi: 'BACKUP',
      detail: `Export backup JSON (${nilai.length} nilai indikator)`,
      ip: getClientIp(req),
    });

    const stamp = new Date().toISOString().slice(0, 10);
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="backup-indikator-pangkalpinang-${stamp}.json"`
    );
    return res.send(JSON.stringify(payload, null, 2));
  } catch (error) {
    console.error('[backup] error:', error.message);
    return res.status(500).json({ message: 'Gagal membuat backup.' });
  }
});

/**
 * GET /api/backup/info  (PROTECTED JWT)
 * Ringkasan statistik isi database untuk ditampilkan pada halaman Backup & Restore.
 */
router.get('/backup/info', verifyToken, async (_req, res) => {
  try {
    const [[kategori]] = await pool.execute('SELECT COUNT(*) AS total FROM kategori_indikator');
    const [[indikator]] = await pool.execute('SELECT COUNT(*) AS total FROM sub_indikator');
    const [[panduan]] = await pool.execute('SELECT COUNT(*) AS total FROM indicator_guides');
    const [[users]] = await pool.execute('SELECT COUNT(*) AS total FROM users');
    const [[nilai]] = await pool.execute('SELECT COUNT(*) AS total FROM nilai_indikator');
    const [[tahun]] = await pool.execute(
      'SELECT COUNT(*) AS total, MIN(tahun) AS minimum, MAX(tahun) AS maksimum FROM tahun_data'
    );
    const [tahunAktifRows] = await pool.execute(
      'SELECT tahun FROM tahun_data WHERE is_active = 1 ORDER BY tahun DESC LIMIT 1'
    );
    const [[nilaiTerbaru]] = await pool.execute(
      'SELECT MAX(updated_at) AS terakhir FROM nilai_indikator'
    );

    return res.json({
      data: {
        versi: VERSI_BACKUP,
        kategori: kategori.total,
        indikator: indikator.total,
        panduan: panduan.total,
        users: users.total,
        nilai: nilai.total,
        tahun: {
          total: tahun.total,
          minimum: tahun.minimum,
          maksimum: tahun.maksimum,
          aktif: tahunAktifRows[0]?.tahun ?? null,
        },
        terakhirDiperbarui: nilaiTerbaru.terakhir ?? null,
        waktuServer: new Date().toISOString(),
      },
    });
  } catch (error) {
    console.error('[backup] info error:', error.message);
    return res.status(500).json({ message: 'Gagal memuat ringkasan backup.' });
  }
});

/**
 * POST /api/backup/restore  (PROTECTED JWT)
 * Memulihkan data dari berkas backup JSON.
 *
 * Aksi ini MENGGANTI seluruh data aktif: kategori, sub-indikator, tahun,
 * nilai indikator, dan panduan indikator. Tabel users TIDAK dipulihkan
 * (berkas backup tidak memuat hash password) dan audit log tetap dipertahankan.
 */
router.post('/backup/restore', verifyToken, async (req, res) => {
  const payload = req.body;
  const tabel = payload?.tabel;

  if (!payload || typeof payload !== 'object' || !tabel || typeof tabel !== 'object') {
    return res.status(400).json({
      message: 'Struktur berkas backup tidak valid. Objek "tabel" tidak ditemukan.',
    });
  }

  const kategori = tabel.kategori_indikator;
  const sub = tabel.sub_indikator;
  const tahun = tabel.tahun_data;
  const nilai = tabel.nilai_indikator;
  const panduan = Array.isArray(tabel.indicator_guides) ? tabel.indicator_guides : [];

  if (![kategori, sub, tahun, nilai].every(Array.isArray)) {
    return res.status(400).json({
      message:
        'Berkas backup tidak lengkap. Harus memuat tabel kategori_indikator, sub_indikator, tahun_data, dan nilai_indikator.',
    });
  }
  if (kategori.length === 0 || tahun.length === 0 || sub.length === 0) {
    return res.status(400).json({ message: 'Berkas backup kosong: kategori, indikator, atau tahun tidak boleh kosong.' });
  }
  if (nilai.length > MAX_RESTORE_NILAI) {
    return res.status(400).json({ message: `Jumlah nilai melebihi batas aman (${MAX_RESTORE_NILAI} baris).` });
  }

  const barisKategori = kategori.map((r) => [
    Number(r.id),
    String(r.slug ?? '').trim(),
    String(r.nama_kategori ?? '').trim(),
    r.penjelasan ?? null,
    Number(r.urutan ?? 0),
  ]);
  const barisSub = sub.map((r) => [
    Number(r.id),
    Number(r.kategori_id),
    String(r.nama_indikator ?? '').trim(),
    r.deskripsi_singkat ?? null,
    r.satuan ?? null,
    r.kelompok ?? null,
    Number(r.urutan ?? 0),
  ]);
  const barisTahun = tahun.map((r) => [Number(r.id), Number(r.tahun), r.is_active ? 1 : 0]);

  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();

    // Kosongkan data aktif (urut dari anak ke induk agar aman terhadap FK).
    await connection.execute('DELETE FROM nilai_indikator');
    await connection.execute('DELETE FROM sub_indikator');
    await connection.execute('DELETE FROM tahun_data');
    await connection.execute('DELETE FROM kategori_indikator');
    await connection.execute('DELETE FROM indicator_guides');

    await batchInsert(
      connection,
      'kategori_indikator',
      ['id', 'slug', 'nama_kategori', 'penjelasan', 'urutan'],
      barisKategori
    );
    await batchInsert(
      connection,
      'sub_indikator',
      ['id', 'kategori_id', 'nama_indikator', 'deskripsi_singkat', 'satuan', 'kelompok', 'urutan'],
      barisSub
    );
    await batchInsert(connection, 'tahun_data', ['id', 'tahun', 'is_active'], barisTahun);

    // Nilai indikator: id lama tidak dipakai ulang (tidak direferensikan tabel lain).
    const kosong = new Set(['', '-', '–', '—', 'n/a', 'na', 'null']);
    const barisNilai = nilai.map((r) => {
      const raw = r.nilai;
      let angka = null;
      if (raw !== null && raw !== undefined && !kosong.has(String(raw).trim().toLowerCase())) {
        const num = Number(raw);
        angka = Number.isFinite(num) ? Number(num.toFixed(4)) : null;
      }
      return [Number(r.sub_indikator_id), Number(r.tahun_id), r.triwulan || 'Tahunan', angka];
    });
    await batchInsert(
      connection,
      'nilai_indikator',
      ['sub_indikator_id', 'tahun_id', 'triwulan', 'nilai'],
      barisNilai
    );

    const barisPanduan = panduan.map((r, index) => [
      String(r.category ?? '').trim(),
      String(r.name ?? '').trim(),
      r.abbreviation ?? null,
      r.unit ?? null,
      r.description ?? null,
      r.formula ?? null,
      r.source ?? null,
      Number(r.urutan ?? index + 1),
    ]);
    await batchInsert(
      connection,
      'indicator_guides',
      ['category', 'name', 'abbreviation', 'unit', 'description', 'formula', 'source', 'urutan'],
      barisPanduan
    );

    await connection.commit();

    await recordAudit({
      userId: req.user.id,
      aksi: 'RESTORE',
      detail: `Restore backup JSON (${barisKategori.length} kategori, ${barisSub.length} indikator, ${barisTahun.length} tahun, ${barisNilai.length} nilai)`,
      ip: getClientIp(req),
    });

    return res.json({
      message: 'Data berhasil dipulihkan dari berkas backup.',
      data: {
        kategori: barisKategori.length,
        indikator: barisSub.length,
        tahun: barisTahun.length,
        nilai: barisNilai.length,
        panduan: barisPanduan.length,
      },
    });
  } catch (error) {
    await connection.rollback();
    console.error('[backup] restore error:', error.code || error.message);

    if (error.code === 'ER_NO_REFERENCED_ROW_2' || error.code === 'ER_ROW_IS_REFERENCED_2') {
      return res.status(400).json({
        message: 'Berkas backup tidak konsisten (referensi indikator/tahun tidak ditemukan). Tidak ada data yang diubah.',
      });
    }
    if (error.code === 'ER_DUP_ENTRY') {
      return res.status(400).json({
        message: 'Berkas backup mengandung data ganda. Tidak ada data yang diubah.',
      });
    }
    return res.status(500).json({ message: 'Gagal memulihkan data dari berkas backup. Tidak ada data yang diubah.' });
  } finally {
    connection.release();
  }
});

export default router;
