import pool from '../config/db.js';

/**
 * Mencatat setiap aksi perubahan data ke tabel audit_logs.
 * Kegagalan pencatatan log tidak boleh menggagalkan aksi utama.
 */
export async function recordAudit({ userId = null, aksi, detail = null, ip = null }) {
  try {
    await pool.execute(
      'INSERT INTO audit_logs (user_id, aksi, detail, ip_address) VALUES (?, ?, ?, ?)',
      [userId, aksi, detail, ip]
    );
  } catch (error) {
    console.error('[audit] Gagal mencatat audit log:', error.message);
  }
}
