import { Router } from 'express';

import pool from '../config/db.js';

const router = Router();

/**
 * GET /api/ringkasan  (PUBLIK, read-only)
 * Ringkasan siap-pakai untuk halaman publik (landing):
 *   - metadata tahun: jumlah, rentang (awal-akhir), tahun aktif
 *   - total kategori, total indikator (sub-indikator), jumlah sektor ekonomi
 *   - daftar kategori + nilai terbaru tiap sub-indikator (periode "Tahunan")
 *
 * Nilai yang dikirim adalah nilai terakhir yang tersedia per indikator sehingga
 * kartu ringkasan tidak menampilkan tanda "-" selama data memang sudah diisi.
 */
router.get('/ringkasan', async (_req, res) => {
  try {
    const [kategoriRows] = await pool.execute(
      'SELECT id, slug, nama_kategori, penjelasan, urutan FROM kategori_indikator ORDER BY urutan ASC, id ASC'
    );
    const [subRows] = await pool.execute(
      `SELECT id, kategori_id, nama_indikator, deskripsi_singkat, satuan, kelompok, urutan
         FROM sub_indikator
        ORDER BY kategori_id ASC, urutan ASC, id ASC`
    );
    const [tahunRows] = await pool.execute(
      'SELECT id, tahun, is_active FROM tahun_data ORDER BY tahun ASC'
    );
    const [nilaiRows] = await pool.execute(
      `SELECT n.sub_indikator_id, t.tahun, n.nilai
         FROM nilai_indikator n
         JOIN tahun_data t ON t.id = n.tahun_id
        WHERE n.triwulan = 'Tahunan' AND n.nilai IS NOT NULL`
    );

    /* Nilai per sub-indikator diurutkan naik berdasarkan tahun. */
    const nilaiPerSub = new Map();
    nilaiRows.forEach((row) => {
      if (!nilaiPerSub.has(row.sub_indikator_id)) nilaiPerSub.set(row.sub_indikator_id, []);
      nilaiPerSub.get(row.sub_indikator_id).push({ tahun: Number(row.tahun), nilai: Number(row.nilai) });
    });
    nilaiPerSub.forEach((list) => list.sort((a, b) => a.tahun - b.tahun));

    /* Sub-indikator dikelompokkan per kategori (menjaga urutan dari DB). */
    const subPerKategori = new Map();
    subRows.forEach((sub) => {
      if (!subPerKategori.has(sub.kategori_id)) subPerKategori.set(sub.kategori_id, []);
      subPerKategori.get(sub.kategori_id).push(sub);
    });

    const kategori = kategoriRows.map((kategoriRow) => {
      const subs = subPerKategori.get(kategoriRow.id) || [];
      let tahunTerbaru = null;

      const indikator = subs.map((sub) => {
        const list = nilaiPerSub.get(sub.id);
        const terakhir = list && list.length > 0 ? list[list.length - 1] : null;
        if (terakhir && (tahunTerbaru === null || terakhir.tahun > tahunTerbaru)) {
          tahunTerbaru = terakhir.tahun;
        }
        return {
          id: sub.id,
          nama_indikator: sub.nama_indikator,
          deskripsi_singkat: sub.deskripsi_singkat,
          satuan: sub.satuan,
          kelompok: sub.kelompok,
          urutan: sub.urutan,
          nilai: terakhir ? terakhir.nilai : null,
          tahun: terakhir ? terakhir.tahun : null,
        };
      });

      return {
        slug: kategoriRow.slug,
        nama_kategori: kategoriRow.nama_kategori,
        penjelasan: kategoriRow.penjelasan,
        urutan: kategoriRow.urutan,
        jumlah_sub: subs.length,
        tahun_terbaru: tahunTerbaru,
        indikator,
      };
    });

    const tahunAktif = tahunRows.find((row) => row.is_active) || null;
    const sektorKategori = kategori.find((item) => item.slug === 'distribusi-pdrb');

    return res.json({
      tahun: {
        jumlah: tahunRows.length,
        awal: tahunRows.length > 0 ? Number(tahunRows[0].tahun) : null,
        akhir: tahunRows.length > 0 ? Number(tahunRows[tahunRows.length - 1].tahun) : null,
        aktif: tahunAktif ? Number(tahunAktif.tahun) : null,
      },
      totalKategori: kategoriRows.length,
      totalIndikator: subRows.length,
      sektorEkonomi: sektorKategori ? sektorKategori.jumlah_sub : 0,
      kategori,
    });
  } catch (error) {
    console.error('[ringkasan] error:', error.message);
    return res.status(500).json({ message: 'Gagal memuat ringkasan dashboard.' });
  }
});

export default router;
