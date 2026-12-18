import { useTheme } from '../context/ThemeContext.jsx';

const formatter = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 2 });

function formatAngka(value) {
  if (value === null || value === undefined || value === '') return '—';
  const num = Number(value);
  return Number.isFinite(num) ? formatter.format(num) : '—';
}

/**
 * Tooltip custom untuk semua grafik Recharts.
 * - Membaca tema aktif (light/dark) agar teks selalu kontras dengan latarnya.
 * - Item diurutkan otomatis dari nilai tertinggi ke terendah.
 * - Nama indikator ditampilkan utuh (tidak terpotong) + titik warna + nilai rata kanan.
 *
 * Props tambahan dari Recharts: active, payload, label.
 * Props kustom: unitMap ({ [dataKey]: satuan }), judulPeriode, showTitle.
 */
export default function ChartTooltip({
  active,
  payload,
  label,
  unitMap,
  judulPeriode = '',
  showTitle = true,
}) {
  const { theme } = useTheme();

  if (!active || !payload || payload.length === 0) return null;

  const items = payload
    .filter((entry) => entry.value !== null && entry.value !== undefined)
    .map((entry) => ({
      key: entry.dataKey ?? entry.name,
      nama: entry.payload?.nama || entry.payload?.label || entry.name,
      warna: entry.payload?.color || entry.color,
      unit: unitMap?.[entry.dataKey] || entry.payload?.unit || '',
      nilai: Number(entry.value),
      nilaiMentah: entry.value,
    }))
    .sort((a, b) => b.nilai - a.nilai);

  if (items.length === 0) return null;

  const isDark = theme === 'dark';
  const judul = label === undefined || label === null ? '' : `${judulPeriode}${judulPeriode ? ' ' : ''}${label}`;

  return (
    <div className={`chart-tooltip${isDark ? ' is-dark' : ''}`} role="tooltip">
      {showTitle && judul ? <p className="chart-tooltip-title">{judul}</p> : null}
      <ul className="chart-tooltip-list">
        {items.map((item) => (
          <li className="chart-tooltip-item" key={item.key}>
            <span className="chart-tooltip-dot" style={{ background: item.warna }} />
            <span className="chart-tooltip-name">{item.nama}</span>
            <span className="chart-tooltip-value">
              {formatAngka(item.nilaiMentah)}
              {item.unit ? <em>{item.unit}</em> : null}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
