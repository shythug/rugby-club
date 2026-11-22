import { Routes, Route, Navigate } from 'react-router-dom';
import Navbar from './components/Navbar.jsx';
import Home from './components/Home.jsx';
import { Matches, News } from './components/Matches.jsx';
import Squad from './components/Squad.jsx';
import Shop from './components/Shop.jsx';
import { Club } from './components/Club.jsx';
import Sponsors from './components/sponsors.jsx';
import Admin from './components/Admin.jsx';
import AdminLogin from './components/AdminLogin.jsx';
import AdminGuard from './components/AdminGuard.jsx';

export default function App() {
  return (
    <div className="min-h-screen flex flex-col">
      <Navbar />
      <main className="flex-1">
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/matches" element={<Matches />} />
          <Route path="/squad" element={<Squad />} />
          <Route path="/news" element={<News />} />
          <Route path="/shop" element={<Shop />} />
          <Route path="/club" element={<Club />} />
          <Route path="/sponsors" element={<Sponsors />} />
          <Route path="/tickets" element={<Matches />} />

          {/* Private admin area: no link to it anywhere on the public site */}
          <Route path="/admin-login" element={<AdminLogin />} />
          <Route path="/admin" element={<Navigate to="/admin/dashboard" replace />} />
          <Route path="/admin/dashboard/*" element={<AdminGuard><Admin /></AdminGuard>} />
          <Route path="/admin/*" element={<Navigate to="/admin/dashboard" replace />} />
        </Routes>
      </main>
      <footer className="bg-amber-600 text-white/70 text-sm py-2 text-center">
        &copy; {new Date().getFullYear()} Gusii Warriors RFC
      </footer>
    </div>
  );
}
