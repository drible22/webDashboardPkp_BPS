import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  CloudUpload,
  Download,
  FileSpreadsheet,
  Info,
  Loader2,
  Plus,
  RefreshCw,
  Save,
  Upload,
  X,
} from 'lucide-react';
import ExcelJS from 'exceljs';

import api, { getErrorMessage } from '../../api/axios.js';

const SLUG = 'pdrb-triwulanan';
const DEBOUNCE_MS = 1000;
const MAX_FILE = 2 * 1024 * 1024;
const INPUT_PATTERN = /^-?\d*([.,]\d{0,4})?$/;
const TOTAL_LABEL = 'Produk Domestik Regional Bruto';

const TW_COLS = [
  { value: 'Q1', label: 'TRIWULAN I' },
  { value: 'Q2', label: 'TRIWULAN II' },
  { value: 'Q3', label: 'TRIWULAN III' },
  { value: 'Q4', label: 'TRIWULAN IV' },
];
const Q = ['Q1', 'Q2', 'Q3', 'Q4'];
const METRIK = ['q-to-q', 'y-on-y', 'c-to-c'];

const TABS = [
  { id: 'ringkasan', label: 'Ringkasan Makro' },
  { id: 'laju', label: 'Laju 17 Sektor (%)' },
  { id: 'adhk', label: 'ADHK 17 Sektor (M Rp)' },
  { id: 'adhb', label: 'ADHB 17 Sektor (M Rp)' },
];

const MACRO_DEFS = [
  { key: 'adhk', label: 'PDRB ADHK Triwulanan', desc: 'Atas Dasar Harga Konstan (2010=100)', unit: 'Milyar Rp' },
  { key: 'adhb', label: 'PDRB ADHB Triwulanan', desc: 'Atas Dasar Harga Berlaku', unit: 'Milyar Rp' },
  { key: 'laju-q-to-q', label: 'Pertumbuhan Ekonomi Total (q-to-q)', desc: 'Dibanding triwulan sebelumnya', unit: '%' },
  { key: 'laju-y-on-y', label: 'Pertumbuhan Ekonomi Total (y-on-y)', desc: 'Dibanding triwulan sama tahun lalu', unit: '%' },
  { key: 'laju-c-to-c', label: 'Pertumbuhan Ekonomi Total (c-to-c)', desc: 'Kumulatif terhadap periode sama tahun lalu', unit: '%' },
];

const NULL_TOKENS = new Set(['', '-', '–', '—', 'n/a', 'na', 'n.a.', 'null', 'none']);
const BORDER = {
  top: { style: 'thin', color: { argb: 'FFD0D5DD' } },
  left: { style: 'thin', color: { argb: 'FFD0D5DD' } },
  bottom: { style: 'thin', color: { argb: 'FFD0D5DD' } },
  right: { style: 'thin', color: { argb: 'FFD0D5DD' } },
};

/* ------------------------------- Utilitas -------------------------------- */

function norm(text) {
  return String(text ?? '').replace(/\s+/g, ' ').trim().toLowerCase();
}

function ck(subId, triwulan) {
  return `${subId}:${triwulan}`;
}

function formatJam(date) {
  if (!date) return '';
  return date.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
}

function formatAngka(num) {
  return Number(num).toLocaleString('id-ID', { maximumFractionDigits: 4 });
}

function parseNilai(value) {
  if (value === null || value === undefined) return null;
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  const s = String(value).trim();
  if (NULL_TOKENS.has(s.toLowerCase())) return null;
  let t = s;
  if (t.includes(',') && t.includes('.')) t = t.replace(/\./g, '').replace(',', '.');
  else t = t.replace(',', '.');
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
}

function parseTriwulan(text) {
  const t = norm(text);
  if (!t) return null;
  if (/\bq4\b|triwulan iv|tw4|tw iv/.test(t)) return 'Q4';
  if (/\bq3\b|triwulan iii|tw3|tw iii/.test(t)) return 'Q3';
  if (/\bq2\b|triwulan ii|tw2|tw ii/.test(t)) return 'Q2';
  if (/\bq1\b|triwulan i|tw1|tw i/.test(t)) return 'Q1';
  return null;
}

function cellText(cell) {
  if (!cell) return '';
  const v = cell.value;
  if (v === null || v === undefined) return '';
  if (typeof v === 'object') {
    if (v.richText) return v.richText.map((r) => r.text).join('');
    if (v.text !== undefined) return String(v.text);
    if (v.result !== undefined) return String(v.result);
    return '';
  }
  return String(v);
}

function cellRaw(cell) {
  if (!cell) return null;
  const v = cell.value;
  if (v && typeof v === 'object') {
    if (v.result !== undefined) return v.result;
    if (v.richText) return v.richText.map((r) => r.text).join('');
    if (v.text !== undefined) return v.text;
    return null;
  }
  return v ?? null;
}

function parseCsv(text) {
  const rows = [];
  let row = [];
  let cur = '';
  let q = false;
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (q) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          cur += '"';
          i += 1;
        } else q = false;
      } else cur += ch;
    } else if (ch === '"') q = true;
    else if (ch === ',') {
      row.push(cur);
      cur = '';
    } else if (ch === '\n') {
      row.push(cur);
      rows.push(row);
      row = [];
      cur = '';
    } else if (ch !== '\r') cur += ch;
  }
  if (cur !== '' || row.length) {
    row.push(cur);
    rows.push(row);
  }
  return rows;
}

function unduhBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

function styleHeader(row) {
  row.font = { bold: true, color: { argb: 'FFFFFFFF' } };
  row.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF2F6BFF' } };
  row.alignment = { vertical: 'middle', horizontal: 'center' };
  row.height = 22;
}

/* =============================== Komponen ================================ */

export default function PdrbTriwulanan() {
  const [detail, setDetail] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [tab, setTab] = useState('ringkasan');
  const [activeYearId, setActiveYearId] = useState(null);
  const [newYear, setNewYear] = useState('');
  const [addingYear, setAddingYear] = useState(false);
  const [yearError, setYearError] = useState('');

  const [values, setValues] = useState({});
  const [status, setStatus] = useState('idle');
  const [pendingCount, setPendingCount] = useState(0);
  const [lastSavedAt, setLastSavedAt] = useState(null);
  const [saveError, setSaveError] = useState('');

  const [templateLoading, setTemplateLoading] = useState(false);
  const [showImport, setShowImport] = useState(false);
  const [toast, setToast] = useState(null);

  const pendingRef = useRef(new Map());
  const timerRef = useRef(new Map());

  const syncPending = useCallback(() => {
    setPendingCount(pendingRef.current.size);
  }, []);

  /* ------------------------------- Muat data ------------------------------ */
  const muatData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const { data } = await api.get(`/indikator/${SLUG}`);
      setDetail(data);
    } catch (err) {
      setError(getErrorMessage(err));
      setDetail(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    muatData();
  }, [muatData]);

  /* ------------------------- Model turunan dari data ---------------------- */
  const model = useMemo(() => {
    const subs = detail?.subIndikator || [];
    const lajuSubs = [];
    const valSubs = [];
    subs.forEach((sub) => {
      const m = sub.nama_indikator.match(/—\s*(q-to-q|y-on-y|c-to-c)\s*$/);
      if (m) {
        lajuSubs.push({
          ...sub,
          metrik: m[1],
          base: sub.nama_indikator.slice(0, sub.nama_indikator.lastIndexOf('—')).trim(),
        });
      } else {
        valSubs.push(sub);
      }
    });

    const adhkSubs = valSubs.filter((s) => !/berlaku/i.test(s.kelompok || ''));
    const adhbSubs = valSubs.filter((s) => /berlaku/i.test(s.kelompok || ''));

    const luList = adhkSubs
      .slice()
      .sort((a, b) => a.urutan - b.urutan)
      .map((s) => ({ label: s.nama_indikator, urutan: s.urutan, total: s.nama_indikator === TOTAL_LABEL }));

    const lajuIdx = new Map();
    lajuSubs.forEach((s) => lajuIdx.set(`${norm(s.base)}|${s.metrik}`, s));
    const adhkIdx = new Map();
    adhkSubs.forEach((s) => adhkIdx.set(norm(s.nama_indikator), s));
    const adhbIdx = new Map();
    adhbSubs.forEach((s) => adhbIdx.set(norm(s.nama_indikator), s));

    const adhkTotal = adhkIdx.get(norm(TOTAL_LABEL));
    const adhbTotal = adhbIdx.get(norm(TOTAL_LABEL));

    const macroSubs = MACRO_DEFS.map((def) => {
      const sub =
        def.key === 'adhk'
          ? adhkTotal
          : def.key === 'adhb'
            ? adhbTotal
            : lajuIdx.get(`${norm(TOTAL_LABEL)}|${def.key.replace('laju-', '')}`);
      return { ...def, sub };
    });

    const subByNormName = new Map();
    subs.forEach((s) => {
      if (!subByNormName.has(norm(s.nama_indikator))) subByNormName.set(norm(s.nama_indikator), s);
    });

    const macroIdx = new Map();
    macroSubs.forEach((m) => {
      if (m.sub) macroIdx.set(norm(m.label), m.sub);
    });

    return { subs, lajuSubs, adhkSubs, adhbSubs, luList, lajuIdx, adhkIdx, adhbIdx, macroSubs, subByNormName, macroIdx };
  }, [detail]);

  const yearsAll = useMemo(
    () => (detail?.tahunList || []).slice().sort((a, b) => a.tahun - b.tahun),
    [detail]
  );
  const activeYear = useMemo(
    () => yearsAll.find((y) => y.id === activeYearId) || null,
    [yearsAll, activeYearId]
  );

  /* Tetapkan tahun aktif awal. */
  useEffect(() => {
    if (!detail) return;
    setActiveYearId((prev) => {
      if (prev && yearsAll.some((y) => y.id === prev)) return prev;
      return detail.tahunAktif?.id || yearsAll[yearsAll.length - 1]?.id || null;
    });
  }, [detail, yearsAll]);

  /* Sinkronkan nilai dari server saat tahun aktif berubah. */
  useEffect(() => {
    const map = {};
    (detail?.nilai || []).forEach((row) => {
      if (row.tahun_id !== activeYearId) return;
      map[ck(row.sub_indikator_id, row.triwulan)] =
        row.nilai === null || row.nilai === undefined ? '' : String(Number(row.nilai));
    });

    timerRef.current.forEach((timer) => clearTimeout(timer));
    timerRef.current.clear();
    pendingRef.current.clear();

    setValues(map);
    syncPending();
    setStatus('idle');
    setSaveError('');
  }, [detail, activeYearId, syncPending]);

  /* ------------------------ Simpan perubahan (bulk) ----------------------- */
  const flushOne = useCallback(
    async (key) => {
      timerRef.current.delete(key);
      const payload = pendingRef.current.get(key);
      if (!payload) return;
      pendingRef.current.delete(key);
      syncPending();
      try {
        await api.put('/indikator/nilai', { items: [payload] });
        setSaveError('');
        setLastSavedAt(new Date());
        setStatus(pendingRef.current.size > 0 ? 'dirty' : 'saved');
      } catch (err) {
        pendingRef.current.set(key, payload);
        syncPending();
        setStatus('error');
        setSaveError(getErrorMessage(err));
      }
    },
    [syncPending]
  );

  const simpanSekarang = useCallback(async () => {
    timerRef.current.forEach((timer) => clearTimeout(timer));
    timerRef.current.clear();

    const items = [...pendingRef.current.values()];
    if (items.length === 0) {
      setStatus('saved');
      setLastSavedAt(new Date());
      return;
    }
    pendingRef.current.clear();
    syncPending();
    setStatus('saving');
    try {
      await api.put('/indikator/nilai', { items });
      setSaveError('');
      setLastSavedAt(new Date());
      setStatus('saved');
    } catch (err) {
      items.forEach((item) => pendingRef.current.set(ck(item.sub_indikator_id, item.triwulan), item));
      syncPending();
      setStatus('error');
      setSaveError(getErrorMessage(err));
    }
  }, [syncPending]);

  /* --------------------------- Perubahan input --------------------------- */
  const handleChange = useCallback(
    (subId, triwulan, raw) => {
      if (!subId || !INPUT_PATTERN.test(raw)) return;
      const key = ck(subId, triwulan);
      setValues((prev) => ({ ...prev, [key]: raw }));

      const trimmed = raw.trim();
      let nilai;
      if (trimmed === '') nilai = null;
      else {
        const num = Number(trimmed.replace(',', '.'));
        if (!Number.isFinite(num)) return;
        if (Math.abs(num) >= 1e13) return;
        nilai = num;
      }

      pendingRef.current.set(key, {
        sub_indikator_id: subId,
        tahun_id: activeYearId,
        triwulan,
        nilai,
      });
      syncPending();

      const existing = timerRef.current.get(key);
      if (existing) clearTimeout(existing);
      timerRef.current.set(key, setTimeout(() => flushOne(key), DEBOUNCE_MS));
      setStatus('dirty');
    },
    [activeYearId, flushOne, syncPending]
  );

  /* ---------------- Peringatan & flush senyap saat keluar ---------------- */
  useEffect(() => {
    const timers = timerRef.current;
    const pending = pendingRef.current;
    function beforeUnload(event) {
      if (pending.size > 0) {
        event.preventDefault();
        event.returnValue = '';
      }
    }
    window.addEventListener('beforeunload', beforeUnload);
    return () => {
      window.removeEventListener('beforeunload', beforeUnload);
      timers.forEach((timer) => clearTimeout(timer));
      timers.clear();
      const sisa = [...pending.values()];
      pending.clear();
      if (sisa.length > 0) api.put('/indikator/nilai', { items: sisa }).catch(() => {});
    };
  }, []);

  /* ------------------------------- Tahun --------------------------------- */
  async function gantiTahun(id) {
    if (id === activeYearId) return;
    await simpanSekarang();
    setActiveYearId(id);
  }

  async function tambahTahun() {
    setYearError('');
    const tahun = Number(String(newYear).trim());
    if (!Number.isInteger(tahun) || tahun < 1900 || tahun > 2200) {
      setYearError('Masukkan tahun yang valid (1900–2200).');
      return;
    }
    setAddingYear(true);
    try {
      const { data } = await api.post('/tahun', { tahun, is_active: false });
      setNewYear('');
      await muatData();
      if (data?.data?.id) setActiveYearId(data.data.id);
      setToast({ tone: 'success', text: `Tahun ${tahun} berhasil ditambahkan.` });
    } catch (err) {
      setYearError(getErrorMessage(err));
    } finally {
      setAddingYear(false);
    }
  }

  useEffect(() => {
    if (!toast) return undefined;
    const id = setTimeout(() => setToast(null), 3200);
    return () => clearTimeout(id);
  }, [toast]);

  /* ------------------------------- Template ------------------------------ */
  function nilaiSel(sub, triwulan) {
    const v = values[ck(sub.id, triwulan)];
    if (v === '' || v === undefined || v === null) return null;
    const num = Number(String(v).replace(',', '.'));
    return Number.isFinite(num) ? num : null;
  }

  async function unduhTemplate() {
    setTemplateLoading(true);
    setError('');
    try {
      const wb = new ExcelJS.Workbook();
      wb.creator = 'Dashboard Indikator Pembangunan';
      wb.created = new Date();

      const tahunLabel = activeYear?.tahun ?? '';

      /* Sheet 1 — Ringkasan Makro */
      const s1 = wb.addWorksheet('Ringkasan Makro');
      s1.getColumn(1).width = 46;
      for (let c = 2; c <= 5; c += 1) s1.getColumn(c).width = 16;
      s1.getCell(1, 1).value = `INDIKATOR MAKRO${tahunLabel ? ` (${tahunLabel})` : ''}`;
      TW_COLS.forEach((tw, i) => {
        s1.getCell(1, i + 2).value = tw.label;
      });
      styleHeader(s1.getRow(1));
      model.macroSubs.forEach((m, i) => {
        const row = s1.getRow(i + 2);
        row.getCell(1).value = m.label;
        TW_COLS.forEach((tw, c) => {
          row.getCell(c + 2).value = m.sub ? nilaiSel(m.sub, tw.value) : null;
        });
      });

      /* Sheet 2 — Laju 17 Sektor */
      const s2 = wb.addWorksheet('Laju 17 Sektor');
      s2.getColumn(1).width = 52;
      for (let c = 2; c <= 1 + TW_COLS.length * METRIK.length; c += 1) s2.getColumn(c).width = 11;
      s2.getCell(1, 1).value = 'LAPANGAN USAHA';
      s2.mergeCells(1, 1, 2, 1);
      TW_COLS.forEach((tw, gi) => {
        const start = 2 + gi * METRIK.length;
        s2.mergeCells(1, start, 1, start + METRIK.length - 1);
        s2.getCell(1, start).value = tw.label;
        METRIK.forEach((m, mi) => {
          s2.getCell(2, start + mi).value = m;
        });
      });
      styleHeader(s2.getRow(1));
      styleHeader(s2.getRow(2));
      model.luList.forEach((lu, ri) => {
        const row = s2.getRow(ri + 3);
        row.getCell(1).value = lu.label;
        TW_COLS.forEach((tw, gi) => {
          METRIK.forEach((m, mi) => {
            const sub = model.lajuIdx.get(`${norm(lu.label)}|${m}`);
            row.getCell(2 + gi * METRIK.length + mi).value = sub ? nilaiSel(sub, tw.value) : null;
          });
        });
      });

      /* Sheet 3 & 4 — ADHK / ADHB 17 Sektor */
      [
        { name: 'ADHK 17 Sektor', idx: model.adhkIdx },
        { name: 'ADHB 17 Sektor', idx: model.adhbIdx },
      ].forEach(({ name, idx }) => {
        const s = wb.addWorksheet(name);
        s.getColumn(1).width = 52;
        for (let c = 2; c <= 6; c += 1) s.getColumn(c).width = 14;
        s.getCell(1, 1).value = 'LAPANGAN USAHA';
        TW_COLS.forEach((tw, i) => {
          s.getCell(1, i + 2).value = tw.label;
        });
        s.getCell(1, 6).value = 'TAHUNAN';
        styleHeader(s.getRow(1));
        model.luList.forEach((lu, ri) => {
          const row = s.getRow(ri + 2);
          row.getCell(1).value = lu.label;
          const sub = idx.get(norm(lu.label));
          let sum = 0;
          let any = false;
          TW_COLS.forEach((tw, c) => {
            const v = sub ? nilaiSel(sub, tw.value) : null;
            row.getCell(c + 2).value = v;
            if (v !== null) {
              sum += v;
              any = true;
            }
          });
          row.getCell(6).value = any ? Number(sum.toFixed(4)) : null;
        });
      });

      wb.eachSheet((sheet) => {
        sheet.eachRow({ includeEmpty: false }, (row) => {
          row.eachCell({ includeEmpty: true }, (cell) => {
            cell.border = BORDER;
          });
        });
      });

      const buffer = await wb.xlsx.writeBuffer();
      const blob = new Blob([buffer], {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      });
      unduhBlob(blob, `template-pdrb-triwulanan-${tahunLabel || 'bps'}.xlsx`);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setTemplateLoading(false);
    }
  }

  /* -------------------------------- Status -------------------------------- */
  const statusInfo = useMemo(() => {
    switch (status) {
      case 'saving':
        return { icon: <Loader2 size={15} className="spin" />, text: 'Menyimpan…', tone: 'saving' };
      case 'dirty':
        return { icon: <CloudUpload size={15} />, text: `${pendingCount} perubahan menunggu disimpan…`, tone: 'dirty' };
      case 'saved':
        return {
          icon: <CheckCircle2 size={15} />,
          text: lastSavedAt ? `Tersimpan pukul ${formatJam(lastSavedAt)}` : 'Tersimpan',
          tone: 'saved',
        };
      case 'error':
        return { icon: <AlertCircle size={15} />, text: `Gagal menyimpan: ${saveError}`, tone: 'error' };
      default:
        return { icon: <CheckCircle2 size={15} />, text: 'Tersinkron dengan server', tone: 'idle' };
    }
  }, [status, pendingCount, lastSavedAt, saveError]);

  if (loading) {
    return (
      <div className="page-loading">
        <span className="spinner" />
        <span>Memuat data PDRB Triwulanan…</span>
      </div>
    );
  }

  if (error && !detail) {
    return (
      <div className="admin-page">
        <div className="alert alert-danger" role="alert">
          <AlertCircle size={16} />
          <span>{error}</span>
        </div>
        <button type="button" className="btn btn-primary" onClick={muatData}>
          <RefreshCw size={15} />
          Coba lagi
        </button>
      </div>
    );
  }

  const tahunAktifLabel = activeYear?.tahun ?? '—';

  /* ---------------------------- Render per tab --------------------------- */
  function renderRingkasan() {
    return (
      <table className="matrix-table pdrb-table">
        <thead>
          <tr>
            <th className="matrix-corner">INDIKATOR MAKRO ({tahunAktifLabel})</th>
            {TW_COLS.map((tw) => (
              <th key={tw.value}>{tw.label}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {model.macroSubs.map((m) => (
            <tr key={m.key}>
              <th className="matrix-row-head">
                <span className="row-head-name">{m.label}</span>
                <span className="row-head-desc">{m.desc}</span>
                <span className="unit-pill row-head-unit">{m.unit}</span>
              </th>
              {TW_COLS.map((tw) => (
                <td key={tw.value}>
                  <input
                    className="matrix-input"
                    inputMode="decimal"
                    value={values[ck(m.sub?.id, tw.value)] ?? ''}
                    onChange={(e) => handleChange(m.sub?.id, tw.value, e.target.value)}
                    placeholder="-"
                    disabled={!m.sub}
                  />
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    );
  }

  function renderLaju() {
    return (
      <table className="matrix-table pdrb-table">
        <thead>
          <tr>
            <th className="matrix-corner" rowSpan={2}>
              LAPANGAN USAHA
            </th>
            {TW_COLS.map((tw) => (
              <th key={tw.value} className="group-head" colSpan={METRIK.length}>
                {tw.label}
              </th>
            ))}
          </tr>
          <tr>
            {TW_COLS.flatMap((tw) =>
              METRIK.map((m) => <th key={`${tw.value}-${m}`}>{m}</th>)
            )}
          </tr>
        </thead>
        <tbody>
          {model.luList.map((lu) => (
            <tr key={lu.label} className={lu.total ? 'is-total' : ''}>
              <th className="matrix-row-head">
                <span className="row-head-name">{lu.label}</span>
              </th>
              {TW_COLS.flatMap((tw) =>
                METRIK.map((m) => {
                  const sub = model.lajuIdx.get(`${norm(lu.label)}|${m}`);
                  return (
                    <td key={`${tw.value}-${m}`}>
                      <input
                        className="matrix-input"
                        inputMode="decimal"
                        value={values[ck(sub?.id, tw.value)] ?? ''}
                        onChange={(e) => handleChange(sub?.id, tw.value, e.target.value)}
                        placeholder="-"
                        disabled={!sub}
                      />
                    </td>
                  );
                })
              )}
            </tr>
          ))}
        </tbody>
      </table>
    );
  }

  function renderNilai(idx) {
    return (
      <table className="matrix-table pdrb-table">
        <thead>
          <tr>
            <th className="matrix-corner">LAPANGAN USAHA</th>
            {TW_COLS.map((tw) => (
              <th key={tw.value}>{tw.label}</th>
            ))}
            <th>TAHUNAN</th>
          </tr>
        </thead>
        <tbody>
          {model.luList.map((lu) => {
            const sub = idx.get(norm(lu.label));
            let sum = 0;
            let any = false;
            Q.forEach((tw) => {
              const v = values[ck(sub?.id, tw)];
              if (v !== '' && v !== undefined && v !== null) {
                const num = Number(String(v).replace(',', '.'));
                if (Number.isFinite(num)) {
                  sum += num;
                  any = true;
                }
              }
            });
            return (
              <tr key={lu.label} className={lu.total ? 'is-total' : ''}>
                <th className="matrix-row-head">
                  <span className="row-head-name">{lu.label}</span>
                </th>
                {TW_COLS.map((tw) => (
                  <td key={tw.value}>
                    <input
                      className="matrix-input"
                      inputMode="decimal"
                      value={values[ck(sub?.id, tw.value)] ?? ''}
                      onChange={(e) => handleChange(sub?.id, tw.value, e.target.value)}
                      placeholder="-"
                      disabled={!sub}
                    />
                  </td>
                ))}
                <td className="matrix-total-cell">{any ? formatAngka(sum) : '—'}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    );
  }

  return (
    <div className="admin-page">
      <header className="admin-page-head">
        <div>
          <h2>PDRB Triwulanan &amp; Pertumbuhan Ekonomi</h2>
          <p className="muted">
            Kelola PDRB ADHK/ADHB Triwulanan serta Laju Pertumbuhan 17 Kategori Lapangan Usaha (q-to-q, y-on-y,
            c-to-c)
          </p>
        </div>
        <div className="admin-page-head-actions">
          <button type="button" className="btn btn-ghost btn-sm" onClick={unduhTemplate} disabled={templateLoading}>
            {templateLoading ? <span className="spinner" /> : <Download size={15} />}
            Template BPS (.xlsx)
          </button>
          <button type="button" className="btn btn-primary btn-sm" onClick={() => setShowImport(true)}>
            <Upload size={15} />
            Import CSV / Excel BPS
          </button>
        </div>
      </header>

      {error && (
        <div className="alert alert-danger" role="alert">
          <AlertCircle size={16} />
          <span>{error}</span>
        </div>
      )}

      {/* Bar tahun triwulanan */}
      <div className="card admin-card pdrb-yearbar">
        <div className="pdrb-yearbar-left">
          <span className="pdrb-yearbar-label">Tahun Triwulanan:</span>
          <div className="pill-group">
            {yearsAll.map((y) => (
              <button
                key={y.id}
                type="button"
                className={`year-pill${y.id === activeYearId ? ' is-active' : ''}`}
                onClick={() => gantiTahun(y.id)}
              >
                {y.tahun}
              </button>
            ))}
            {yearsAll.length === 0 && <span className="muted">Belum ada tahun.</span>}
          </div>
        </div>
        <div className="pdrb-yearbar-right">
          <input
            className="input"
            placeholder="cth. 2027"
            value={newYear}
            inputMode="numeric"
            onChange={(e) => setNewYear(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && tambahTahun()}
          />
          <button type="button" className="btn btn-primary btn-sm" onClick={tambahTahun} disabled={addingYear}>
            {addingYear ? <span className="spinner" /> : <Plus size={15} />}
            Tambah Tahun
          </button>
        </div>
      </div>
      {yearError && (
        <div className="alert alert-danger" role="alert">
          <AlertCircle size={16} />
          <span>{yearError}</span>
        </div>
      )}

      {/* Sub-tab */}
      <div className="segmented wrap-segmented" role="tablist" aria-label="Pilih tampilan data">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={tab === t.id}
            className={tab === t.id ? 'is-active' : ''}
            onClick={() => setTab(t.id)}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div className={`editor-toolbar card tone-${statusInfo.tone}`}>
        <span className="editor-status">
          {statusInfo.icon}
          {statusInfo.text}
        </span>
        <div className="editor-toolbar-actions">
          <button type="button" className="btn btn-ghost btn-sm" onClick={muatData} title="Muat ulang dari server">
            <RefreshCw size={15} />
            Muat ulang
          </button>
          <button type="button" className="btn btn-primary btn-sm" onClick={simpanSekarang} disabled={status === 'saving'}>
            <Save size={15} />
            Simpan Sekarang
          </button>
        </div>
      </div>

      {/* Tabel */}
      <div className="card matrix-card">
        <div className="matrix-scroll">
          {tab === 'ringkasan' && renderRingkasan()}
          {tab === 'laju' && renderLaju()}
          {tab === 'adhk' && renderNilai(model.adhkIdx)}
          {tab === 'adhb' && renderNilai(model.adhbIdx)}
        </div>
      </div>

      {/* Footer tips */}
      <div className="card admin-card pdrb-tips">
        <Info size={16} />
        <div>
          <p>
            <strong>Sinkronisasi otomatis:</strong> baris <strong>{TOTAL_LABEL}</strong> pada tab Laju, ADHK, dan ADHB
            terhubung dua arah dengan 5 indikator pada tab <strong>Ringkasan Makro</strong> — mengubah nilai salah satu
            akan memperbarui yang lain secara otomatis.
          </p>
          <p>
            Kolom <strong>TAHUNAN</strong> dihitung otomatis dari penjumlahan Triwulan I–IV. Jangan lupa menekan tombol{' '}
            <strong>Simpan Sekarang</strong> di atas agar seluruh perubahan tersimpan ke database.
          </p>
        </div>
      </div>

      {showImport && (
        <ImportDialog
          model={model}
          yearsAll={yearsAll}
          activeYearId={activeYearId}
          values={values}
          onClose={() => setShowImport(false)}
          onApplied={async (tahunId, count) => {
            setShowImport(false);
            if (tahunId === activeYearId) await muatData();
            setToast({ tone: 'success', text: `${count} nilai berhasil diterapkan.` });
          }}
          onError={(msg) => setToast({ tone: 'error', text: msg })}
        />
      )}

      {toast && (
        <div className={`toast toast-${toast.tone}`} role="status">
          {toast.tone === 'success' ? <CheckCircle2 size={16} /> : <AlertCircle size={16} />}
          {toast.text}
        </div>
      )}
    </div>
  );
}

/* ============================ Dialog Import ============================== */

function ImportDialog({ model, yearsAll, activeYearId, values, onClose, onApplied, onError }) {
  const [file, setFile] = useState(null);
  const [targetYearId, setTargetYearId] = useState(activeYearId);
  const [parsing, setParsing] = useState(false);
  const [applying, setApplying] = useState(false);
  const [changes, setChanges] = useState(null);
  const [warnings, setWarnings] = useState([]);
  const [error, setError] = useState('');
  const inputRef = useRef(null);

  function pilihFile(event) {
    setError('');
    setChanges(null);
    setWarnings([]);
    const berkas = event.target.files?.[0];
    if (!berkas) {
      setFile(null);
      return;
    }
    if (!/\.(csv|xlsx)$/i.test(berkas.name)) {
      setError('Hanya file .csv atau .xlsx yang diizinkan.');
      setFile(null);
      event.target.value = '';
      return;
    }
    if (berkas.size > MAX_FILE) {
      setError('Ukuran file melebihi batas maksimal 2MB.');
      setFile(null);
      event.target.value = '';
      return;
    }
    setFile(berkas);
  }

  /** Tambahkan satu perubahan ke daftar (skip bila label tidak dikenal). */
  function push(acc, warn, sub, triwulan, nilai, label, tab) {
    if (!sub) {
      warn.add(`${tab}: "${label}" tidak dikenali`);
      return;
    }
    acc.push({ subId: sub.id, tw: triwulan, nilai, label, tab });
  }

  async function parseXlsx(buffer) {
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(buffer);
    const acc = [];
    const warn = new Set();

    wb.eachSheet((sheet) => {
      const nameNorm = norm(sheet.name);
      const maxCol = sheet.columnCount;

      if (/ringkasan/.test(nameNorm)) {
        const header = sheet.getRow(1);
        const cols = [];
        for (let c = 2; c <= maxCol; c += 1) {
          const tw = parseTriwulan(cellText(header.getCell(c)));
          if (tw) cols.push({ c, tw });
        }
        for (let r = 2; r <= sheet.rowCount; r += 1) {
          const label = cellText(sheet.getRow(r).getCell(1));
          if (!label) continue;
          const sub = model.macroIdx.get(norm(label));
          cols.forEach(({ c, tw }) => {
            const raw = cellRaw(sheet.getRow(r).getCell(c));
            if (raw === null || raw === '') return;
            push(acc, warn, sub, tw, parseNilai(raw), label, 'Ringkasan');
          });
        }
        return;
      }

      if (/laju/.test(nameNorm)) {
        const h1 = sheet.getRow(1);
        const h2 = sheet.getRow(2);
        const cols = [];
        let curTw = null;
        for (let c = 2; c <= maxCol; c += 1) {
          const g = cellText(h1.getCell(c));
          if (g) curTw = parseTriwulan(g) || curTw;
          const m = norm(cellText(h2.getCell(c)));
          if (curTw && METRIK.includes(m)) cols.push({ c, tw: curTw, metrik: m });
        }
        for (let r = 3; r <= sheet.rowCount; r += 1) {
          const label = cellText(sheet.getRow(r).getCell(1));
          if (!label) continue;
          cols.forEach(({ c, tw, metrik }) => {
            const raw = cellRaw(sheet.getRow(r).getCell(c));
            if (raw === null || raw === '') return;
            const sub = model.lajuIdx.get(`${norm(label)}|${metrik}`);
            push(acc, warn, sub, tw, parseNilai(raw), `${label} (${metrik})`, 'Laju');
          });
        }
        return;
      }

      if (/adhk|konstan/.test(nameNorm) || /adhb|berlaku/.test(nameNorm)) {
        const idx = /adhk|konstan/.test(nameNorm) ? model.adhkIdx : model.adhbIdx;
        const tab = /adhk|konstan/.test(nameNorm) ? 'ADHK' : 'ADHB';
        const header = sheet.getRow(1);
        const cols = [];
        for (let c = 2; c <= maxCol; c += 1) {
          const tw = parseTriwulan(cellText(header.getCell(c)));
          if (tw) cols.push({ c, tw });
        }
        for (let r = 2; r <= sheet.rowCount; r += 1) {
          const label = cellText(sheet.getRow(r).getCell(1));
          if (!label) continue;
          const sub = idx.get(norm(label));
          cols.forEach(({ c, tw }) => {
            const raw = cellRaw(sheet.getRow(r).getCell(c));
            if (raw === null || raw === '') return;
            push(acc, warn, sub, tw, parseNilai(raw), label, tab);
          });
        }
      }
    });

    return { acc, warn };
  }

  async function parseCsvFile(text) {
    const acc = [];
    const warn = new Set();
    const rows = parseCsv(text);
    if (rows.length < 2) return { acc, warn };

    const header = rows[0].map((h) => norm(h));
    const colOf = (aliases) => header.findIndex((h) => aliases.includes(h));
    const cInd = colOf(['indikator', 'nama_indikator', 'lapangan usaha', 'label', 'sub_indikator']);
    const cTw = colOf(['triwulan', 'tw', 'kuartal']);
    const cNilai = colOf(['nilai', 'value']);
    if (cInd < 0 || cNilai < 0) {
      throw new Error('Header CSV wajib memiliki kolom "indikator" dan "nilai" (opsional: "triwulan").');
    }

    for (let r = 1; r < rows.length; r += 1) {
      const row = rows[r];
      const label = (row[cInd] || '').trim();
      if (!label) continue;
      const sub = model.subByNormName.get(norm(label));
      const tw = cTw >= 0 ? parseTriwulan(row[cTw]) : 'Tahunan';
      if (!tw) {
        warn.add(`Baris ${r + 1}: triwulan "${row[cTw]}" tidak dikenali`);
        continue;
      }
      push(acc, warn, sub, tw, parseNilai(row[cNilai]), label, 'Data');
    }
    return { acc, warn };
  }

  async function proses() {
    if (!file) return;
    setParsing(true);
    setError('');
    setChanges(null);
    setWarnings([]);
    try {
      let hasil;
      if (/\.csv$/i.test(file.name)) {
        const text = await file.text();
        hasil = await parseCsvFile(text);
      } else {
        const buffer = await file.arrayBuffer();
        hasil = await parseXlsx(buffer);
      }
      setChanges(hasil.acc);
      setWarnings([...hasil.warn]);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setParsing(false);
    }
  }

  async function terapkan() {
    if (!changes?.length) return;
    setApplying(true);
    setError('');
    try {
      const items = changes.map((c) => ({
        sub_indikator_id: c.subId,
        tahun_id: targetYearId,
        triwulan: c.tw,
        nilai: c.nilai,
      }));
      for (let i = 0; i < items.length; i += 500) {
        await api.put('/indikator/nilai', { items: items.slice(i, i + 500) });
      }
      onApplied(targetYearId, items.length);
    } catch (err) {
      const msg = getErrorMessage(err);
      setError(msg);
      onError?.(msg);
    } finally {
      setApplying(false);
    }
  }

  const sameYear = targetYearId === activeYearId;

  return (
    <div className="modal-overlay" role="dialog" aria-modal="true">
      <div className="modal-card">
        <div className="modal-head">
          <h3>Import CSV / Excel BPS</h3>
          <button type="button" className="btn btn-ghost btn-icon" onClick={onClose} aria-label="Tutup">
            <X size={18} />
          </button>
        </div>

        <div className="modal-body">
          {error && (
            <div className="alert alert-danger" role="alert">
              <AlertCircle size={16} />
              <span>{error}</span>
            </div>
          )}

          <label className="import-field">
            <span className="import-field-label">Terapkan ke tahun</span>
            <select
              className="select select-sm"
              value={targetYearId ?? ''}
              onChange={(e) => setTargetYearId(Number(e.target.value))}
            >
              {yearsAll.map((y) => (
                <option key={y.id} value={y.id}>
                  {y.tahun}
                  {y.is_active ? ' (aktif)' : ''}
                </option>
              ))}
            </select>
          </label>

          <div className="upload-zone">
            <FileSpreadsheet size={32} />
            <p>{file ? file.name : 'Belum ada file dipilih'}</p>
            <span className="muted">
              {file ? `${(file.size / 1024).toFixed(1)} KB` : 'Pilih file .csv atau .xlsx (maks 2MB)'}
            </span>
            <input
              ref={inputRef}
              id="pdrb-import"
              className="upload-input"
              type="file"
              accept=".csv,.xlsx"
              onChange={pilihFile}
            />
            <label className="btn" htmlFor="pdrb-import">
              <Upload size={15} />
              Pilih File
            </label>
          </div>

          <p className="muted import-hint">
            Format <strong>.xlsx</strong>: gunakan struktur multi-sheet hasil <strong>Template BPS (.xlsx)</strong>{' '}
            (sheet <em>Ringkasan Makro</em>, <em>Laju 17 Sektor</em>, <em>ADHK 17 Sektor</em>,{' '}
            <em>ADHB 17 Sektor</em>). Format <strong>.csv</strong>: kolom <code>indikator</code>,{' '}
            <code>triwulan</code> (Q1–Q4), dan <code>nilai</code>. Sel kosong / tanda <code>-</code> disimpan sebagai
            tanpa data.
          </p>

          {warnings.length > 0 && (
            <div className="alert alert-warning" role="status">
              <AlertCircle size={16} />
              <div>
                <strong>{warnings.length} baris dilewati</strong>
                <div className="muted">{warnings.slice(0, 4).join(' · ')}</div>
              </div>
            </div>
          )}

          {changes && (
            <div className="import-preview">
              <div className="import-preview-head">
                <strong>{changes.length} sel terdeteksi</strong>
                {!sameYear && <span className="badge badge-muted">Old value tidak tampil (tahun berbeda)</span>}
              </div>
              {changes.length === 0 ? (
                <p className="muted">Tidak ada data yang dapat diterapkan dari berkas ini.</p>
              ) : (
                <div className="table-scroll import-preview-scroll">
                  <table className="admin-table">
                    <thead>
                      <tr>
                        <th>Tab</th>
                        <th>Baris</th>
                        <th>Triwulan</th>
                        <th>Nilai Lama</th>
                        <th>Nilai Baru</th>
                      </tr>
                    </thead>
                    <tbody>
                      {changes.slice(0, 250).map((c, i) => {
                        const oldVal = sameYear ? values[ck(c.subId, c.tw)] : undefined;
                        return (
                          <tr key={`${c.subId}-${c.tw}-${i}`}>
                            <td className="nowrap">{c.tab}</td>
                            <td>{c.label}</td>
                            <td className="nowrap">{c.tw}</td>
                            <td className="nowrap muted">
                              {oldVal === '' || oldVal === undefined ? '—' : oldVal}
                            </td>
                            <td className="nowrap">
                              <strong>{c.nilai === null ? '— (kosong)' : formatAngka(c.nilai)}</strong>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                  {changes.length > 250 && (
                    <p className="muted" style={{ padding: '8px 4px' }}>
                      Menampilkan 250 dari {changes.length} sel.
                    </p>
                  )}
                </div>
              )}
            </div>
          )}
        </div>

        <div className="modal-foot">
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            Batal
          </button>
          <div className="modal-foot-actions">
            <button
              type="button"
              className="btn btn-ghost"
              onClick={proses}
              disabled={!file || parsing || applying}
            >
              {parsing ? <span className="spinner" /> : <Upload size={15} />}
              Pratinjau
            </button>
            <button
              type="button"
              className="btn btn-primary"
              onClick={terapkan}
              disabled={!changes?.length || applying}
            >
              {applying ? <span className="spinner" /> : <Save size={15} />}
              Terapkan ke Tabel
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
