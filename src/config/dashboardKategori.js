/* ==========================================================================
   Pemetaan Data Dashboard per Kategori (terpusat)

   Satu sumber kebenaran untuk menyusun halaman dashboard publik
   (KPI + beberapa grafik) dari data nyata basis data indikator.

   Prinsip:
   - Tidak ada nilai angka yang di-hardcode. Seluruh nilai diambil dari API
     `/api/indikator/:slug` (tabel nilai_indikator) melalui `nilaiMap`.
   - Indikator dicocokkan berdasarkan NAMA (dan opsional `kelompok`) dari tabel
     sub_indikator, sehingga penambahan/perubahan indikator oleh Admin langsung
     mengikuti tanpa mengubah komponen.
   - Kategori tanpa konfigurasi eksplisit tetap mendapat grafik otomatis
     (auto) agar tidak perlu duplikasi logika di banyak tempat.
   ========================================================================== */

/* ------------------------------- Palet warna ------------------------------ */

/** Warna seri umum (ramah tema terang maupun gelap). */
export const SERIES_COLORS = [
  '#2f6bff',
  '#0ea5e9',
  '#f97316',
  '#a855f7',
  '#ec4899',
  '#22c55e',
  '#f59e0b',
  '#14b8a6',
  '#ef4444',
  '#6366f1',
  '#84cc16',
  '#06b6d4',
];

/** Warna 17 lapangan usaha (konsisten untuk doughnut & batang sektoral). */
export const SEKTOR_COLORS = [
  '#22c55e',
  '#78716c',
  '#4f8ef7',
  '#fbbf24',
  '#06b6d4',
  '#f97316',
  '#ec4899',
  '#a855f7',
  '#00b39e',
  '#f43f5e',
  '#3b82f6',
  '#10b981',
  '#8b5cf6',
  '#ef4444',
  '#14b8a6',
  '#fb923c',
  '#e879f9',
];

/* ------------------------------- Pencocokan ------------------------------- */

/** Normalisasi nama indikator agar pencocokan tahan beda tanda baca/spasi. */
export function normalisasi(teks) {
  return String(teks || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

/**
 * Cari sub-indikator pada daftar berdasarkan nama (exact lalu sebagian).
 * Bila `kelompok` diberikan, pencarian dibatasi pada kelompok tersebut
 * (dipakai untuk PDRB Triwulanan yang memakai nama indikator sama antar kelompok).
 */
export function matchIndikator(daftar, nama, kelompok) {
  const basis = Array.isArray(daftar) ? daftar : [];
  const pool = kelompok ? basis.filter((item) => item.kelompok === kelompok) : basis;
  const target = normalisasi(nama);

  const exact = pool.find((item) => normalisasi(item.nama_indikator) === target);
  if (exact) return exact;

  return (
    pool.find((item) => {
      const namaSub = normalisasi(item.nama_indikator);
      return namaSub.includes(target) || target.includes(namaSub);
    }) || null
  );
}

/** Nilai mentah (Number) sebuah sel; null bila kosong/bukan angka. */
export function nilaiMentah(subId, tahunId, nilaiMap) {
  const raw = nilaiMap.get(`${subId}:${tahunId}`);
  if (raw === undefined || raw === null || raw === '') return null;
  const num = Number(raw);
  return Number.isFinite(num) ? num : null;
}

/** Tahun terakhir dalam rentang terpilih yang memiliki minimal satu nilai. */
export function tahunTerakhirData(subIndikator, yearsView, nilaiMap) {
  for (let i = yearsView.length - 1; i >= 0; i -= 1) {
    const tahun = yearsView[i];
    const ada = subIndikator.some((sub) => nilaiMentah(sub.id, tahun.id, nilaiMap) !== null);
    if (ada) return tahun;
  }
  return null;
}

/** Pangkas nama panjang agar muat pada label sumbu. */
export function pemendekNama(nama, max = 34) {
  const teks = String(nama || '').trim();
  return teks.length > max ? `${teks.slice(0, max - 1)}…` : teks;
}

/** Nilai terbaru + tahunnya untuk sebuah sub-indikator dalam rentang terpilih. */
export function nilaiTerbaru(sub, yearsView, nilaiMap) {
  if (!sub) return { nilai: null, tahun: null };
  for (let i = yearsView.length - 1; i >= 0; i -= 1) {
    const raw = nilaiMap.get(`${sub.id}:${yearsView[i].id}`);
    if (raw !== undefined && raw !== null && raw !== '') {
      return { nilai: Number(raw), tahun: yearsView[i].tahun };
    }
  }
  return { nilai: null, tahun: null };
}

/** Nilai sebelumnya (satu periode sebelum nilai terbaru) untuk indikator tren. */
export function nilaiSebelumnya(sub, yearsView, nilaiMap) {
  if (!sub) return { nilai: null, tahun: null };
  let foundLatest = false;
  for (let i = yearsView.length - 1; i >= 0; i -= 1) {
    const raw = nilaiMap.get(`${sub.id}:${yearsView[i].id}`);
    const ada = raw !== undefined && raw !== null && raw !== '';
    if (ada) {
      if (foundLatest) return { nilai: Number(raw), tahun: yearsView[i].tahun };
      foundLatest = true;
    }
  }
  return { nilai: null, tahun: null };
}

/* ------------------------------- Konfigurasi ------------------------------ */

/**
 * Konfigurasi dashboard eksplisit per kategori.
 *
 * Bentuk item KPI: { label, nama, kelompok?, unit?, hib? }
 *   hib = higherIsBetter (true/false/null) -> menentukan warna tren.
 * Bentuk KPI agregat: { mode: 'rank', count } -> peringkat nilai terbaru.
 *
 * Bentuk chart:
 *   kind: 'trend' | 'doughnut' | 'category-bar' | 'top-trend'
 *   - trend        : grafik garis/batang/campuran antar periode (banyak seri)
 *   - doughnut     : komposisi satu periode (potongan = indikator)
 *   - category-bar : batang nilai terbaru seluruh sub-indikator kategori
 *   - top-trend    : garis tren untuk N indikator dengan nilai terbaru tertinggi
 */
export const KATEGORI_DASHBOARD = {
  'ekonomi-pdrb': {
    kpis: [
      { label: 'PDRB ADHK', nama: 'PDRB ADHK', hib: true },
      { label: 'PDRB ADHB', nama: 'PDRB ADHB', hib: true },
      { label: 'Laju Pertumbuhan', nama: 'Laju Pertumbuhan Ekonomi', hib: true },
      { label: 'Inflasi Tahunan', nama: 'Laju Inflasi Tahunan', hib: false },
    ],
    charts: [
      {
        id: 'pdrb',
        title: 'PDRB ADHK & ADHB',
        sub: 'Nilai produk domestik regional bruto antar tahun',
        kind: 'trend',
        chartType: 'line',
        series: [
          { nama: 'PDRB ADHK', label: 'PDRB ADHK', color: '#2f6bff' },
          { nama: 'PDRB ADHB', label: 'PDRB ADHB', color: '#0ea5e9' },
        ],
      },
      {
        id: 'growth',
        title: 'Laju Pertumbuhan & Inflasi',
        sub: 'Pertumbuhan ekonomi (batang) dan inflasi (garis)',
        kind: 'trend',
        chartType: 'mixed',
        series: [
          { nama: 'Laju Pertumbuhan Ekonomi', label: 'Pertumbuhan', color: '#22c55e', axis: 'left', render: 'bar' },
          { nama: 'Laju Inflasi Tahunan', label: 'Inflasi', color: '#f97316', axis: 'right', render: 'line' },
        ],
      },
    ],
  },

  pendidikan: {
    kpis: [
      { label: 'Angka Melek Huruf', nama: 'Angka Melek Huruf', hib: true },
      { label: 'Rata-rata Lama Sekolah', nama: 'Rata-rata Lama Sekolah', hib: true },
      { label: 'APM SD/MI', nama: 'APM SD/MI', hib: true },
      { label: 'APM SMP/MTs', nama: 'APM SMP/MTs', hib: true },
      { label: 'APM SMA/SMK/MA', nama: 'APM SMA/SMK/MA', hib: true },
    ],
    charts: [
      {
        id: 'rls',
        title: 'Rata-rata Lama Sekolah & Melek Huruf',
        sub: 'RLS (tahun, kiri) dan melek huruf (%, kanan)',
        kind: 'trend',
        chartType: 'mixed',
        series: [
          { nama: 'Rata-rata Lama Sekolah', label: 'Rata-rata Lama Sekolah', color: '#a855f7', axis: 'left', render: 'line' },
          { nama: 'Angka Melek Huruf', label: 'Angka Melek Huruf', color: '#0ea5e9', axis: 'right', render: 'line' },
        ],
      },
      {
        id: 'apm',
        title: 'Angka Partisipasi Murni (APM) per Jenjang',
        sub: 'Persentase per jenjang pendidikan',
        kind: 'trend',
        chartType: 'line',
        series: [
          { nama: 'APM SD/MI', label: 'SD/MI', color: '#2f6bff' },
          { nama: 'APM SMP/MTs', label: 'SMP/MTs', color: '#f97316' },
          { nama: 'APM SMA/SMK/MA', label: 'SMA/SMK/MA', color: '#ec4899' },
        ],
      },
      {
        id: 'apk',
        title: 'Angka Partisipasi Kasar (APK) per Jenjang',
        sub: 'Persentase per jenjang pendidikan',
        kind: 'trend',
        chartType: 'bar',
        series: [
          { nama: 'APK SD/MI', label: 'SD/MI', color: '#2f6bff' },
          { nama: 'APK SMP/MTs', label: 'SMP/MTs', color: '#f97316' },
          { nama: 'APK SMA/SMK/MA', label: 'SMA/SMK/MA', color: '#ec4899' },
        ],
      },
      {
        id: 'aps',
        title: 'Angka Partisipasi Sekolah (APS) per Kelompok Umur',
        sub: 'Persentase per kelompok umur',
        kind: 'trend',
        chartType: 'line',
        series: [
          { nama: 'APS 7–12 Tahun', label: '7–12 tahun', color: '#22c55e' },
          { nama: 'APS 13–15 Tahun', label: '13–15 tahun', color: '#f59e0b' },
          { nama: 'APS 16–18 Tahun', label: '16–18 tahun', color: '#f97316' },
        ],
      },
    ],
  },

  demografi: {
    kpis: [
      { label: 'Jumlah Penduduk', nama: 'Jumlah Penduduk', hib: null },
      { label: 'Kepadatan Penduduk', nama: 'Kepadatan Penduduk', hib: null },
      { label: 'Laju Pertumbuhan', nama: 'Laju Pertumbuhan Penduduk', hib: null },
      { label: 'Angka Ketergantungan', nama: 'Angka Ketergantungan', hib: false },
      { label: 'Penduduk Lansia', nama: 'Penduduk Usia Lanjut (60+ Tahun)', hib: null },
    ],
    charts: [
      {
        id: 'pop',
        title: 'Jumlah Penduduk & Usia Produktif',
        sub: 'Jumlah jiwa antar tahun',
        kind: 'trend',
        chartType: 'bar',
        series: [
          { nama: 'Jumlah Penduduk', label: 'Jumlah Penduduk', color: '#2f6bff' },
          { nama: 'Penduduk Usia Produktif (15–64 Tahun)', label: 'Usia Produktif', color: '#0ea5e9' },
        ],
      },
      {
        id: 'kepadatan',
        title: 'Kepadatan & Laju Pertumbuhan Penduduk',
        sub: 'Kepadatan (jiwa/km², kiri) dan laju (%, kanan)',
        kind: 'trend',
        chartType: 'mixed',
        series: [
          { nama: 'Kepadatan Penduduk', label: 'Kepadatan Penduduk', color: '#0ea5e9', axis: 'left', render: 'line' },
          { nama: 'Laju Pertumbuhan Penduduk', label: 'Laju Pertumbuhan', color: '#f97316', axis: 'right', render: 'line' },
        ],
      },
      {
        id: 'usia',
        title: 'Distribusi Usia Penduduk',
        sub: 'Komposisi penduduk pada tahun terbaru',
        kind: 'doughnut',
        slices: [
          { nama: 'Penduduk Usia Produktif (15–64 Tahun)', label: 'Usia Produktif', color: '#2f6bff' },
          { nama: 'Penduduk Usia Lanjut (60+ Tahun)', label: 'Usia Lanjut', color: '#f59e0b' },
        ],
        remainder: { nama: 'Jumlah Penduduk', label: 'Lainnya', color: '#94a3b8' },
      },
      {
        id: 'dep',
        title: 'Angka Ketergantungan',
        sub: 'Rasio penduduk non-produktif terhadap produktif',
        kind: 'trend',
        chartType: 'line',
        series: [{ nama: 'Angka Ketergantungan', label: 'Angka Ketergantungan', color: '#a855f7' }],
      },
      {
        id: 'lansia',
        title: 'Penduduk Usia Lanjut',
        sub: 'Jumlah penduduk 60 tahun ke atas',
        kind: 'trend',
        chartType: 'bar',
        series: [{ nama: 'Penduduk Usia Lanjut (60+ Tahun)', label: 'Penduduk Lansia', color: '#f59e0b' }],
      },
    ],
  },

  ketenagakerjaan: {
    kpis: [
      { label: 'Tingkat Partisipasi Angkatan Kerja', nama: 'Tingkat Partisipasi Angkatan Kerja (TPAK)', hib: true },
      { label: 'Tingkat Pengangguran Terbuka', nama: 'Tingkat Pengangguran Terbuka (TPT)', hib: false },
    ],
    charts: [
      {
        id: 'tpt',
        title: 'Tingkat Pengangguran Terbuka (TPT)',
        sub: 'Persentase antar tahun',
        kind: 'trend',
        chartType: 'line',
        series: [{ nama: 'Tingkat Pengangguran Terbuka (TPT)', label: 'TPT', color: '#ef4444' }],
      },
      {
        id: 'tpak',
        title: 'Tingkat Partisipasi Angkatan Kerja (TPAK)',
        sub: 'Persentase antar tahun',
        kind: 'trend',
        chartType: 'line',
        series: [{ nama: 'Tingkat Partisipasi Angkatan Kerja (TPAK)', label: 'TPAK', color: '#22c55e' }],
      },
    ],
  },

  'kemiskinan-sosial': {
    kpis: [
      { label: 'Penduduk Miskin (P0)', nama: 'Persentase Penduduk Miskin (P0)', hib: false },
      { label: 'Garis Kemiskinan', nama: 'Garis Kemiskinan (Per Kapita per Bulan)', hib: true },
      { label: 'Indeks Kedalaman (P1)', nama: 'Indeks Kedalaman Kemiskinan (P1)', hib: false },
      { label: 'Indeks Keparahan (P2)', nama: 'Indeks Keparahan Kemiskinan (P2)', hib: false },
      { label: 'Angka Kriminalitas', nama: 'Angka Kriminalitas', hib: false },
    ],
    charts: [
      {
        id: 'pov',
        title: '% Penduduk Miskin & Garis Kemiskinan',
        sub: 'P0 (%, kiri) dan garis kemiskinan (Rp, kanan)',
        kind: 'trend',
        chartType: 'mixed',
        series: [
          { nama: 'Persentase Penduduk Miskin (P0)', label: 'Penduduk Miskin', color: '#ef4444', axis: 'left', render: 'bar' },
          { nama: 'Garis Kemiskinan (Per Kapita per Bulan)', label: 'Garis Kemiskinan', color: '#f59e0b', axis: 'right', render: 'line' },
        ],
      },
      {
        id: 'povidx',
        title: 'Indeks Kedalaman (P1) & Keparahan (P2)',
        sub: 'Indeks kemiskinan antar tahun',
        kind: 'trend',
        chartType: 'line',
        series: [
          { nama: 'Indeks Kedalaman Kemiskinan (P1)', label: 'P1 – Kedalaman', color: '#f97316' },
          { nama: 'Indeks Keparahan Kemiskinan (P2)', label: 'P2 – Keparahan', color: '#ef4444' },
        ],
      },
      {
        id: 'crime',
        title: 'Angka Kriminalitas',
        sub: 'Jumlah kasus per periode',
        kind: 'trend',
        chartType: 'bar',
        series: [{ nama: 'Angka Kriminalitas', label: 'Angka Kriminalitas', color: '#a855f7' }],
      },
    ],
  },

  'distribusi-pdrb': {
    kpis: { mode: 'rank', count: 5 },
    charts: [
      {
        id: 'share',
        title: 'Distribusi PDRB Sektoral',
        sub: 'Komposisi kontribusi lapangan usaha pada tahun terbaru',
        kind: 'doughnut',
        slices: 'all',
      },
      {
        id: 'top',
        title: 'Top 5 Sektor — Tren',
        sub: 'Pergerakan kontribusi 5 sektor terbesar antar tahun',
        kind: 'top-trend',
        topN: 5,
      },
      {
        id: 'bar',
        title: 'Kontribusi per Sektor',
        sub: 'Kontribusi lapangan usaha pada tahun terbaru',
        kind: 'category-bar',
        sort: 'desc',
      },
    ],
  },

  'laju-sektoral': {
    kpis: { mode: 'rank', count: 5 },
    charts: [
      {
        id: 'bar',
        title: 'Laju Pertumbuhan per Sektor',
        sub: 'Pertumbuhan lapangan usaha pada tahun terbaru',
        kind: 'category-bar',
        signColor: true,
        sort: 'desc',
      },
      {
        id: 'top',
        title: 'Top 5 Sektor — Tren Laju',
        sub: 'Pergerakan laju pertumbuhan 5 sektor terbesar antar tahun',
        kind: 'top-trend',
        topN: 5,
      },
    ],
  },

  'ipm-dimensi': {
    kpis: [
      { label: 'IPM', nama: 'Indeks Pembangunan Manusia (IPM)', hib: true },
      { label: 'Angka Harapan Hidup', nama: 'Angka Harapan Hidup saat Lahir (AHH)', hib: true },
      { label: 'Harapan Lama Sekolah', nama: 'Harapan Lama Sekolah (HLS)', hib: true },
      { label: 'Rata-rata Lama Sekolah', nama: 'Rata-rata Lama Sekolah (RLS)', hib: true },
      { label: 'Pengeluaran per Kapita', nama: 'Pengeluaran per Kapita Disesuaikan', hib: true },
    ],
    charts: [
      {
        id: 'ipm',
        title: 'Indeks Pembangunan Manusia (IPM)',
        sub: 'Tren capaian IPM',
        kind: 'trend',
        chartType: 'line',
        series: [{ nama: 'Indeks Pembangunan Manusia (IPM)', label: 'IPM', color: '#2f6bff' }],
      },
      {
        id: 'ahh',
        title: 'Angka Harapan Hidup (AHH)',
        sub: 'Dimensi kesehatan (tahun)',
        kind: 'trend',
        chartType: 'line',
        series: [{ nama: 'Angka Harapan Hidup saat Lahir (AHH)', label: 'AHH', color: '#22c55e' }],
      },
      {
        id: 'hls',
        title: 'Harapan Lama Sekolah (HLS)',
        sub: 'Dimensi pendidikan (tahun)',
        kind: 'trend',
        chartType: 'line',
        series: [{ nama: 'Harapan Lama Sekolah (HLS)', label: 'HLS', color: '#a855f7' }],
      },
      {
        id: 'rls',
        title: 'Rata-rata Lama Sekolah (RLS)',
        sub: 'Dimensi pendidikan (tahun)',
        kind: 'trend',
        chartType: 'line',
        series: [{ nama: 'Rata-rata Lama Sekolah (RLS)', label: 'RLS', color: '#ec4899' }],
      },
      {
        id: 'peng',
        title: 'Pengeluaran per Kapita Disesuaikan',
        sub: 'Dimensi standar hidup layak',
        kind: 'trend',
        chartType: 'bar',
        series: [{ nama: 'Pengeluaran per Kapita Disesuaikan', label: 'Pengeluaran per Kapita', color: '#0ea5e9' }],
      },
    ],
  },

  'pdrb-triwulanan': {
    kpis: [
      {
        label: 'PDRB ADHK',
        nama: 'Produk Domestik Regional Bruto',
        kelompok: 'Nilai PDRB Triwulanan Atas Dasar Harga Konstan (2010=100)',
        hib: true,
      },
      {
        label: 'PDRB ADHB',
        nama: 'Produk Domestik Regional Bruto',
        kelompok: 'Nilai PDRB Triwulanan Atas Dasar Harga Berlaku',
        hib: true,
      },
      {
        label: 'Pertumbuhan y-on-y',
        nama: 'Produk Domestik Regional Bruto — y-on-y',
        kelompok: 'Laju Pertumbuhan PDRB Triwulanan Atas Dasar Harga Konstan (2010=100)',
        hib: true,
      },
    ],
    charts: [
      {
        id: 'nilai',
        title: 'PDRB Triwulanan ADHK & ADHB',
        sub: 'Nilai agregat PDRB per triwulan antar tahun',
        kind: 'trend',
        chartType: 'line',
        series: [
          {
            nama: 'Produk Domestik Regional Bruto',
            kelompok: 'Nilai PDRB Triwulanan Atas Dasar Harga Konstan (2010=100)',
            label: 'ADHK',
            color: '#2f6bff',
          },
          {
            nama: 'Produk Domestik Regional Bruto',
            kelompok: 'Nilai PDRB Triwulanan Atas Dasar Harga Berlaku',
            label: 'ADHB',
            color: '#0ea5e9',
          },
        ],
      },
      {
        id: 'laju',
        title: 'Laju Pertumbuhan Triwulanan PDRB',
        sub: 'q-to-q, y-on-y, dan c-to-c agregat PDRB',
        kind: 'trend',
        chartType: 'line',
        series: [
          {
            nama: 'Produk Domestik Regional Bruto — q-to-q',
            kelompok: 'Laju Pertumbuhan PDRB Triwulanan Atas Dasar Harga Konstan (2010=100)',
            label: 'q-to-q',
            color: '#f97316',
          },
          {
            nama: 'Produk Domestik Regional Bruto — y-on-y',
            kelompok: 'Laju Pertumbuhan PDRB Triwulanan Atas Dasar Harga Konstan (2010=100)',
            label: 'y-on-y',
            color: '#22c55e',
          },
          {
            nama: 'Produk Domestik Regional Bruto — c-to-c',
            kelompok: 'Laju Pertumbuhan PDRB Triwulanan Atas Dasar Harga Konstan (2010=100)',
            label: 'c-to-c',
            color: '#a855f7',
          },
        ],
      },
    ],
  },
};

/**
 * Bentuk konfigurasi otomatis untuk kategori yang belum dipetakan eksplisit.
 * Tiap 4 indikator dikelompokkan menjadi satu grafik tren + satu grafik
 * batang nilai terbaru. Tidak ada logika khusus per kategori -> kode tetap DRY.
 */
function konfigurasiOtomatis() {
  return { auto: true };
}

/** Ambil konfigurasi dashboard sebuah kategori (eksplisit atau otomatis). */
export function getKonfigurasi(slug) {
  return KATEGORI_DASHBOARD[slug] || konfigurasiOtomatis();
}

/** Susun konfigurasi otomatis dari daftar sub-indikator kategori. */
export function bangunKonfigurasiOtomatis(subIndikator) {
  const daftar = Array.isArray(subIndikator) ? subIndikator : [];
  const kpis = daftar.slice(0, 5).map((sub) => ({
    label: sub.nama_indikator,
    nama: sub.nama_indikator,
    kelompok: sub.kelompok || undefined,
    unit: sub.satuan || undefined,
    hib: null,
  }));

  const charts = [];
  if (daftar.length > 0) {
    charts.push({
      id: 'baru',
      title: 'Nilai Terbaru per Indikator',
      sub: 'Perbandingan nilai indikator pada tahun terbaru',
      kind: 'category-bar',
      sort: 'none',
    });

    const ukuran = 4;
    for (let i = 0; i < daftar.length; i += ukuran) {
      const grup = daftar.slice(i, i + ukuran);
      charts.push({
        id: `tren-${i / ukuran}`,
        title: `Tren ${grup.map((g) => g.nama_indikator).join(', ')}`,
        sub: 'Pergerakan nilai indikator antar tahun',
        kind: 'trend',
        chartType: 'line',
        series: grup.map((sub, idx) => ({
          nama: sub.nama_indikator,
          kelompok: sub.kelompok || undefined,
          label: sub.nama_indikator,
          color: SERIES_COLORS[idx % SERIES_COLORS.length],
        })),
      });
    }
  }

  return { kpis, charts, auto: true };
}

/* ==========================================================================
   Pembangun (builder) — satu tempat untuk mengubah konfigurasi menjadi data
   siap-render. Dipakai halaman dashboard kategori agar logika tidak diduplikasi.
   ========================================================================== */

/* ------------------------------- Pembangun KPI ---------------------------- */

function bangunItemKpi(k, subIndikator, yearsView, nilaiMap) {
  if (!k?.nama) return null;
  const sub = matchIndikator(subIndikator, k.nama, k.kelompok);

  if (!sub) {
    /* Indikator belum ada di basis data -> tetap tampilkan kartu dengan "—". */
    return {
      label: k.label || k.nama,
      nama: k.nama,
      nilai: null,
      unit: k.unit || '',
      tahun: null,
      delta: null,
      deltaPct: null,
      hib: k.hib ?? null,
    };
  }

  const terbaru = nilaiTerbaru(sub, yearsView, nilaiMap);
  const sebelum = nilaiSebelumnya(sub, yearsView, nilaiMap);

  let delta = null;
  let deltaPct = null;
  if (terbaru.nilai !== null && sebelum.nilai !== null) {
    delta = terbaru.nilai - sebelum.nilai;
    if (sebelum.nilai !== 0) deltaPct = (delta / Math.abs(sebelum.nilai)) * 100;
  }

  return {
    label: k.label || sub.nama_indikator,
    nama: sub.nama_indikator,
    nilai: terbaru.nilai,
    unit: k.unit || sub.satuan || '',
    tahun: terbaru.tahun,
    tahunSebelumnya: sebelum.tahun,
    delta,
    deltaPct,
    hib: k.hib ?? null,
  };
}

/** Susun daftar KPI dari konfigurasi (array KPI atau mode 'rank'). */
export function bangunKpi(konfigurasi, { subIndikator, yearsView, nilaiMap }) {
  const kpis = konfigurasi?.kpis;

  if (Array.isArray(kpis)) {
    return kpis.map((k) => bangunItemKpi(k, subIndikator, yearsView, nilaiMap)).filter(Boolean);
  }

  if (kpis && kpis.mode === 'rank') {
    const tahun = tahunTerakhirData(subIndikator, yearsView, nilaiMap);
    return subIndikator
      .map((sub) => ({ sub, nilai: tahun ? nilaiMentah(sub.id, tahun.id, nilaiMap) : null }))
      .filter((x) => x.nilai !== null)
      .sort((a, b) => b.nilai - a.nilai)
      .slice(0, kpis.count || 5)
      .map((x) => ({
        label: x.sub.nama_indikator,
        nama: x.sub.nama_indikator,
        nilai: x.nilai,
        unit: x.sub.satuan || '',
        tahun: tahun ? tahun.tahun : null,
        delta: null,
        deltaPct: null,
        hib: null,
      }));
  }

  return [];
}

/* ------------------------------ Pembangun grafik -------------------------- */

/** Cocokkan tiap seri konfigurasi dengan sub-indikator nyata. */
function resolusiSeries(daftar, subIndikator) {
  return (daftar || [])
    .map((s) => ({ ...s, sub: matchIndikator(subIndikator, s.nama, s.kelompok) }))
    .filter((s) => s.sub);
}

function bangunTrend(chart, subIndikator, yearsView, nilaiMap) {
  const resolved = resolusiSeries(chart.series, subIndikator);

  const data = yearsView.map((tahun) => {
    const baris = { tahun: String(tahun.tahun) };
    resolved.forEach((s, i) => {
      baris[`s${i}`] = nilaiMentah(s.sub.id, tahun.id, nilaiMap);
    });
    return baris;
  });

  return {
    id: chart.id,
    title: chart.title,
    sub: chart.sub,
    kind: 'trend',
    chartType: chart.chartType || 'line',
    data,
    series: resolved.map((s, i) => ({
      key: `s${i}`,
      label: s.label || s.nama,
      nama: s.nama,
      color: s.color || SERIES_COLORS[i % SERIES_COLORS.length],
      unit: s.sub.satuan || '',
      axis: s.axis || 'left',
      render: s.render || 'line',
    })),
  };
}

/**
 * Perbandingan antar-indikator untuk satu periode tunggal.
 * Dipakai saat rentang terpilih hanya memuat satu periode sehingga tren antar
 * periode tidak bermakna; sebagai gantinya ditampilkan batang perbandingan.
 */
function bangunPerbandinganSeries(chart, subIndikator, yearsView, nilaiMap) {
  const resolved = resolusiSeries(chart.series, subIndikator);
  const tahun = tahunTerakhirData(subIndikator, yearsView, nilaiMap);

  const data = resolved
    .map((s, i) => ({
      label: pemendekNama(s.label || s.nama, 30),
      nama: s.nama,
      nilai: tahun ? nilaiMentah(s.sub.id, tahun.id, nilaiMap) : null,
      unit: s.sub.satuan || '',
      color: s.color || SERIES_COLORS[i % SERIES_COLORS.length],
    }))
    .filter((d) => d.nilai !== null);

  return {
    id: chart.id,
    title: chart.title,
    sub: `Perbandingan indikator pada tahun ${tahun ? tahun.tahun : '—'}`,
    kind: 'category-bar',
    tahun: tahun ? tahun.tahun : null,
    unit: data.length > 0 ? data[0].unit : '',
    data,
  };
}

/** Perbandingan N indikator bernilai tertinggi pada satu periode tunggal. */
function bangunPerbandinganTop(chart, subIndikator, yearsView, nilaiMap) {
  const tahun = tahunTerakhirData(subIndikator, yearsView, nilaiMap);

  const data = subIndikator
    .map((sub, i) => ({
      label: pemendekNama(sub.nama_indikator, 30),
      nama: sub.nama_indikator,
      nilai: tahun ? nilaiMentah(sub.id, tahun.id, nilaiMap) : null,
      unit: sub.satuan || '',
      color: SEKTOR_COLORS[i % SEKTOR_COLORS.length],
    }))
    .filter((d) => d.nilai !== null)
    .sort((a, b) => b.nilai - a.nilai)
    .slice(0, chart.topN || 5);

  return {
    id: chart.id,
    title: chart.title,
    sub: `Peringkat pada tahun ${tahun ? tahun.tahun : '—'}`,
    kind: 'category-bar',
    tahun: tahun ? tahun.tahun : null,
    unit: data.length > 0 ? data[0].unit : '',
    data,
  };
}

function bangunDoughnut(chart, subIndikator, yearsView, nilaiMap) {
  const tahun = tahunTerakhirData(subIndikator, yearsView, nilaiMap);
  const potongan = [];

  if (chart.slices === 'all') {
    /* Komposisi seluruh sub-indikator kategori pada tahun terbaru. */
    subIndikator
      .map((sub, i) => ({
        label: sub.nama_indikator,
        nama: sub.nama_indikator,
        nilai: tahun ? nilaiMentah(sub.id, tahun.id, nilaiMap) : null,
        unit: sub.satuan || '',
        color: SEKTOR_COLORS[i % SEKTOR_COLORS.length],
      }))
      .filter((p) => p.nilai !== null)
      .sort((a, b) => b.nilai - a.nilai)
      .forEach((p) => potongan.push(p));
  } else {
    (chart.slices || []).forEach((sl, i) => {
      const sub = matchIndikator(subIndikator, sl.nama, sl.kelompok);
      const nilai = sub && tahun ? nilaiMentah(sub.id, tahun.id, nilaiMap) : null;
      if (nilai !== null) {
        potongan.push({
          label: sl.label || sl.nama,
          nama: sub.nama_indikator,
          nilai,
          unit: sub.satuan || '',
          color: sl.color || SERIES_COLORS[i % SERIES_COLORS.length],
        });
      }
    });

    /* Sisa = total - jumlah potongan (mis. penduduk non-produktif non-lansia). */
    if (chart.remainder) {
      const subTotal = matchIndikator(subIndikator, chart.remainder.nama, chart.remainder.kelompok);
      const total = subTotal && tahun ? nilaiMentah(subTotal.id, tahun.id, nilaiMap) : null;
      const terjumlah = potongan.reduce((acc, p) => acc + p.nilai, 0);
      if (total !== null && total - terjumlah > 0) {
        potongan.push({
          label: chart.remainder.label || 'Lainnya',
          nama: chart.remainder.label || 'Lainnya',
          nilai: total - terjumlah,
          unit: subTotal.satuan || '',
          color: chart.remainder.color || '#94a3b8',
          derived: true,
        });
      }
    }
  }

  return {
    id: chart.id,
    title: chart.title,
    sub: chart.sub,
    kind: 'doughnut',
    tahun: tahun ? tahun.tahun : null,
    unit: potongan.length > 0 ? potongan[0].unit : '',
    data: potongan,
  };
}

function bangunCategoryBar(chart, subIndikator, yearsView, nilaiMap) {
  const tahun = tahunTerakhirData(subIndikator, yearsView, nilaiMap);

  const items = subIndikator
    .map((sub, i) => ({
      label: pemendekNama(sub.nama_indikator, 38),
      nama: sub.nama_indikator,
      nilai: tahun ? nilaiMentah(sub.id, tahun.id, nilaiMap) : null,
      unit: sub.satuan || '',
      color: chart.signColor ? null : SERIES_COLORS[i % SERIES_COLORS.length],
    }))
    .filter((item) => item.nilai !== null);

  if (chart.signColor) {
    items.forEach((item) => {
      item.color = item.nilai >= 0 ? '#22c55e' : '#ef4444';
    });
  }
  if (chart.sort === 'desc') items.sort((a, b) => b.nilai - a.nilai);

  return {
    id: chart.id,
    title: chart.title,
    sub: chart.sub,
    kind: 'category-bar',
    tahun: tahun ? tahun.tahun : null,
    unit: items.length > 0 ? items[0].unit : '',
    data: items,
  };
}

function bangunTopTrend(chart, subIndikator, yearsView, nilaiMap) {
  const tahun = tahunTerakhirData(subIndikator, yearsView, nilaiMap);

  const teratas = subIndikator
    .map((sub) => ({ sub, nilai: tahun ? nilaiMentah(sub.id, tahun.id, nilaiMap) : null }))
    .filter((x) => x.nilai !== null)
    .sort((a, b) => b.nilai - a.nilai)
    .slice(0, chart.topN || 5);

  const data = yearsView.map((y) => {
    const baris = { tahun: String(y.tahun) };
    teratas.forEach((x, i) => {
      baris[`s${i}`] = nilaiMentah(x.sub.id, y.id, nilaiMap);
    });
    return baris;
  });

  return {
    id: chart.id,
    title: chart.title,
    sub: chart.sub,
    kind: 'trend',
    chartType: 'line',
    data,
    series: teratas.map((x, i) => ({
      key: `s${i}`,
      label: pemendekNama(x.sub.nama_indikator, 26),
      nama: x.sub.nama_indikator,
      color: SEKTOR_COLORS[i % SEKTOR_COLORS.length],
      unit: x.sub.satuan || '',
      axis: 'left',
      render: 'line',
    })),
  };
}

/** Ubah satu konfigurasi chart menjadi data siap-render (null bila tak ada data). */
export function bangunChart(chart, { subIndikator, yearsView, nilaiMap }) {
  if (!chart) return null;

  /* Satu periode saja -> tren tidak bermakna, ganti dengan perbandingan. */
  const tunggal = yearsView.length < 2;

  let hasil = null;
  if (chart.kind === 'trend') {
    hasil = tunggal
      ? bangunPerbandinganSeries(chart, subIndikator, yearsView, nilaiMap)
      : bangunTrend(chart, subIndikator, yearsView, nilaiMap);
  } else if (chart.kind === 'doughnut') hasil = bangunDoughnut(chart, subIndikator, yearsView, nilaiMap);
  else if (chart.kind === 'category-bar') hasil = bangunCategoryBar(chart, subIndikator, yearsView, nilaiMap);
  else if (chart.kind === 'top-trend') {
    hasil = tunggal
      ? bangunPerbandinganTop(chart, subIndikator, yearsView, nilaiMap)
      : bangunTopTrend(chart, subIndikator, yearsView, nilaiMap);
  }

  if (!hasil) return null;
  if (hasil.data.length === 0) return null;
  if (hasil.kind === 'trend') {
    if (hasil.series.length === 0) return null;
    const adaNilai = hasil.data.some((row) => hasil.series.some((s) => row[s.key] !== null));
    if (!adaNilai) return null;
  }
  return hasil;
}

/** Daftar sumber data unik dari panduan indikator kategori (tanpa duplikasi). */
export function sumberKategori(guides) {
  const himpunan = [];
  (guides || []).forEach((g) => {
    const sumber = String(g?.source || '').trim();
    if (sumber && !himpunan.includes(sumber)) himpunan.push(sumber);
  });
  return himpunan;
}

/** Susun seluruh dashboard kategori: KPI + grafik + metadata periode & sumber. */
export function susunDashboard(konfigurasi, ctx) {
  const { subIndikator = [], yearsView = [], nilaiMap, guides = [] } = ctx || {};

  const kpi = bangunKpi(konfigurasi, { subIndikator, yearsView, nilaiMap });
  const charts = (konfigurasi?.charts || [])
    .map((chart) => bangunChart(chart, { subIndikator, yearsView, nilaiMap }))
    .filter(Boolean);

  return {
    kpi,
    charts,
    tahunTampil: tahunTerakhirData(subIndikator, yearsView, nilaiMap),
    sumber: sumberKategori(guides),
  };
}
