import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  Award,
  BarChart3,
  BookOpen,
  Briefcase,
  CalendarRange,
  Database,
  GraduationCap,
  HeartHandshake,
  Info,
  Layers,
  LineChart as LineChartIcon,
  Lock,
  PieChart,
  RefreshCw,
  TrendingUp,
  Users,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';

import api, { getErrorMessage } from '../api/axios.js';
import ThemeToggle from '../components/ThemeToggle.jsx';
import ExportMenu from '../components/ExportMenu.jsx';
import { buildDataset } from '../utils/exportLaporan.js';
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

function formatAngka(value) {
  if (value === null || value === undefined || value === '') return '—';
  const num = Number(value);
  if (!Number.isFinite(num)) return '—';
  return new Intl.NumberFormat('id-ID', { maximumFractionDigits: 2 }).format(num);
}

function formatTanggal(iso) {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' });
}

export default function Dashboard() {
  const [categories, setCategories] = useState([]);
  const [loadingKategori, setLoadingKategori] = useState(true);
  const [kategoriError, setKategoriError] = useState('');

  const [slug, setSlug] = useState('');
  const [detail, setDetail] = useState(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [detailError, setDetailError] = useState('');

  const [triwulan, setTriwulan] = useState('Tahunan');
  const [chartType, setChartType] = useState('line');
  const [selectedSubId, setSelectedSubId] = useState(null);
  const [reloadKey, setReloadKey] = useState(0);

  /* Filter rentang tahun (berlaku untuk kartu ringkasan, grafik, tabel, dan export) */
  const [tahunDari, setTahunDari] = useState('');
  const [tahunSampai, setTahunSampai] = useState('');

  const chartRef = useRef(null);

  /* --------------------------- Muat daftar kategori -------------------------- */
  useEffect(() => {
    let aktif = true;
    (async () => {
      try {
        const { data } = await api.get('/kategori');
        if (!aktif) return;
        setCategories(data.data || []);
        if ((data.data || []).length > 0) setSlug(data.data[0].slug);
      } catch (error) {
        if (aktif) setKategoriError(getErrorMessage(error));
      } finally {
        if (aktif) setLoadingKategori(false);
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
    setLoadingDetail(true);
    setDetailError('');
    setTriwulan('Tahunan');
    setTahunDari('');
    setTahunSampai('');

    (async () => {
      try {
        const { data } = await api.get(`/indikator/${slug}`);
        if (!aktif) return;
        setDetail(data);
        setSelectedSubId(data.subIndikator?.[0]?.id ?? null);
      } catch (error) {
        if (aktif) {
          setDetailError(getErrorMessage(error));
          setDetail(null);
        }
      } finally {
        if (aktif) setLoadingDetail(false);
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

  /* Tahun setelah filter rentang aktif */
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

  /* Kelompokkan sub-indikator per seksi `kelompok` (urutan tetap). */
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

  /* Peta nilai: `${subIndikatorId}:${tahunId}` -> nilai */
  const nilaiMap = useMemo(() => {
    const map = new Map();
    (detail?.nilai || []).forEach((row) => {
      if (row.triwulan !== activeTriwulan) return;
      map.set(`${row.sub_indikator_id}:${row.tahun_id}`, row.nilai);
    });
    return map;
  }, [detail, activeTriwulan]);

  /* Tahun terbaru (dalam rentang filter) yang memiliki data */
  const tahunTerbaru = useMemo(() => {
    if (!detail) return null;
    const active = detail.tahunAktif;
    if (
      active &&
      yearsView.some((tahun) => tahun.id === active.id) &&
      subIndikator.some((s) => nilaiMap.has(`${s.id}:${active.id}`))
    ) {
      return active;
    }
    for (let i = yearsView.length - 1; i >= 0; i -= 1) {
      if (subIndikator.some((s) => nilaiMap.has(`${s.id}:${yearsView[i].id}`))) return yearsView[i];
    }
    return yearsView[yearsView.length - 1] || null;
  }, [detail, yearsView, subIndikator, nilaiMap]);

  const selectedSub = subIndikator.find((s) => s.id === selectedSubId) || subIndikator[0] || null;

  const chartData = useMemo(() => {
    if (!selectedSub) return [];
    return yearsView.map((y) => {
      const raw = nilaiMap.get(`${selectedSub.id}:${y.id}`);
      return {
        tahun: String(y.tahun),
        nilai: raw === undefined || raw === null ? null : Number(raw),
      };
    });
  }, [yearsView, selectedSub, nilaiMap]);

  const punyaData = useMemo(
    () => subIndikator.some((s) => yearsView.some((y) => nilaiMap.has(`${s.id}:${y.id}`))),
    [subIndikator, yearsView, nilaiMap]
  );

  /* Dataset siap-ekspor - memakai filter aktif (rentang tahun & triwulan) */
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

  const maxNilai = useMemo(() => {
    const values = chartData.map((d) => d.nilai).filter((v) => typeof v === 'number');
    return values.length > 0 ? Math.max(...values) : 0;
  }, [chartData]);

  const tooltipFormatter = (value) => [formatAngka(value), selectedSub?.satuan || 'Nilai'];

  if (loadingKategori) {
    return (
      <div className="page-loading">
        <span className="spinner" />
        <span>Memuat dashboard…</span>
      </div>
    );
  }

  return (
    <div className="public-shell">
      <header className="public-header">
        <div className="public-header-inner">
          <div className="public-brand">
            <span className="public-brand-mark">
              <BarChart3 size={22} />
            </span>
            <div>
              <h1>Dashboard Indikator Pembangunan</h1>
              <p className="muted">
                Data indikator ekonomi, sosial, dan kependudukan daerah
                {detail?.tahunAktif ? ` — tahun aktif ${detail.tahunAktif.tahun}` : ''}
              </p>
            </div>
          </div>
          <div className="public-header-actions">
            <Link className="btn btn-ghost" to="/panduan">
              <BookOpen size={16} />
              Panduan Indikator
            </Link>
            <ThemeToggle />
            <Link className="btn btn-ghost" to="/login">
              <Lock size={16} />
              Login Admin
            </Link>
          </div>
        </div>
      </header>

      <nav className="public-nav" aria-label="Kategori indikator">
        <div className="public-nav-inner">
          {categories.map((kategori) => {
            const Icon = ICONS[kategori.slug] || Database;
            return (
              <button
                key={kategori.slug}
                type="button"
                className={`nav-chip${kategori.slug === slug ? ' is-active' : ''}`}
                onClick={() => setSlug(kategori.slug)}
              >
                <Icon size={16} />
                <span>{kategori.nama_kategori}</span>
              </button>
            );
          })}
        </div>
      </nav>

      <main className="public-main">
        {kategoriError && (
          <div className="alert alert-danger" role="alert">
            <Info size={16} />
            <span>{kategoriError}</span>
          </div>
        )}

        {detailError && (
          <div className="alert alert-danger" role="alert">
            <Info size={16} />
            <span>{detailError}</span>
          </div>
        )}

        {loadingDetail ? (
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
                    onClick={() => setReloadKey((key) => key + 1)}
                    title="Muat ulang data"
                  >
                    <RefreshCw size={15} />
                    Muat ulang
                  </button>

                  {exportDataset && (
                    <ExportMenu
                      dataset={exportDataset}
                      chartRef={chartRef}
                      disabled={!punyaData}
                    />
                  )}
                </div>
              </section>

              {/* Kartu ringkasan angka terbaru */}
              {subIndikator.length === 0 ? (
                <div className="alert alert-info">
                  <Info size={16} />
                  <span>Belum ada sub-indikator pada kategori ini.</span>
                </div>
              ) : (
                sections.map((section, sectionIdx) => (
                  <section className="summary-section" key={section.kelompok || `section-${sectionIdx}`}>
                    {section.kelompok ? (
                      <h3 className="section-group-title">
                        <Layers size={15} />
                        {section.kelompok}
                      </h3>
                    ) : null}
                    <div className="summary-grid">
                      {section.items.map((sub) => {
                        const raw = tahunTerbaru ? nilaiMap.get(`${sub.id}:${tahunTerbaru.id}`) : undefined;
                        return (
                          <article className="card summary-card" key={sub.id}>
                            <span className="summary-label">{sub.nama_indikator}</span>
                            <span className="summary-value">
                              {formatAngka(raw)}
                              {sub.satuan ? <em className="summary-unit">{sub.satuan}</em> : null}
                            </span>
                            <span className="summary-foot">
                              <CalendarRange size={13} />
                              {tahunTerbaru ? `Tahun ${tahunTerbaru.tahun}` : 'Belum ada data'}
                              {isTriwulanan ? ` · ${triwulan}` : ''}
                            </span>
                          </article>
                        );
                      })}
                    </div>
                  </section>
                ))
              )}

              {/* Grafik interaktif */}
              {subIndikator.length > 0 && (
                <section className="card panel" ref={chartRef}>
                  <div className="panel-head">
                    <div>
                      <h3>Grafik Perkembangan</h3>
                      <p className="muted">Tren nilai indikator antar tahun</p>
                    </div>
                    <div className="panel-tools">
                      <select
                        className="select"
                        value={selectedSubId ?? ''}
                        onChange={(event) => setSelectedSubId(Number(event.target.value))}
                      >
                        {subIndikator.map((sub) => (
                          <option key={sub.id} value={sub.id}>
                            {sub.nama_indikator} {sub.satuan ? `(${sub.satuan})` : ''}
                          </option>
                        ))}
                      </select>
                      <div className="segmented icon-segmented" role="group" aria-label="Jenis grafik">
                        <button
                          type="button"
                          className={chartType === 'line' ? 'is-active' : ''}
                          onClick={() => setChartType('line')}
                          title="Grafik garis"
                        >
                          <LineChartIcon size={15} />
                          Garis
                        </button>
                        <button
                          type="button"
                          className={chartType === 'bar' ? 'is-active' : ''}
                          onClick={() => setChartType('bar')}
                          title="Grafik batang"
                        >
                          <BarChart3 size={15} />
                          Batang
                        </button>
                      </div>
                    </div>
                  </div>

                  <div className="chart-wrap">
                    {!punyaData ? (
                      <div className="empty-state">
                        <BarChart3 size={28} />
                        <p>Belum ada data untuk ditampilkan pada tahun ini.</p>
                      </div>
                    ) : (
                      <ResponsiveContainer width="100%" height={340}>
                        {chartType === 'line' ? (
                          <LineChart data={chartData} margin={{ top: 10, right: 24, left: 8, bottom: 0 }}>
                            <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                            <XAxis dataKey="tahun" tick={{ fontSize: 12, fill: '#64748b' }} />
                            <YAxis
                              tick={{ fontSize: 12, fill: '#64748b' }}
                              width={70}
                              domain={[0, Math.ceil(maxNilai * 1.15) || 'auto']}
                              tickFormatter={(v) => new Intl.NumberFormat('id-ID', { notation: 'compact' }).format(v)}
                            />
                            <Tooltip formatter={tooltipFormatter} labelFormatter={(l) => `Tahun ${l}`} />
                            <Line
                              type="monotone"
                              dataKey="nilai"
                              name={selectedSub?.nama_indikator}
                              stroke="#1d4ed8"
                              strokeWidth={2.5}
                              dot={{ r: 3.5, fill: '#1d4ed8' }}
                              activeDot={{ r: 6 }}
                              connectNulls
                            />
                          </LineChart>
                        ) : (
                          <BarChart data={chartData} margin={{ top: 10, right: 24, left: 8, bottom: 0 }}>
                            <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                            <XAxis dataKey="tahun" tick={{ fontSize: 12, fill: '#64748b' }} />
                            <YAxis
                              tick={{ fontSize: 12, fill: '#64748b' }}
                              width={70}
                              tickFormatter={(v) => new Intl.NumberFormat('id-ID', { notation: 'compact' }).format(v)}
                            />
                            <Tooltip formatter={tooltipFormatter} labelFormatter={(l) => `Tahun ${l}`} cursor={{ fill: 'rgba(29,78,216,0.06)' }} />
                            <Bar dataKey="nilai" name={selectedSub?.nama_indikator} fill="#1d4ed8" radius={[6, 6, 0, 0]} maxBarSize={46} />
                          </BarChart>
                        )}
                      </ResponsiveContainer>
                    )}
                  </div>
                </section>
              )}

              {/* Tabel data */}
              {subIndikator.length > 0 && (
                <section className="card panel">
                  <div className="panel-head">
                    <div>
                      <h3>Tabel Data</h3>
                      <p className="muted">
                        Baris = tahun{isTriwulanan ? ` · periode ${triwulan}` : ''} · Kolom = sub-indikator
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
                      </tbody>
                    </table>
                  </div>
                </section>
              )}

              {/* Kotak penjelasan indikator */}
              <section className="card panel penjelasan-box">
                <div className="panel-head">
                  <div className="panel-head-title">
                    <Info size={18} />
                    <h3>Penjelasan Indikator</h3>
                  </div>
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

      <footer className="public-footer">
        <span>© {new Date().getFullYear()} Dashboard Indikator Pembangunan</span>
        <span className="muted">Sumber data: input admin panel · Data diperbarui berkala</span>
      </footer>
    </div>
  );
}
