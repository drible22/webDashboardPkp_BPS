/**
 * Utilitas kecil untuk menghasilkan hash bcrypt (salt 12) bagi user baru,
 * serta nilai acak panjang untuk JWT_SECRET.
 *
 * Pakai:
 *   node scripts/generateHash.js "PasswordAnda"
 *   node scripts/generateHash.js                -> menghasilkan secret acak
 */
import bcrypt from 'bcryptjs';
import crypto from 'node:crypto';

const arg = process.argv[2];

if (arg) {
  const hash = bcrypt.hashSync(arg, 12);
  console.log('Hash bcrypt (salt 12):', hash);
  console.log('Cocok:', bcrypt.compareSync(arg, hash));
} else {
  console.log('Contoh password acak :', crypto.randomBytes(12).toString('base64url'));
  console.log('JWT_SECRET (48 byte):', crypto.randomBytes(48).toString('base64url'));
}
