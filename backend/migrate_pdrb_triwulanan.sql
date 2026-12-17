-- ============================================================================
--  MIGRASI: Struktur baru PDRB Triwulanan (3 kelompok utama / 90 indikator)
--  HANYA menyentuh kategori slug = 'pdrb-triwulanan'. Kategori 1-8 TIDAK diubah.
--
--  Cara pakai (DB live `dashboard_pkp`):
--    mysql -u root --default-character-set=utf8mb4 dashboard_pkp < backend/migrate_pdrb_triwulanan.sql
--
--  Ringkasan:
--    - Menambah kolom `sub_indikator.kelompok` (idempotent).
--    - Memindahkan nilai lama agregat ADHB/ADHK ke baris agregat baru
--      "Produk Domestik Regional Bruto" dengan konversi satuan Juta -> Milyar (÷1000).
--    - Mengganti sub_indikator kategori PDRB Triwulanan menjadi 3 kelompok / 90 baris
--      mengikuti format BPS (17 Lapangan Usaha + baris agregat PDRB).
-- ============================================================================

SET NAMES utf8mb4;

-- ---------------------------------------------------------------------------
-- 1) Kolom `kelompok` (idempotent) + presisi kolom nilai.
-- ---------------------------------------------------------------------------
SET @has_kelompok := (
  SELECT COUNT(*) FROM information_schema.COLUMNS
   WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'sub_indikator' AND COLUMN_NAME = 'kelompok'
);
SET @ddl := IF(@has_kelompok = 0,
  'ALTER TABLE `sub_indikator` ADD COLUMN `kelompok` VARCHAR(150) NULL AFTER `satuan`',
  'DO 0');
PREPARE stmt FROM @ddl; EXECUTE stmt; DEALLOCATE PREPARE stmt;

ALTER TABLE `nilai_indikator` MODIFY COLUMN `nilai` DECIMAL(18,4) NULL;

SET @k9 := (SELECT id FROM kategori_indikator WHERE slug = 'pdrb-triwulanan');

-- ---------------------------------------------------------------------------
-- 2) Simpan sementara nilai lama (agregat ADHB & ADHK) -> konversi Juta ke Milyar.
-- ---------------------------------------------------------------------------
DROP TEMPORARY TABLE IF EXISTS `tmp_old_pdrb`;
CREATE TEMPORARY TABLE `tmp_old_pdrb` (
  `jenis`    VARCHAR(10)   NOT NULL,
  `tahun_id` INT UNSIGNED  NOT NULL,
  `triwulan` VARCHAR(10)   NOT NULL,
  `nilai`    DECIMAL(18,4) NULL
);
INSERT INTO `tmp_old_pdrb` (`jenis`, `tahun_id`, `triwulan`, `nilai`)
SELECT CASE WHEN s.`nama_indikator` LIKE '%ADHB%' THEN 'ADHB' ELSE 'ADHK' END,
       n.`tahun_id`,
       n.`triwulan`,
       n.`nilai` / 1000
  FROM `nilai_indikator` n
  JOIN `sub_indikator`   s ON s.`id` = n.`sub_indikator_id`
 WHERE s.`kategori_id` = @k9;

-- ---------------------------------------------------------------------------
-- 3) Hapus sub_indikator lama kategori PDRB Triwulanan (nilai ikut terhapus).
-- ---------------------------------------------------------------------------
DELETE FROM `sub_indikator` WHERE `kategori_id` = @k9;

-- ---------------------------------------------------------------------------
-- 4) Kelompok 1: Laju Pertumbuhan ADHK (2010=100) - Persen (%)
--    metrik q-to-q, y-on-y, c-to-c (18 x 3 = 54 baris, urutan 1-54)
-- ---------------------------------------------------------------------------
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

-- ---------------------------------------------------------------------------
-- 5) Kelompok 2: Nilai PDRB Triwulanan ADHK (2010=100) - Milyar Rupiah (urutan 55-72)
-- ---------------------------------------------------------------------------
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

-- ---------------------------------------------------------------------------
-- 6) Kelompok 3: Nilai PDRB Triwulanan ADHB - Milyar Rupiah (urutan 73-90)
-- ---------------------------------------------------------------------------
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

-- ---------------------------------------------------------------------------
-- 7) Kembalikan nilai lama ke baris agregat baru:
--    ADHK -> urutan 72 ; ADHB -> urutan 90 (keduanya "Produk Domestik Regional Bruto")
-- ---------------------------------------------------------------------------
SET @sub_adhk := (SELECT id FROM `sub_indikator` WHERE `kategori_id` = @k9 AND `urutan` = 72 LIMIT 1);
SET @sub_adhb := (SELECT id FROM `sub_indikator` WHERE `kategori_id` = @k9 AND `urutan` = 90 LIMIT 1);

INSERT INTO `nilai_indikator` (`sub_indikator_id`, `tahun_id`, `triwulan`, `nilai`)
SELECT @sub_adhb, `tahun_id`, `triwulan`, `nilai`
  FROM `tmp_old_pdrb` WHERE `jenis` = 'ADHB'
ON DUPLICATE KEY UPDATE `nilai` = VALUES(`nilai`);

INSERT INTO `nilai_indikator` (`sub_indikator_id`, `tahun_id`, `triwulan`, `nilai`)
SELECT @sub_adhk, `tahun_id`, `triwulan`, `nilai`
  FROM `tmp_old_pdrb` WHERE `jenis` = 'ADHK'
ON DUPLICATE KEY UPDATE `nilai` = VALUES(`nilai`);

DROP TEMPORARY TABLE IF EXISTS `tmp_old_pdrb`;

-- ---------------------------------------------------------------------------
-- Verifikasi:
--   SELECT GROUP_CONCAT(DISTINCT kelompok) FROM sub_indikator WHERE kategori_id = @k9;
--   SELECT COUNT(*) FROM sub_indikator WHERE kategori_id = @k9;  -- harus 90
-- ---------------------------------------------------------------------------
