import { useCallback } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Activity,
  ArrowRight,
  Award,
  BarChart3,
  Briefcase,
  CalendarRange,
  Database,
  GraduationCap,
  HeartHandshake,
  Info,
  Layers,
  PieChart,
  RefreshCw,
  TrendingUp,
  Users,
} from 'lucide-react';

import PublicHeader, { PublicFooter } from '../components/PublicHeader.jsx';
import { useRingkasan } from '../context/RingkasanContext.jsx';
import { matchIndikator } from '../config/dashboardKategori.js';

/* ---------------------------------- Helper --------------------------------- */

function formatAngka(value) {
  if (value === null || value === undefined || value === '') return '—';
  const num = Number(value);
  if (!Number.isFinite(num)) return '—';
  return new Intl.NumberFormat('id-ID', { maximumFractionDigits: 2 }).format(num);
}

/* ------------------------------ Konfigurasi UI ------------------------------ */

/* Kartu ringkasan kategori (urutan mengikuti halaman utama). */
const OVERVIEW_CARDS = [
  {
    slug: 'ekonomi-pdrb',
    title: 'Ekonomi & PDRB',
    description: 'Produk domestik regional bruto, pertumbuhan, dan inflasi',
    icon: TrendingUp,
    items: [
      { label: 'PDRB ADHK', nama: 'PDRB ADHK' },
      { label: 'PDRB ADHB', nama: 'PDRB ADHB' },
      { label: 'Laju Pertumbuhan', nama: 'Laju Pertumbuhan Ekonomi' },
      { label: 'Inflasi Tahunan', nama: 'Laju Inflasi Tahunan' },
    ],
    quickLink: { to: '/kategori/pdrb-triwulanan', label: 'Lihat Triwulanan' },
  },
  {
    slug: 'ipm-dimensi',
    title: 'IPM & Dimensi Pembentuk',
    description: 'Indeks pembangunan manusia beserta dimensi penyusunnya',
    icon: Award,
    items: [
      { label: 'Indeks Pembangunan Manusia', nama: 'Indeks Pembangunan Manusia (IPM)' },
      { label: 'AHH', nama: 'Angka Harapan Hidup saat Lahir (AHH)' },
      { label: 'HLS', nama: 'Harapan Lama Sekolah (HLS)' },
      { label: 'RLS', nama: 'Rata-rata Lama Sekolah (RLS)' },
      { label: 'Pengeluaran per Kapita', nama: 'Pengeluaran per Kapita Disesuaikan' },
    ],
  },
  {
    slug: 'pendidikan',
    title: 'Pendidikan',
    description: 'Angka melek huruf dan partisipasi sekolah antar jenjang',
    icon: GraduationCap,
    items: [
      { label: 'Melek Huruf', nama: 'Angka Melek Huruf' },
      { label: 'Lama Sekolah', nama: 'Rata-rata Lama Sekolah' },
      { label: 'APM SD/MI', nama: 'APM SD/MI' },
      { label: 'APM SMP/MTs', nama: 'APM SMP/MTs' },
      { label: 'APM SMA', nama: 'APM SMA/SMK/MA' },
    ],
  },
  {
    slug: 'demografi',
    title: 'Demografi',
    description: 'Jumlah, kepadatan, dan struktur umur penduduk',
    icon: Users,
    items: [
      { label: 'Jumlah Penduduk', nama: 'Jumlah Penduduk' },
      { label: 'Kepadatan', nama: 'Kepadatan Penduduk' },
      { label: 'Laju Pertumbuhan', nama: 'Laju Pertumbuhan Penduduk' },
      { label: 'Angka Ketergantungan', nama: 'Angka Ketergantungan' },
      { label: 'Penduduk Lansia', nama: 'Penduduk Usia Lanjut (60+ Tahun)' },
    ],
  },
  {
    slug: 'ketenagakerjaan',
    title: 'Ketenagakerjaan',
    description: 'Partisipasi angkatan kerja dan tingkat pengangguran',
    icon: Briefcase,
    items: [
      { label: 'TPAK', nama: 'Tingkat Partisipasi Angkatan Kerja (TPAK)' },
      { label: 'TPT', nama: 'Tingkat Pengangguran Terbuka (TPT)' },
    ],
  },
  {
    slug: 'kemiskinan-sosial',
    title: 'Kemiskinan & Sosial',
    description: 'Kemiskinan, garis kemiskinan, dan indikator sosial',
    icon: HeartHandshake,
    items: [
      { label: '% Penduduk Miskin / P0', nama: 'Persentase Penduduk Miskin (P0)' },
      { label: 'Garis Kemiskinan', nama: 'Garis Kemiskinan (Per Kapita per Bulan)' },
      { label: 'Indeks Kedalaman / P1', nama: 'Indeks Kedalaman Kemiskinan (P1)' },
      { label: 'Indeks Keparahan / P2', nama: 'Indeks Keparahan Kemiskinan (P2)' },
      { label: 'Angka Kriminalitas', nama: 'Angka Kriminalitas' },
    ],
  },
  {
    slug: 'distribusi-pdrb',
    title: 'Distribusi PDRB Sektoral',
    description: 'Kontribusi 17 lapangan usaha terhadap total PDRB',
    icon: PieChart,
    sektoral: true,
  },
];

/* --------------------------------- Skeleton -------------------------------- */

function SkeletonCard({ rows = 4 }) {
  return (
    <article className="overview-card is-loading" aria-hidden="true">
      <div className="skeleton skeleton-head" />
      <div className="skeleton skeleton-line short" />
      <div className="overview-rows">
        {Array.from({ length: rows }).map((_, index) => (
          <div className="skeleton skeleton-row" key={index} />
        ))}
      </div>
    </article>
  );
}

/* ------------------------------- Kartu kategori ----------------------------- */

function OverviewCard({ konfigurasi, kategori, onOpen }) {
  const Icon = konfigurasi.icon;
  const indikator = kategori?.indikator || [];
  const tahunTerbaru = kategori?.tahun_terbaru || null;

  const klik = () => onOpen(konfigurasi.slug);
  const tombolKunci = (event) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      klik();
    }
  };

  /* Kartu Distribusi PDRB Sektoral: tampilkan 6 sektor dengan kontribusi terbesar. */
  if (konfigurasi.sektoral) {
    const punyaNilai = indikator.filter((item) => item.nilai !== null && item.nilai !== undefined);
    const terurut = [...indikator].sort((a, b) => {
      const na = a.nilai ?? -Infinity;
      const nb = b.nilai ?? -Infinity;
      return nb - na;
    });
    const unggulan = terurut.slice(0, 6);
    const maxNilai = unggulan.reduce((acc, item) => Math.max(acc, Number(item.nilai) || 0), 0);
    const sisa = Math.max(indikator.length - unggulan.length, 0);

    return (
      <article
        className="overview-card"
        role="button"
        tabIndex={0}
        onClick={klik}
        onKeyDown={tombolKunci}
      >
        <div className="overview-card-head">
          <span className="overview-icon">
            <Icon size={20} />
          </span>
          <div className="overview-title">
            <h3>{konfigurasi.title}</h3>
            <p className="muted">{konfigurasi.description}</p>
          </div>
        </div>

        {punyaNilai.length === 0 ? (
          <p className="overview-empty">Data belum diisi oleh admin.</p>
        ) : (
          <ul className="overview-sector">
            {unggulan.map((item) => {
              const lebar = maxNilai > 0 ? Math.max((Number(item.nilai) / maxNilai) * 100, 4) : 4;
              return (
                <li key={item.id}>
                  <span className="overview-sector-name" title={item.nama_indikator}>
                    {item.nama_indikator}
                  </span>
                  <span className="overview-sector-bar">
                    <span style={{ width: `${lebar}%` }} />
                  </span>
                  <span className="overview-sector-value">
                    {formatAngka(item.nilai)}
                    <em className="summary-unit">{item.satuan || '%'}</em>
                  </span>
                </li>
              );
            })}
          </ul>
        )}

        <div className="overview-card-foot">
          <span className="overview-more">
            {sisa > 0 ? `+${sisa} sektor lainnya` : 'Lihat sektor'}
            <ArrowRight size={14} />
          </span>
          <span className="overview-year">
            <CalendarRange size={13} />
            {tahunTerbaru ? `Tahun ${tahunTerbaru}` : 'Belum ada data'}
          </span>
        </div>
      </article>
    );
  }

  /* Kartu umum: daftar indikator pilihan beserta nilai tahun terbaru. */
  return (
    <article
      className="overview-card"
      role="button"
      tabIndex={0}
      onClick={klik}
      onKeyDown={tombolKunci}
    >
      <div className="overview-card-head">
        <span className="overview-icon">
          <Icon size={20} />
        </span>
        <div className="overview-title">
          <h3>{konfigurasi.title}</h3>
          <p className="muted">{konfigurasi.description}</p>
        </div>
      </div>

      <div className="overview-rows">
        {(konfigurasi.items || []).map((baris) => {
          const sub = matchIndikator(indikator, baris.nama);
          return (
            <div className="overview-row" key={baris.label}>
              <span className="overview-row-label">{baris.label}</span>
              <span className="overview-row-value">
                {formatAngka(sub?.nilai)}
                {sub?.satuan ? <em className="summary-unit">{sub.satuan}</em> : null}
              </span>
            </div>
          );
        })}
      </div>

      <div className="overview-card-foot">
        <span className="overview-more">
          Lihat detail
          <ArrowRight size={14} />
        </span>
        <span className="overview-year">
          <CalendarRange size={13} />
          {tahunTerbaru ? `Tahun ${tahunTerbaru}` : 'Belum ada data'}
        </span>
        {konfigurasi.quickLink ? (
          <Link
            className="overview-quick"
            to={konfigurasi.quickLink.to}
            onClick={(event) => event.stopPropagation()}
          >
            {konfigurasi.quickLink.label}
            <ArrowRight size={13} />
          </Link>
        ) : null}
      </div>
    </article>
  );
}

/* --------------------------------- Landing --------------------------------- */

const KPI_ICONS = {
  tahun: CalendarRange,
  indikator: Layers,
  kategori: Database,
  sektor: Activity,
};

export default function Dashboard() {
  const navigate = useNavigate();
  const { ringkasan, loading, error, reload } = useRingkasan();

  const bukaKategori = useCallback(
    (slug) => {
      if (slug) navigate(`/kategori/${slug}`);
    },
    [navigate]
  );

  const kategoriMap = new Map();
  (ringkasan?.kategori || []).forEach((item) => kategoriMap.set(item.slug, item));

  const kpi = [
    { key: 'tahun', label: 'Tahun Data', value: ringkasan?.tahun?.jumlah, suffix: 'tahun' },
    {
      key: 'indikator',
      label: 'Indikator',
      value: ringkasan?.totalIndikator,
      suffix: 'indikator',
    },
    { key: 'kategori', label: 'Kategori', value: ringkasan?.totalKategori, suffix: 'kategori' },
    {
      key: 'sektor',
      label: 'Sektor Ekonomi',
      value: ringkasan?.sektorEkonomi,
      suffix: 'lapangan usaha',
    },
  ];

  return (
    <div className="public-shell">
      <PublicHeader />

      <main className="public-main">
        {error && (
          <div className="alert alert-danger" role="alert">
            <Info size={16} />
            <span>{error}</span>
            <button type="button" className="btn btn-ghost btn-sm" onClick={reload}>
              <RefreshCw size={14} />
              Coba lagi
            </button>
          </div>
        )}

        {/* Hero ringkasan statistik */}
        <section className="public-hero">
          <div className="hero-intro">
            <span className="hero-badge">
              <BarChart3 size={15} />
              Ringkasan Statistik
            </span>
            <h2>Indikator Pembangunan Kota Pangkal Pinang</h2>
            <p className="muted">
              Angka ringkas yang dihitung langsung dari basis data indikator pembangunan daerah.
            </p>
          </div>

          <div className="kpi-grid">
            {kpi.map((item) => {
              const Icon = KPI_ICONS[item.key];
              return (
                <article className={`kpi-card${loading ? ' is-loading' : ''}`} key={item.key}>
                  <span className="kpi-icon">
                    <Icon size={20} />
                  </span>
                  <div className="kpi-body">
                    <span className="kpi-label">{item.label}</span>
                    {loading ? (
                      <span className="skeleton skeleton-value" />
                    ) : (
                      <span className="kpi-value">{formatAngka(item.value)}</span>
                    )}
                    <span className="kpi-foot">{item.suffix}</span>
                  </div>
                </article>
              );
            })}
          </div>
        </section>

        {/* Kartu ringkasan kategori */}
        <section className="overview-section">
          <div className="section-head">
            <div>
              <h2>Kategori Indikator</h2>
              <p className="muted">
                {loading
                  ? 'Memuat kategori…'
                  : `${ringkasan?.totalKategori || 0} kategori · klik kartu untuk grafik, tabel, dan export`}
              </p>
            </div>
          </div>

          <div className="overview-grid">
            {loading
              ? OVERVIEW_CARDS.map((kartu) => (
                  <SkeletonCard key={kartu.slug} rows={kartu.sektoral ? 6 : (kartu.items || []).length} />
                ))
              : OVERVIEW_CARDS.map((kartu) => (
                  <OverviewCard
                    key={kartu.slug}
                    konfigurasi={kartu}
                    kategori={kategoriMap.get(kartu.slug)}
                    onOpen={bukaKategori}
                  />
                ))}
          </div>
        </section>
      </main>

      <PublicFooter />
    </div>
  );
}
