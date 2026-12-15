/**
 * Sanitasi teks bebas (mis. penjelasan indikator).
 * - Membuang seluruh tag HTML (mencegah stored XSS bila data ditampilkan di luar React).
 * - Membuang karakter kontrol yang tidak diinginkan.
 * - Membatasi panjang maksimum.
 */
export function sanitizeText(input, maxLength = 20000) {
  if (typeof input !== 'string') return '';
  const tanpaTag = input.replace(/<[^>]*>/g, '').replace(/&lt;script/gi, '');
  return stripControlChars(tanpaTag).trim().slice(0, maxLength);
}

/** Buang karakter kontrol, kecuali tab (9), line-feed (10), dan carriage-return (13). */
function stripControlChars(text) {
  let hasil = '';
  for (const karakter of text) {
    const kode = karakter.codePointAt(0);
    const diizinkan = kode === 9 || kode === 10 || kode === 13;
    if (!diizinkan && (kode < 32 || kode === 127)) continue;
    hasil += karakter;
  }
  return hasil;
}

/** Ambil alamat IP klien dari request (aman untuk proxy). */
export function getClientIp(req) {
  const forwarded = req.headers['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.length > 0) {
    return forwarded.split(',')[0].trim().slice(0, 45);
  }
  return (req.ip || req.socket?.remoteAddress || '').toString().slice(0, 45);
}
