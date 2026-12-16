-- ============================================================================
--  Dashboard Indikator Pembangunan - Skema Database & Seed Data
--  Kompatibel dengan MySQL 8.x dan TiDB Cloud Serverless.
--
--  Cara pakai:
--    mysql -u root -p < backend/schema.sql
--  atau via client MySQL/TiDB (DBeaver, TablePlus, dsb.).
--
--  Login admin default:
--    username : admin
--    password : Admin@2026!   (hash bcrypt salt 12, lihat tabel users)
--  >>> WAJIB ganti password default ini setelah login pertama. <<<
-- ============================================================================

SET NAMES utf8mb4;
SET FOREIGN_KEY_CHECKS = 0;

CREATE DATABASE IF NOT EXISTS `db_indikator_pembangunan`
  CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE `db_indikator_pembangunan`;

DROP TABLE IF EXISTS `audit_logs`;
DROP TABLE IF EXISTS `nilai_indikator`;
DROP TABLE IF EXISTS `sub_indikator`;
DROP TABLE IF EXISTS `indicator_guides`;
DROP TABLE IF EXISTS `tahun_data`;
DROP TABLE IF EXISTS `kategori_indikator`;
DROP TABLE IF EXISTS `users`;

-- ---------------------------------------------------------------------------
-- Tabel: users
-- ---------------------------------------------------------------------------
CREATE TABLE `users` (
  `id`         INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `username`   VARCHAR(50)  NOT NULL,
  `password`   VARCHAR(255) NOT NULL COMMENT 'Hash bcrypt (salt 12)',
  `role`       ENUM('admin','editor') NOT NULL DEFAULT 'admin',
  `theme_preference` ENUM('light','dark') NOT NULL DEFAULT 'light',
  `created_at` TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_users_username` (`username`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------------
-- Tabel: kategori_indikator  (9 menu utama)
-- ---------------------------------------------------------------------------
CREATE TABLE `kategori_indikator` (
  `id`            INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `slug`          VARCHAR(100) NOT NULL,
  `nama_kategori` VARCHAR(150) NOT NULL,
  `penjelasan`    TEXT         NULL,
  `urutan`        INT          NOT NULL DEFAULT 0,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_kategori_slug` (`slug`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------------
-- Tabel: sub_indikator
-- ---------------------------------------------------------------------------
CREATE TABLE `sub_indikator` (
  `id`               INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `kategori_id`      INT UNSIGNED NOT NULL,
  `nama_indikator`   VARCHAR(200) NOT NULL,
  `deskripsi_singkat` VARCHAR(255) NULL,
  `satuan`           VARCHAR(50)  NULL,
  `urutan`           INT          NOT NULL DEFAULT 0,
  PRIMARY KEY (`id`),
  KEY `idx_sub_kategori` (`kategori_id`),
  CONSTRAINT `fk_sub_kategori` FOREIGN KEY (`kategori_id`)
    REFERENCES `kategori_indikator` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------------
-- Tabel: indicator_guides  (panduan/penjelasan mendetail per indikator)
-- ---------------------------------------------------------------------------
CREATE TABLE `indicator_guides` (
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

-- ---------------------------------------------------------------------------
-- Tabel: tahun_data
-- ---------------------------------------------------------------------------
CREATE TABLE `tahun_data` (
  `id`        INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `tahun`     SMALLINT UNSIGNED NOT NULL,
  `is_active` TINYINT(1)   NOT NULL DEFAULT 1,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_tahun` (`tahun`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------------
-- Tabel: nilai_indikator
-- ---------------------------------------------------------------------------
CREATE TABLE `nilai_indikator` (
  `id`               BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `sub_indikator_id` INT UNSIGNED NOT NULL,
  `tahun_id`         INT UNSIGNED NOT NULL,
  `triwulan`         ENUM('Tahunan','Q1','Q2','Q3','Q4') NOT NULL DEFAULT 'Tahunan',
  `nilai`            DECIMAL(15,2) NULL,
  `updated_at`       TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_nilai` (`sub_indikator_id`, `tahun_id`, `triwulan`),
  KEY `idx_nilai_tahun` (`tahun_id`),
  CONSTRAINT `fk_nilai_sub` FOREIGN KEY (`sub_indikator_id`)
    REFERENCES `sub_indikator` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_nilai_tahun` FOREIGN KEY (`tahun_id`)
    REFERENCES `tahun_data` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------------
-- Tabel: audit_logs  (jejak setiap perubahan data oleh admin)
-- ---------------------------------------------------------------------------
CREATE TABLE `audit_logs` (
  `id`         BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `user_id`    INT UNSIGNED NULL,
  `aksi`       VARCHAR(100) NOT NULL,
  `detail`     TEXT         NULL,
  `ip_address` VARCHAR(45)  NULL,
  `created_at` TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_audit_user` (`user_id`),
  KEY `idx_audit_created` (`created_at`),
  CONSTRAINT `fk_audit_user` FOREIGN KEY (`user_id`)
    REFERENCES `users` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

SET FOREIGN_KEY_CHECKS = 1;

-- ============================================================================
--  SEED DATA
-- ============================================================================

-- --- users: 1 admin default (password: Admin@2026!, bcrypt salt 12) ---------
INSERT INTO `users` (`username`, `password`, `role`) VALUES
('admin', '$2a$12$7s/CCy6PotSolsPe76t2LuitU5aG4ll8.yUJeiH/FtYO63ZnwdMKa', 'admin');

-- --- kategori_indikator: 9 menu utama --------------------------------------
INSERT INTO `kategori_indikator` (`slug`, `nama_kategori`, `penjelasan`, `urutan`) VALUES
('ekonomi-pdrb',      'Ekonomi & PDRB',      'Kumpulan indikator makro ekonomi daerah yang menggambarkan kinerja perekonomian, meliputi nilai PDRB, pertumbuhan ekonomi, PDRB per kapita, dan inflasi.', 1),
('pendidikan',        'Pendidikan',          'Indikator yang mengukur capaian pembangunan bidang pendidikan seperti angka melek huruf, rata-rata lama sekolah, dan angka partisipasi sekolah.', 2),
('demografi',         'Demografi',           'Indikator kependudukan yang mencakup jumlah penduduk, laju pertumbuhan penduduk, dan kepadatan penduduk wilayah.', 3),
('ketenagakerjaan',   'Ketenagakerjaan',     'Indikator ketenagakerjaan yang menggambarkan kondisi pasar kerja seperti tingkat partisipasi angkatan kerja dan tingkat pengangguran terbuka.', 4),
('kemiskinan-sosial', 'Kemiskinan & Sosial', 'Indikator kesejahteraan sosial yang mengukur tingkat dan kedalaman kemiskinan serta kondisi sosial masyarakat.', 5),
('distribusi-pdrb',   'Distribusi PDRB',     'Struktur perekonomian daerah yang menunjukkan kontribusi setiap sektor terhadap total PDRB.', 6),
('ipm-dimensi',       'IPM & Dimensi',       'Indeks Pembangunan Manusia beserta dimensi pembentuknya: kesehatan, pendidikan, dan daya beli.', 7),
('laju-sektoral',     'Laju Sektoral',       'Laju pertumbuhan masing-masing sektor ekonomi sebagai gambaran dinamika sektoral daerah.', 8),
('pdrb-triwulanan',   'PDRB Triwulanan',     'Nilai PDRB per triwulan (Q1-Q4) yang menggambarkan pola musiman dan kinerja ekonomi antar triwulan.', 9);

-- --- sub_indikator ---------------------------------------------------------
-- Ekonomi & PDRB
INSERT INTO `sub_indikator` (`kategori_id`, `nama_indikator`, `deskripsi_singkat`, `satuan`, `urutan`) VALUES
(1, 'PDRB Atas Dasar Harga Berlaku', 'Nilai tambah bruto atas dasar harga berlaku', 'Juta Rupiah', 1),
(1, 'PDRB Atas Dasar Harga Konstan', 'Nilai tambah bruto atas dasar harga konstan', 'Juta Rupiah', 2),
(1, 'Laju Pertumbuhan Ekonomi',      'Pertumbuhan PDRB atas dasar harga konstan',   'Persen', 3),
(1, 'PDRB Per Kapita',               'PDRB dibagi jumlah penduduk pertengahan tahun','Rupiah', 4),
(1, 'Inflasi',                       'Perubahan indeks harga konsumen tahunan',     'Persen', 5);

-- Pendidikan
INSERT INTO `sub_indikator` (`kategori_id`, `nama_indikator`, `deskripsi_singkat`, `satuan`, `urutan`) VALUES
(2, 'Angka Melek Huruf',            'Persentase penduduk usia 15+ yang dapat membaca dan menulis', 'Persen', 1),
(2, 'Rata-rata Lama Sekolah',       'Rata-rata lama sekolah penduduk usia 25+',                    'Tahun', 2),
(2, 'Angka Partisipasi Sekolah',    'Persentase penduduk usia sekolah yang masih bersekolah',      'Persen', 3);

-- Demografi
INSERT INTO `sub_indikator` (`kategori_id`, `nama_indikator`, `deskripsi_singkat`, `satuan`, `urutan`) VALUES
(3, 'Jumlah Penduduk',              'Total penduduk pertengahan tahun',            'Jiwa', 1),
(3, 'Laju Pertumbuhan Penduduk',    'Pertumbuhan penduduk per tahun',              'Persen', 2),
(3, 'Kepadatan Penduduk',           'Jumlah penduduk per kilometer persegi',       'Jiwa/Km2', 3);

-- Ketenagakerjaan
INSERT INTO `sub_indikator` (`kategori_id`, `nama_indikator`, `deskripsi_singkat`, `satuan`, `urutan`) VALUES
(4, 'Tingkat Partisipasi Angkatan Kerja', 'Persentase angkatan kerja terhadap usia kerja', 'Persen', 1),
(4, 'Tingkat Pengangguran Terbuka',       'Persentase pengangguran terhadap angkatan kerja','Persen', 2);

-- Kemiskinan & Sosial
INSERT INTO `sub_indikator` (`kategori_id`, `nama_indikator`, `deskripsi_singkat`, `satuan`, `urutan`) VALUES
(5, 'Persentase Penduduk Miskin',   'Jumlah penduduk miskin terhadap total penduduk', 'Persen', 1),
(5, 'Indeks Kedalaman Kemiskinan',  'Rata-rata kesenjangan pengeluaran penduduk miskin','Indeks', 2);

-- Distribusi PDRB
INSERT INTO `sub_indikator` (`kategori_id`, `nama_indikator`, `deskripsi_singkat`, `satuan`, `urutan`) VALUES
(6, 'Kontribusi Sektor Pertanian',  'Share sektor pertanian terhadap PDRB', 'Persen', 1),
(6, 'Kontribusi Sektor Industri',   'Share sektor industri pengolahan terhadap PDRB','Persen', 2);

-- IPM & Dimensi
INSERT INTO `sub_indikator` (`kategori_id`, `nama_indikator`, `deskripsi_singkat`, `satuan`, `urutan`) VALUES
(7, 'Indeks Pembangunan Manusia',   'IPM gabungan tiga dimensi',                   'Indeks', 1),
(7, 'Umur Harapan Hidup',           'Angka harapan hidup saat lahir',              'Tahun', 2),
(7, 'Pengeluaran Per Kapita',       'Pengeluaran per kapita disesuaikan',          'Ribu Rupiah', 3);

-- Laju Sektoral
INSERT INTO `sub_indikator` (`kategori_id`, `nama_indikator`, `deskripsi_singkat`, `satuan`, `urutan`) VALUES
(8, 'Laju Pertumbuhan Sektor Pertanian', 'Pertumbuhan sektor pertanian', 'Persen', 1),
(8, 'Laju Pertumbuhan Sektor Industri',  'Pertumbuhan sektor industri',  'Persen', 2);

-- PDRB Triwulanan
INSERT INTO `sub_indikator` (`kategori_id`, `nama_indikator`, `deskripsi_singkat`, `satuan`, `urutan`) VALUES
(9, 'PDRB Triwulanan ADHB', 'PDRB triwulanan atas dasar harga berlaku', 'Juta Rupiah', 1),
(9, 'PDRB Triwulanan ADHK', 'PDRB triwulanan atas dasar harga konstan','Juta Rupiah', 2);

-- --- tahun_data: 2014 - 2026 ----------------------------------------------
INSERT INTO `tahun_data` (`tahun`, `is_active`) VALUES
(2014,0),(2015,0),(2016,0),(2017,0),(2018,0),(2019,0),
(2020,0),(2021,0),(2022,0),(2023,0),(2024,0),(2025,0),(2026,1);

-- --- nilai_indikator: contoh data Ekonomi & PDRB (Tahunan) -----------------
-- PDRB Atas Dasar Harga Berlaku (juta rupiah)
INSERT INTO `nilai_indikator` (`sub_indikator_id`, `tahun_id`, `triwulan`, `nilai`)
SELECT s.`id`, t.`id`, 'Tahunan', v.`nilai`
FROM `sub_indikator` s
JOIN `tahun_data` t
JOIN (
  SELECT 2014 AS tahun, 10450000.00 AS nilai UNION ALL
  SELECT 2015, 11520000.00 UNION ALL
  SELECT 2016, 12650000.00 UNION ALL
  SELECT 2017, 13920000.00 UNION ALL
  SELECT 2018, 15310000.00 UNION ALL
  SELECT 2019, 16830000.00 UNION ALL
  SELECT 2020, 16420000.00 UNION ALL
  SELECT 2021, 17850000.00 UNION ALL
  SELECT 2022, 19640000.00 UNION ALL
  SELECT 2023, 21530000.00 UNION ALL
  SELECT 2024, 23480000.00 UNION ALL
  SELECT 2025, 25610000.00 UNION ALL
  SELECT 2026, 27890000.00
) v ON v.tahun = t.`tahun`
WHERE s.`kategori_id` = 1 AND s.`urutan` = 1;

-- PDRB Atas Dasar Harga Konstan (juta rupiah)
INSERT INTO `nilai_indikator` (`sub_indikator_id`, `tahun_id`, `triwulan`, `nilai`)
SELECT s.`id`, t.`id`, 'Tahunan', v.`nilai`
FROM `sub_indikator` s
JOIN `tahun_data` t
JOIN (
  SELECT 2014 AS tahun, 9230000.00 AS nilai UNION ALL
  SELECT 2015, 9720000.00 UNION ALL
  SELECT 2016, 10240000.00 UNION ALL
  SELECT 2017, 10780000.00 UNION ALL
  SELECT 2018, 11350000.00 UNION ALL
  SELECT 2019, 11940000.00 UNION ALL
  SELECT 2020, 11490000.00 UNION ALL
  SELECT 2021, 12010000.00 UNION ALL
  SELECT 2022, 12620000.00 UNION ALL
  SELECT 2023, 13250000.00 UNION ALL
  SELECT 2024, 13910000.00 UNION ALL
  SELECT 2025, 14620000.00 UNION ALL
  SELECT 2026, 15380000.00
) v ON v.tahun = t.`tahun`
WHERE s.`kategori_id` = 1 AND s.`urutan` = 2;

-- Laju Pertumbuhan Ekonomi (persen)
INSERT INTO `nilai_indikator` (`sub_indikator_id`, `tahun_id`, `triwulan`, `nilai`)
SELECT s.`id`, t.`id`, 'Tahunan', v.`nilai`
FROM `sub_indikator` s
JOIN `tahun_data` t
JOIN (
  SELECT 2014 AS tahun, 5.12 AS nilai UNION ALL
  SELECT 2015, 5.31 UNION ALL
  SELECT 2016, 5.35 UNION ALL
  SELECT 2017, 5.27 UNION ALL
  SELECT 2018, 5.28 UNION ALL
  SELECT 2019, 5.20 UNION ALL
  SELECT 2020, -3.77 UNION ALL
  SELECT 2021, 4.52 UNION ALL
  SELECT 2022, 5.08 UNION ALL
  SELECT 2023, 4.99 UNION ALL
  SELECT 2024, 4.98 UNION ALL
  SELECT 2025, 5.10 UNION ALL
  SELECT 2026, 5.20
) v ON v.tahun = t.`tahun`
WHERE s.`kategori_id` = 1 AND s.`urutan` = 3;

-- PDRB Per Kapita (rupiah)
INSERT INTO `nilai_indikator` (`sub_indikator_id`, `tahun_id`, `triwulan`, `nilai`)
SELECT s.`id`, t.`id`, 'Tahunan', v.`nilai`
FROM `sub_indikator` s
JOIN `tahun_data` t
JOIN (
  SELECT 2014 AS tahun, 32450000.00 AS nilai UNION ALL
  SELECT 2015, 35420000.00 UNION ALL
  SELECT 2016, 38560000.00 UNION ALL
  SELECT 2017, 41980000.00 UNION ALL
  SELECT 2018, 45730000.00 UNION ALL
  SELECT 2019, 49710000.00 UNION ALL
  SELECT 2020, 48120000.00 UNION ALL
  SELECT 2021, 51740000.00 UNION ALL
  SELECT 2022, 56310000.00 UNION ALL
  SELECT 2023, 60950000.00 UNION ALL
  SELECT 2024, 65820000.00 UNION ALL
  SELECT 2025, 71030000.00 UNION ALL
  SELECT 2026, 76540000.00
) v ON v.tahun = t.`tahun`
WHERE s.`kategori_id` = 1 AND s.`urutan` = 4;

-- Inflasi (persen)
INSERT INTO `nilai_indikator` (`sub_indikator_id`, `tahun_id`, `triwulan`, `nilai`)
SELECT s.`id`, t.`id`, 'Tahunan', v.`nilai`
FROM `sub_indikator` s
JOIN `tahun_data` t
JOIN (
  SELECT 2014 AS tahun, 8.36 AS nilai UNION ALL
  SELECT 2015, 3.35 UNION ALL
  SELECT 2016, 3.02 UNION ALL
  SELECT 2017, 3.61 UNION ALL
  SELECT 2018, 3.13 UNION ALL
  SELECT 2019, 2.72 UNION ALL
  SELECT 2020, 1.68 UNION ALL
  SELECT 2021, 1.87 UNION ALL
  SELECT 2022, 5.51 UNION ALL
  SELECT 2023, 2.61 UNION ALL
  SELECT 2024, 1.57 UNION ALL
  SELECT 2025, 2.10 UNION ALL
  SELECT 2026, 2.50
) v ON v.tahun = t.`tahun`
WHERE s.`kategori_id` = 1 AND s.`urutan` = 5;

-- --- nilai_indikator: contoh PDRB Triwulanan (Q1 - Q4) ---------------------
INSERT INTO `nilai_indikator` (`sub_indikator_id`, `tahun_id`, `triwulan`, `nilai`)
SELECT s.`id`, t.`id`, v.`triwulan`, v.`nilai`
FROM `sub_indikator` s
JOIN `tahun_data` t
JOIN (
  SELECT 2024 AS tahun, 'Q1' AS triwulan, 5620000.00 AS nilai UNION ALL
  SELECT 2024, 'Q2', 5890000.00 UNION ALL
  SELECT 2024, 'Q3', 6010000.00 UNION ALL
  SELECT 2024, 'Q4', 5960000.00 UNION ALL
  SELECT 2025, 'Q1', 6120000.00 UNION ALL
  SELECT 2025, 'Q2', 6380000.00 UNION ALL
  SELECT 2025, 'Q3', 6540000.00 UNION ALL
  SELECT 2025, 'Q4', 6470000.00 UNION ALL
  SELECT 2026, 'Q1', 6690000.00
) v ON v.tahun = t.`tahun`
WHERE s.`kategori_id` = 9 AND s.`urutan` = 1;

-- --- indicator_guides: contoh panduan indikator lintas kategori ------------
INSERT INTO `indicator_guides`
  (`category`, `name`, `abbreviation`, `unit`, `description`, `formula`, `source`, `urutan`) VALUES
('ekonomi-pdrb', 'Produk Domestik Regional Bruto Atas Dasar Harga Konstan', 'PDRB ADHK', 'Milyar Rp',
  'Nilai tambah bruto seluruh barang dan jasa yang dihasilkan wilayah pada periode tertentu yang dinilai menggunakan harga tahun dasar 2010, sehingga menggambarkan pertumbuhan riil ekonomi tanpa pengaruh perubahan harga.',
  'PDRB ADHK = Σ (Output sektor × Harga tahun dasar 2010)',
  'BPS Kota Pangkal Pinang - Publikasi PDRB tahunan', 1),
('ekonomi-pdrb', 'Produk Domestik Regional Bruto Atas Dasar Harga Berlaku', 'PDRB ADHB', 'Milyar Rp',
  'Nilai tambah bruto seluruh barang dan jasa yang dihasilkan wilayah yang dinilai berdasarkan harga yang berlaku pada tahun berjalan, mencerminkan nilai nominal perekonomian daerah.',
  'PDRB ADHB = Σ Nilai Tambah Bruto sektor (harga berlaku)',
  'BPS Kota Pangkal Pinang - Publikasi PDRB tahunan', 2),
('ekonomi-pdrb', 'Laju Pertumbuhan Ekonomi', 'LPE', '%',
  'Persentase perubahan PDRB atas dasar harga konstan dibandingkan tahun sebelumnya, menunjukkan seberapa cepat perekonomian daerah tumbuh.',
  'LPE = ((PDRB ADHK t − PDRB ADHK t-1) / PDRB ADHK t-1) × 100',
  'BPS Kota Pangkal Pinang - Publikasi PDRB tahunan', 3),
('ekonomi-pdrb', 'PDRB Per Kapita', 'PDRB/Kapita', 'Ribu Rp',
  'Nilai PDRB dibagi jumlah penduduk pertengahan tahun, menggambarkan rata-rata output ekonomi yang dihasilkan per orang penduduk.',
  'PDRB per Kapita = PDRB ADHB / Jumlah Penduduk Pertengahan Tahun',
  'BPS Kota Pangkal Pinang - Publikasi PDRB tahunan', 4),
('pendidikan', 'Angka Melek Huruf', 'AMH', '%',
  'Persentase penduduk usia 15 tahun ke atas yang mampu membaca dan menulis huruf latin, sebagai gambaran dasar capaian pendidikan.',
  'AMH = (Penduduk usia 15+ yang melek huruf / Penduduk usia 15+) × 100',
  'BPS Kota Pangkal Pinang - Statistik Pendidikan', 1),
('pendidikan', 'Rata-rata Lama Sekolah', 'RLS', 'Tahun',
  'Rata-rata jumlah tahun yang dihabiskan penduduk usia 25 tahun ke atas untuk menempuh pendidikan formal.',
  'RLS = Σ (Lama sekolah penduduk usia 25+) / Jumlah penduduk usia 25+',
  'BPS Kota Pangkal Pinang - Statistik Pendidikan', 2),
('pendidikan', 'Harapan Lama Sekolah', 'HLS', 'Tahun',
  'Lamanya pendidikan formal yang diharapkan akan dirasakan anak berusia 7 tahun ke depan, mencerminkan akses terhadap pendidikan.',
  'HLS = Σ (Angka Partisipasi Sekolah × 1 tahun)',
  'BPS Kota Pangkal Pinang - Statistik Pendidikan', 3),
('demografi', 'Jumlah Penduduk', 'JP', 'Jiwa',
  'Total penduduk yang berdomisili di wilayah pada periode pertengahan tahun berdasarkan proyeksi atau hasil sensus.',
  'Jumlah Penduduk = Penduduk laki-laki + Penduduk perempuan',
  'BPS Kota Pangkal Pinang - Proyeksi Penduduk', 1),
('demografi', 'Laju Pertumbuhan Penduduk', 'LPP', '%',
  'Persentase perubahan jumlah penduduk dibandingkan tahun sebelumnya, menggambarkan dinamika kependudukan wilayah.',
  'LPP = ((Penduduk t − Penduduk t-1) / Penduduk t-1) × 100',
  'BPS Kota Pangkal Pinang - Proyeksi Penduduk', 2),
('ketenagakerjaan', 'Tingkat Pengangguran Terbuka', 'TPT', '%',
  'Persentase jumlah pengangguran terhadap total angkatan kerja, menunjukkan besarnya tenaga kerja yang belum terserap pasar kerja.',
  'TPT = (Pengangguran / Angkatan Kerja) × 100',
  'BPS Kota Pangkal Pinang - Sakernas', 1),
('ketenagakerjaan', 'Tingkat Partisipasi Angkatan Kerja', 'TPAK', '%',
  'Persentase penduduk usia kerja yang termasuk angkatan kerja (bekerja maupun mencari kerja) terhadap total penduduk usia kerja.',
  'TPAK = (Angkatan Kerja / Penduduk Usia Kerja) × 100',
  'BPS Kota Pangkal Pinang - Sakernas', 2),
('kemiskinan-sosial', 'Persentase Penduduk Miskin', 'P0', '%',
  'Persentase penduduk yang berada di bawah garis kemiskinan terhadap total penduduk, mengukur luasnya kemiskinan.',
  'P0 = (Jumlah Penduduk Miskin / Jumlah Penduduk) × 100',
  'BPS Kota Pangkal Pinang - Data Kemiskinan', 1),
('kemiskinan-sosial', 'Indeks Kedalaman Kemiskinan', 'P1', 'Indeks',
  'Ukuran rata-rata kesenjangan pengeluaran penduduk miskin terhadap garis kemiskinan, menunjukkan kedalaman kemiskinan.',
  'P1 = (1/n) × Σ ((z − yi) / z) untuk yi < z',
  'BPS Kota Pangkal Pinang - Data Kemiskinan', 2),
('distribusi-pdrb', 'Kontribusi Sektor Pertanian', 'Share Pertanian', '%',
  'Persentase kontribusi sektor pertanian terhadap total PDRB, menggambarkan peran sektor dalam struktur ekonomi daerah.',
  'Kontribusi = (PDRB Pertanian / PDRB Total) × 100',
  'BPS Kota Pangkal Pinang - Publikasi PDRB tahunan', 1),
('ipm-dimensi', 'Indeks Pembangunan Manusia', 'IPM', 'Indeks',
  'Indeks komposit yang mengukur capaian pembangunan manusia berbasis tiga dimensi: kesehatan, pendidikan, dan standar hidup layak.',
  'IPM = (I_Kesehatan × I_Pendidikan × I_Pengeluaran)^(1/3)',
  'BPS Kota Pangkal Pinang - Publikasi IPM', 1),
('ipm-dimensi', 'Umur Harapan Hidup', 'UHH', 'Tahun',
  'Rata-rata perkiraan lama hidup yang akan dijalani seseorang sejak lahir, mencerminkan derajat kesehatan masyarakat.',
  'UHH = Σ (Peluang hidup pada tiap usia)',
  'BPS Kota Pangkal Pinang - Publikasi IPM', 2),
('laju-sektoral', 'Laju Pertumbuhan Sektor Pertanian', 'LP Pertanian', '%',
  'Pertumbuhan nilai tambah sektor pertanian atas dasar harga konstan dibandingkan tahun sebelumnya.',
  'LP Sektor = ((NTB Sektor t − NTB Sektor t-1) / NTB Sektor t-1) × 100',
  'BPS Kota Pangkal Pinang - Publikasi PDRB tahunan', 1);

-- ============================================================================
--  Selesai. Login default: admin / Admin@2026!
--  Segera ganti password melalui menu Manajemen User setelah login pertama.
-- ============================================================================
