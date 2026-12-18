import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  Activity,
  ArrowDownRight,
  ArrowLeft,
  ArrowUpRight,
  Award,
  BarChart3,
  BookOpen,
  Briefcase,
  CalendarRange,
  Database,
  GraduationCap,
  HeartHandshake,
  Info,
  PieChart,
  RefreshCw,
  TrendingUp,
  Users,
  X,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  LabelList,
  Line,
  LineChart,
  Pie,
  PieChart as RePieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';

import api, { getErrorMessage } from '../api/axios.js';
import PublicHeader, { PublicFooter } from '../components/PublicHeader.jsx';
import ExportMenu from '../components/ExportMenu.jsx';
import ChartTooltip from '../components/ChartTooltip.jsx';
import { useTheme } from '../context/ThemeContext.jsx';
import { buildDataset } from '../utils/exportLaporan.js';
import {
  bangunKonfigurasiOtomatis,
  getKonfigurasi,
  susunDashboard,
} from '../config/dashboardKategori.js';
import './public.css';

const ICONS = {
  'ekonomi-pdrb': TrendingUp,
  pendidikan: GraduationCap,
  demografi: Users,
  ketenagakerjaan: Briefcase,
  'kemiskinan-sosial': HeartHandshake,
  'distribusi-pdrb': PieChart,
  'ipm-dimensi': Award,
  'laju-sektoral': Activity,
  'pdrb-triwulanan': CalendarRange,
};

const TRIWULAN_OPTIONS = [
  { value: 'Tahunan', label: 'Tahunan' },
  { value: 'Q1', label: 'TW 1' },
  { value: 'Q2', label: 'TW 2' },
  { value: 'Q3', label: 'TW 3' },
  { value: 'Q4', label: 'TW 4' },
];

/* --------------------------------- Format --------------------------------- */

function formatAngka(value) {
  if (value === null || value === undefined || value === '') return '—';
  const num = Number(value);
  if (!Number.isFinite(num)) return '—';
  return new Intl.NumberFormat('id-ID', { maximumFractionDigits: 2 }).format(num);
}

function formatAngkaCompact(value) {
  if (value === null || value === undefined || value === '') return '—';
  const num = Number(value);
  if (!Number.isFinite(num)) return '—';
  return new Intl.NumberFormat('id-ID', { notation: 'compact', maximumFractionDigits: 1 }).format(num);
}

function formatTanggal(iso) {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' });
}

/* --------------------------------- KPI kartu ------------------------------- */

function KartuKpi({ item }) {
  const adaNilai = item.nilai !== null && item.nilai !== undefined;

  /* Arah tren hanya bila nilai sekarang & sebelumnya tersedia. */
  let arah = null;
  let kelasTren = '';
  if (item.delta !== null && item.delta !== undefined && Math.abs(item.delta) > 1e-9) {
    arah = item.delta > 0 ? 'naik' : 'turun';
    if (item.hib === true) kelasTren = arah === 'naik' ? 'is-up' : 'is-down';
    else if (item.hib === false) kelasTren = arah === 'naik' ? 'is-down' : 'is-up';
    else kelasTren = 'is-flat';
  }

  const teksTren =
    item.deltaPct !== null && item.deltaPct !== undefined
      ? `${formatAngka(Math.abs(item.deltaPct))}%`
      : formatAngka(Math.abs(item.delta ?? 0));

  return (
    <article className="kpi-card">
      <div className="kpi-body">
        <span className="kpi-label">{item.label}</span>
        <span className="kpi-value">
          {formatAngka(item.nilai)}
          {adaNilai && item.unit ? <em className="summary-unit">{item.unit}</em> : null}
        </span>
        <span className="kpi-foot">
          {item.tahun ? `Tahun ${item.tahun}` : 'Belum ada data'}
          {arah ? (
            <span className={`kpi-tren ${kelasTren}`}>
              {arah === 'naik' ? <ArrowUpRight size={13} /> : <ArrowDownRight size={13} />}
              {teksTren}
            </span>
          ) : null}
        </span>
      </div>
    </article>
  );
}

/* ------------------------------ Panel grafik ------------------------------ */

function PanelGrafik({ chart }) {
  /* --- Doughnut: komposisi satu periode --- */
  if (chart.kind === 'doughnut') {
    const total = chart.data.reduce((acc, d) => acc + (Number(d.nilai) || 0), 0);
    return (
      <section className="card panel">
        <div className="panel-head">
          <div>
            <h3>{chart.title}</h3>
            {chart.sub ? <p className="muted">{chart.sub}</p> : null}
          </div>
          {chart.tahun ? (
            <span className="panel-year">
              <CalendarRange size={13} />
              Tahun {chart.tahun}
            </span>
          ) : null}
        </div>

        <div className="panel-body">
          <div className="donut-wrap">
            <div className="chart-wrap">
              <ResponsiveContainer width="100%" height={280}>
                <RePieChart>
                  <Pie
                    data={chart.data}
                    dataKey="nilai"
                    nameKey="label"
                    innerRadius={62}
                    outerRadius={104}
                    paddingAngle={2}
                    stroke="var(--surface)"
                    strokeWidth={2}
                  >
                    {chart.data.map((d, index) => (
                      <Cell key={index} fill={d.color} />
                    ))}
                  </Pie>
                  <Tooltip content={<ChartTooltip showTitle={false} />} />
                </RePieChart>
              </ResponsiveContainer>
            </div>

            <ul className="donut-legend">
              {chart.data.map((d, index) => (
                <li key={index}>
                  <span className="legend-dot" style={{ background: d.color }} />
                  <span className="donut-legend-name" title={d.nama}>
                    {d.label}
                  </span>
                  <span className="donut-legend-value">
                    {formatAngka(d.nilai)}
                    {d.unit ? <em>{d.unit}</em> : null}
                  </span>
                  <span className="donut-legend-pct">
                    {total > 0 ? `${((d.nilai / total) * 100).toFixed(1)}%` : '—'}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>
    );
  }

  /* --- Category bar: perbandingan nilai terbaru antar indikator --- */
  if (chart.kind === 'category-bar') {
    return <PanelGrafikBatang chart={chart} />;
  }

  /* --- Trend: garis / batang / campuran antar periode --- */
  return <PanelGrafikTren chart={chart} />;
}

/* Tick sumbu Y satu baris (tanpa wrap / ellipsis) agar nama panjang tetap utuh. */
function TickSumbuY({ x, y, payload, fill }) {
  return (
    <text x={x} y={y} dy={4} textAnchor="end" fill={fill} fontSize={12}>
      {payload?.value ?? ''}
    </text>
  );
}

/* Label nilai di ujung batang: kanan untuk nilai positif, kiri untuk nilai negatif. */
function LabelNilaiBatang({ viewBox, value, unit }) {
  const angka = Number(value);
  if (!viewBox || value === null || value === undefined || !Number.isFinite(angka)) return null;
  const { x, y, width, height } = viewBox;
  const positif = angka >= 0;
  const teks = `${positif ? '+' : '-'}${formatAngka(Math.abs(angka))}${unit || ''}`;
  return (
    <text
      x={positif ? x + width + 6 : x - 6}
      y={y + height / 2}
      dy={4}
      textAnchor={positif ? 'start' : 'end'}
      fill="var(--text)"
      fontSize={11}
      fontWeight={700}
    >
      {teks}
    </text>
  );
}

/* Panel batang horizontal — label sumbu adaptif tema + nilai langsung di ujung batang. */
function PanelGrafikBatang({ chart }) {
  const { theme } = useTheme();
  const isDark = theme === 'dark';

  const warnaTickY = isDark ? '#e2e8f0' : '#1e293b';
  const warnaTickX = isDark ? '#94a3b8' : '#64748b';

  /* Lebar sumbu Y menyesuaikan nama terpanjang agar tidak menumpuk/terpotong. */
  const namaTerpanjang = chart.data.reduce(
    (max, d) => Math.max(max, (d.nama || d.label || '').length),
    0
  );
  const lebarY = Math.min(460, Math.max(180, Math.round(namaTerpanjang * 7) + 24));
  /* Tinggi menyesuaikan jumlah sektor agar jarak antar-batang lega. */
  const tinggiGrafik = Math.max(300, chart.data.length * 36);

  return (
    <section className="card panel">
      <div className="panel-head">
        <div>
          <h3>{chart.title}</h3>
          {chart.sub ? <p className="muted">{chart.sub}</p> : null}
        </div>
        {chart.tahun || chart.unit ? (
          <span className="panel-year">
            {chart.tahun ? `Tahun ${chart.tahun}` : null}
            {chart.tahun && chart.unit ? ' · ' : ''}
            {chart.unit ? `Satuan: ${chart.unit}` : null}
          </span>
        ) : null}
      </div>

      <div className="panel-body">
        <div className="chart-wrap">
          <ResponsiveContainer width="100%" height={tinggiGrafik}>
            <BarChart
              data={chart.data}
              layout="vertical"
              margin={{ top: 4, right: 64, left: 8, bottom: 4 }}
            >
              <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" horizontal={false} />
              <XAxis
                type="number"
                tick={{ fontSize: 11, fill: warnaTickX }}
                tickFormatter={formatAngkaCompact}
              />
              <YAxis
                type="category"
                dataKey="nama"
                width={lebarY}
                interval={0}
                tick={<TickSumbuY fill={warnaTickY} />}
              />
              <Tooltip
                content={<ChartTooltip showTitle={false} />}
                cursor={{ fill: 'rgba(29,78,216,0.06)' }}
              />
              <Bar dataKey="nilai" radius={[0, 6, 6, 0]} maxBarSize={26}>
                <LabelList dataKey="nilai" content={<LabelNilaiBatang unit={chart.unit} />} />
                {chart.data.map((d, index) => (
                  <Cell key={index} fill={d.color} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>
    </section>
  );
}

/* Panel grafik tren dengan legenda interaktif (toggle tampil/sembunyi + sorot). */
function PanelGrafikTren({ chart }) {
  const [hidden, setHidden] = useState(() => new Set());
  const [hover, setHover] = useState(null);

  const unitMap = useMemo(() => {
    const map = {};
    chart.series.forEach((s) => {
      if (s.unit) map[s.key] = s.unit;
    });
    return map;
  }, [chart.series]);

  const Paket =
    chart.chartType === 'bar' ? BarChart : chart.chartType === 'mixed' ? ComposedChart : LineChart;
  const pakaiSumbuKanan =
    chart.chartType === 'mixed' && chart.series.some((s) => s.axis === 'right');

  function toggleSeries(key) {
    setHidden((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }

  return (
    <section className="card panel">
      <div className="panel-head">
        <div>
          <h3>{chart.title}</h3>
          {chart.sub ? <p className="muted">{chart.sub}</p> : null}
        </div>
      </div>

      <div className="panel-body">
        <div className="chart-legend" role="group" aria-label="Legenda indikator">
          {chart.series.map((s) => {
            const isHidden = hidden.has(s.key);
            const isHover = hover === s.key;
            return (
              <button
                type="button"
                key={s.key}
                className={`legend-chip is-clickable${isHidden ? ' is-hidden' : ''}${
                  isHover ? ' is-hover' : ''
                }`}
                onClick={() => toggleSeries(s.key)}
                onMouseEnter={() => setHover(s.key)}
                onMouseLeave={() => setHover(null)}
                onFocus={() => setHover(s.key)}
                onBlur={() => setHover(null)}
                aria-pressed={!isHidden}
                title={isHidden ? `Tampilkan ${s.label}` : `Sembunyikan ${s.label}`}
              >
                <span className="legend-dot" style={{ background: s.color }} />
                <span className="legend-label">{s.label}</span>
                {s.unit ? <em className="legend-unit">{s.unit}</em> : null}
              </button>
            );
          })}
        </div>

        <div className="chart-wrap">
          <ResponsiveContainer width="100%" height={320}>
            <Paket data={chart.data} margin={{ top: 8, right: 24, left: 8, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
              <XAxis dataKey="tahun" tick={{ fontSize: 12, fill: '#64748b' }} />
              <YAxis
                yAxisId="left"
                tick={{ fontSize: 12, fill: '#64748b' }}
                width={66}
                tickFormatter={formatAngkaCompact}
              />
              {pakaiSumbuKanan && (
                <YAxis
                  yAxisId="right"
                  orientation="right"
                  tick={{ fontSize: 12, fill: '#64748b' }}
                  width={66}
                  tickFormatter={formatAngkaCompact}
                />
              )}
              <Tooltip
                content={<ChartTooltip unitMap={unitMap} judulPeriode="Periode" />}
                cursor={
                  chart.chartType === 'line'
                    ? { stroke: 'var(--accent)', strokeWidth: 1, strokeDasharray: '4 4' }
                    : { fill: 'rgba(29,78,216,0.06)' }
                }
              />
              {chart.series.map((s) => {
                const isHidden = hidden.has(s.key);
                const sorot = hover === s.key;
                const redup = hover !== null && hover !== s.key;
                const pakaiBar = chart.chartType === 'bar' || s.render === 'bar';
                const yId = s.axis === 'right' ? 'right' : 'left';
                return pakaiBar ? (
                  <Bar
                    key={s.key}
                    dataKey={s.key}
                    name={s.label}
                    fill={s.color}
                    radius={[5, 5, 0, 0]}
                    maxBarSize={36}
                    yAxisId={yId}
                    hide={isHidden}
                    fillOpacity={redup ? 0.3 : 1}
                    animationDuration={450}
                  />
                ) : (
                  <Line
                    key={s.key}
                    type="monotone"
                    dataKey={s.key}
                    name={s.label}
                    stroke={s.color}
                    strokeWidth={sorot ? 3.4 : 2.4}
                    strokeOpacity={redup ? 0.3 : 1}
                    dot={{ r: 3, fill: s.color }}
                    activeDot={{ r: 6, strokeWidth: 2, stroke: 'var(--surface)' }}
                    connectNulls
                    yAxisId={yId}
                    hide={isHidden}
                    animationDuration={450}
                  />
                );
              })}
            </Paket>
          </ResponsiveContainer>
        </div>
      </div>
    </section>
  );
}

/* --------------------------------- Halaman -------------------------------- */

export default function KategoriDetail() {
  const { slug = '' } = useParams();

  const [categories, setCategories] = useState([]);
  const [detail, setDetail] = useState(null);
  const [loading, setLoading] = useState(true);
  const [detailError, setDetailError] = useState('');

  const [guides, setGuides] = useState([]);
  const [modalPenjelasan, setModalPenjelasan] = useState(false);

  const [triwulan, setTriwulan] = useState('Tahunan');
  const [reloadKey, setReloadKey] = useState(0);

  const [tahunDari, setTahunDari] = useState('');
  const [tahunSampai, setTahunSampai] = useState('');

  const chartRef = useRef(null);

  /* --------------------------- Muat daftar kategori -------------------------- */
  useEffect(() => {
    let aktif = true;
    (async () => {
      try {
        const { data } = await api.get('/kategori');
        if (aktif) setCategories(data.data || []);
      } catch {
        /* Daftar kategori hanya untuk navigasi - aman bila gagal dimuat. */
      }
    })();
    return () => {
      aktif = false;
    };
  }, []);

  /* --------------------- Muat panduan indikator (modal) ---------------------- */
  useEffect(() => {
    let aktif = true;
    (async () => {
      try {
        const { data } = await api.get('/panduan');
        if (aktif) setGuides(data.data || []);
      } catch {
        /* Panduan bersifat opsional. */
      }
    })();
    return () => {
      aktif = false;
    };
  }, []);

  /* ------------------------ Muat detail saat slug berubah ------------------------ */
  useEffect(() => {
    if (!slug) return undefined;
    let aktif = true;
    setLoading(true);
    setDetailError('');
    setDetail(null);
    setTriwulan('Tahunan');
    setTahunDari('');
    setTahunSampai('');

    (async () => {
      try {
        const { data } = await api.get(`/indikator/${slug}`);
        if (!aktif) return;
        setDetail(data);
      } catch (error) {
        if (aktif) setDetailError(getErrorMessage(error));
      } finally {
        if (aktif) setLoading(false);
      }
    })();

    return () => {
      aktif = false;
    };
  }, [slug, reloadKey]);

  const isTriwulanan = detail?.kategori?.slug === 'pdrb-triwulanan';
  const activeTriwulan = isTriwulanan ? triwulan : 'Tahunan';

  const years = useMemo(
    () => (detail?.tahunList || []).slice().sort((a, b) => a.tahun - b.tahun),
    [detail]
  );

  const yearsView = useMemo(() => {
    const dari = tahunDari === '' ? null : Number(tahunDari);
    const sampai = tahunSampai === '' ? null : Number(tahunSampai);
    return years.filter((tahun) => {
      if (dari !== null && tahun.tahun < dari) return false;
      if (sampai !== null && tahun.tahun > sampai) return false;
      return true;
    });
  }, [years, tahunDari, tahunSampai]);

  const subIndikator = useMemo(() => detail?.subIndikator || [], [detail]);

  const sections = useMemo(() => {
    const groups = [];
    subIndikator.forEach((sub) => {
      const nama = sub.kelompok || '';
      let last = groups[groups.length - 1];
      if (!last || last.kelompok !== nama) {
        last = { kelompok: nama, items: [] };
        groups.push(last);
      }
      last.items.push(sub);
    });
    return groups;
  }, [subIndikator]);
  const punyaKelompok = useMemo(() => sections.some((s) => s.kelompok), [sections]);

  const nilaiMap = useMemo(() => {
    const map = new Map();
    (detail?.nilai || []).forEach((row) => {
      if (row.triwulan !== activeTriwulan) return;
      map.set(`${row.sub_indikator_id}:${row.tahun_id}`, row.nilai);
    });
    return map;
  }, [detail, activeTriwulan]);

  /* Panduan indikator untuk kategori ini (isi modal penjelasan + sumber data). */
  const guidesKategori = useMemo(
    () => guides.filter((item) => item.category === slug),
    [guides, slug]
  );

  /* Konfigurasi dashboard kategori (eksplisit atau otomatis). */
  const konfigurasi = useMemo(() => {
    const konf = getKonfigurasi(slug);
    return konf.auto ? bangunKonfigurasiOtomatis(subIndikator) : konf;
  }, [slug, subIndikator]);

  /* Data siap-render: KPI + grafik, semuanya dari sumber data nyata. */
  const dashboard = useMemo(
    () => susunDashboard(konfigurasi, { subIndikator, yearsView, nilaiMap, guides: guidesKategori }),
    [konfigurasi, subIndikator, yearsView, nilaiMap, guidesKategori]
  );

  const punyaData = useMemo(
    () => subIndikator.some((s) => yearsView.some((y) => nilaiMap.has(`${s.id}:${y.id}`))),
    [subIndikator, yearsView, nilaiMap]
  );

  const exportDataset = useMemo(
    () =>
      detail
        ? buildDataset({
            kategori: detail.kategori,
            subIndikator,
            years: yearsView,
            nilaiMap,
            triwulan: activeTriwulan,
          })
        : null,
    [detail, subIndikator, yearsView, nilaiMap, activeTriwulan]
  );

  /* Tutup modal dengan tombol Escape. */
  useEffect(() => {
    if (!modalPenjelasan) return undefined;
    function onKey(event) {
      if (event.key === 'Escape') setModalPenjelasan(false);
    }
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [modalPenjelasan]);

  const kategoriNama = detail?.kategori?.nama_kategori || 'Detail Kategori';

  return (
    <div className="public-shell">
      <PublicHeader />

      <nav className="public-nav" aria-label="Kategori indikator">
        <div className="public-nav-inner">
          {categories.map((kategori) => {
            const Icon = ICONS[kategori.slug] || Database;
            return (
              <Link
                key={kategori.slug}
                to={`/kategori/${kategori.slug}`}
                className={`nav-chip${kategori.slug === slug ? ' is-active' : ''}`}
              >
                <Icon size={16} />
                <span>{kategori.nama_kategori}</span>
              </Link>
            );
          })}
        </div>
      </nav>

      <main className="public-main">
        <div className="detail-topbar">
          <Link className="btn btn-ghost btn-sm" to="/">
            <ArrowLeft size={15} />
            Kembali ke Beranda
          </Link>
          <span className="detail-crumb">
            <Database size={14} />
            {kategoriNama}
          </span>
        </div>

        {detailError && (
          <div className="alert alert-danger" role="alert">
            <Info size={16} />
            <span>{detailError}</span>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setReloadKey((k) => k + 1)}>
              <RefreshCw size={14} />
              Coba lagi
            </button>
          </div>
        )}

        {loading ? (
          <div className="page-loading">
            <span className="spinner" />
            <span>Memuat indikator…</span>
          </div>
        ) : (
          detail && (
            <>
              <section className="section-head">
                <div>
                  <h2>{detail.kategori.nama_kategori}</h2>
                  <p className="muted">
                    {subIndikator.length} sub-indikator · {years.length} tahun data · diperbarui{' '}
                    {formatTanggal(detail.terakhirDiperbarui)}
                  </p>
                </div>
                <div className="section-head-actions">
                  {isTriwulanan && (
                    <div className="segmented" role="group" aria-label="Pilih triwulan">
                      {TRIWULAN_OPTIONS.map((option) => (
                        <button
                          key={option.value}
                          type="button"
                          className={option.value === triwulan ? 'is-active' : ''}
                          onClick={() => setTriwulan(option.value)}
                        >
                          {option.label}
                        </button>
                      ))}
                    </div>
                  )}

                  {years.length > 0 && (
                    <div className="year-filter">
                      <CalendarRange size={14} />
                      <select
                        className="select"
                        value={tahunDari}
                        onChange={(event) => setTahunDari(event.target.value)}
                        aria-label="Filter tahun awal"
                      >
                        <option value="">Awal</option>
                        {years.map((tahun) => (
                          <option key={tahun.id} value={tahun.tahun}>
                            {tahun.tahun}
                          </option>
                        ))}
                      </select>
                      <span className="year-filter-sep">–</span>
                      <select
                        className="select"
                        value={tahunSampai}
                        onChange={(event) => setTahunSampai(event.target.value)}
                        aria-label="Filter tahun akhir"
                      >
                        <option value="">Akhir</option>
                        {years.map((tahun) => (
                          <option key={tahun.id} value={tahun.tahun}>
                            {tahun.tahun}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={() => setModalPenjelasan(true)}
                    title="Penjelasan indikator (definisi, formula, sumber)"
                  >
                    <BookOpen size={15} />
                    Penjelasan Indikator
                  </button>

                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={() => setReloadKey((key) => key + 1)}
                    title="Muat ulang data"
                  >
                    <RefreshCw size={15} />
                    Muat ulang
                  </button>

                  {exportDataset && (
                    <ExportMenu dataset={exportDataset} chartRef={chartRef} disabled={!punyaData} />
                  )}
                </div>
              </section>

              {dashboard.sumber.length > 0 && (
                <p className="sumber-data-note">
                  <Database size={13} />
                  Sumber data: {dashboard.sumber.join(' · ')}
                </p>
              )}

              {subIndikator.length === 0 ? (
                <div className="alert alert-info">
                  <Info size={16} />
                  <span>Belum ada sub-indikator pada kategori ini.</span>
                </div>
              ) : (
                <>
                  {/* Kartu KPI indikator utama */}
                  {dashboard.kpi.length > 0 && (
                    <section className="kpi-section">
                      <h3 className="dashboard-subtitle">
                        <Activity size={16} />
                        Indikator Utama
                        {dashboard.tahunTampil ? ` · ${dashboard.tahunTampil.tahun}` : ''}
                      </h3>
                      <div className="kpi-grid">
                        {dashboard.kpi.map((item, index) => (
                          <KartuKpi key={`${item.label}-${index}`} item={item} />
                        ))}
                      </div>
                    </section>
                  )}

                  {/* Grafik per kategori (jumlah mengikuti konfigurasi) */}
                  <div className="charts-grid" ref={chartRef}>
                    {dashboard.charts.length > 0 ? (
                      dashboard.charts.map((chart) => <PanelGrafik key={chart.id} chart={chart} />)
                    ) : (
                      <section className="card panel">
                        <div className="empty-state">
                          <BarChart3 size={28} />
                          <p>Belum ada data untuk ditampilkan pada periode ini.</p>
                        </div>
                      </section>
                    )}
                  </div>

                  {/* Tabel data */}
                  <section className="card panel">
                    <div className="panel-head">
                      <div>
                        <h3>Tabel Data</h3>
                        <p className="muted">
                          Baris = tahun{isTriwulanan ? ` · periode ${triwulan}` : ''} · Kolom =
                          sub-indikator
                        </p>
                      </div>
                    </div>
                    <div className="table-scroll">
                      <table className="data-table">
                        <thead>
                          {punyaKelompok && (
                            <tr className="data-group-row">
                              <th className="sticky-col" aria-hidden="true" />
                              {sections.map((section, sectionIdx) => (
                                <th
                                  key={section.kelompok || `group-${sectionIdx}`}
                                  className="group-head"
                                  colSpan={section.items.length}
                                >
                                  {section.kelompok || '—'}
                                </th>
                              ))}
                            </tr>
                          )}
                          <tr>
                            <th className="sticky-col">Tahun</th>
                            {subIndikator.map((sub) => (
                              <th key={sub.id}>
                                {sub.nama_indikator}
                                {sub.satuan ? <span className="th-unit">({sub.satuan})</span> : null}
                              </th>
                            ))}
                          </tr>
                        </thead>
                        <tbody>
                          {yearsView.map((y) => (
                            <tr key={y.id}>
                              <td className="sticky-col">
                                {y.tahun}
                                {y.is_active ? <span className="dot-active" title="Tahun aktif" /> : null}
                              </td>
                              {subIndikator.map((sub) => (
                                <td key={sub.id} className="num">
                                  {formatAngka(nilaiMap.get(`${sub.id}:${y.id}`))}
                                </td>
                              ))}
                            </tr>
                          ))}
                          {yearsView.length === 0 && (
                            <tr>
                              <td className="sticky-col">—</td>
                              <td className="num" colSpan={subIndikator.length}>
                                Tidak ada tahun pada rentang filter ini.
                              </td>
                            </tr>
                          )}
                        </tbody>
                      </table>
                    </div>
                  </section>
                </>
              )}

              {/* Kotak penjelasan kategori */}
              <section className="card panel penjelasan-box">
                <div className="panel-head">
                  <div className="panel-head-title">
                    <Info size={18} />
                    <h3>Penjelasan Kategori</h3>
                  </div>
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={() => setModalPenjelasan(true)}
                  >
                    <BookOpen size={15} />
                    Definisi tiap indikator
                  </button>
                </div>
                <p className="penjelasan-text">
                  {detail.kategori.penjelasan?.trim()
                    ? detail.kategori.penjelasan
                    : 'Penjelasan untuk kategori indikator ini belum diisi oleh admin.'}
                </p>
              </section>
            </>
          )
        )}
      </main>

      <PublicFooter />

      {/* Modal penjelasan indikator (definisi, formula, sumber) */}
      {modalPenjelasan && (
        <div
          className="modal-overlay"
          role="dialog"
          aria-modal="true"
          aria-label="Penjelasan indikator"
          onClick={() => setModalPenjelasan(false)}
        >
          <div className="modal-card" onClick={(event) => event.stopPropagation()}>
            <div className="modal-head">
              <div className="panel-head-title">
                <BookOpen size={18} />
                <h3>Penjelasan Indikator · {kategoriNama}</h3>
              </div>
              <button
                type="button"
                className="btn btn-ghost btn-icon"
                onClick={() => setModalPenjelasan(false)}
                aria-label="Tutup"
              >
                <X size={18} />
              </button>
            </div>

            <div className="modal-body">
              {detail?.kategori?.penjelasan?.trim() ? (
                <p className="penjelasan-text">{detail.kategori.penjelasan}</p>
              ) : null}

              {guidesKategori.length === 0 ? (
                <div className="alert alert-info">
                  <Info size={16} />
                  <span>
                    Belum ada penjelasan indikator untuk kategori ini. Admin dapat mengisinya melalui
                    menu <strong>Edit Penjelasan Indikator</strong>.
                  </span>
                </div>
              ) : (
                <div className="guide-list">
                  {guidesKategori.map((guide) => (
                    <article className="guide-card" key={guide.id}>
                      <div className="guide-card-head">
                        <span className="guide-name">{guide.name}</span>
                        <div className="guide-card-tags">
                          {guide.abbreviation ? (
                            <span className="guide-abbr">{guide.abbreviation}</span>
                          ) : null}
                          {guide.unit ? <span className="unit-pill">{guide.unit}</span> : null}
                        </div>
                      </div>
                      {guide.description ? <p className="guide-desc">{guide.description}</p> : null}
                      {guide.formula ? <code className="formula-code">{guide.formula}</code> : null}
                      {guide.source ? (
                        <span className="source-line">
                          <Database size={14} />
                          Sumber: {guide.source}
                        </span>
                      ) : null}
                    </article>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
