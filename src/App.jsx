import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';

import { AuthProvider } from './context/AuthContext.jsx';
import { ThemeProvider } from './context/ThemeContext.jsx';
import { RingkasanProvider } from './context/RingkasanContext.jsx';
import ProtectedRoute from './components/ProtectedRoute.jsx';

import Dashboard from './pages/Dashboard.jsx';
import KategoriDetail from './pages/KategoriDetail.jsx';
import PanduanIndikator from './pages/PanduanIndikator.jsx';
import Login from './pages/Login.jsx';

import AdminLayout from './pages/admin/AdminLayout.jsx';
import IndikatorEditor from './pages/admin/IndikatorEditor.jsx';
import PdrbTriwulanan from './pages/admin/PdrbTriwulanan.jsx';
import EditPenjelasan from './pages/admin/EditPenjelasan.jsx';
import EditPanduan from './pages/admin/EditPanduan.jsx';
import KelolaTahun from './pages/admin/KelolaTahun.jsx';
import ImportCsv from './pages/admin/ImportCsv.jsx';
import Backup from './pages/admin/Backup.jsx';
import ManajemenUser from './pages/admin/ManajemenUser.jsx';

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <ThemeProvider>
          <RingkasanProvider>
            <Routes>
              {/* Halaman publik */}
              <Route path="/" element={<Dashboard />} />
              <Route path="/kategori/:slug" element={<KategoriDetail />} />
              <Route path="/panduan" element={<PanduanIndikator />} />
              <Route path="/login" element={<Login />} />

              {/* Panel admin (terproteksi JWT) */}
              <Route
                path="/admin"
                element={
                  <ProtectedRoute>
                    <AdminLayout />
                  </ProtectedRoute>
                }
              >
                <Route index element={<Navigate to="/admin/indikator/ekonomi-pdrb" replace />} />
                <Route path="pdrb-triwulanan" element={<PdrbTriwulanan />} />
                <Route path="indikator/:slug" element={<IndikatorEditor />} />
                <Route path="penjelasan" element={<EditPenjelasan />} />
                <Route path="panduan" element={<EditPanduan />} />
                <Route path="tahun" element={<KelolaTahun />} />
                <Route path="import" element={<ImportCsv />} />
                <Route path="backup" element={<Backup />} />
                <Route path="users" element={<ManajemenUser />} />
              </Route>

              {/* Fallback */}
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </RingkasanProvider>
        </ThemeProvider>
      </AuthProvider>
    </BrowserRouter>
  );
}
