import { useEffect, useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  Activity,
  Award,
  BarChart3,
  BookOpen,
  Briefcase,
  CalendarDays,
  CalendarRange,
  Database,
  Download,
  FileSpreadsheet,
  GraduationCap,
  HeartHandshake,
  Info,
  LogOut,
  Menu,
  PieChart,
  TrendingUp,
  UserCog,
  Users,
  X,
} from 'lucide-react';

import api, { getErrorMessage } from '../../api/axios.js';
import { useAuth } from '../../context/AuthContext.jsx';
import ThemeToggle from '../../components/ThemeToggle.jsx';
import './admin.css';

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

const MENU_PENGATURAN = [
  { to: '/admin/panduan', label: 'Edit Penjelasan Indikator', icon: BookOpen },
  { to: '/admin/penjelasan', label: 'Edit Penjelasan', icon: Info },
  { to: '/admin/tahun', label: 'Kelola Tahun', icon: CalendarDays },
  { to: '/admin/import', label: 'Import & Template', icon: FileSpreadsheet },
  { to: '/admin/backup', label: 'Backup Data', icon: Download },
  { to: '/admin/users', label: 'Manajemen User', icon: UserCog },
];

export default function AdminLayout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const [categories, setCategories] = useState([]);
  const [error, setError] = useState('');
  const [sidebarOpen, setSidebarOpen] = useState(false);

  useEffect(() => {
    let aktif = true;
    (async () => {
      try {
        const { data } = await api.get('/kategori');
        if (aktif) setCategories(data.data || []);
      } catch (err) {
        if (aktif) setError(getErrorMessage(err));
      }
    })();
    return () => {
      aktif = false;
    };
  }, []);

  function handleLogout() {
    logout();
    navigate('/login', { replace: true });
  }

  return (
    <div className="admin-shell">
      <button
        type="button"
        className="admin-mobile-toggle"
        onClick={() => setSidebarOpen((open) => !open)}
        aria-label="Buka menu"
      >
        {sidebarOpen ? <X size={20} /> : <Menu size={20} />}
      </button>

      <aside className={`admin-sidebar${sidebarOpen ? ' is-open' : ''}`}>
        <div className="sidebar-brand">
          <span className="sidebar-mark">
            <BarChart3 size={20} />
          </span>
          <div>
            <strong>Panel Admin</strong>
            <span className="muted">Indikator Pembangunan</span>
          </div>
        </div>

        <div className="sidebar-user">
          <span className="sidebar-avatar">{(user?.username || 'A').charAt(0).toUpperCase()}</span>
          <div className="sidebar-user-info">
            <strong>{user?.username || 'admin'}</strong>
            <span className="badge badge-muted">{user?.role || 'admin'}</span>
          </div>
          <ThemeToggle />
          <button type="button" className="btn btn-ghost btn-icon" onClick={handleLogout} title="Keluar">
            <LogOut size={16} />
          </button>
        </div>

        <nav className="sidebar-nav">
          <p className="sidebar-section">Kategori Indikator</p>
          {error && <p className="sidebar-error">{error}</p>}
          {categories.map((kategori) => {
            const Icon = ICONS[kategori.slug] || Database;
            const to =
              kategori.slug === 'pdrb-triwulanan'
                ? '/admin/pdrb-triwulanan'
                : `/admin/indikator/${kategori.slug}`;
            return (
              <NavLink
                key={kategori.slug}
                to={to}
                className={({ isActive }) => `sidebar-link${isActive ? ' is-active' : ''}`}
                onClick={() => setSidebarOpen(false)}
              >
                <Icon size={16} />
                <span>{kategori.nama_kategori}</span>
              </NavLink>
            );
          })}

          <p className="sidebar-section">Pengaturan</p>
          {MENU_PENGATURAN.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                className={({ isActive }) => `sidebar-link${isActive ? ' is-active' : ''}`}
                onClick={() => setSidebarOpen(false)}
              >
                <Icon size={16} />
                <span>{item.label}</span>
              </NavLink>
            );
          })}
        </nav>

        <div className="sidebar-foot">
          <a href="/" className="sidebar-link">
            <Info size={16} />
            <span>Lihat Dashboard Publik</span>
          </a>
          <button type="button" className="sidebar-link logout" onClick={handleLogout}>
            <LogOut size={16} />
            <span>Keluar</span>
          </button>
        </div>
      </aside>

      {sidebarOpen && <div className="admin-overlay" onClick={() => setSidebarOpen(false)} />}

      <div className="admin-content">
        <Outlet />
      </div>
    </div>
  );
}
