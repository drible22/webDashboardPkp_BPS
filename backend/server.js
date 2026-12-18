import 'dotenv/config';
import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import rateLimit from 'express-rate-limit';
import jwt from 'jsonwebtoken';

import { testConnection } from './config/db.js';
import authRoutes from './routes/auth.js';
import kategoriRoutes from './routes/kategori.js';
import indikatorRoutes from './routes/indikator.js';
import tahunRoutes from './routes/tahun.js';
import importCsvRoutes from './routes/importCsv.js';
import backupRoutes from './routes/backup.js';
import userRoutes from './routes/users.js';
import preferenceRoutes from './routes/preferences.js';
import panduanRoutes from './routes/panduan.js';
import ringkasanRoutes from './routes/ringkasan.js';

const app = express();
const PORT = Number(process.env.PORT || 5000);

// Di belakang reverse proxy (Laragon/nginx/Thunder Client) agar req.ip akurat.
app.set('trust proxy', 1);
app.disable('x-powered-by');

// ---------------------------------------------------------------------------
// 1. Helmet - mengamankan HTTP headers
// ---------------------------------------------------------------------------
app.use(
  helmet({
    crossOriginResourcePolicy: { policy: 'cross-origin' },
  })
);

// ---------------------------------------------------------------------------
// 2. CORS - hanya izinkan origin dari ALLOWED_ORIGIN
// ---------------------------------------------------------------------------
const allowedOrigin = process.env.ALLOWED_ORIGIN || 'http://localhost:5173';

app.use(
  cors({
    origin(origin, callback) {
      // Izinkan request tanpa Origin (mis. curl/Postman/server-to-server).
      if (!origin || origin === allowedOrigin) {
        callback(null, true);
        return;
      }
      callback(new Error('CORS_NOT_ALLOWED'));
    },
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
    credentials: true,
    maxAge: 600,
  })
);

// ---------------------------------------------------------------------------
// 3. Body parser dengan batas 1MB (mencegah payload besar).
//    Khusus endpoint restore backup JSON dipakai batas lebih besar karena
//    berkas backup dapat memuat ribuan baris nilai indikator.
// ---------------------------------------------------------------------------
const jsonParserKecil = express.json({ limit: '1mb' });
const jsonParserBesar = express.json({ limit: '25mb' });

app.use((req, res, next) => {
  const parser =
    req.method === 'POST' && req.path === '/api/backup/restore' ? jsonParserBesar : jsonParserKecil;
  return parser(req, res, next);
});
app.use(express.urlencoded({ extended: false, limit: '1mb' }));

// ---------------------------------------------------------------------------
// 4. Rate limiting
// ---------------------------------------------------------------------------
/**
 * Cek apakah request membawa token JWT yang valid.
 * Dipakai agar sesi Admin yang sudah login mendapat batas request jauh lebih
 * longgar (tidak terkena HTTP 429 hanya karena berpindah-pindah menu),
 * sementara request anonim tetap dibatasi ketat.
 */
function sesiTerautentikasi(req) {
  const [scheme, token] = (req.headers.authorization || '').split(' ');
  if (!scheme || scheme.toLowerCase() !== 'bearer' || !token) return false;
  try {
    jwt.verify(token, process.env.JWT_SECRET, { issuer: 'dashboard-pkp', algorithms: ['HS256'] });
    return true;
  } catch {
    return false;
  }
}

// Umum: 120 request / 15 menit per IP untuk anonim,
//       10000 request / 15 menit untuk sesi yang sudah login.
const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: (req) => (sesiTerautentikasi(req) ? 10000 : 120),
  standardHeaders: true,
  legacyHeaders: false,
  validate: false,
  message: { message: 'Terlalu banyak permintaan. Silakan coba lagi nanti.' },
});

// Ketat khusus login: maksimal 5 percobaan / 15 menit per IP (anti brute-force).
const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 5,
  standardHeaders: true,
  legacyHeaders: false,
  validate: false,
  message: { message: 'Terlalu banyak percobaan login. Coba lagi dalam 15 menit.' },
});

app.use('/api', apiLimiter);
app.use('/api/auth/login', loginLimiter);

// ---------------------------------------------------------------------------
// 5. Rute API
//    Endpoint GET publik  : /api/kategori, /api/indikator/:slug, /api/panduan, /api/ringkasan
//    Endpoint terproteksi : verifyToken dipasang di masing-masing router
//    (login, PUT/POST/DELETE, /api/backup).
// ---------------------------------------------------------------------------
app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', waktu: new Date().toISOString() });
});

app.use('/api', authRoutes);
app.use('/api', kategoriRoutes);
app.use('/api', indikatorRoutes);
app.use('/api', tahunRoutes);
app.use('/api', importCsvRoutes);
app.use('/api', backupRoutes);
app.use('/api', userRoutes);
app.use('/api', preferenceRoutes);
app.use('/api', panduanRoutes);
app.use('/api', ringkasanRoutes);

// ---------------------------------------------------------------------------
// 6. Handler 404 & error terpusat
// ---------------------------------------------------------------------------
app.use((req, res) => {
  res.status(404).json({ message: 'Endpoint tidak ditemukan.' });
});

// eslint-disable-next-line no-unused-vars
app.use((err, req, res, _next) => {
  if (err && err.message === 'CORS_NOT_ALLOWED') {
    return res.status(403).json({ message: 'Origin tidak diizinkan mengakses API ini.' });
  }
  if (err && err.type === 'entity.too.large') {
    return res.status(413).json({ message: 'Payload terlalu besar (maksimal 1MB).' });
  }
  if (err && err.type === 'entity.parse.failed') {
    return res.status(400).json({ message: 'Format JSON pada body request tidak valid.' });
  }
  console.error('[server] unhandled error:', err?.message || err);
  return res.status(500).json({ message: 'Terjadi kesalahan pada server.' });
});

// ---------------------------------------------------------------------------
// 7. Jalankan server setelah memastikan koneksi database
// ---------------------------------------------------------------------------
async function start() {
  try {
    await testConnection();
    console.log('[db] Koneksi database berhasil.');
  } catch (error) {
    console.error('[db] Gagal terhubung ke database:', error.message);
    console.error('[db] Pastikan konfigurasi .env benar dan database sudah dibuat (jalankan backend/schema.sql).');
    process.exit(1);
  }

  app.listen(PORT, () => {
    console.log(`[server] API berjalan di http://localhost:${PORT}`);
    console.log(`[server] CORS diizinkan untuk origin: ${allowedOrigin}`);
  });
}

start();

export default app;
