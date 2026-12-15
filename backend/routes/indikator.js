import { Router } from 'express';
import { body, param } from 'express-validator';

import pool from '../config/db.js';
import { verifyToken } from '../middleware/auth.js';
import { validateRequest } from '../middleware/validate.js';
import { recordAudit } from '../utils/audit.js';
import { getClientIp } from '../utils/sanitize.js';

const router = Router();

const TRIWULAN = ['Tahunan', 'Q1', 'Q2', 'Q3', 'Q4'];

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
        `SELECT id, nama_indikator, deskripsi_singkat, satuan, urutan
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
        nilai = Number(num.toFixed(2));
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

export default router;
