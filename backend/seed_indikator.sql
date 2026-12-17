-- ============================================================================
--  SEEDER MASTER DATA: 8 Kategori Utama / 67 Indikator
--  Dashboard Indikator Pembangunan
--
--  Cara pakai:
--    mysql -u root dashboard_pkp < backend/seed_indikator.sql
--
--  Sifat seeder: RESET TEPAT 67
--    - Semua sub_indikator (beserta nilai_indikator-nya, via ON DELETE CASCADE)
--      pada Kategori 1-8 akan DIHAPUS lalu diisi ulang tepat sesuai spesifikasi.
--    - Kategori 9 (PDRB Triwulanan) TIDAK diubah.
--    - Tabel nilai_indikator.nilai dinaikkan menjadi DECIMAL(18,4) agar mendukung
--      hingga 4 angka desimal (indeks P1/P2, laju pertumbuhan, dsb.).
--
--  Login admin default: admin / Admin@2026!
-- ============================================================================

SET NAMES utf8mb4;

-- Kategori 1-8 (kategori ke-9 PDRB Triwulanan dibiarkan).
SET @k1 := (SELECT id FROM kategori_indikator WHERE slug = 'ekonomi-pdrb');
SET @k2 := (SELECT id FROM kategori_indikator WHERE slug = 'pendidikan');
SET @k3 := (SELECT id FROM kategori_indikator WHERE slug = 'demografi');
SET @k4 := (SELECT id FROM kategori_indikator WHERE slug = 'ketenagakerjaan');
SET @k5 := (SELECT id FROM kategori_indikator WHERE slug = 'kemiskinan-sosial');
SET @k6 := (SELECT id FROM kategori_indikator WHERE slug = 'distribusi-pdrb');
SET @k7 := (SELECT id FROM kategori_indikator WHERE slug = 'ipm-dimensi');
SET @k8 := (SELECT id FROM kategori_indikator WHERE slug = 'laju-sektoral');

-- ---------------------------------------------------------------------------
-- 1) Naikkan presisi kolom nilai menjadi 4 angka desimal.
-- ---------------------------------------------------------------------------
ALTER TABLE `nilai_indikator` MODIFY COLUMN `nilai` DECIMAL(18,4) NULL;

-- ---------------------------------------------------------------------------
-- 2) Reset sub_indikator (nilai_indikator ikut terhapus via ON DELETE CASCADE).
-- ---------------------------------------------------------------------------
DELETE FROM `sub_indikator` WHERE `kategori_id` IN (@k1, @k2, @k3, @k4, @k5, @k6, @k7, @k8);

-- ---------------------------------------------------------------------------
-- 3) Kategori 1: Ekonomi dan PDRB (4 indikator)
-- ---------------------------------------------------------------------------
INSERT INTO `sub_indikator` (`kategori_id`, `nama_indikator`, `deskripsi_singkat`, `satuan`, `urutan`) VALUES
(@k1, 'PDRB ADHK',                   'Nilai tambah bruto atas dasar harga konstan (tahun dasar)', 'Miliar Rp', 1),
(@k1, 'PDRB ADHB',                   'Nilai tambah bruto atas dasar harga berlaku',               'Miliar Rp', 2),
(@k1, 'Laju Pertumbuhan Ekonomi',    'Pertumbuhan PDRB ADHK dibanding tahun sebelumnya',          '%',         3),
(@k1, 'Laju Inflasi Tahunan',        'Perubahan indeks harga konsumen tahunan',                   '%',         4);

-- ---------------------------------------------------------------------------
-- 4) Kategori 2: Pendidikan (11 indikator)
-- ---------------------------------------------------------------------------
INSERT INTO `sub_indikator` (`kategori_id`, `nama_indikator`, `deskripsi_singkat`, `satuan`, `urutan`) VALUES
(@k2, 'Angka Melek Huruf',      'Persentase penduduk usia 15+ yang dapat membaca dan menulis', '%', 1),
(@k2, 'Rata-rata Lama Sekolah', 'Rata-rata lama sekolah penduduk usia 25+',                    'Tahun', 2),
(@k2, 'APM SD/MI',              'Angka Partisipasi Murni jenjang SD/MI',                        '%', 3),
(@k2, 'APM SMP/MTs',            'Angka Partisipasi Murni jenjang SMP/MTs',                      '%', 4),
(@k2, 'APM SMA/SMK/MA',         'Angka Partisipasi Murni jenjang SMA/SMK/MA',                   '%', 5),
(@k2, 'APK SD/MI',              'Angka Partisipasi Kasar jenjang SD/MI',                        '%', 6),
(@k2, 'APK SMP/MTs',            'Angka Partisipasi Kasar jenjang SMP/MTs',                      '%', 7),
(@k2, 'APK SMA/SMK/MA',         'Angka Partisipasi Kasar jenjang SMA/SMK/MA',                   '%', 8),
(@k2, 'APS 7–12 Tahun',         'Angka Partisipasi Sekolah usia 7–12 tahun',                    '%', 9),
(@k2, 'APS 13–15 Tahun',        'Angka Partisipasi Sekolah usia 13–15 tahun',                   '%', 10),
(@k2, 'APS 16–18 Tahun',        'Angka Partisipasi Sekolah usia 16–18 tahun',                   '%', 11);

-- ---------------------------------------------------------------------------
-- 5) Kategori 3: Demografi (6 indikator)
-- ---------------------------------------------------------------------------
INSERT INTO `sub_indikator` (`kategori_id`, `nama_indikator`, `deskripsi_singkat`, `satuan`, `urutan`) VALUES
(@k3, 'Laju Pertumbuhan Penduduk',            'Pertumbuhan penduduk per tahun',                       '%', 1),
(@k3, 'Kepadatan Penduduk',                   'Jumlah penduduk per kilometer persegi',                'jiwa/km²', 2),
(@k3, 'Jumlah Penduduk',                      'Total penduduk pertengahan tahun',                     'jiwa', 3),
(@k3, 'Penduduk Usia Produktif (15–64 Tahun)', 'Penduduk usia 15–64 tahun',                           'jiwa', 4),
(@k3, 'Angka Ketergantungan',                 'Rasio penduduk non-produktif terhadap produktif',      '-', 5),
(@k3, 'Penduduk Usia Lanjut (60+ Tahun)',     'Penduduk usia 60 tahun ke atas',                       'jiwa', 6);

-- ---------------------------------------------------------------------------
-- 6) Kategori 4: Ketenagakerjaan (2 indikator)
-- ---------------------------------------------------------------------------
INSERT INTO `sub_indikator` (`kategori_id`, `nama_indikator`, `deskripsi_singkat`, `satuan`, `urutan`) VALUES
(@k4, 'Tingkat Pengangguran Terbuka (TPT)',  'Persentase pengangguran terhadap angkatan kerja', '%', 1),
(@k4, 'Tingkat Partisipasi Angkatan Kerja (TPAK)', 'Persentase angkatan kerja terhadap penduduk usia kerja', '%', 2);

-- ---------------------------------------------------------------------------
-- 7) Kategori 5: Kemiskinan dan Sosial (5 indikator)
-- ---------------------------------------------------------------------------
INSERT INTO `sub_indikator` (`kategori_id`, `nama_indikator`, `deskripsi_singkat`, `satuan`, `urutan`) VALUES
(@k5, 'Garis Kemiskinan (Per Kapita per Bulan)', 'Batas pengeluaran minimum per kapita per bulan',           'Rp', 1),
(@k5, 'Persentase Penduduk Miskin (P0)',         'Proporsi penduduk di bawah garis kemiskinan',              '%', 2),
(@k5, 'Indeks Kedalaman Kemiskinan (P1)',        'Rata-rata kesenjangan pengeluaran penduduk miskin',        '-', 3),
(@k5, 'Indeks Keparahan Kemiskinan (P2)',        'Ketimpangan pengeluaran antar penduduk miskin',            '-', 4),
(@k5, 'Angka Kriminalitas',                      'Jumlah tindak kriminal per periode',                       'kasus', 5);

-- ---------------------------------------------------------------------------
-- 8) Kategori 6: Distribusi PDRB (17 indikator, satuan %)
-- ---------------------------------------------------------------------------
INSERT INTO `sub_indikator` (`kategori_id`, `nama_indikator`, `deskripsi_singkat`, `satuan`, `urutan`) VALUES
(@k6, 'Pertanian, Kehutanan, dan Perikanan',                                            'Kontribusi sektor pertanian, kehutanan, dan perikanan terhadap total PDRB', '%', 1),
(@k6, 'Pertambangan dan Penggalian',                                                    'Kontribusi sektor pertambangan dan penggalian terhadap total PDRB',         '%', 2),
(@k6, 'Industri Pengolahan',                                                            'Kontribusi sektor industri pengolahan terhadap total PDRB',                 '%', 3),
(@k6, 'Pengadaan Listrik dan Gas',                                                      'Kontribusi sektor pengadaan listrik dan gas terhadap total PDRB',           '%', 4),
(@k6, 'Pengadaan Air, Pengelolaan Sampah, Limbah dan Daur Ulang',                       'Kontribusi sektor pengadaan air dan pengelolaan sampah terhadap total PDRB', '%', 5),
(@k6, 'Konstruksi',                                                                     'Kontribusi sektor konstruksi terhadap total PDRB',                          '%', 6),
(@k6, 'Perdagangan Besar dan Eceran; Reparasi Mobil dan Sepeda Motor',                  'Kontribusi sektor perdagangan terhadap total PDRB',                         '%', 7),
(@k6, 'Transportasi dan Pergudangan',                                                   'Kontribusi sektor transportasi dan pergudangan terhadap total PDRB',        '%', 8),
(@k6, 'Penyediaan Akomodasi dan Makan Minum',                                           'Kontribusi sektor akomodasi dan makan minum terhadap total PDRB',           '%', 9),
(@k6, 'Informasi dan Komunikasi',                                                       'Kontribusi sektor informasi dan komunikasi terhadap total PDRB',            '%', 10),
(@k6, 'Jasa Keuangan dan Asuransi',                                                     'Kontribusi sektor jasa keuangan dan asuransi terhadap total PDRB',          '%', 11),
(@k6, 'Real Estate',                                                                    'Kontribusi sektor real estate terhadap total PDRB',                         '%', 12),
(@k6, 'Jasa Perusahaan',                                                                'Kontribusi sektor jasa perusahaan terhadap total PDRB',                     '%', 13),
(@k6, 'Administrasi Pemerintahan, Pertahanan dan Jaminan Sosial Wajib',                 'Kontribusi sektor administrasi pemerintahan terhadap total PDRB',           '%', 14),
(@k6, 'Jasa Pendidikan',                                                                'Kontribusi sektor jasa pendidikan terhadap total PDRB',                     '%', 15),
(@k6, 'Jasa Kesehatan dan Kegiatan Sosial',                                             'Kontribusi sektor jasa kesehatan dan kegiatan sosial terhadap total PDRB',  '%', 16),
(@k6, 'Jasa Lainnya',                                                                   'Kontribusi sektor jasa lainnya terhadap total PDRB',                        '%', 17);

-- ---------------------------------------------------------------------------
-- 9) Kategori 7: IPM dan Dimensi (5 indikator)
-- ---------------------------------------------------------------------------
INSERT INTO `sub_indikator` (`kategori_id`, `nama_indikator`, `deskripsi_singkat`, `satuan`, `urutan`) VALUES
(@k7, 'Indeks Pembangunan Manusia (IPM)',      'Indeks komposit pembangunan manusia',                     'Indeks',       1),
(@k7, 'Angka Harapan Hidup saat Lahir (AHH)',  'Angka harapan hidup saat lahir (dimensi kesehatan)',      'Tahun',        2),
(@k7, 'Harapan Lama Sekolah (HLS)',            'Harapan lama sekolah (dimensi pendidikan)',               'Tahun',        3),
(@k7, 'Rata-rata Lama Sekolah (RLS)',          'Rata-rata lama sekolah (dimensi pendidikan)',             'Tahun',        4),
(@k7, 'Pengeluaran per Kapita Disesuaikan',    'Pengeluaran per kapita disesuaikan (standar hidup layak)','Ribu Rp/tahun',5);

-- ---------------------------------------------------------------------------
-- 10) Kategori 8: Laju Sektoral (17 indikator, satuan %, mendukung negatif)
-- ---------------------------------------------------------------------------
INSERT INTO `sub_indikator` (`kategori_id`, `nama_indikator`, `deskripsi_singkat`, `satuan`, `urutan`) VALUES
(@k8, 'Pertanian, Kehutanan, dan Perikanan',                            'Laju pertumbuhan sektor pertanian, kehutanan, dan perikanan', '%', 1),
(@k8, 'Pertambangan dan Penggalian',                                    'Laju pertumbuhan sektor pertambangan dan penggalian',         '%', 2),
(@k8, 'Industri Pengolahan',                                            'Laju pertumbuhan sektor industri pengolahan',                 '%', 3),
(@k8, 'Pengadaan Listrik dan Gas',                                      'Laju pertumbuhan sektor pengadaan listrik dan gas',           '%', 4),
(@k8, 'Pengadaan Air, Pengelolaan Sampah, Limbah dan Daur Ulang',       'Laju pertumbuhan sektor pengadaan air dan pengelolaan sampah','%', 5),
(@k8, 'Konstruksi',                                                     'Laju pertumbuhan sektor konstruksi',                          '%', 6),
(@k8, 'Perdagangan Besar dan Eceran; Reparasi Mobil dan Sepeda Motor',  'Laju pertumbuhan sektor perdagangan',                         '%', 7),
(@k8, 'Transportasi dan Pergudangan',                                   'Laju pertumbuhan sektor transportasi dan pergudangan',        '%', 8),
(@k8, 'Penyediaan Akomodasi dan Makan Minum',                           'Laju pertumbuhan sektor akomodasi dan makan minum',           '%', 9),
(@k8, 'Informasi dan Komunikasi',                                       'Laju pertumbuhan sektor informasi dan komunikasi',            '%', 10),
(@k8, 'Jasa Keuangan dan Asuransi',                                     'Laju pertumbuhan sektor jasa keuangan dan asuransi',          '%', 11),
(@k8, 'Real Estate',                                                    'Laju pertumbuhan sektor real estate',                         '%', 12),
(@k8, 'Jasa Perusahaan',                                                'Laju pertumbuhan sektor jasa perusahaan',                     '%', 13),
(@k8, 'Administrasi Pemerintahan, Pertahanan dan Jaminan Sosial Wajib', 'Laju pertumbuhan sektor administrasi pemerintahan',           '%', 14),
(@k8, 'Jasa Pendidikan',                                                'Laju pertumbuhan sektor jasa pendidikan',                     '%', 15),
(@k8, 'Jasa Kesehatan dan Kegiatan Sosial',                             'Laju pertumbuhan sektor jasa kesehatan dan kegiatan sosial',  '%', 16),
(@k8, 'Jasa Lainnya',                                                   'Laju pertumbuhan sektor jasa lainnya',                        '%', 17);

-- ============================================================================
-- Verifikasi cepat (opsional):
--   SELECT k.nama_kategori, COUNT(s.id) AS jumlah FROM kategori_indikator k
--   LEFT JOIN sub_indikator s ON s.kategori_id = k.id GROUP BY k.id ORDER BY k.urutan;
--   -- Total Kategori 1-8 = 67 indikator.
-- ============================================================================
