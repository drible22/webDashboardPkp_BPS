import { Router } from 'express';
import { body, param } from 'express-validator';

import pool from '../config/db.js';
import { verifyToken } from '../middleware/auth.js';
import { validateRequest } from '../middleware/validate.js';
import { recordAudit } from '../utils/audit.js';
import { getClientIp } from '../utils/sanitize.js';

const router = Router();

const TAHUN_MIN = 1900;
const TAHUN_MAX = 2200;

/** GET /api/tahun  (PROTECTED JWT) - daftar seluruh tahun. */
router.get('/tahun', verifyToken, async (_req, res) => {
  try {
    const [rows] = await pool.execute(
      'SELECT id, tahun, is_active FROM tahun_data ORDER BY tahun ASC'
    );
    return res.json({ data: rows });
  } catch (error) {
    console.error('[tahun] list error:', error.message);
    return res.status(500).json({ message: 'Gagal memuat daftar tahun.' });
  }
});

/** POST /api/tahun  (PROTECTED JWT) - tambah tahun baru. */
router.post(
  '/tahun',
  verifyToken,
  [
    body('tahun').isInt({ min: TAHUN_MIN, max: TAHUN_MAX }).withMessage(`Tahun harus antara ${TAHUN_MIN}-${TAHUN_MAX}.`),
    body('is_active').optional().isBoolean().withMessage('is_active harus true atau false.'),
  ],
  validateRequest,
  async (req, res) => {
    const tahun = Number(req.body.tahun);
    const isActive = req.body.is_active === true;

    try {
      const [exists] = await pool.execute('SELECT id FROM tahun_data WHERE tahun = ? LIMIT 1', [tahun]);
      if (exists.length > 0) {
        return res.status(409).json({ message: `Tahun ${tahun} sudah terdaftar.` });
      }

      const connection = await pool.getConnection();
      let insertedId;
      try {
        await connection.beginTransaction();
        if (isActive) {
          await connection.execute('UPDATE tahun_data SET is_active = 0 WHERE is_active = 1');
        }
        const [result] = await connection.execute(
          'INSERT INTO tahun_data (tahun, is_active) VALUES (?, ?)',
          [tahun, isActive ? 1 : 0]
        );
        insertedId = result.insertId;
        await connection.commit();
      } catch (err) {
        await connection.rollback();
        throw err;
      } finally {
        connection.release();
      }

      await recordAudit({
        userId: req.user.id,
        aksi: 'TAMBAH_TAHUN',
        detail: `Menambahkan tahun ${tahun} (aktif: ${isActive})`,
        ip: getClientIp(req),
      });

      return res.status(201).json({
        message: `Tahun ${tahun} berhasil ditambahkan.`,
        data: { id: insertedId, tahun, is_active: isActive ? 1 : 0 },
      });
    } catch (error) {
      console.error('[tahun] create error:', error.message);
      return res.status(500).json({ message: 'Gagal menambahkan tahun.' });
    }
  }
);

/** PUT /api/tahun/:id  (PROTECTED JWT) - ubah tahun / status aktif. */
router.put(
  '/tahun/:id',
  verifyToken,
  [
    param('id').isInt({ min: 1 }).withMessage('ID tahun tidak valid.'),
    body('tahun').optional().isInt({ min: TAHUN_MIN, max: TAHUN_MAX }).withMessage(`Tahun harus antara ${TAHUN_MIN}-${TAHUN_MAX}.`),
    body('is_active').optional().isBoolean().withMessage('is_active harus true atau false.'),
  ],
  validateRequest,
  async (req, res) => {
    const id = Number(req.params.id);
    const { tahun, is_active: isActive } = req.body;

    try {
      const [rows] = await pool.execute('SELECT id, tahun, is_active FROM tahun_data WHERE id = ? LIMIT 1', [id]);
      if (rows.length === 0) {
        return res.status(404).json({ message: 'Tahun tidak ditemukan.' });
      }

      const newTahun = tahun !== undefined ? Number(tahun) : rows[0].tahun;
      const newActive = isActive !== undefined ? (isActive === true ? 1 : 0) : rows[0].is_active;

      if (tahun !== undefined && Number(tahun) !== rows[0].tahun) {
        const [dup] = await pool.execute(
          'SELECT id FROM tahun_data WHERE tahun = ? AND id <> ? LIMIT 1',
          [Number(tahun), id]
        );
        if (dup.length > 0) {
          return res.status(409).json({ message: `Tahun ${tahun} sudah terdaftar.` });
        }
      }

      const connection = await pool.getConnection();
      try {
        await connection.beginTransaction();
        if (newActive === 1) {
          await connection.execute('UPDATE tahun_data SET is_active = 0 WHERE id <> ?', [id]);
        }
        await connection.execute(
          'UPDATE tahun_data SET tahun = ?, is_active = ? WHERE id = ?',
          [newTahun, newActive, id]
        );
        await connection.commit();
      } catch (err) {
        await connection.rollback();
        throw err;
      } finally {
        connection.release();
      }

      await recordAudit({
        userId: req.user.id,
        aksi: 'UBAH_TAHUN',
        detail: `Mengubah tahun id ${id} -> tahun ${newTahun} (aktif: ${newActive === 1})`,
        ip: getClientIp(req),
      });

      return res.json({ message: 'Data tahun berhasil diperbarui.', data: { id, tahun: newTahun, is_active: newActive } });
    } catch (error) {
      console.error('[tahun] update error:', error.message);
      return res.status(500).json({ message: 'Gagal memperbarui tahun.' });
    }
  }
);

/** DELETE /api/tahun/:id  (PROTECTED JWT) - hapus tahun beserta nilainya. */
router.delete(
  '/tahun/:id',
  verifyToken,
  [param('id').isInt({ min: 1 }).withMessage('ID tahun tidak valid.')],
  validateRequest,
  async (req, res) => {
    const id = Number(req.params.id);
    try {
      const [rows] = await pool.execute('SELECT id, tahun FROM tahun_data WHERE id = ? LIMIT 1', [id]);
      if (rows.length === 0) {
        return res.status(404).json({ message: 'Tahun tidak ditemukan.' });
      }

      await pool.execute('DELETE FROM tahun_data WHERE id = ?', [id]);

      await recordAudit({
        userId: req.user.id,
        aksi: 'HAPUS_TAHUN',
        detail: `Menghapus tahun ${rows[0].tahun} (id ${id}) beserta seluruh nilainya`,
        ip: getClientIp(req),
      });

      return res.json({ message: `Tahun ${rows[0].tahun} berhasil dihapus.` });
    } catch (error) {
      console.error('[tahun] delete error:', error.message);
      return res.status(500).json({ message: 'Gagal menghapus tahun.' });
    }
  }
);

export default router;
