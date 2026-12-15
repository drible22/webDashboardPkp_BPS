import { Router } from 'express';
import { param, body } from 'express-validator';

import pool from '../config/db.js';
import { verifyToken } from '../middleware/auth.js';
import { validateRequest } from '../middleware/validate.js';
import { recordAudit } from '../utils/audit.js';
import { sanitizeText, getClientIp } from '../utils/sanitize.js';

const router = Router();

/**
 * GET /api/kategori  (PUBLIK, read-only)
 * Daftar 9 kategori indikator beserta penjelasannya.
 */
router.get('/kategori', async (_req, res) => {
  try {
    const [rows] = await pool.execute(
      `SELECT k.id, k.slug, k.nama_kategori, k.penjelasan, k.urutan,
              (SELECT COUNT(*) FROM sub_indikator s WHERE s.kategori_id = k.id) AS jumlah_sub
         FROM kategori_indikator k
        ORDER BY k.urutan ASC, k.id ASC`
    );
    return res.json({ data: rows });
  } catch (error) {
    console.error('[kategori] list error:', error.message);
    return res.status(500).json({ message: 'Gagal memuat daftar kategori.' });
  }
});

/**
 * PUT /api/kategori/:slug/penjelasan  (PROTECTED JWT)
 * Sanitasi teks lalu perbarui penjelasan indikator.
 */
router.put(
  '/kategori/:slug/penjelasan',
  verifyToken,
  [
    param('slug')
      .trim()
      .matches(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
      .withMessage('Slug kategori tidak valid.')
      .isLength({ max: 100 }),
    body('penjelasan')
      .optional({ nullable: true })
      .isString().withMessage('Penjelasan harus berupa teks.')
      .isLength({ max: 20000 }).withMessage('Penjelasan maksimal 20.000 karakter.'),
  ],
  validateRequest,
  async (req, res) => {
    const { slug } = req.params;
    const penjelasan = sanitizeText(req.body.penjelasan ?? '');

    try {
      const [result] = await pool.execute(
        'UPDATE kategori_indikator SET penjelasan = ? WHERE slug = ?',
        [penjelasan, slug]
      );

      if (result.affectedRows === 0) {
        return res.status(404).json({ message: 'Kategori tidak ditemukan.' });
      }

      await recordAudit({
        userId: req.user.id,
        aksi: 'UPDATE_PENJELASAN',
        detail: `Memperbarui penjelasan kategori "${slug}"`,
        ip: getClientIp(req),
      });

      return res.json({ message: 'Penjelasan berhasil diperbarui.', slug, penjelasan });
    } catch (error) {
      console.error('[kategori] update penjelasan error:', error.message);
      return res.status(500).json({ message: 'Gagal memperbarui penjelasan.' });
    }
  }
);

export default router;
