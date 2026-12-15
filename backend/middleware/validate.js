import { validationResult } from 'express-validator';

/**
 * Menjalankan hasil validasi express-validator.
 * Mengembalikan 400 beserta daftar error bila input tidak valid.
 */
export function validateRequest(req, res, next) {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({
      message: 'Validasi input gagal.',
      errors: errors.array().map((e) => ({ field: e.path, message: e.msg })),
    });
  }
  return next();
}
