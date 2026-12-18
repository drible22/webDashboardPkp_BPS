import { Link, useLocation } from 'react-router-dom';
import { BookOpen, CalendarRange, Home, Lock } from 'lucide-react';

import ThemeToggle from './ThemeToggle.jsx';
import { useRingkasan } from '../context/RingkasanContext.jsx';

/** Emblem BPS (placeholder SVG - mudah diganti dengan logo resmi bila tersedia). */
function BpsMark({ size = 38 }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 48 48"
      role="img"
      aria-label="Logo Badan Pusat Statistik"
      className="brand-emblem"
    >
      <rect x="2" y="2" width="44" height="44" rx="12" fill="#0b4ea2" />
      <rect x="2" y="2" width="44" height="44" rx="12" fill="none" stroke="#f5c542" strokeWidth="1.6" />
      <rect x="11" y="26" width="5" height="11" rx="1.5" fill="#f5c542" />
      <rect x="20" y="20" width="5" height="17" rx="1.5" fill="#f5c542" />
      <rect x="29" y="13" width="5" height="24" rx="1.5" fill="#f5c542" />
      <text
        x="24"
        y="16.5"
        textAnchor="middle"
        fontFamily="Segoe UI, Arial, sans-serif"
        fontSize="9"
        fontWeight="700"
        fill="#ffffff"
        letterSpacing="0.5"
      >
        BPS
      </text>
    </svg>
  );
}

/** Lambang Kota Pangkal Pinang (placeholder SVG). */
function KotaMark({ size = 38 }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 48 48"
      role="img"
      aria-label="Lambang Kota Pangkal Pinang"
      className="brand-emblem"
    >
      <defs>
        <clipPath id="pkpShield">
          <path d="M24 3 42 9.5v12.6c0 11.4-7.6 19.9-18 22.9C13.6 42 6 33.5 6 22.1V9.5z" />
        </clipPath>
      </defs>
      <path d="M24 3 42 9.5v12.6c0 11.4-7.6 19.9-18 22.9C13.6 42 6 33.5 6 22.1V9.5z" fill="#166534" />
      <g clipPath="url(#pkpShield)">
        <rect x="6" y="27" width="36" height="12" fill="#0f766e" />
        <path d="M6 30c6 3 12-3 18 0s12 3 18 0v3c-6 3-12-3-18 0s-12 3-18 0z" fill="#0ea5e9" opacity="0.75" />
      </g>
      <path
        d="M24 3 42 9.5v12.6c0 11.4-7.6 19.9-18 22.9C13.6 42 6 33.5 6 22.1V9.5z"
        fill="none"
        stroke="#f5c542"
        strokeWidth="1.8"
      />
      <path
        d="M24 11.5l1.9 4.1 4.4.5-3.3 3 .9 4.4-3.9-2.2-3.9 2.2.9-4.4-3.3-3 4.4-.5z"
        fill="#f5c542"
      />
    </svg>
  );
}

const NAV_LINKS = [
  { to: '/', label: 'Beranda', icon: Home },
  { to: '/panduan', label: 'Panduan Indikator', icon: BookOpen },
  { to: '/kategori/pdrb-triwulanan', label: 'PDRB Triwulanan', icon: CalendarRange },
];

/**
 * Header publik bersama (landing, detail kategori, panduan).
 * Subjudul rentang tahun diambil otomatis dari data tahun di database
 * melalui RingkasanContext.
 */
export default function PublicHeader() {
  const location = useLocation();
  const { ringkasan } = useRingkasan();

  const subtitle = (() => {
    const tahun = ringkasan?.tahun;
    if (tahun?.awal && tahun?.akhir) {
      return `Kota Pangkal Pinang · Data ${tahun.awal}–${tahun.akhir}`;
    }
    return 'Kota Pangkal Pinang';
  })();

  return (
    <header className="public-header">
      <div className="public-header-inner">
        <Link to="/" className="public-brand" aria-label="Beranda Dashboard Indikator Pembangunan">
          <span className="public-logos">
            <BpsMark />
            <KotaMark />
          </span>
          <span className="public-brand-text">
            <h1>Dashboard Indikator Pembangunan</h1>
            <p className="muted">{subtitle}</p>
          </span>
        </Link>

        <div className="public-header-actions">
          {NAV_LINKS.map((link) => {
            const Icon = link.icon;
            const aktif = location.pathname === link.to;
            return (
              <Link
                key={link.to}
                className={`btn btn-ghost${aktif ? ' is-active' : ''}`}
                to={link.to}
              >
                <Icon size={16} />
                <span>{link.label}</span>
              </Link>
            );
          })}
          <ThemeToggle />
          <Link className="btn btn-ghost" to="/login">
            <Lock size={16} />
            Login Admin
          </Link>
        </div>
      </div>
    </header>
  );
}

/** Footer publik bersama. */
export function PublicFooter() {
  return (
    <footer className="public-footer">
      <span>© {new Date().getFullYear()} Dashboard Indikator Pembangunan</span>
      <span className="muted">Sumber data: input admin panel · Data diperbarui berkala</span>
    </footer>
  );
}
