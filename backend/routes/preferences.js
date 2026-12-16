import { Router } from 'express';
import { body } from 'express-validator';

import pool from '../config/db.js';
import { verifyToken } from '../middleware/auth.js';
import { validateRequest } from '../middleware/validate.js';

const router = Router();

const THEMES = ['light', 'dark'];

/**
 * GET /api/preferences  (PROTECTED JWT)
 * Ambil preferensi tema milik user yang sedang login.
 */
router.get('/preferences', verifyToken, async (req, res) => {
  try {
    const [rows] = await pool.execute(
      'SELECT theme_preference FROM users WHERE id = ? LIMIT 1',
      [req.user.id]
    );

    if (rows.length === 0) {
      return res.status(404).json({ message: 'User tidak ditemukan.' });
    }

    return res.json({
      data: { theme_preference: rows[0].theme_preference || 'light' },
    });
  } catch (error) {
    console.error('[preferences] get error:', error.message);
    return res.status(500).json({ message: 'Gagal memuat preferensi tema.' });
  }
});

/**
 * PUT /api/preferences  (PROTECTED JWT)
 * Simpan preferensi tema milik user yang sedang login.
 */
router.put(
  '/preferences',
  verifyToken,
  [
    body('theme_preference')
      .isIn(THEMES)
      .withMessage("Preferensi tema harus 'light' atau 'dark'."),
  ],
  validateRequest,
  async (req, res) => {
    const theme = req.body.theme_preference;

    try {
      const [rows] = await pool.execute('SELECT id FROM users WHERE id = ? LIMIT 1', [req.user.id]);
      if (rows.length === 0) {
        return res.status(404).json({ message: 'User tidak ditemukan.' });
      }

      await pool.execute('UPDATE users SET theme_preference = ? WHERE id = ?', [
        theme,
        req.user.id,
      ]);

      return res.json({
        message: 'Preferensi tema berhasil disimpan.',
        data: { theme_preference: theme },
      });
    } catch (error) {
      console.error('[preferences] update error:', error.message);
      return res.status(500).json({ message: 'Gagal menyimpan preferensi tema.' });
    }
  }
);

export default router;
