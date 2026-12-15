import jwt from 'jsonwebtoken';

/**
 * Middleware verifyToken (JWT).
 * Dipasang pada SEMUA endpoint yang mengubah/menghapus/backup data.
 */
export function verifyToken(req, res, next) {
  const header = req.headers.authorization || '';
  const [scheme, token] = header.split(' ');

  if (!scheme || scheme.toLowerCase() !== 'bearer' || !token) {
    return res.status(401).json({ message: 'Akses ditolak. Token autentikasi tidak ditemukan.' });
  }

  try {
    const payload = jwt.verify(token, process.env.JWT_SECRET, {
      issuer: 'dashboard-pkp',
      algorithms: ['HS256'],
    });
    req.user = {
      id: payload.sub,
      username: payload.username,
      role: payload.role,
    };
    return next();
  } catch {
    return res.status(401).json({ message: 'Token tidak valid atau sudah kedaluwarsa.' });
  }
}

/** Otorisasi berbasis role (mis. hanya admin yang boleh kelola user). */
export function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return res.status(403).json({ message: 'Anda tidak memiliki hak akses untuk aksi ini.' });
    }
    return next();
  };
}
