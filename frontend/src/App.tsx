import { Link, Route, Routes } from 'react-router-dom';
import HomePage from './pages/HomePage';
import FieldsPage from './pages/FieldsPage';
import LoginPage from './pages/LoginPage';

export default function App() {
  return (
    <div className="min-h-screen flex flex-col">
      <header className="bg-emerald-700 text-white">
        <div className="max-w-5xl mx-auto px-4 py-3 flex items-center justify-between">
          <Link to="/" className="font-bold text-lg tracking-tight">
            VeloPitch TP.HCM
          </Link>
          <nav className="flex items-center gap-4 text-sm">
            <Link to="/san" className="hover:underline">Sân bóng</Link>
            <Link to="/dang-nhap" className="bg-white text-emerald-800 px-3 py-1.5 rounded-md font-medium">
              Đăng nhập
            </Link>
          </nav>
        </div>
      </header>

      <main className="flex-1 max-w-5xl w-full mx-auto px-4 py-6">
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/san" element={<FieldsPage />} />
          <Route path="/dang-nhap" element={<LoginPage />} />
        </Routes>
      </main>
    </div>
  );
}
