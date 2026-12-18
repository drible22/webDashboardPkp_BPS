import { useEffect, useRef, useState } from 'react';
import {
  ChevronDown,
  Download,
  FileJson,
  FileSpreadsheet,
  FileText,
  Image as ImageIcon,
  Presentation,
} from 'lucide-react';

import {
  captureImage,
  exportCsv,
  exportExcel,
  exportImage,
  exportJson,
  exportPptx,
} from '../utils/exportLaporan.js';

const OPTIONS = [
  { key: 'csv', label: 'CSV', hint: 'Data mentah (dipisah koma)', icon: FileText },
  { key: 'json', label: 'JSON', hint: 'Data mentah terstruktur', icon: FileJson },
  { key: 'xlsx', label: 'Excel (.xlsx)', hint: 'Sheet ringkasan + data', icon: FileSpreadsheet },
  { key: 'png', label: 'Gambar PNG', hint: 'Grafik resolusi tinggi', icon: ImageIcon },
  { key: 'jpg', label: 'Gambar JPG', hint: 'Grafik resolusi tinggi', icon: ImageIcon },
  { key: 'pptx', label: 'PowerPoint (.pptx)', hint: 'Cover, grafik, dan tabel', icon: Presentation },
];

/**
 * Dropdown "Export Laporan" untuk laporan eksekutif per kategori.
 * Data yang diekspor mengikuti filter yang sedang aktif (dikirim lewat `dataset`).
 */
export default function ExportMenu({ dataset, chartRef, disabled = false }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const wrapRef = useRef(null);

  /* Tutup dropdown saat klik di luar area atau menekan Escape. */
  useEffect(() => {
    if (!open) return undefined;

    function handlePointerDown(event) {
      if (wrapRef.current && !wrapRef.current.contains(event.target)) setOpen(false);
    }
    function handleKeyDown(event) {
      if (event.key === 'Escape') setOpen(false);
    }

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  async function handleExport(key) {
    if (busy || !dataset) return;
    setBusy(key);
    setError('');

    try {
      if (key === 'csv') {
        exportCsv(dataset);
      } else if (key === 'json') {
        exportJson(dataset);
      } else if (key === 'xlsx') {
        await exportExcel(dataset);
      } else if (key === 'png') {
        await exportImage(chartRef?.current, dataset, 'png');
      } else if (key === 'jpg') {
        await exportImage(chartRef?.current, dataset, 'jpeg');
      } else if (key === 'pptx') {
        const container = chartRef?.current;
        const charts = [];
        if (container) {
          /* Tangkap tiap kartu grafik satu per satu (bukan satu kontainer besar). */
          const nodes = Array.from(container.querySelectorAll('.card.panel'));
          for (let index = 0; index < nodes.length; index += 1) {
            const node = nodes[index];
            const title = node.querySelector('h3')?.textContent?.trim() || `Grafik ${index + 1}`;
            /* Ambil area grafik saja (tanpa header) agar judul slide tidak ganda. */
            const target = node.querySelector('.panel-body') || node;
            const dataUrl = await captureImage(target, { format: 'png' });
            charts.push({ title, dataUrl });
          }
        }
        await exportPptx(dataset, charts);
      }
      setOpen(false);
    } catch (err) {
      setError(err?.message || 'Gagal membuat berkas export.');
    } finally {
      setBusy('');
    }
  }

  return (
    <div className="export-menu" ref={wrapRef}>
      <button
        type="button"
        className="btn btn-primary btn-sm"
        onClick={() => setOpen((value) => !value)}
        disabled={disabled}
        aria-haspopup="menu"
        aria-expanded={open}
      >
        <Download size={15} />
        Export Laporan
        <ChevronDown size={14} />
      </button>

      {open && (
        <div className="export-panel" role="menu">
          <p className="export-panel-title">Format Export</p>

          {OPTIONS.map((option) => {
            const Icon = option.icon;
            const isBusy = busy === option.key;
            return (
              <button
                key={option.key}
                type="button"
                role="menuitem"
                className={`export-option${isBusy ? ' is-busy' : ''}`}
                onClick={() => handleExport(option.key)}
                disabled={Boolean(busy)}
              >
                <Icon size={17} />
                <span className="export-option-text">
                  <strong>{option.label}</strong>
                  <small>{option.hint}</small>
                </span>
                {isBusy && <span className="spinner" />}
              </button>
            );
          })}

          {error && <p className="export-error">{error}</p>}
        </div>
      )}
    </div>
  );
}
