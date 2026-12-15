import mysql from 'mysql2/promise';
import dotenv from 'dotenv';

dotenv.config();

// Deteksi mode SSL (diperlukan untuk TiDB Cloud Serverless).
const useSSL = process.env.DB_SSL === 'true';

/**
 * Connection pool MySQL.
 * Mendukung MySQL lokal (DB_SSL=false) dan TiDB Cloud Serverless (DB_SSL=true).
 *
 * Catatan keamanan: seluruh query aplikasi WAJIB memakai parameterized query
 * (placeholder `?`) melalui pool.execute() untuk mencegah SQL Injection.
 */
export const pool = mysql.createPool({
  host: process.env.DB_HOST || 'localhost',
  port: Number(process.env.DB_PORT || 3306),
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || '',
  database: process.env.DB_NAME || 'db_indikator_pembangunan',
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0,
  charset: 'utf8mb4_unicode_ci',
  timezone: 'local',
  // TiDB Cloud Serverless memaksa koneksi TLS 1.2+.
  // Saat rejectUnauthorized: true, sertifikat server harus terpercaya
  // (mis. dengan menambahkan CA resmi TiDB pada trust store sistem / NODE_EXTRA_CA_CERTS).
  ssl: useSSL
    ? { minVersion: 'TLSv1.2', rejectUnauthorized: true }
    : undefined,
});

/** Uji koneksi ke database saat startup. */
export async function testConnection() {
  const connection = await pool.getConnection();
  try {
    await connection.ping();
  } finally {
    connection.release();
  }
}

export default pool;
