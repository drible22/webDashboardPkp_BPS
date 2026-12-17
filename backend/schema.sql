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
  `kelompok`         VARCHAR(150) NULL COMMENT 'Nama seksi/grup tampilan (mis. 3 kelompok PDRB Triwulanan)',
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
  `nilai`            DECIMAL(18,4) NULL COMMENT 'Mendukung hingga 4 angka desimal',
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
('admin', '$2a$12$WBwZ4EjFXXFaxJ80v3aMCeEMz5o.7jQh9W2rEUM/PX3cNrtVlGXq.', 'admin');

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

-- --- sub_indikator: 8 Kategori Utama (67) + PDRB Triwulanan (90) -----------
-- (Kategori 1-8. Kategori 9 PDRB Triwulanan - 3 kelompok / 90 indikator mengikuti di bawah.)
-- Untuk memuat ulang data master ini tanpa membangun ulang seluruh skema,
-- jalankan: mysql -u root dashboard_pkp < backend/seed_indikator.sql

-- Kategori 1: Ekonomi dan PDRB (4 indikator)
INSERT INTO `sub_indikator` (`kategori_id`, `nama_indikator`, `deskripsi_singkat`, `satuan`, `urutan`) VALUES
(1, 'PDRB ADHK',                'Nilai tambah bruto atas dasar harga konstan (tahun dasar)', 'Miliar Rp', 1),
(1, 'PDRB ADHB',                'Nilai tambah bruto atas dasar harga berlaku',               'Miliar Rp', 2),
(1, 'Laju Pertumbuhan Ekonomi', 'Pertumbuhan PDRB ADHK dibanding tahun sebelumnya',          '%',         3),
(1, 'Laju Inflasi Tahunan',     'Perubahan indeks harga konsumen tahunan',                   '%',         4);

-- Kategori 2: Pendidikan (11 indikator)
INSERT INTO `sub_indikator` (`kategori_id`, `nama_indikator`, `deskripsi_singkat`, `satuan`, `urutan`) VALUES
(2, 'Angka Melek Huruf',      'Persentase penduduk usia 15+ yang dapat membaca dan menulis', '%', 1),
(2, 'Rata-rata Lama Sekolah', 'Rata-rata lama sekolah penduduk usia 25+',                    'Tahun', 2),
(2, 'APM SD/MI',              'Angka Partisipasi Murni jenjang SD/MI',                        '%', 3),
(2, 'APM SMP/MTs',            'Angka Partisipasi Murni jenjang SMP/MTs',                      '%', 4),
(2, 'APM SMA/SMK/MA',         'Angka Partisipasi Murni jenjang SMA/SMK/MA',                   '%', 5),
(2, 'APK SD/MI',              'Angka Partisipasi Kasar jenjang SD/MI',                        '%', 6),
(2, 'APK SMP/MTs',            'Angka Partisipasi Kasar jenjang SMP/MTs',                      '%', 7),
(2, 'APK SMA/SMK/MA',         'Angka Partisipasi Kasar jenjang SMA/SMK/MA',                   '%', 8),
(2, 'APS 7–12 Tahun',         'Angka Partisipasi Sekolah usia 7–12 tahun',                    '%', 9),
(2, 'APS 13–15 Tahun',        'Angka Partisipasi Sekolah usia 13–15 tahun',                   '%', 10),
(2, 'APS 16–18 Tahun',        'Angka Partisipasi Sekolah usia 16–18 tahun',                   '%', 11);

-- Kategori 3: Demografi (6 indikator)
INSERT INTO `sub_indikator` (`kategori_id`, `nama_indikator`, `deskripsi_singkat`, `satuan`, `urutan`) VALUES
(3, 'Laju Pertumbuhan Penduduk',              'Pertumbuhan penduduk per tahun',                  '%', 1),
(3, 'Kepadatan Penduduk',                     'Jumlah penduduk per kilometer persegi',           'jiwa/km²', 2),
(3, 'Jumlah Penduduk',                        'Total penduduk pertengahan tahun',                'jiwa', 3),
(3, 'Penduduk Usia Produktif (15–64 Tahun)',  'Penduduk usia 15–64 tahun',                       'jiwa', 4),
(3, 'Angka Ketergantungan',                   'Rasio penduduk non-produktif terhadap produktif', '-', 5),
(3, 'Penduduk Usia Lanjut (60+ Tahun)',       'Penduduk usia 60 tahun ke atas',                  'jiwa', 6);

-- Kategori 4: Ketenagakerjaan (2 indikator)
INSERT INTO `sub_indikator` (`kategori_id`, `nama_indikator`, `deskripsi_singkat`, `satuan`, `urutan`) VALUES
(4, 'Tingkat Pengangguran Terbuka (TPT)',         'Persentase pengangguran terhadap angkatan kerja',        '%', 1),
(4, 'Tingkat Partisipasi Angkatan Kerja (TPAK)', 'Persentase angkatan kerja terhadap penduduk usia kerja', '%', 2);

-- Kategori 5: Kemiskinan dan Sosial (5 indikator)
INSERT INTO `sub_indikator` (`kategori_id`, `nama_indikator`, `deskripsi_singkat`, `satuan`, `urutan`) VALUES
(5, 'Garis Kemiskinan (Per Kapita per Bulan)', 'Batas pengeluaran minimum per kapita per bulan',    'Rp', 1),
(5, 'Persentase Penduduk Miskin (P0)',         'Proporsi penduduk di bawah garis kemiskinan',       '%', 2),
(5, 'Indeks Kedalaman Kemiskinan (P1)',        'Rata-rata kesenjangan pengeluaran penduduk miskin', '-', 3),
(5, 'Indeks Keparahan Kemiskinan (P2)',        'Ketimpangan pengeluaran antar penduduk miskin',     '-', 4),
(5, 'Angka Kriminalitas',                      'Jumlah tindak kriminal per periode',                'kasus', 5);

-- Kategori 6: Distribusi PDRB (17 indikator, satuan %)
INSERT INTO `sub_indikator` (`kategori_id`, `nama_indikator`, `deskripsi_singkat`, `satuan`, `urutan`) VALUES
(6, 'Pertanian, Kehutanan, dan Perikanan',                                          'Kontribusi sektor pertanian, kehutanan, dan perikanan terhadap total PDRB', '%', 1),
(6, 'Pertambangan dan Penggalian',                                                   'Kontribusi sektor pertambangan dan penggalian terhadap total PDRB',         '%', 2),
(6, 'Industri Pengolahan',                                                           'Kontribusi sektor industri pengolahan terhadap total PDRB',                 '%', 3),
(6, 'Pengadaan Listrik dan Gas',                                                     'Kontribusi sektor pengadaan listrik dan gas terhadap total PDRB',           '%', 4),
(6, 'Pengadaan Air, Pengelolaan Sampah, Limbah dan Daur Ulang',                      'Kontribusi sektor pengadaan air dan pengelolaan sampah terhadap total PDRB', '%', 5),
(6, 'Konstruksi',                                                                    'Kontribusi sektor konstruksi terhadap total PDRB',                          '%', 6),
(6, 'Perdagangan Besar dan Eceran; Reparasi Mobil dan Sepeda Motor',                 'Kontribusi sektor perdagangan terhadap total PDRB',                         '%', 7),
(6, 'Transportasi dan Pergudangan',                                                  'Kontribusi sektor transportasi dan pergudangan terhadap total PDRB',        '%', 8),
(6, 'Penyediaan Akomodasi dan Makan Minum',                                          'Kontribusi sektor akomodasi dan makan minum terhadap total PDRB',           '%', 9),
(6, 'Informasi dan Komunikasi',                                                      'Kontribusi sektor informasi dan komunikasi terhadap total PDRB',            '%', 10),
(6, 'Jasa Keuangan dan Asuransi',                                                    'Kontribusi sektor jasa keuangan dan asuransi terhadap total PDRB',          '%', 11),
(6, 'Real Estate',                                                                   'Kontribusi sektor real estate terhadap total PDRB',                         '%', 12),
(6, 'Jasa Perusahaan',                                                               'Kontribusi sektor jasa perusahaan terhadap total PDRB',                     '%', 13),
(6, 'Administrasi Pemerintahan, Pertahanan dan Jaminan Sosial Wajib',                'Kontribusi sektor administrasi pemerintahan terhadap total PDRB',           '%', 14),
(6, 'Jasa Pendidikan',                                                               'Kontribusi sektor jasa pendidikan terhadap total PDRB',                     '%', 15),
(6, 'Jasa Kesehatan dan Kegiatan Sosial',                                            'Kontribusi sektor jasa kesehatan dan kegiatan sosial terhadap total PDRB',  '%', 16),
(6, 'Jasa Lainnya',                                                                  'Kontribusi sektor jasa lainnya terhadap total PDRB',                        '%', 17);

-- Kategori 7: IPM dan Dimensi (5 indikator)
INSERT INTO `sub_indikator` (`kategori_id`, `nama_indikator`, `deskripsi_singkat`, `satuan`, `urutan`) VALUES
(7, 'Indeks Pembangunan Manusia (IPM)',     'Indeks komposit pembangunan manusia',                      'Indeks',        1),
(7, 'Angka Harapan Hidup saat Lahir (AHH)', 'Angka harapan hidup saat lahir (dimensi kesehatan)',       'Tahun',         2),
(7, 'Harapan Lama Sekolah (HLS)',           'Harapan lama sekolah (dimensi pendidikan)',                'Tahun',         3),
(7, 'Rata-rata Lama Sekolah (RLS)',         'Rata-rata lama sekolah (dimensi pendidikan)',              'Tahun',         4),
(7, 'Pengeluaran per Kapita Disesuaikan',   'Pengeluaran per kapita disesuaikan (standar hidup layak)', 'Ribu Rp/tahun', 5);

-- Kategori 8: Laju Sektoral (17 indikator, satuan %, mendukung negatif)
INSERT INTO `sub_indikator` (`kategori_id`, `nama_indikator`, `deskripsi_singkat`, `satuan`, `urutan`) VALUES
(8, 'Pertanian, Kehutanan, dan Perikanan',                           'Laju pertumbuhan sektor pertanian, kehutanan, dan perikanan',  '%', 1),
(8, 'Pertambangan dan Penggalian',                                   'Laju pertumbuhan sektor pertambangan dan penggalian',          '%', 2),
(8, 'Industri Pengolahan',                                           'Laju pertumbuhan sektor industri pengolahan',                  '%', 3),
(8, 'Pengadaan Listrik dan Gas',                                     'Laju pertumbuhan sektor pengadaan listrik dan gas',            '%', 4),
(8, 'Pengadaan Air, Pengelolaan Sampah, Limbah dan Daur Ulang',      'Laju pertumbuhan sektor pengadaan air dan pengelolaan sampah', '%', 5),
(8, 'Konstruksi',                                                    'Laju pertumbuhan sektor konstruksi',                           '%', 6),
(8, 'Perdagangan Besar dan Eceran; Reparasi Mobil dan Sepeda Motor', 'Laju pertumbuhan sektor perdagangan',                          '%', 7),
(8, 'Transportasi dan Pergudangan',                                  'Laju pertumbuhan sektor transportasi dan pergudangan',         '%', 8),
(8, 'Penyediaan Akomodasi dan Makan Minum',                          'Laju pertumbuhan sektor akomodasi dan makan minum',            '%', 9),
(8, 'Informasi dan Komunikasi',                                      'Laju pertumbuhan sektor informasi dan komunikasi',             '%', 10),
(8, 'Jasa Keuangan dan Asuransi',                                    'Laju pertumbuhan sektor jasa keuangan dan asuransi',           '%', 11),
(8, 'Real Estate',                                                   'Laju pertumbuhan sektor real estate',                          '%', 12),
(8, 'Jasa Perusahaan',                                               'Laju pertumbuhan sektor jasa perusahaan',                      '%', 13),
(8, 'Administrasi Pemerintahan, Pertahanan dan Jaminan Sosial Wajib','Laju pertumbuhan sektor administrasi pemerintahan',            '%', 14),
(8, 'Jasa Pendidikan',                                               'Laju pertumbuhan sektor jasa pendidikan',                      '%', 15),
(8, 'Jasa Kesehatan dan Kegiatan Sosial',                            'Laju pertumbuhan sektor jasa kesehatan dan kegiatan sosial',   '%', 16),
(8, 'Jasa Lainnya',                                                  'Laju pertumbuhan sektor jasa lainnya',                         '%', 17);

-- Kategori 9: PDRB Triwulanan - 3 kelompok utama / 90 indikator ------------
-- Mengikuti format BPS: 17 Lapangan Usaha (A..R,S,T,U) + baris agregat
-- "Produk Domestik Regional Bruto" pada setiap kelompok.
--   Kelompok 1: Laju Pertumbuhan PDRB Triwulanan ADHK (2010=100) - Persen (%)
--               memuat metrik q-to-q, y-on-y, c-to-c (18 x 3 = 54 baris)
--   Kelompok 2: Nilai PDRB Triwulanan ADHK (2010=100)  - Milyar Rupiah (18)
--   Kelompok 3: Nilai PDRB Triwulanan ADHB             - Milyar Rupiah (18)
SET @k9 := (SELECT id FROM kategori_indikator WHERE slug = 'pdrb-triwulanan');

-- Kelompok 1: Laju Pertumbuhan (q-to-q, y-on-y, c-to-c)
INSERT INTO `sub_indikator` (`kategori_id`, `nama_indikator`, `deskripsi_singkat`, `satuan`, `kelompok`, `urutan`)
SELECT @k9,
       CONCAT(lu.nama, ' — ', m.metrik),
       CONCAT('Laju pertumbuhan ', m.metrik, ' lapangan usaha ', lu.nama),
       'Persen (%)',
       'Laju Pertumbuhan PDRB Triwulanan Atas Dasar Harga Konstan (2010=100)',
       (lu.ord - 1) * 3 + m.ord
  FROM (
    SELECT 1 AS ord, 'A. Pertanian, Kehutanan dan Perikanan' AS nama UNION ALL
    SELECT 2, 'B. Pertambangan dan Penggalian' UNION ALL
    SELECT 3, 'C. Industri Pengolahan' UNION ALL
    SELECT 4, 'D. Pengadaan Listrik dan Gas' UNION ALL
    SELECT 5, 'E. Pengadaan Air, Pengelolaan Sampah, Limbah dan Daur Ulang' UNION ALL
    SELECT 6, 'F. Konstruksi' UNION ALL
    SELECT 7, 'G. Perdagangan Besar dan Eceran, Reparasi Mobil dan Sepeda Motor' UNION ALL
    SELECT 8, 'H. Transportasi dan Pergudangan' UNION ALL
    SELECT 9, 'I. Penyediaan Akomodasi dan Makan Minum' UNION ALL
    SELECT 10, 'J. Informasi dan Komunikasi' UNION ALL
    SELECT 11, 'K. Jasa Keuangan dan Asuransi' UNION ALL
    SELECT 12, 'L. Real Estat' UNION ALL
    SELECT 13, 'M,N. Jasa Perusahaan' UNION ALL
    SELECT 14, 'O. Administrasi Pemerintahan, Pertahanan dan Jaminan Sosial Wajib' UNION ALL
    SELECT 15, 'P. Jasa Pendidikan' UNION ALL
    SELECT 16, 'Q. Jasa Kesehatan dan Kegiatan Sosial' UNION ALL
    SELECT 17, 'R,S,T,U. Jasa Lainnya' UNION ALL
    SELECT 18, 'Produk Domestik Regional Bruto'
  ) AS lu
  CROSS JOIN (
    SELECT 1 AS ord, 'q-to-q' AS metrik UNION ALL
    SELECT 2, 'y-on-y' UNION ALL
    SELECT 3, 'c-to-c'
  ) AS m;

-- Kelompok 2: Nilai PDRB Triwulanan ADHK (2010=100)
INSERT INTO `sub_indikator` (`kategori_id`, `nama_indikator`, `deskripsi_singkat`, `satuan`, `kelompok`, `urutan`)
SELECT @k9,
       lu.nama,
       CONCAT('Nilai PDRB triwulanan ADHK (2010=100) lapangan usaha ', lu.nama),
       'Milyar Rupiah',
       'Nilai PDRB Triwulanan Atas Dasar Harga Konstan (2010=100)',
       54 + lu.ord
  FROM (
    SELECT 1 AS ord, 'A. Pertanian, Kehutanan dan Perikanan' AS nama UNION ALL
    SELECT 2, 'B. Pertambangan dan Penggalian' UNION ALL
    SELECT 3, 'C. Industri Pengolahan' UNION ALL
    SELECT 4, 'D. Pengadaan Listrik dan Gas' UNION ALL
    SELECT 5, 'E. Pengadaan Air, Pengelolaan Sampah, Limbah dan Daur Ulang' UNION ALL
    SELECT 6, 'F. Konstruksi' UNION ALL
    SELECT 7, 'G. Perdagangan Besar dan Eceran, Reparasi Mobil dan Sepeda Motor' UNION ALL
    SELECT 8, 'H. Transportasi dan Pergudangan' UNION ALL
    SELECT 9, 'I. Penyediaan Akomodasi dan Makan Minum' UNION ALL
    SELECT 10, 'J. Informasi dan Komunikasi' UNION ALL
    SELECT 11, 'K. Jasa Keuangan dan Asuransi' UNION ALL
    SELECT 12, 'L. Real Estat' UNION ALL
    SELECT 13, 'M,N. Jasa Perusahaan' UNION ALL
    SELECT 14, 'O. Administrasi Pemerintahan, Pertahanan dan Jaminan Sosial Wajib' UNION ALL
    SELECT 15, 'P. Jasa Pendidikan' UNION ALL
    SELECT 16, 'Q. Jasa Kesehatan dan Kegiatan Sosial' UNION ALL
    SELECT 17, 'R,S,T,U. Jasa Lainnya' UNION ALL
    SELECT 18, 'Produk Domestik Regional Bruto'
  ) AS lu;

-- Kelompok 3: Nilai PDRB Triwulanan ADHB
INSERT INTO `sub_indikator` (`kategori_id`, `nama_indikator`, `deskripsi_singkat`, `satuan`, `kelompok`, `urutan`)
SELECT @k9,
       lu.nama,
       CONCAT('Nilai PDRB triwulanan ADHB lapangan usaha ', lu.nama),
       'Milyar Rupiah',
       'Nilai PDRB Triwulanan Atas Dasar Harga Berlaku',
       72 + lu.ord
  FROM (
    SELECT 1 AS ord, 'A. Pertanian, Kehutanan dan Perikanan' AS nama UNION ALL
    SELECT 2, 'B. Pertambangan dan Penggalian' UNION ALL
    SELECT 3, 'C. Industri Pengolahan' UNION ALL
    SELECT 4, 'D. Pengadaan Listrik dan Gas' UNION ALL
    SELECT 5, 'E. Pengadaan Air, Pengelolaan Sampah, Limbah dan Daur Ulang' UNION ALL
    SELECT 6, 'F. Konstruksi' UNION ALL
    SELECT 7, 'G. Perdagangan Besar dan Eceran, Reparasi Mobil dan Sepeda Motor' UNION ALL
    SELECT 8, 'H. Transportasi dan Pergudangan' UNION ALL
    SELECT 9, 'I. Penyediaan Akomodasi dan Makan Minum' UNION ALL
    SELECT 10, 'J. Informasi dan Komunikasi' UNION ALL
    SELECT 11, 'K. Jasa Keuangan dan Asuransi' UNION ALL
    SELECT 12, 'L. Real Estat' UNION ALL
    SELECT 13, 'M,N. Jasa Perusahaan' UNION ALL
    SELECT 14, 'O. Administrasi Pemerintahan, Pertahanan dan Jaminan Sosial Wajib' UNION ALL
    SELECT 15, 'P. Jasa Pendidikan' UNION ALL
    SELECT 16, 'Q. Jasa Kesehatan dan Kegiatan Sosial' UNION ALL
    SELECT 17, 'R,S,T,U. Jasa Lainnya' UNION ALL
    SELECT 18, 'Produk Domestik Regional Bruto'
  ) AS lu;

-- --- tahun_data: 2014 - 2026 ----------------------------------------------
INSERT INTO `tahun_data` (`tahun`, `is_active`) VALUES
(2014,0),(2015,0),(2016,0),(2017,0),(2018,0),(2019,0),
(2020,0),(2021,0),(2022,0),(2023,0),(2024,0),(2025,0),(2026,1);

-- --- nilai_indikator: contoh data Ekonomi & PDRB (Tahunan) -----------------
-- PDRB ADHK (miliar rupiah) -> urutan 1
INSERT INTO `nilai_indikator` (`sub_indikator_id`, `tahun_id`, `triwulan`, `nilai`)
SELECT s.`id`, t.`id`, 'Tahunan', v.`nilai`
FROM `sub_indikator` s
JOIN `tahun_data` t
JOIN (
  SELECT 2014 AS tahun, 9230.00 AS nilai UNION ALL
  SELECT 2015, 9720.00 UNION ALL
  SELECT 2016, 10240.00 UNION ALL
  SELECT 2017, 10780.00 UNION ALL
  SELECT 2018, 11350.00 UNION ALL
  SELECT 2019, 11940.00 UNION ALL
  SELECT 2020, 11490.00 UNION ALL
  SELECT 2021, 12010.00 UNION ALL
  SELECT 2022, 12620.00 UNION ALL
  SELECT 2023, 13250.00 UNION ALL
  SELECT 2024, 13910.00 UNION ALL
  SELECT 2025, 14620.00 UNION ALL
  SELECT 2026, 15380.00
) v ON v.tahun = t.`tahun`
WHERE s.`kategori_id` = 1 AND s.`urutan` = 1;

-- PDRB ADHB (miliar rupiah) -> urutan 2
INSERT INTO `nilai_indikator` (`sub_indikator_id`, `tahun_id`, `triwulan`, `nilai`)
SELECT s.`id`, t.`id`, 'Tahunan', v.`nilai`
FROM `sub_indikator` s
JOIN `tahun_data` t
JOIN (
  SELECT 2014 AS tahun, 10450.00 AS nilai UNION ALL
  SELECT 2015, 11520.00 UNION ALL
  SELECT 2016, 12650.00 UNION ALL
  SELECT 2017, 13920.00 UNION ALL
  SELECT 2018, 15310.00 UNION ALL
  SELECT 2019, 16830.00 UNION ALL
  SELECT 2020, 16420.00 UNION ALL
  SELECT 2021, 17850.00 UNION ALL
  SELECT 2022, 19640.00 UNION ALL
  SELECT 2023, 21530.00 UNION ALL
  SELECT 2024, 23480.00 UNION ALL
  SELECT 2025, 25610.00 UNION ALL
  SELECT 2026, 27890.00
) v ON v.tahun = t.`tahun`
WHERE s.`kategori_id` = 1 AND s.`urutan` = 2;

-- Laju Pertumbuhan Ekonomi (persen) -> urutan 3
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

-- Laju Inflasi Tahunan (persen) -> urutan 4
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
WHERE s.`kategori_id` = 1 AND s.`urutan` = 4;

-- --- nilai_indikator: contoh PDRB Triwulanan ADHK (Q1 - Q4) ----------------
-- Contoh untuk lapangan usaha "A. Pertanian..." (kelompok 2, urutan 55), Milyar Rupiah.
INSERT INTO `nilai_indikator` (`sub_indikator_id`, `tahun_id`, `triwulan`, `nilai`)
SELECT s.`id`, t.`id`, v.`triwulan`, v.`nilai`
FROM `sub_indikator` s
JOIN `tahun_data` t
JOIN (
  SELECT 2024 AS tahun, 'Q1' AS triwulan, 1150.00 AS nilai UNION ALL
  SELECT 2024, 'Q2', 1180.00 UNION ALL
  SELECT 2024, 'Q3', 1210.00 UNION ALL
  SELECT 2024, 'Q4', 1240.00 UNION ALL
  SELECT 2025, 'Q1', 1280.00 UNION ALL
  SELECT 2025, 'Q2', 1310.00 UNION ALL
  SELECT 2025, 'Q3', 1345.00 UNION ALL
  SELECT 2025, 'Q4', 1370.00 UNION ALL
  SELECT 2026, 'Q1', 1410.00
) v ON v.tahun = t.`tahun`
WHERE s.`kategori_id` = 9
  AND s.`kelompok` = 'Nilai PDRB Triwulanan Atas Dasar Harga Konstan (2010=100)'
  AND s.`urutan` = 55;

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
('ekonomi-pdrb', 'Laju Inflasi Tahunan', 'Inflasi', '%',
  'Tingkat perubahan persentase Indeks Harga Konsumen (IHK) Kota Pangkal Pinang dari tahun sebelumnya, menggambarkan kenaikan harga barang dan jasa secara umum.',
  'Inflasi = ((IHK t − IHK t-1) / IHK t-1) × 100',
  'BPS Kota Pangkal Pinang - Publikasi Indeks Harga Konsumen', 5),
('ekonomi-pdrb', 'Pertumbuhan Ekonomi Triwulanan (q-to-q)', 'q-to-q', '%',
  'Persentase perubahan PDRB atas dasar harga konstan pada suatu triwulan dibandingkan triwulan sebelumnya, menunjukkan dinamika jangka pendek per triwulan.',
  'q-to-q = ((PDRB ADHK t − PDRB ADHK t-1) / PDRB ADHK t-1) × 100',
  'BPS Kota Pangkal Pinang - Publikasi PDRB Triwulanan', 6),
('ekonomi-pdrb', 'Pertumbuhan Ekonomi Triwulanan (y-on-y)', 'y-on-y', '%',
  'Persentase perubahan PDRB atas dasar harga konstan pada suatu triwulan dibandingkan triwulan yang sama pada tahun sebelumnya, menghilangkan pengaruh musiman.',
  'y-on-y = ((PDRB ADHK t − PDRB ADHK t-4) / PDRB ADHK t-4) × 100',
  'BPS Kota Pangkal Pinang - Publikasi PDRB Triwulanan', 7),
('ekonomi-pdrb', 'Pertumbuhan Ekonomi Triwulanan (c-to-c)', 'c-to-c', '%',
  'Persentase perubahan nilai PDRB kumulatif atas dasar harga konstan sampai dengan suatu triwulan dibandingkan periode kumulatif yang sama pada tahun sebelumnya.',
  'c-to-c = ((PDRB kumulatif s.d. TW t − PDRB kumulatif periode sama tahun lalu) / PDRB kumulatif tahun lalu) × 100',
  'BPS Kota Pangkal Pinang - Publikasi PDRB Triwulanan', 8),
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
  'BPS Kota Pangkal Pinang - Publikasi PDRB tahunan', 1),
('pdrb-triwulanan', 'Laju Pertumbuhan PDRB Triwulanan Atas Dasar Harga Konstan (2010=100)', 'Laju TW ADHK', 'Persen (%)',
  'Persentase perubahan PDRB triwulanan ADHK (tahun dasar 2010) per triwulan, memuat tiga metrik: q-to-q (terhadap triwulan sebelumnya), y-on-y (terhadap triwulan yang sama tahun sebelumnya), dan c-to-c (kumulatif terhadap periode kumulatif yang sama tahun sebelumnya). Memuat 17 Lapangan Usaha (A s.d. R,S,T,U) dan baris agregat Produk Domestik Regional Bruto.',
  'q-to-q = ((NTB_t − NTB_t-1) / NTB_t-1) × 100 ; y-on-y = ((NTB_t − NTB_t-4) / NTB_t-4) × 100 ; c-to-c dihitung atas nilai kumulatif',
  'BPS Kota Pangkal Pinang - Publikasi PDRB Triwulanan', 1),
('pdrb-triwulanan', 'Nilai PDRB Triwulanan Atas Dasar Harga Konstan (2010=100)', 'Nilai TW ADHK', 'Milyar Rupiah',
  'Nilai tambah bruto seluruh lapangan usaha per triwulan yang dinilai dengan harga tahun dasar 2010, memuat Triwulan I s.d. Triwulan IV dan nilai Tahunan untuk 17 Lapangan Usaha (A s.d. R,S,T,U) serta baris agregat Produk Domestik Regional Bruto.',
  'Nilai TW ADHK = Σ (Output lapangan usaha × Harga tahun dasar 2010)',
  'BPS Kota Pangkal Pinang - Publikasi PDRB Triwulanan', 2),
('pdrb-triwulanan', 'Nilai PDRB Triwulanan Atas Dasar Harga Berlaku (ADHB)', 'Nilai TW ADHB', 'Milyar Rupiah',
  'Nilai tambah bruto seluruh lapangan usaha per triwulan yang dinilai dengan harga berlaku pada tahun berjalan, memuat Triwulan I s.d. Triwulan IV dan nilai Tahunan untuk 17 Lapangan Usaha (A s.d. R,S,T,U) serta baris agregat Produk Domestik Regional Bruto.',
  'Nilai TW ADHB = Σ Nilai Tambah Bruto lapangan usaha (harga berlaku)',
  'BPS Kota Pangkal Pinang - Publikasi PDRB Triwulanan', 3);

-- ============================================================================
--  Selesai. Login default: admin / Admin@2026!
--  Segera ganti password melalui menu Manajemen User setelah login pertama.
-- ============================================================================
