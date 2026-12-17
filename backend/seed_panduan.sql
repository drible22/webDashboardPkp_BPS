-- ============================================================================
--  Seeder: Panduan Indikator (tabel `indicator_guides`)
--  Idempotent - aman dijalankan berulang pada database yang sudah ada.
--
--  Cara pakai (DB sudah ada, mis. `dashboard_pkp`):
--    mysql -u root -D dashboard_pkp -e "source backend/seed_panduan.sql"
--  atau:
--    mysql -u root -D dashboard_pkp < backend/seed_panduan.sql
--
--  Catatan: kolom `category` berisi slug kategori (relasi ke
--  `kategori_indikator.slug`) agar ikon & nama kategori dapat disinkronkan.
-- ============================================================================

SET NAMES utf8mb4;

CREATE TABLE IF NOT EXISTS `indicator_guides` (
  `id`           INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `category`     VARCHAR(100) NOT NULL COMMENT 'Slug kategori (relasi ke kategori_indikator.slug)',
  `name`         VARCHAR(200) NOT NULL,
  `abbreviation` VARCHAR(50)  NULL,
  `unit`         VARCHAR(50)  NULL,
  `description`  TEXT         NULL,
  `formula`      VARCHAR(500) NULL,
  `source`       VARCHAR(255) NULL,
  `urutan`       INT          NOT NULL DEFAULT 0 COMMENT 'Urutan tampil',
  `created_at`   TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at`   TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_guides_category` (`category`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Seed idempotent per-item: hanya menyisipkan panduan yang belum ada
-- (berdasarkan pasangan category + name), sehingga aman dijalankan ulang
-- tanpa menimpa panduan yang sudah diedit melalui panel admin.
INSERT INTO `indicator_guides`
  (`category`, `name`, `abbreviation`, `unit`, `description`, `formula`, `source`, `urutan`)
SELECT * FROM (
  SELECT 'ekonomi-pdrb' AS category,
         'Produk Domestik Regional Bruto Atas Dasar Harga Konstan' AS name,
         'PDRB ADHK' AS abbreviation,
         'Milyar Rp' AS unit,
         'Nilai tambah bruto seluruh barang dan jasa yang dihasilkan wilayah pada periode tertentu yang dinilai menggunakan harga tahun dasar 2010, sehingga menggambarkan pertumbuhan riil ekonomi tanpa pengaruh perubahan harga.' AS description,
         'PDRB ADHK = Σ (Output sektor × Harga tahun dasar 2010)' AS formula,
         'BPS Kota Pangkal Pinang - Publikasi PDRB tahunan' AS source,
         1 AS urutan
  UNION ALL SELECT 'ekonomi-pdrb', 'Produk Domestik Regional Bruto Atas Dasar Harga Berlaku', 'PDRB ADHB', 'Milyar Rp',
    'Nilai tambah bruto seluruh barang dan jasa yang dihasilkan wilayah yang dinilai berdasarkan harga yang berlaku pada tahun berjalan, mencerminkan nilai nominal perekonomian daerah.',
    'PDRB ADHB = Σ Nilai Tambah Bruto sektor (harga berlaku)',
    'BPS Kota Pangkal Pinang - Publikasi PDRB tahunan', 2
  UNION ALL SELECT 'ekonomi-pdrb', 'Laju Pertumbuhan Ekonomi', 'LPE', '%',
    'Persentase perubahan PDRB atas dasar harga konstan dibandingkan tahun sebelumnya, menunjukkan seberapa cepat perekonomian daerah tumbuh.',
    'LPE = ((PDRB ADHK t − PDRB ADHK t-1) / PDRB ADHK t-1) × 100',
    'BPS Kota Pangkal Pinang - Publikasi PDRB tahunan', 3
  UNION ALL SELECT 'ekonomi-pdrb', 'PDRB Per Kapita', 'PDRB/Kapita', 'Ribu Rp',
    'Nilai PDRB dibagi jumlah penduduk pertengahan tahun, menggambarkan rata-rata output ekonomi yang dihasilkan per orang penduduk.',
    'PDRB per Kapita = PDRB ADHB / Jumlah Penduduk Pertengahan Tahun',
    'BPS Kota Pangkal Pinang - Publikasi PDRB tahunan', 4
  UNION ALL SELECT 'ekonomi-pdrb', 'Laju Inflasi Tahunan', 'Inflasi', '%',
    'Tingkat perubahan persentase Indeks Harga Konsumen (IHK) Kota Pangkal Pinang dari tahun sebelumnya, menggambarkan kenaikan harga barang dan jasa secara umum.',
    'Inflasi = ((IHK t − IHK t-1) / IHK t-1) × 100',
    'BPS Kota Pangkal Pinang - Publikasi Indeks Harga Konsumen', 5
  UNION ALL SELECT 'ekonomi-pdrb', 'Pertumbuhan Ekonomi Triwulanan (q-to-q)', 'q-to-q', '%',
    'Persentase perubahan PDRB atas dasar harga konstan pada suatu triwulan dibandingkan triwulan sebelumnya, menunjukkan dinamika jangka pendek per triwulan.',
    'q-to-q = ((PDRB ADHK t − PDRB ADHK t-1) / PDRB ADHK t-1) × 100',
    'BPS Kota Pangkal Pinang - Publikasi PDRB Triwulanan', 6
  UNION ALL SELECT 'ekonomi-pdrb', 'Pertumbuhan Ekonomi Triwulanan (y-on-y)', 'y-on-y', '%',
    'Persentase perubahan PDRB atas dasar harga konstan pada suatu triwulan dibandingkan triwulan yang sama pada tahun sebelumnya, menghilangkan pengaruh musiman.',
    'y-on-y = ((PDRB ADHK t − PDRB ADHK t-4) / PDRB ADHK t-4) × 100',
    'BPS Kota Pangkal Pinang - Publikasi PDRB Triwulanan', 7
  UNION ALL SELECT 'ekonomi-pdrb', 'Pertumbuhan Ekonomi Triwulanan (c-to-c)', 'c-to-c', '%',
    'Persentase perubahan nilai PDRB kumulatif atas dasar harga konstan sampai dengan suatu triwulan dibandingkan periode kumulatif yang sama pada tahun sebelumnya.',
    'c-to-c = ((PDRB kumulatif s.d. TW t − PDRB kumulatif periode sama tahun lalu) / PDRB kumulatif tahun lalu) × 100',
    'BPS Kota Pangkal Pinang - Publikasi PDRB Triwulanan', 8
  UNION ALL SELECT 'pendidikan', 'Angka Melek Huruf', 'AMH', '%',
    'Persentase penduduk usia 15 tahun ke atas yang mampu membaca dan menulis huruf latin, sebagai gambaran dasar capaian pendidikan.',
    'AMH = (Penduduk usia 15+ yang melek huruf / Penduduk usia 15+) × 100',
    'BPS Kota Pangkal Pinang - Statistik Pendidikan', 1
  UNION ALL SELECT 'pendidikan', 'Rata-rata Lama Sekolah', 'RLS', 'Tahun',
    'Rata-rata jumlah tahun yang dihabiskan penduduk usia 25 tahun ke atas untuk menempuh pendidikan formal.',
    'RLS = Σ (Lama sekolah penduduk usia 25+) / Jumlah penduduk usia 25+',
    'BPS Kota Pangkal Pinang - Statistik Pendidikan', 2
  UNION ALL SELECT 'pendidikan', 'Harapan Lama Sekolah', 'HLS', 'Tahun',
    'Lamanya pendidikan formal yang diharapkan akan dirasakan anak berusia 7 tahun ke depan, mencerminkan akses terhadap pendidikan.',
    'HLS = Σ (Angka Partisipasi Sekolah × 1 tahun)',
    'BPS Kota Pangkal Pinang - Statistik Pendidikan', 3
  UNION ALL SELECT 'demografi', 'Jumlah Penduduk', 'JP', 'Jiwa',
    'Total penduduk yang berdomisili di wilayah pada periode pertengahan tahun berdasarkan proyeksi atau hasil sensus.',
    'Jumlah Penduduk = Penduduk laki-laki + Penduduk perempuan',
    'BPS Kota Pangkal Pinang - Proyeksi Penduduk', 1
  UNION ALL SELECT 'demografi', 'Laju Pertumbuhan Penduduk', 'LPP', '%',
    'Persentase perubahan jumlah penduduk dibandingkan tahun sebelumnya, menggambarkan dinamika kependudukan wilayah.',
    'LPP = ((Penduduk t − Penduduk t-1) / Penduduk t-1) × 100',
    'BPS Kota Pangkal Pinang - Proyeksi Penduduk', 2
  UNION ALL SELECT 'ketenagakerjaan', 'Tingkat Pengangguran Terbuka', 'TPT', '%',
    'Persentase jumlah pengangguran terhadap total angkatan kerja, menunjukkan besarnya tenaga kerja yang belum terserap pasar kerja.',
    'TPT = (Pengangguran / Angkatan Kerja) × 100',
    'BPS Kota Pangkal Pinang - Sakernas', 1
  UNION ALL SELECT 'ketenagakerjaan', 'Tingkat Partisipasi Angkatan Kerja', 'TPAK', '%',
    'Persentase penduduk usia kerja yang termasuk angkatan kerja (bekerja maupun mencari kerja) terhadap total penduduk usia kerja.',
    'TPAK = (Angkatan Kerja / Penduduk Usia Kerja) × 100',
    'BPS Kota Pangkal Pinang - Sakernas', 2
  UNION ALL SELECT 'kemiskinan-sosial', 'Persentase Penduduk Miskin', 'P0', '%',
    'Persentase penduduk yang berada di bawah garis kemiskinan terhadap total penduduk, mengukur luasnya kemiskinan.',
    'P0 = (Jumlah Penduduk Miskin / Jumlah Penduduk) × 100',
    'BPS Kota Pangkal Pinang - Data Kemiskinan', 1
  UNION ALL SELECT 'kemiskinan-sosial', 'Indeks Kedalaman Kemiskinan', 'P1', 'Indeks',
    'Ukuran rata-rata kesenjangan pengeluaran penduduk miskin terhadap garis kemiskinan, menunjukkan kedalaman kemiskinan.',
    'P1 = (1/n) × Σ ((z − yi) / z) untuk yi < z',
    'BPS Kota Pangkal Pinang - Data Kemiskinan', 2
  UNION ALL SELECT 'distribusi-pdrb', 'Kontribusi Sektor Pertanian', 'Share Pertanian', '%',
    'Persentase kontribusi sektor pertanian terhadap total PDRB, menggambarkan peran sektor dalam struktur ekonomi daerah.',
    'Kontribusi = (PDRB Pertanian / PDRB Total) × 100',
    'BPS Kota Pangkal Pinang - Publikasi PDRB tahunan', 1
  UNION ALL SELECT 'ipm-dimensi', 'Indeks Pembangunan Manusia', 'IPM', 'Indeks',
    'Indeks komposit yang mengukur capaian pembangunan manusia berbasis tiga dimensi: kesehatan, pendidikan, dan standar hidup layak.',
    'IPM = (I_Kesehatan × I_Pendidikan × I_Pengeluaran)^(1/3)',
    'BPS Kota Pangkal Pinang - Publikasi IPM', 1
  UNION ALL SELECT 'ipm-dimensi', 'Umur Harapan Hidup', 'UHH', 'Tahun',
    'Rata-rata perkiraan lama hidup yang akan dijalani seseorang sejak lahir, mencerminkan derajat kesehatan masyarakat.',
    'UHH = Σ (Peluang hidup pada tiap usia)',
    'BPS Kota Pangkal Pinang - Publikasi IPM', 2
  UNION ALL SELECT 'laju-sektoral', 'Laju Pertumbuhan Sektor Pertanian', 'LP Pertanian', '%',
    'Pertumbuhan nilai tambah sektor pertanian atas dasar harga konstan dibandingkan tahun sebelumnya.',
    'LP Sektor = ((NTB Sektor t − NTB Sektor t-1) / NTB Sektor t-1) × 100',
    'BPS Kota Pangkal Pinang - Publikasi PDRB tahunan', 1
  UNION ALL SELECT 'pdrb-triwulanan', 'Laju Pertumbuhan PDRB Triwulanan Atas Dasar Harga Konstan (2010=100)', 'Laju TW ADHK', 'Persen (%)',
    'Persentase perubahan PDRB triwulanan ADHK (tahun dasar 2010) per triwulan, memuat tiga metrik: q-to-q (terhadap triwulan sebelumnya), y-on-y (terhadap triwulan yang sama tahun sebelumnya), dan c-to-c (kumulatif terhadap periode kumulatif yang sama tahun sebelumnya). Memuat 17 Lapangan Usaha (A s.d. R,S,T,U) dan baris agregat Produk Domestik Regional Bruto.',
    'q-to-q = ((NTB_t − NTB_t-1) / NTB_t-1) × 100 ; y-on-y = ((NTB_t − NTB_t-4) / NTB_t-4) × 100 ; c-to-c dihitung atas nilai kumulatif',
    'BPS Kota Pangkal Pinang - Publikasi PDRB Triwulanan', 1
  UNION ALL SELECT 'pdrb-triwulanan', 'Nilai PDRB Triwulanan Atas Dasar Harga Konstan (2010=100)', 'Nilai TW ADHK', 'Milyar Rupiah',
    'Nilai tambah bruto seluruh lapangan usaha per triwulan yang dinilai dengan harga tahun dasar 2010, memuat Triwulan I s.d. Triwulan IV dan nilai Tahunan untuk 17 Lapangan Usaha (A s.d. R,S,T,U) serta baris agregat Produk Domestik Regional Bruto.',
    'Nilai TW ADHK = Σ (Output lapangan usaha × Harga tahun dasar 2010)',
    'BPS Kota Pangkal Pinang - Publikasi PDRB Triwulanan', 2
  UNION ALL SELECT 'pdrb-triwulanan', 'Nilai PDRB Triwulanan Atas Dasar Harga Berlaku (ADHB)', 'Nilai TW ADHB', 'Milyar Rupiah',
    'Nilai tambah bruto seluruh lapangan usaha per triwulan yang dinilai dengan harga berlaku pada tahun berjalan, memuat Triwulan I s.d. Triwulan IV dan nilai Tahunan untuk 17 Lapangan Usaha (A s.d. R,S,T,U) serta baris agregat Produk Domestik Regional Bruto.',
    'Nilai TW ADHB = Σ Nilai Tambah Bruto lapangan usaha (harga berlaku)',
    'BPS Kota Pangkal Pinang - Publikasi PDRB Triwulanan', 3
) AS seed
WHERE NOT EXISTS (
  SELECT 1 FROM `indicator_guides` g
   WHERE g.`category` = seed.category AND g.`name` = seed.name
);
