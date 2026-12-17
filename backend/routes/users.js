import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { body, param } from 'express-validator';

import pool from '../config/db.js';
import { verifyToken, requireRole } from '../middleware/auth.js';
import { validateRequest } from '../middleware/validate.js';
import { recordAudit } from '../utils/audit.js';
import { getClientIp } from '../utils/sanitize.js';

const router = Router();

const BCRYPT_ROUNDS = 12;
const ROLES = ['admin', 'editor'];

/** Password kuat: min 8 karakter, mengandung huruf besar, kecil, angka, simbol. */
export const passwordRule = (field = 'password') =>
  body(field)
    .isString().withMessage('Password harus berupa teks.')
    .isLength({ min: 8, max: 200 }).withMessage('Password minimal 8 karakter.')
    .matches(/[a-z]/).withMessage('Password harus mengandung huruf kecil.')
    .matches(/[A-Z]/).withMessage('Password harus mengandung huruf besar.')
    .matches(/[0-9]/).withMessage('Password harus mengandung angka.')
    .matches(/[^A-Za-z0-9]/).withMessage('Password harus mengandung simbol.');

/**
 * PUT /api/users/me/password  (PROTECTED JWT)
 * Setiap user yang sudah login dapat mengubah password akunnya SENDIRI
 * dengan memverifikasi password lama. Minimal 6 karakter.
 */
router.put(
  '/users/me/password',
  verifyToken,
  [
    body('password_lama').isString().withMessage('Password lama harus berupa teks.')
      .notEmpty().withMessage('Password lama wajib diisi.'),
    body('password_baru').isString().withMessage('Password baru harus berupa teks.')
      .isLength({ min: 6, max: 200 }).withMessage('Password baru minimal 6 karakter.'),
    body('konfirmasi_password').optional({ nullable: true }).custom((value, { req }) => {
      if (value !== undefined && value !== null && value !== req.body.password_baru) {
        throw new Error('Konfirmasi password tidak cocok dengan password baru.');
      }
      return true;
    }),
  ],
  validateRequest,
  async (req, res) => {
    const passwordLama = req.body.password_lama;
    const passwordBaru = req.body.password_baru;

    try {
      const [rows] = await pool.execute(
        'SELECT id, username, password FROM users WHERE id = ? LIMIT 1',
        [req.user.id]
      );
      const akun = rows[0];
      if (!akun) {
        return res.status(404).json({ message: 'Akun tidak ditemukan.' });
      }
      if (passwordBaru === passwordLama) {
        return res.status(400).json({ message: 'Password baru harus berbeda dari password lama.' });
      }

      const cocok = await bcrypt.compare(passwordLama, akun.password);
      if (!cocok) {
        return res.status(400).json({ message: 'Password lama tidak sesuai.' });
      }

      const hash = await bcrypt.hash(passwordBaru, BCRYPT_ROUNDS);
      await pool.execute('UPDATE users SET password = ? WHERE id = ?', [hash, akun.id]);

      await recordAudit({
        userId: akun.id,
        aksi: 'UBAH_PASSWORD_SENDIRI',
        detail: `User "${akun.username}" memperbarui password akunnya sendiri`,
        ip: getClientIp(req),
      });

      return res.json({ message: 'Password berhasil diperbarui. Gunakan password baru pada login berikutnya.' });
    } catch (error) {
      console.error('[users] ubah password sendiri error:', error.message);
      return res.status(500).json({ message: 'Gagal memperbarui password.' });
    }
  }
);

/** GET /api/users  (PROTECTED JWT) - daftar user tanpa kolom password. */
router.get('/users', verifyToken, async (_req, res) => {
  try {
    const [rows] = await pool.execute(
      'SELECT id, username, role, created_at FROM users ORDER BY id ASC'
    );
    return res.json({ data: rows });
  } catch (error) {
    console.error('[users] list error:', error.message);
    return res.status(500).json({ message: 'Gagal memuat daftar user.' });
  }
});

/** POST /api/users  (PROTECTED JWT, admin) - tambah user baru. */
router.post(
  '/users',
  verifyToken,
  requireRole('admin'),
  [
    body('username')
      .trim()
      .matches(/^[a-zA-Z0-9._-]{3,50}$/)
      .withMessage('Username 3-50 karakter (huruf, angka, titik, garis bawah, strip).'),
    passwordRule('password'),
    body('role').optional().isIn(ROLES).withMessage("Role harus 'admin' atau 'editor'."),
  ],
  validateRequest,
  async (req, res) => {
    const username = req.body.username.trim();
    const role = ROLES.includes(req.body.role) ? req.body.role : 'editor';

    try {
      const [exists] = await pool.execute('SELECT id FROM users WHERE username = ? LIMIT 1', [username]);
      if (exists.length > 0) {
        return res.status(409).json({ message: 'Username sudah digunakan.' });
      }

      const hash = await bcrypt.hash(req.body.password, BCRYPT_ROUNDS);
      const [result] = await pool.execute(
        'INSERT INTO users (username, password, role) VALUES (?, ?, ?)',
        [username, hash, role]
      );

      await recordAudit({
        userId: req.user.id,
        aksi: 'TAMBAH_USER',
        detail: `Menambahkan user "${username}" dengan role ${role}`,
        ip: getClientIp(req),
      });

      return res.status(201).json({
        message: `User "${username}" berhasil ditambahkan.`,
        data: { id: result.insertId, username, role },
      });
    } catch (error) {
      console.error('[users] create error:', error.message);
      return res.status(500).json({ message: 'Gagal menambahkan user.' });
    }
  }
);

/** PUT /api/users/:id  (PROTECTED JWT, admin) - ubah role dan/atau password. */
router.put(
  '/users/:id',
  verifyToken,
  requireRole('admin'),
  [
    param('id').isInt({ min: 1 }).withMessage('ID user tidak valid.'),
    body('role').optional().isIn(ROLES).withMessage("Role harus 'admin' atau 'editor'."),
    body('password').optional({ nullable: true }).isString()
      .isLength({ min: 8, max: 200 }).withMessage('Password minimal 8 karakter.')
      .matches(/[a-z]/).withMessage('Password harus mengandung huruf kecil.')
      .matches(/[A-Z]/).withMessage('Password harus mengandung huruf besar.')
      .matches(/[0-9]/).withMessage('Password harus mengandung angka.')
      .matches(/[^A-Za-z0-9]/).withMessage('Password harus mengandung simbol.'),
  ],
  validateRequest,
  async (req, res) => {
    const id = Number(req.params.id);
    const { role, password } = req.body;

    try {
      const [rows] = await pool.execute('SELECT id, username, role FROM users WHERE id = ? LIMIT 1', [id]);
      if (rows.length === 0) {
        return res.status(404).json({ message: 'User tidak ditemukan.' });
      }
      const target = rows[0];

      if (role !== undefined && target.role === 'admin' && role !== 'admin') {
        const [adminCount] = await pool.execute(
          "SELECT COUNT(*) AS total FROM users WHERE role = 'admin'"
        );
        if (adminCount[0].total <= 1) {
          return res.status(400).json({ message: 'Tidak dapat mengubah role admin terakhir.' });
        }
      }

      const newRole = role !== undefined ? role : target.role;
      const fields = ['role = ?'];
      const values = [newRole];

      if (password) {
        fields.push('password = ?');
        values.push(await bcrypt.hash(password, BCRYPT_ROUNDS));
      }

      values.push(id);
      await pool.execute(`UPDATE users SET ${fields.join(', ')} WHERE id = ?`, values);

      await recordAudit({
        userId: req.user.id,
        aksi: 'UBAH_USER',
        detail: `Mengubah user "${target.username}"${password ? ' (password direset)' : ''} role -> ${newRole}`,
        ip: getClientIp(req),
      });

      return res.json({ message: 'Data user berhasil diperbarui.', data: { id, username: target.username, role: newRole } });
    } catch (error) {
      console.error('[users] update error:', error.message);
      return res.status(500).json({ message: 'Gagal memperbarui user.' });
    }
  }
);

/** DELETE /api/users/:id  (PROTECTED JWT, admin) - hapus user. */
router.delete(
  '/users/:id',
  verifyToken,
  requireRole('admin'),
  [param('id').isInt({ min: 1 }).withMessage('ID user tidak valid.')],
  validateRequest,
  async (req, res) => {
    const id = Number(req.params.id);

    if (id === req.user.id) {
      return res.status(400).json({ message: 'Anda tidak dapat menghapus akun Anda sendiri.' });
    }

    try {
      const [rows] = await pool.execute('SELECT id, username, role FROM users WHERE id = ? LIMIT 1', [id]);
      if (rows.length === 0) {
        return res.status(404).json({ message: 'User tidak ditemukan.' });
      }

      if (rows[0].role === 'admin') {
        const [adminCount] = await pool.execute("SELECT COUNT(*) AS total FROM users WHERE role = 'admin'");
        if (adminCount[0].total <= 1) {
          return res.status(400).json({ message: 'Tidak dapat menghapus admin terakhir.' });
        }
      }

      await pool.execute('DELETE FROM users WHERE id = ?', [id]);

      await recordAudit({
        userId: req.user.id,
        aksi: 'HAPUS_USER',
        detail: `Menghapus user "${rows[0].username}"`,
        ip: getClientIp(req),
      });

      return res.json({ message: `User "${rows[0].username}" berhasil dihapus.` });
    } catch (error) {
      console.error('[users] delete error:', error.message);
      return res.status(500).json({ message: 'Gagal menghapus user.' });
    }
  }
);

export default router;
