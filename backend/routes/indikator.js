import { Router } from 'express';
import { body, param } from 'express-validator';

import pool from '../config/db.js';
import { verifyToken } from '../middleware/auth.js';
import { validateRequest } from '../middleware/validate.js';
import { recordAudit } from '../utils/audit.js';
import { sanitizeText, getClientIp } from '../utils/sanitize.js';

const router = Router();

const TRIWULAN = ['Tahunan', 'Q1', 'Q2', 'Q3', 'Q4'];
const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/**
 * GET /api/indikator/master  (PROTECTED JWT)
 * Seluruh kategori beserta sub-indikator-nya (master data 8 kategori / 67 indikator).
 * Dipakai untuk membangun template Excel & filter pada panel admin.
 * WAJIB didaftarkan sebelum rute "/indikator/:slug" agar "master" tidak dianggap slug.
 */
router.get('/indikator/master', verifyToken, async (_req, res) => {
  try {
    const [kategoriRows] = await pool.execute(
      'SELECT id, slug, nama_kategori, penjelasan, urutan FROM kategori_indikator ORDER BY urutan ASC, id ASC'
    );
    const [subRows] = await pool.execute(
      `SELECT id, kategori_id, nama_indikator, deskripsi_singkat, satuan, kelompok, urutan
         FROM sub_indikator
        ORDER BY kategori_id ASC, urutan ASC, id ASC`
    );

    const data = kategoriRows.map((kategori) => ({
      ...kategori,
      subIndikator: subRows.filter((sub) => sub.kategori_id === kategori.id),
    }));

    return res.json({ data });
  } catch (error) {
    console.error('[indikator] master error:', error.message);
    return res.status(500).json({ message: 'Gagal memuat master indikator.' });
  }
});

/**
 * GET /api/indikator/:slug  (PUBLIK, read-only)
 * Mengembalikan detail kategori: penjelasan, tahun aktif, daftar tahun,
 * sub-indikator, dan seluruh nilai indikator.
 */
router.get(
  '/indikator/:slug',
  [
    param('slug')
      .trim()
      .matches(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
      .withMessage('Slug kategori tidak valid.')
      .isLength({ max: 100 }),
  ],
  validateRequest,
  async (req, res) => {
    const { slug } = req.params;
    try {
      const [kategoriRows] = await pool.execute(
        'SELECT id, slug, nama_kategori, penjelasan, urutan FROM kategori_indikator WHERE slug = ? LIMIT 1',
        [slug]
      );
      const kategori = kategoriRows[0];
      if (!kategori) {
        return res.status(404).json({ message: 'Kategori indikator tidak ditemukan.' });
      }

      const [subIndikator] = await pool.execute(
        `SELECT id, nama_indikator, deskripsi_singkat, satuan, kelompok, urutan
           FROM sub_indikator
          WHERE kategori_id = ?
          ORDER BY urutan ASC, id ASC`,
        [kategori.id]
      );

      const [tahunList] = await pool.execute(
        'SELECT id, tahun, is_active FROM tahun_data ORDER BY tahun ASC'
      );

      const [tahunAktifRows] = await pool.execute(
        'SELECT id, tahun FROM tahun_data WHERE is_active = 1 ORDER BY tahun DESC LIMIT 1'
      );

      const [nilai] = await pool.execute(
        `SELECT n.sub_indikator_id, n.tahun_id, t.tahun, n.triwulan, n.nilai, n.updated_at
           FROM nilai_indikator n
           JOIN tahun_data t   ON t.id = n.tahun_id
           JOIN sub_indikator s ON s.id = n.sub_indikator_id
          WHERE s.kategori_id = ?
          ORDER BY t.tahun ASC, n.triwulan ASC, s.urutan ASC`,
        [kategori.id]
      );

      const terakhirDiperbarui = nilai.reduce(
        (acc, row) => (!acc || row.updated_at > acc ? row.updated_at : acc),
        null
      );

      return res.json({
        kategori,
        tahunAktif: tahunAktifRows[0] || null,
        tahunList,
        subIndikator,
        nilai,
        terakhirDiperbarui,
      });
    } catch (error) {
      console.error('[indikator] detail error:', error.message);
      return res.status(500).json({ message: 'Gagal memuat data indikator.' });
    }
  }
);

/**
 * PUT /api/indikator/nilai  (PROTECTED JWT)
 * Menyimpan nilai indikator (single sel atau bulk) via
 * INSERT ... ON DUPLICATE KEY UPDATE, lalu mencatat audit log.
 *
 * Body tunggal : { sub_indikator_id, tahun_id, triwulan?, nilai }
 * Body bulk    : { items: [ { sub_indikator_id, tahun_id, triwulan?, nilai }, ... ] }
 */
router.put(
  '/indikator/nilai',
  verifyToken,
  [
    body('items').optional().isArray({ min: 1, max: 500 }).withMessage('items harus berupa array (maks 500 baris).'),
    body('sub_indikator_id')
      .if(body('items').not().exists())
      .isInt({ min: 1 }).withMessage('sub_indikator_id tidak valid.'),
    body('tahun_id')
      .if(body('items').not().exists())
      .isInt({ min: 1 }).withMessage('tahun_id tidak valid.'),
    body('triwulan')
      .if(body('items').not().exists())
      .optional()
      .isIn(TRIWULAN).withMessage('Triwulan harus salah satu dari: Tahunan, Q1, Q2, Q3, Q4.'),
    body('nilai')
      .if(body('items').not().exists())
      .optional({ nullable: true })
      .custom((value) => {
        if (value === null || value === undefined || value === '') return true;
        const num = Number(value);
        if (!Number.isFinite(num)) throw new Error('Nilai harus berupa angka numerik atau kosong.');
        if (Math.abs(num) >= 1e13) throw new Error('Nilai melebihi batas maksimum 15 digit.');
        return true;
      }),
  ],
  validateRequest,
  async (req, res) => {
    const items = Array.isArray(req.body.items) ? req.body.items : [req.body];
    const ip = getClientIp(req);

    // 1) Normalisasi & validasi setiap baris.
    const normalized = [];
    for (const raw of items) {
      const subId = Number(raw?.sub_indikator_id);
      const tahunId = Number(raw?.tahun_id);
      const triwulan = TRIWULAN.includes(raw?.triwulan) ? raw.triwulan : 'Tahunan';

      if (!Number.isInteger(subId) || subId < 1 || !Number.isInteger(tahunId) || tahunId < 1) {
        return res.status(400).json({
          message: 'Setiap baris wajib memiliki sub_indikator_id dan tahun_id berupa bilangan bulat positif.',
        });
      }

      let nilai = null;
      const rawNilai = raw?.nilai;
      if (rawNilai !== null && rawNilai !== undefined && rawNilai !== '') {
        const num = Number(rawNilai);
        if (!Number.isFinite(num)) {
          return res.status(400).json({ message: 'Nilai harus berupa angka numerik atau kosong.' });
        }
        if (Math.abs(num) >= 1e13) {
          return res.status(400).json({ message: 'Nilai melebihi batas maksimum 15 digit.' });
        }
        nilai = Number(num.toFixed(4));
      }

      normalized.push({ subId, tahunId, triwulan, nilai });
    }

    try {
      // 2) Pastikan referensi sub_indikator & tahun valid (parameterized).
      const subIds = [...new Set(normalized.map((i) => i.subId))];
      const tahunIds = [...new Set(normalized.map((i) => i.tahunId))];

      const [subRows] = await pool.query(
        `SELECT id FROM sub_indikator WHERE id IN (${subIds.map(() => '?').join(',')})`,
        subIds
      );
      const [tahunRows] = await pool.query(
        `SELECT id FROM tahun_data WHERE id IN (${tahunIds.map(() => '?').join(',')})`,
        tahunIds
      );

      const validSub = new Set(subRows.map((r) => r.id));
      const validTahun = new Set(tahunRows.map((r) => r.id));

      const invalid = normalized.find((i) => !validSub.has(i.subId) || !validTahun.has(i.tahunId));
      if (invalid) {
        return res.status(400).json({
          message: 'Referensi sub_indikator_id atau tahun_id tidak ditemukan.',
        });
      }

      // 3) Upsert (parameterized, atomik via UNIQUE KEY).
      const connection = await pool.getConnection();
      try {
        await connection.beginTransaction();
        for (const item of normalized) {
          await connection.execute(
            `INSERT INTO nilai_indikator (sub_indikator_id, tahun_id, triwulan, nilai)
             VALUES (?, ?, ?, ?)
             ON DUPLICATE KEY UPDATE nilai = VALUES(nilai), updated_at = CURRENT_TIMESTAMP`,
            [item.subId, item.tahunId, item.triwulan, item.nilai]
          );
        }
        await connection.commit();
      } catch (err) {
        await connection.rollback();
        throw err;
      } finally {
        connection.release();
      }

      await recordAudit({
        userId: req.user.id,
        aksi: 'UPDATE_NILAI',
        detail: `Menyimpan ${normalized.length} nilai indikator (${normalized
          .map((i) => `sub:${i.subId}/th:${i.tahunId}/${i.triwulan}`)
          .slice(0, 20)
          .join(', ')})`,
        ip,
      });

      return res.json({
        message: `${normalized.length} nilai indikator berhasil disimpan.`,
        updated: normalized.length,
        savedAt: new Date().toISOString(),
      });
    } catch (error) {
      console.error('[indikator] simpan nilai error:', error.message);
      return res.status(500).json({ message: 'Gagal menyimpan nilai indikator.' });
    }
  }
);

/**
 * POST /api/sub-indikator  (PROTECTED JWT)
 * Menambah sub-indikator (indikator) baru pada sebuah kategori.
 *
 * Body: { kategori_slug, nama_indikator, satuan?, deskripsi_singkat?, urutan? }
 */
router.post(
  '/sub-indikator',
  verifyToken,
  [
    body('kategori_slug').trim().matches(SLUG_PATTERN).withMessage('kategori_slug tidak valid.'),
    body('nama_indikator')
      .trim()
      .isLength({ min: 1, max: 200 })
      .withMessage('Nama indikator wajib diisi (maks 200 karakter).'),
    body('satuan').optional({ nullable: true }).isString().isLength({ max: 50 }),
    body('deskripsi_singkat').optional({ nullable: true }).isString().isLength({ max: 255 }),
    body('kelompok').optional({ nullable: true }).isString().isLength({ max: 150 }),
    body('urutan').optional().isInt({ min: 0, max: 9999 }).withMessage('Urutan harus bilangan bulat.'),
  ],
  validateRequest,
  async (req, res) => {
    const slug = req.body.kategori_slug;
    const namaIndikator = sanitizeText(req.body.nama_indikator, 200);
    const satuan = req.body.satuan ? sanitizeText(req.body.satuan, 50) : null;
    const deskripsi = req.body.deskripsi_singkat ? sanitizeText(req.body.deskripsi_singkat, 255) : null;
    const kelompok = req.body.kelompok ? sanitizeText(req.body.kelompok, 150) : null;

    if (!namaIndikator) {
      return res.status(400).json({ message: 'Nama indikator wajib diisi.' });
    }

    try {
      const [kat] = await pool.execute(
        'SELECT id FROM kategori_indikator WHERE slug = ? LIMIT 1',
        [slug]
      );
      if (kat.length === 0) {
        return res.status(404).json({ message: 'Kategori tidak ditemukan.' });
      }
      const kategoriId = kat[0].id;

      let urutan = req.body.urutan !== undefined ? Number(req.body.urutan) : null;
      if (urutan === null) {
        const [maxRows] = await pool.execute(
          'SELECT COALESCE(MAX(urutan), 0) AS maxUrutan FROM sub_indikator WHERE kategori_id = ?',
          [kategoriId]
        );
        urutan = Number(maxRows[0].maxUrutan) + 1;
      }

      const [result] = await pool.execute(
        `INSERT INTO sub_indikator (kategori_id, nama_indikator, deskripsi_singkat, satuan, kelompok, urutan)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [kategoriId, namaIndikator, deskripsi, satuan, kelompok, urutan]
      );

      await recordAudit({
        userId: req.user.id,
        aksi: 'TAMBAH_INDIKATOR',
        detail: `Menambah indikator "${namaIndikator}" pada kategori ${slug}`,
        ip: getClientIp(req),
      });

      return res.status(201).json({
        message: 'Indikator berhasil ditambahkan.',
        data: {
          id: result.insertId,
          kategori_id: kategoriId,
          nama_indikator: namaIndikator,
          deskripsi_singkat: deskripsi,
          satuan,
          kelompok,
          urutan,
        },
      });
    } catch (error) {
      console.error('[indikator] tambah sub error:', error.message);
      return res.status(500).json({ message: 'Gagal menambahkan indikator.' });
    }
  }
);

/**
 * PUT /api/sub-indikator/:id  (PROTECTED JWT)
 * Memperbarui nama/satuan/deskripsi/kelompok/urutan sebuah indikator.
 */
router.put(
  '/sub-indikator/:id',
  verifyToken,
  [
    param('id').isInt({ min: 1 }).withMessage('ID indikator tidak valid.'),
    body('nama_indikator').optional().trim().isLength({ min: 1, max: 200 }),
    body('satuan').optional({ nullable: true }).isString().isLength({ max: 50 }),
    body('deskripsi_singkat').optional({ nullable: true }).isString().isLength({ max: 255 }),
    body('kelompok').optional({ nullable: true }).isString().isLength({ max: 150 }),
    body('urutan').optional().isInt({ min: 0, max: 9999 }).withMessage('Urutan harus bilangan bulat.'),
  ],
  validateRequest,
  async (req, res) => {
    const id = Number(req.params.id);

    try {
      const [rows] = await pool.execute(
        'SELECT id, nama_indikator, deskripsi_singkat, satuan, kelompok, urutan FROM sub_indikator WHERE id = ? LIMIT 1',
        [id]
      );
      if (rows.length === 0) {
        return res.status(404).json({ message: 'Indikator tidak ditemukan.' });
      }
      const current = rows[0];

      const nama =
        req.body.nama_indikator !== undefined
          ? sanitizeText(req.body.nama_indikator, 200)
          : current.nama_indikator;
      const satuan =
        req.body.satuan !== undefined
          ? (req.body.satuan ? sanitizeText(req.body.satuan, 50) : null)
          : current.satuan;
      const deskripsi =
        req.body.deskripsi_singkat !== undefined
          ? (req.body.deskripsi_singkat ? sanitizeText(req.body.deskripsi_singkat, 255) : null)
          : current.deskripsi_singkat;
      const kelompok =
        req.body.kelompok !== undefined
          ? (req.body.kelompok ? sanitizeText(req.body.kelompok, 150) : null)
          : current.kelompok;
      const urutan = req.body.urutan !== undefined ? Number(req.body.urutan) : current.urutan;

      if (!nama) {
        return res.status(400).json({ message: 'Nama indikator tidak boleh kosong.' });
      }

      await pool.execute(
        'UPDATE sub_indikator SET nama_indikator = ?, deskripsi_singkat = ?, satuan = ?, kelompok = ?, urutan = ? WHERE id = ?',
        [nama, deskripsi, satuan, kelompok, urutan, id]
      );

      await recordAudit({
        userId: req.user.id,
        aksi: 'UPDATE_INDIKATOR',
        detail: `Memperbarui indikator #${id} menjadi "${nama}"`,
        ip: getClientIp(req),
      });

      return res.json({
        message: 'Indikator berhasil diperbarui.',
        data: { id, nama_indikator: nama, deskripsi_singkat: deskripsi, satuan, kelompok, urutan },
      });
    } catch (error) {
      console.error('[indikator] ubah sub error:', error.message);
      return res.status(500).json({ message: 'Gagal memperbarui indikator.' });
    }
  }
);

/**
 * DELETE /api/sub-indikator/:id  (PROTECTED JWT)
 * Menghapus indikator beserta seluruh nilai terkait (ON DELETE CASCADE).
 */
router.delete(
  '/sub-indikator/:id',
  verifyToken,
  [param('id').isInt({ min: 1 }).withMessage('ID indikator tidak valid.')],
  validateRequest,
  async (req, res) => {
    const id = Number(req.params.id);

    try {
      const [rows] = await pool.execute(
        'SELECT nama_indikator FROM sub_indikator WHERE id = ? LIMIT 1',
        [id]
      );
      if (rows.length === 0) {
        return res.status(404).json({ message: 'Indikator tidak ditemukan.' });
      }

      await pool.execute('DELETE FROM sub_indikator WHERE id = ?', [id]);

      await recordAudit({
        userId: req.user.id,
        aksi: 'HAPUS_INDIKATOR',
        detail: `Menghapus indikator "${rows[0].nama_indikator}" (#${id})`,
        ip: getClientIp(req),
      });

      return res.json({ message: `Indikator "${rows[0].nama_indikator}" berhasil dihapus.` });
    } catch (error) {
      console.error('[indikator] hapus sub error:', error.message);
      return res.status(500).json({ message: 'Gagal menghapus indikator.' });
    }
  }
);

export default router;
