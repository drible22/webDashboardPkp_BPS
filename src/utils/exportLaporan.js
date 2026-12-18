/* ==========================================================================
   Utilitas Export Laporan per Kategori
   Format: CSV, JSON, Excel (.xlsx), Gambar (.png/.jpg), PowerPoint (.pptx)
   Library berat (exceljs, html-to-image, pptxgenjs) dimuat secara dinamis
   agar tidak membebani bundle awal.
   ========================================================================== */

const XLSX_MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

function pad(value) {
  return String(value).padStart(2, '0');
}

/* ------------------------------- Format data ------------------------------ */

export function formatPeriode(periode) {
  if (periode.dari === null || periode.dari === undefined) return '—';
  if (periode.dari === periode.sampai) return `Tahun ${periode.dari}`;
  return `Tahun ${periode.dari}–${periode.sampai}`;
}

export function formatTanggalExport(iso) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleString('id-ID', { dateStyle: 'long', timeStyle: 'short' });
}

function formatNilai(value) {
  if (value === null || value === undefined) return '—';
  return new Intl.NumberFormat('id-ID', { maximumFractionDigits: 2 }).format(value);
}

/**
 * Susun dataset siap-ekspor (dipakai semua format agar konsisten).
 * Bentuk: { kategori, periode, indikator, columns, rows, tanggal }
 */
export function buildDataset({ kategori, subIndikator, years, nilaiMap, triwulan }) {
  const indikator = subIndikator.map((sub) => ({
    id: sub.id,
    nama: sub.nama_indikator,
    satuan: sub.satuan || '',
    label: sub.satuan ? `${sub.nama_indikator} (${sub.satuan})` : sub.nama_indikator,
  }));

  const rows = years.map((tahun) => {
    const row = { Tahun: tahun.tahun };
    indikator.forEach((item) => {
      const raw = nilaiMap.get(`${item.id}:${tahun.id}`);
      row[item.label] =
        raw === undefined || raw === null || raw === '' ? null : Number(raw);
    });
    return row;
  });

  const tahunList = years.map((tahun) => tahun.tahun);

  return {
    kategori: {
      slug: kategori.slug,
      nama: kategori.nama_kategori,
      penjelasan: kategori.penjelasan || '',
    },
    periode: {
      triwulan: triwulan || 'Tahunan',
      dari: tahunList.length > 0 ? tahunList[0] : null,
      sampai: tahunList.length > 0 ? tahunList[tahunList.length - 1] : null,
    },
    indikator,
    columns: ['Tahun', ...indikator.map((item) => item.label)],
    rows,
    tanggal: new Date().toISOString(),
  };
}

export function buildFileName(dataset, extension) {
  const now = new Date();
  const stamp = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}`;
  return `laporan-${dataset.kategori.slug}-${stamp}.${extension}`;
}

/* ------------------------------- Unduhan file ----------------------------- */

function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

function downloadDataUrl(dataUrl, filename) {
  const link = document.createElement('a');
  link.href = dataUrl;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
}

/* ---------------------------------- CSV ----------------------------------- */

function csvCell(value) {
  if (value === null || value === undefined) return '';
  const text = String(value);
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export function exportCsv(dataset) {
  const info = [
    [`Laporan ${dataset.kategori.nama}`],
    [`Periode: ${formatPeriode(dataset.periode)} (${dataset.periode.triwulan})`],
    [`Tanggal export: ${formatTanggalExport(dataset.tanggal)}`],
    [`Jumlah baris data: ${dataset.rows.length}`],
    [],
  ].map((line) => line.map(csvCell).join(','));

  const body = [
    dataset.columns.map(csvCell).join(','),
    ...dataset.rows.map((row) => dataset.columns.map((column) => csvCell(row[column])).join(',')),
  ];

  const content = `${info.join('\r\n')}\r\n${body.join('\r\n')}`;
  downloadBlob(new Blob([`\uFEFF${content}`], { type: 'text/csv;charset=utf-8;' }), buildFileName(dataset, 'csv'));
}

/* ---------------------------------- JSON ---------------------------------- */

export function exportJson(dataset) {
  const payload = {
    kategori: dataset.kategori,
    periode: { ...dataset.periode, label: formatPeriode(dataset.periode) },
    indikator: dataset.indikator.map(({ nama, satuan }) => ({ nama, satuan })),
    jumlahBaris: dataset.rows.length,
    tanggalExport: dataset.tanggal,
    data: dataset.rows,
  };

  downloadBlob(
    new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' }),
    buildFileName(dataset, 'json')
  );
}

/* --------------------------------- Excel ---------------------------------- */

export async function exportExcel(dataset) {
  const module = await import('exceljs');
  const ExcelJS = module.default || module;

  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'Dashboard Indikator Pembangunan';
  workbook.created = new Date();

  /* Sheet 1 - Ringkasan */
  const ringkasan = workbook.addWorksheet('Ringkasan');
  ringkasan.columns = [{ width: 32 }, { width: 46 }];

  const judul = ringkasan.getCell('A1');
  judul.value = `Laporan ${dataset.kategori.nama}`;
  judul.font = { bold: true, size: 16, color: { argb: 'FF1D4ED8' } };

  const meta = [
    ['Kategori', dataset.kategori.nama],
    ['Periode', `${formatPeriode(dataset.periode)} · ${dataset.periode.triwulan}`],
    ['Jumlah Sub-Indikator', dataset.indikator.length],
    ['Jumlah Baris Data', dataset.rows.length],
    ['Tanggal Export', formatTanggalExport(dataset.tanggal)],
  ];
  meta.forEach(([label, value]) => {
    const row = ringkasan.addRow([label, value]);
    row.getCell(1).font = { bold: true };
  });

  ringkasan.addRow([]);
  const headKpi = ringkasan.addRow(['Indikator', 'Nilai Terbaru']);
  headKpi.font = { bold: true };

  dataset.indikator.forEach((item) => {
    const terbaru = [...dataset.rows].reverse().find((row) => row[item.label] !== null);
    ringkasan.addRow([item.label, terbaru ? terbaru[item.label] : '—']);
  });

  /* Sheet 2 - Data */
  const data = workbook.addWorksheet('Data');
  data.columns = dataset.columns.map((column) => ({
    width: Math.min(38, Math.max(12, column.length + 4)),
  }));

  const titleRow = data.addRow([`Laporan ${dataset.kategori.nama} — ${formatPeriode(dataset.periode)}`]);
  titleRow.font = { bold: true, size: 13 };
  data.addRow([`Diekspor: ${formatTanggalExport(dataset.tanggal)} (${dataset.periode.triwulan})`]);
  data.addRow([]);

  const headerRow = data.addRow(dataset.columns);
  headerRow.eachCell((cell) => {
    cell.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1D4ED8' } };
    cell.alignment = { vertical: 'middle' };
  });

  dataset.rows.forEach((row) => {
    const excelRow = data.addRow(dataset.columns.map((column) => row[column]));
    excelRow.eachCell((cell, index) => {
      if (index > 1) cell.numFmt = '#,##0.00';
    });
  });

  data.views = [{ state: 'frozen', ySplit: 4 }];

  const buffer = await workbook.xlsx.writeBuffer();
  downloadBlob(new Blob([buffer], { type: XLSX_MIME }), buildFileName(dataset, 'xlsx'));
}

/* --------------------------------- Gambar --------------------------------- */

/**
 * Tangkap elemen (grafik/tabel) menjadi gambar resolusi tinggi (high-DPI).
 * @returns {Promise<string>} data URL gambar
 */
export async function captureImage(node, { format = 'png' } = {}) {
  if (!node) throw new Error('Area yang akan diekspor tidak ditemukan.');

  const { toPng, toJpeg } = await import('html-to-image');
  const styles = getComputedStyle(document.body);
  const background = styles.getPropertyValue('--surface').trim() || '#ffffff';

  const options = {
    pixelRatio: 2,
    backgroundColor: background,
    cacheBust: true,
    skipFonts: true,
    width: node.scrollWidth,
    height: node.scrollHeight,
  };

  const dataUrl =
    format === 'jpeg'
      ? await toJpeg(node, { ...options, quality: 0.95 })
      : await toPng(node, options);

  return dataUrl;
}

export async function exportImage(node, dataset, format = 'png') {
  const dataUrl = await captureImage(node, { format });
  downloadDataUrl(dataUrl, buildFileName(dataset, format === 'jpeg' ? 'jpg' : 'png'));
}

/* ------------------------------- PowerPoint ------------------------------- */

export async function exportPptx(dataset, charts = []) {
  const module = await import('pptxgenjs');
  const PptxGenJS = module.default || module;

  const pptx = new PptxGenJS();
  pptx.layout = 'LAYOUT_WIDE';
  pptx.author = 'Dashboard Indikator Pembangunan';
  pptx.title = `Laporan ${dataset.kategori.nama}`;

  /* --- Slide 1: Cover + KPI utama --- */
  const cover = pptx.addSlide();
  cover.background = { color: '0B1220' };

  cover.addText('LAPORAN INDIKATOR PEMBANGUNAN', {
    x: 0.6,
    y: 0.7,
    w: 12.1,
    h: 0.4,
    fontSize: 12,
    bold: true,
    charSpacing: 2,
    color: '9DC0FF',
  });
  cover.addText(dataset.kategori.nama, {
    x: 0.6,
    y: 1.1,
    w: 12.1,
    h: 0.9,
    fontSize: 34,
    bold: true,
    color: 'FFFFFF',
  });
  cover.addText(
    `Periode ${formatPeriode(dataset.periode)} · ${dataset.periode.triwulan}  |  Dicetak: ${formatTanggalExport(dataset.tanggal)}`,
    { x: 0.6, y: 2.05, w: 12.1, h: 0.4, fontSize: 13, color: '94A6C2' }
  );

  const kpi = dataset.indikator.slice(0, 4);
  const boxWidth = 2.9;
  const gap = 0.32;
  const startX = 0.6;
  kpi.forEach((item, index) => {
    const terbaru = [...dataset.rows].reverse().find((row) => row[item.label] !== null);
    const x = startX + index * (boxWidth + gap);
    const y = 3.05;

    cover.addShape(pptx.ShapeType.rect, {
      x,
      y,
      w: boxWidth,
      h: 1.55,
      fill: { color: '152A4E' },
      line: { color: '2F6BFF', width: 1 },
    });
    cover.addText(item.label, {
      x: x + 0.12,
      y: y + 0.14,
      w: boxWidth - 0.24,
      h: 0.6,
      fontSize: 10,
      color: '9DC0FF',
    });
    cover.addText(terbaru ? formatNilai(terbaru[item.label]) : '—', {
      x: x + 0.12,
      y: y + 0.72,
      w: boxWidth - 0.24,
      h: 0.55,
      fontSize: 18,
      bold: true,
      color: 'FFFFFF',
    });
  });

  cover.addText(`Total ${dataset.indikator.length} sub-indikator · ${dataset.rows.length} baris data`, {
    x: 0.6,
    y: 5.0,
    w: 12.1,
    h: 0.4,
    fontSize: 12,
    color: '94A6C2',
  });
  if (dataset.kategori.penjelasan) {
    cover.addText(dataset.kategori.penjelasan, {
      x: 0.6,
      y: 5.45,
      w: 12.1,
      h: 1.2,
      fontSize: 11,
      color: 'C7D3E6',
      valign: 'top',
    });
  }

  /* --- Slide grafik: satu grafik = satu slide tersendiri --- */
  if (charts.length === 0) {
    const empty = pptx.addSlide();
    empty.background = { color: 'FFFFFF' };
    empty.addText('Grafik tidak tersedia untuk diekspor.', {
      x: 0.5,
      y: 3.4,
      w: 12.33,
      h: 0.5,
      fontSize: 14,
      color: '64748B',
      align: 'center',
    });
  } else {
    charts.forEach((chart) => {
      const slide = pptx.addSlide();
      slide.background = { color: 'FFFFFF' };

      slide.addText(chart.title, {
        x: 0.5,
        y: 0.32,
        w: 12.33,
        h: 0.6,
        fontSize: 20,
        bold: true,
        color: '1B3FB0',
      });
      slide.addText(
        `${dataset.kategori.nama} · Periode ${formatPeriode(dataset.periode)} · ${dataset.periode.triwulan}`,
        { x: 0.5, y: 0.92, w: 12.33, h: 0.32, fontSize: 11, color: '64748B' }
      );

      if (chart.dataUrl) {
        slide.addImage({
          data: chart.dataUrl,
          x: 0.6,
          y: 1.35,
          w: 12.13,
          h: 5.75,
          sizing: { type: 'contain', w: 12.13, h: 5.75 },
        });
      } else {
        slide.addText('Grafik tidak tersedia untuk diekspor.', {
          x: 0.5,
          y: 3.6,
          w: 12.33,
          h: 0.5,
          fontSize: 14,
          color: '64748B',
          align: 'center',
        });
      }
    });
  }

  /* --- Slide terakhir: Tabel data (otomatis dipecah bila melebihi satu slide) --- */
  const headerCells = dataset.columns.map((column) => ({
    text: column,
    options: {
      bold: true,
      color: 'FFFFFF',
      fill: { color: '1D4ED8' },
      fontSize: 11,
    },
  }));

  const bodyCells = dataset.rows.map((row) =>
    dataset.columns.map((column) => ({
      text: row[column] === null ? '—' : formatNilai(row[column]),
      options: { fontSize: 10, color: '1E293B' },
    }))
  );

  const tableSlide = pptx.addSlide();
  tableSlide.background = { color: 'FFFFFF' };
  tableSlide.addText(`Tabel Data — ${dataset.kategori.nama}`, {
    x: 0.5,
    y: 0.3,
    w: 12.3,
    h: 0.5,
    fontSize: 20,
    bold: true,
    color: '1B3FB0',
  });
  tableSlide.addTable([headerCells, ...bodyCells], {
    x: 0.5,
    y: 0.95,
    w: 12.3,
    border: { pt: 0.5, color: 'D0D7E2' },
    autoPage: true,
    autoPageRepeatHeader: true,
    autoPageLineWeight: 0,
    valign: 'middle',
    rowH: 0.28,
  });

  await pptx.writeFile({ fileName: buildFileName(dataset, 'pptx') });
}
