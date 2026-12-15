import { Router } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { body } from 'express-validator';

import pool from '../config/db.js';
import { validateRequest } from '../middleware/validate.js';
import { recordAudit } from '../utils/audit.js';
import { getClientIp } from '../utils/sanitize.js';

const router = Router();

// Hash dummy (dihitung sekali saat startup) untuk menyamakan waktu respons
// ketika username tidak ditemukan, mencegah user enumeration via timing attack.
const DUMMY_HASH = bcrypt.hashSync('dummy-password-timing-guard', 12);

/**
 * POST /api/auth/login
 * Login admin -> mengembalikan JWT (berlaku 8 jam) + mencatat audit log.
 * Dilindungi rate limit ketat (5 percobaan / 15 menit) di server.js.
 */
router.post(
  '/auth/login',
  [
    body('username')
      .trim()
      .notEmpty().withMessage('Username wajib diisi.')
      .isLength({ max: 50 }).withMessage('Username maksimal 50 karakter.'),
    body('password')
      .isString().withMessage('Password wajib berupa teks.')
      .notEmpty().withMessage('Password wajib diisi.')
      .isLength({ max: 200 }).withMessage('Password tidak valid.'),
  ],
  validateRequest,
  async (req, res) => {
    const ip = getClientIp(req);
    const { username, password } = req.body;

    try {
      const [rows] = await pool.execute(
        'SELECT id, username, password, role FROM users WHERE username = ? LIMIT 1',
        [username]
      );
      const user = rows[0];

      const passwordMatch = await bcrypt.compare(password, user ? user.password : DUMMY_HASH);

      if (!user || !passwordMatch) {
        await recordAudit({
          userId: user ? user.id : null,
          aksi: 'LOGIN_GAGAL',
          detail: `Percobaan login gagal untuk username: ${username}`,
          ip,
        });
        return res.status(401).json({ message: 'Username atau password salah.' });
      }

      const token = jwt.sign(
        { sub: user.id, username: user.username, role: user.role },
        process.env.JWT_SECRET,
        { expiresIn: process.env.JWT_EXPIRES_IN || '8h', issuer: 'dashboard-pkp', algorithm: 'HS256' }
      );

      await recordAudit({
        userId: user.id,
        aksi: 'LOGIN_SUKSES',
        detail: `Login berhasil: ${user.username}`,
        ip,
      });

      return res.json({
        message: 'Login berhasil.',
        token,
        expiresIn: 8 * 60 * 60,
        user: { id: user.id, username: user.username, role: user.role },
      });
    } catch (error) {
      console.error('[auth] login error:', error.message);
      return res.status(500).json({ message: 'Terjadi kesalahan pada server.' });
    }
  }
);

export default router;
