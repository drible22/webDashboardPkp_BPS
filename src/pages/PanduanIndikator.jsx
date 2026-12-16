import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  Award,
  BarChart3,
  Briefcase,
  CalendarRange,
  ChevronDown,
  Database,
  GraduationCap,
  HeartHandshake,
  Info,
  Link2,
  Lock,
  PieChart,
  Search,
  TrendingUp,
  Users,
} from 'lucide-react';

import api, { getErrorMessage } from '../api/axios.js';
import ThemeToggle from '../components/ThemeToggle.jsx';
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

export default function PanduanIndikator() {
  const [kategori, setKategori] = useState([]);
  const [guides, setGuides] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [query, setQuery] = useState('');
  const [activeKategori, setActiveKategori] = useState('semua');
  const [collapsed, setCollapsed] = useState(() => new Set());

  useEffect(() => {
    let aktif = true;
    (async () => {
      try {
        const [kategoriRes, panduanRes] = await Promise.all([
          api.get('/kategori'),
          api.get('/panduan'),
        ]);
        if (!aktif) return;
        setKategori(kategoriRes.data.data || []);
        setGuides(panduanRes.data.data || []);
      } catch (err) {
        if (aktif) setError(getErrorMessage(err));
      } finally {
        if (aktif) setLoading(false);
      }
    })();
    return () => {
      aktif = false;
    };
  }, []);

  /* Filter berdasarkan kategori aktif + kata kunci pencarian */
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return guides.filter((item) => {
      if (activeKategori !== 'semua' && item.category !== activeKategori) return false;
      if (!q) return true;
      return [item.name, item.abbreviation, item.unit, item.description, item.formula, item.source, item.nama_kategori]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(q));
    });
  }, [guides, query, activeKategori]);

  /* Kelompokkan per kategori, mengikuti urutan kategori dari server */
  const groups = useMemo(() => {
    const bySlug = new Map();
    filtered.forEach((item) => {
      if (!bySlug.has(item.category)) bySlug.set(item.category, []);
      bySlug.get(item.category).push(item);
    });

    const ordered = [];
    kategori.forEach((k) => {
      const items = bySlug.get(k.slug);
      if (items && items.length > 0) {
        ordered.push({ slug: k.slug, nama: k.nama_kategori || k.slug, items });
        bySlug.delete(k.slug);
      }
    });
    bySlug.forEach((items, slug) => {
      ordered.push({ slug, nama: items[0]?.nama_kategori || slug, items });
    });
    return ordered;
  }, [filtered, kategori]);

  /* Pill filter: Semua + kategori yang memiliki panduan */
  const pills = useMemo(() => {
    const counts = new Map();
    guides.forEach((item) => counts.set(item.category, (counts.get(item.category) || 0) + 1));
    const daftar = kategori
      .filter((k) => counts.has(k.slug))
      .map((k) => ({ slug: k.slug, nama: k.nama_kategori, count: counts.get(k.slug) }));
    return [{ slug: 'semua', nama: 'Semua', count: guides.length }, ...daftar];
  }, [guides, kategori]);

  function toggleGroup(slug) {
    setCollapsed((prev) => {
      const next = new Set(prev);
      if (next.has(slug)) next.delete(slug);
      else next.add(slug);
      return next;
    });
  }

  const mencari = query.trim().length > 0;

  return (
    <div className="public-shell">
      <header className="public-header">
        <div className="public-header-inner">
          <div className="public-brand">
            <span className="public-brand-mark">
              <BarChart3 size={22} />
            </span>
            <div>
              <h1>Panduan Indikator</h1>
              <p className="muted">Dashboard Indikator Pembangunan Daerah</p>
            </div>
          </div>
          <div className="public-header-actions">
            <ThemeToggle />
            <Link className="btn btn-ghost" to="/">
              <BarChart3 size={16} />
              Dashboard
            </Link>
            <Link className="btn btn-ghost" to="/login">
              <Lock size={16} />
              Login Admin
            </Link>
          </div>
        </div>
      </header>

      <main className="public-main">
        <section className="section-head">
          <div>
            <h2>Panduan Indikator</h2>
            <p className="muted">
              Definisi, satuan, rumus perhitungan, dan sumber data setiap indikator pembangunan daerah.
            </p>
          </div>
          <div className="panduan-search">
            <Search size={16} />
            <input
              className="input"
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Cari indikator…"
              aria-label="Cari indikator"
            />
          </div>
        </section>

        {error && (
          <div className="alert alert-danger" role="alert">
            <Info size={16} />
            <span>{error}</span>
          </div>
        )}

        {!loading && pills.length > 1 && (
          <div className="filter-pills" role="group" aria-label="Filter kategori">
            {pills.map((pill) => (
              <button
                key={pill.slug}
                type="button"
                className={`filter-pill${pill.slug === activeKategori ? ' is-active' : ''}`}
                onClick={() => setActiveKategori(pill.slug)}
              >
                {pill.nama}
                <span className="filter-count">{pill.count}</span>
              </button>
            ))}
          </div>
        )}

        {loading ? (
          <div className="page-loading">
            <span className="spinner" />
            <span>Memuat panduan indikator…</span>
          </div>
        ) : groups.length === 0 ? (
          <div className="alert alert-info">
            <Info size={16} />
            <span>
              {mencari ? 'Tidak ada indikator yang cocok dengan pencarian Anda.' : 'Belum ada panduan indikator.'}
            </span>
          </div>
        ) : (
          groups.map((group) => {
            const Icon = ICONS[group.slug] || Database;
            const isCollapsed = !mencari && collapsed.has(group.slug);
            return (
              <section className="card guide-group" key={group.slug}>
                <button
                  type="button"
                  className="guide-group-head"
                  onClick={() => toggleGroup(group.slug)}
                  aria-expanded={!isCollapsed}
                >
                  <span className="guide-group-icon">
                    <Icon size={18} />
                  </span>
                  <span className="guide-group-title">
                    <strong>{group.nama}</strong>
                    <span className="muted">{group.items.length} indikator</span>
                  </span>
                  <span className="badge">{group.items.length} Indikator</span>
                  <ChevronDown size={18} className={`guide-chevron${isCollapsed ? '' : ' is-open'}`} />
                </button>

                {!isCollapsed && (
                  <div className="guide-table-wrap">
                    <table className="guide-table">
                      <thead>
                        <tr>
                          <th>Indikator</th>
                          <th>Satuan</th>
                          <th>Penjelasan &amp; Formula</th>
                          <th>Sumber Data</th>
                        </tr>
                      </thead>
                      <tbody>
                        {group.items.map((item) => (
                          <tr key={item.id}>
                            <td data-label="Indikator">
                              <span className="guide-name">{item.name}</span>
                              {item.abbreviation ? <span className="guide-abbr">{item.abbreviation}</span> : null}
                            </td>
                            <td data-label="Satuan">
                              {item.unit ? <span className="unit-pill">{item.unit}</span> : <span className="muted">—</span>}
                            </td>
                            <td data-label="Penjelasan & Formula">
                              <p className="guide-desc">{item.description || '—'}</p>
                              {item.formula ? <code className="formula-code">{item.formula}</code> : null}
                            </td>
                            <td data-label="Sumber Data">
                              {item.source ? (
                                <span className="source-line">
                                  <Link2 size={13} />
                                  <span>{item.source}</span>
                                </span>
                              ) : (
                                <span className="muted">—</span>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
            );
          })
        )}
      </main>

      <footer className="public-footer">
        <span>© {new Date().getFullYear()} Dashboard Indikator Pembangunan</span>
        <span className="muted">Panduan indikator dikelola melalui panel admin</span>
      </footer>
    </div>
  );
}
