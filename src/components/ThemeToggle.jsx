import { Moon, Sun } from 'lucide-react';

import { useTheme } from '../context/ThemeContext.jsx';

/** Tombol toggle mode terang/gelap - dipakai di header publik, panel admin, dan login. */
export default function ThemeToggle({ className = '' }) {
  const { theme, toggleTheme } = useTheme();
  const isDark = theme === 'dark';

  return (
    <button
      type="button"
      className={`btn btn-ghost btn-icon theme-toggle${className ? ` ${className}` : ''}`}
      onClick={toggleTheme}
      title={isDark ? 'Ganti ke mode terang' : 'Ganti ke mode gelap'}
      aria-label={isDark ? 'Aktifkan mode terang' : 'Aktifkan mode gelap'}
      aria-pressed={isDark}
    >
      {isDark ? <Sun size={18} /> : <Moon size={18} />}
    </button>
  );
}
