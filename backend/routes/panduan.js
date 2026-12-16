import { Router } from 'express';
import { body, param } from 'express-validator';

import pool from '../config/db.js';
import { verifyToken } from '../middleware/auth.js';
import { validateRequest } from '../middleware/validate.js';
import { recordAudit } from '../utils/audit.js';
import { sanitizeText, getClientIp } from '../utils/sanitize.js';

const router = Router();

const LIMITS = {
  category: 100,
  name: 200,
  abbreviation: 50,
  unit: 50,
  description: 5000,
  formula: 500,
  source: 255,
};

/** Bersihkan teks bebas -> string aman. */
function clean(value, max) {
  return sanitizeText(value === undefined || value === null ? '' : String(value), max);
}

/** Bersihkan teks opsional -> null bila kosong. */
function cleanOptional(value, max) {
  const text = clean(value, max);
  return text.length > 0 ? text : null;
}

/** Normalisasi body menjadi baris siap-simpan. */
function normalize(input) {
  const urutanRaw = Number(input.urutan);
  return {
    category: clean(input.category, LIMITS.category),
    name: clean(input.name, LIMITS.name),
    abbreviation: cleanOptional(input.abbreviation, LIMITS.abbreviation),
    unit: cleanOptional(input.unit, LIMITS.unit),
    description: cleanOptional(input.description, LIMITS.description),
    formula: cleanOptional(input.formula, LIMITS.formula),
    source: cleanOptional(input.source, LIMITS.source),
    urutan: Number.isFinite(urutanRaw) && urutanRaw >= 0 ? Math.trunc(urutanRaw) : 0,
  };
}

/** Aturan validasi untuk create & update panduan. */
const guideRules = [
  body('category')
    .trim()
    .notEmpty()
    .withMessage('Kategori wajib diisi.')
    .isLength({ max: LIMITS.category })
    .withMessage('Kategori maksimal 100 karakter.'),
  body('name')
    .trim()
    .notEmpty()
    .withMessage('Nama indikator wajib diisi.')
    .isLength({ max: LIMITS.name })
    .withMessage('Nama indikator maksimal 200 karakter.'),
  body('abbreviation')
    .optional({ nullable: true })
    .isLength({ max: LIMITS.abbreviation })
    .withMessage('Singkatan maksimal 50 karakter.'),
  body('unit')
    .optional({ nullable: true })
    .isLength({ max: LIMITS.unit })
    .withMessage('Satuan maksimal 50 karakter.'),
  body('description')
    .optional({ nullable: true })
    .isLength({ max: LIMITS.description })
    .withMessage('Deskripsi maksimal 5.000 karakter.'),
  body('formula')
    .optional({ nullable: true })
    .isLength({ max: LIMITS.formula })
    .withMessage('Formula maksimal 500 karakter.'),
  body('source')
    .optional({ nullable: true })
    .isLength({ max: LIMITS.source })
    .withMessage('Sumber maksimal 255 karakter.'),
  body('urutan')
    .optional()
    .isInt({ min: 0, max: 9999 })
    .withMessage('Urutan harus berupa angka 0-9999.'),
];

const SELECT_LIST = `
  SELECT g.id, g.category, g.name, g.abbreviation, g.unit, g.description,
         g.formula, g.source, g.urutan, g.updated_at,
         k.nama_kategori
    FROM indicator_guides g
    LEFT JOIN kategori_indikator k ON k.slug = g.category
   ORDER BY g.category ASC, g.urutan ASC, g.id ASC`;

const COLUMNS =
  'category, name, abbreviation, unit, description, formula, source, urutan';

/**
 * GET /api/panduan  (PUBLIK, read-only)
 * Seluruh metadata panduan indikator beserta nama kategorinya.
 */
router.get('/panduan', async (_req, res) => {
  try {
    const [rows] = await pool.execute(SELECT_LIST);
    return res.json({ data: rows });
  } catch (error) {
    console.error('[panduan] list error:', error.message);
    return res.status(500).json({ message: 'Gagal memuat panduan indikator.' });
  }
});

/**
 * POST /api/panduan  (PROTECTED JWT)
 * Menambahkan satu panduan indikator baru.
 */
router.post('/panduan', verifyToken, guideRules, validateRequest, async (req, res) => {
  const payload = normalize(req.body);
  try {
    const [result] = await pool.execute(
      `INSERT INTO indicator_guides (${COLUMNS}) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        payload.category,
        payload.name,
        payload.abbreviation,
        payload.unit,
        payload.description,
        payload.formula,
        payload.source,
        payload.urutan,
      ]
    );

    await recordAudit({
      userId: req.user.id,
      aksi: 'TAMBAH_PANDUAN',
      detail: `Menambahkan panduan "${payload.name}" pada kategori "${payload.category}"`,
      ip: getClientIp(req),
    });

    return res.status(201).json({
      message: 'Panduan indikator berhasil ditambahkan.',
      data: { id: result.insertId, ...payload },
    });
  } catch (error) {
    console.error('[panduan] create error:', error.message);
    return res.status(500).json({ message: 'Gagal menambahkan panduan indikator.' });
  }
});

/**
 * PUT /api/panduan/:id  (PROTECTED JWT)
 * Memperbarui satu panduan indikator.
 */
router.put(
  '/panduan/:id',
  verifyToken,
  [param('id').isInt({ min: 1 }).withMessage('ID panduan tidak valid.'), ...guideRules],
  validateRequest,
  async (req, res) => {
    const id = Number(req.params.id);
    const payload = normalize(req.body);

    try {
      const [result] = await pool.execute(
        `UPDATE indicator_guides
            SET category = ?, name = ?, abbreviation = ?, unit = ?,
                description = ?, formula = ?, source = ?, urutan = ?
          WHERE id = ?`,
        [
          payload.category,
          payload.name,
          payload.abbreviation,
          payload.unit,
          payload.description,
          payload.formula,
          payload.source,
          payload.urutan,
          id,
        ]
      );

      if (result.affectedRows === 0) {
        return res.status(404).json({ message: 'Panduan indikator tidak ditemukan.' });
      }

      await recordAudit({
        userId: req.user.id,
        aksi: 'UBAH_PANDUAN',
        detail: `Memperbarui panduan #${id} "${payload.name}"`,
        ip: getClientIp(req),
      });

      return res.json({
        message: 'Panduan indikator berhasil diperbarui.',
        data: { id, ...payload },
      });
    } catch (error) {
      console.error('[panduan] update error:', error.message);
      return res.status(500).json({ message: 'Gagal memperbarui panduan indikator.' });
    }
  }
);

/**
 * DELETE /api/panduan/:id  (PROTECTED JWT)
 * Menghapus satu panduan indikator.
 */
router.delete(
  '/panduan/:id',
  verifyToken,
  [param('id').isInt({ min: 1 }).withMessage('ID panduan tidak valid.')],
  validateRequest,
  async (req, res) => {
    const id = Number(req.params.id);

    try {
      const [rows] = await pool.execute(
        'SELECT name FROM indicator_guides WHERE id = ? LIMIT 1',
        [id]
      );
      if (rows.length === 0) {
        return res.status(404).json({ message: 'Panduan indikator tidak ditemukan.' });
      }

      await pool.execute('DELETE FROM indicator_guides WHERE id = ?', [id]);

      await recordAudit({
        userId: req.user.id,
        aksi: 'HAPUS_PANDUAN',
        detail: `Menghapus panduan "${rows[0].name}" (#${id})`,
        ip: getClientIp(req),
      });

      return res.json({ message: 'Panduan indikator berhasil dihapus.' });
    } catch (error) {
      console.error('[panduan] delete error:', error.message);
      return res.status(500).json({ message: 'Gagal menghapus panduan indikator.' });
    }
  }
);

export default router;
