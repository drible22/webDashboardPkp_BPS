import { Router } from 'express';

import pool from '../config/db.js';
import { verifyToken } from '../middleware/auth.js';
import { recordAudit } from '../utils/audit.js';
import { getClientIp } from '../utils/sanitize.js';

const router = Router();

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
      `SELECT id, kategori_id, nama_indikator, deskripsi_singkat, satuan, urutan
         FROM sub_indikator ORDER BY id ASC`
    );
    const [tahun] = await pool.execute(
      'SELECT id, tahun, is_active FROM tahun_data ORDER BY tahun ASC'
    );
    const [nilai] = await pool.execute(
      `SELECT id, sub_indikator_id, tahun_id, triwulan, nilai, updated_at
         FROM nilai_indikator ORDER BY id ASC`
    );
    const [audit] = await pool.execute(
      `SELECT id, user_id, aksi, detail, ip_address, created_at
         FROM audit_logs ORDER BY id DESC LIMIT 2000`
    );

    const payload = {
      aplikasi: 'Dashboard Indikator Pembangunan',
      versi: '1.0.0',
      dieksporPada: new Date().toISOString(),
      dieksporOleh: { id: req.user.id, username: req.user.username, role: req.user.role },
      tabel: {
        users,
        kategori_indikator: kategori,
        sub_indikator: subIndikator,
        tahun_data: tahun,
        nilai_indikator: nilai,
        audit_logs: audit,
      },
    };

    await recordAudit({
      userId: req.user.id,
      aksi: 'BACKUP',
      detail: `Export backup JSON (${nilai.length} nilai indikator)`,
      ip: getClientIp(req),
    });

    const stamp = new Date().toISOString().replace(/[:.]/g, '-');
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="backup-indikator-${stamp}.json"`);
    return res.send(JSON.stringify(payload, null, 2));
  } catch (error) {
    console.error('[backup] error:', error.message);
    return res.status(500).json({ message: 'Gagal membuat backup.' });
  }
});

export default router;
