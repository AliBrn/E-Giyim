import React, { Suspense, useEffect } from 'react';
import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import './App.css';

// Sayfa kodları ilk açılışta tek tek indirilmesin diye, uygulama açıldıktan sonra
// boşta kalınan anda hepsi arka planda önceden yüklenir → sayfa geçişleri anında olur.
const ONYUKLE = [];
const sayfa = (yukle) => { ONYUKLE.push(yukle); return yukle; };
const hepsiniOnYukle = () => ONYUKLE.forEach((yukle, i) => setTimeout(() => yukle().catch(() => {}), i * 60));

// 🚀 LAZY IMPORTLAR (Senin orijinal listen)
const RoleSelection = React.lazy(sayfa(() => import('./pages/RoleSelection')));

// Satıcı Sayfaları
const SellerLogin = React.lazy(sayfa(() => import('./pages/seller/SellerLogin')));
const SellerRegister = React.lazy(sayfa(() => import('./pages/seller/SellerRegister')));

// Yönetici Sayfaları
const AdminLogin = React.lazy(sayfa(() => import('./pages/admin/AdminLogin')));
const AdminDashboard = React.lazy(sayfa(() => import('./pages/admin/AdminDashboard')));
const SellerDashboard = React.lazy(sayfa(() => import('./pages/seller/SellerDashboard')));
const SellerProducts = React.lazy(sayfa(() => import('./pages/seller/SellerProducts')));
const AddProduct = React.lazy(sayfa(() => import('./pages/seller/AddProduct')));
const SellerOrders = React.lazy(sayfa(() => import('./pages/seller/SellerOrders')));
const SellerQna = React.lazy(sayfa(() => import('./pages/seller/SellerQna')));
const SellerReviews = React.lazy(sayfa(() => import('./pages/seller/SellerReviews')));
// BURAYA SADECE BU SATIRI EKLEDİK (DİĞERLERİNE DOKUNULMADI)
const SellerSettings = React.lazy(sayfa(() => import('./pages/seller/SellerSettings')));
const SellerAnalytics = React.lazy(sayfa(() => import('./pages/seller/SellerAnalytics')));

// Müşteri Sayfaları
const Login = React.lazy(sayfa(() => import('./pages/Login')));
const Register = React.lazy(sayfa(() => import('./pages/Register')));
const Home = React.lazy(sayfa(() => import('./pages/Home')));
const ProductDetail = React.lazy(sayfa(() => import('./pages/ProductDetail')));
const Profile = React.lazy(sayfa(() => import('./pages/Profile')));
const Cart = React.lazy(sayfa(() => import('./pages/Cart')));
const Favorites = React.lazy(sayfa(() => import('./pages/Favorites')));
const AISupport = React.lazy(sayfa(() => import('./pages/AISupport')));
const Payment = React.lazy(sayfa(() => import('./pages/Payment')));
const NotFound = React.lazy(sayfa(() => import('./pages/NotFound')));

// --- Sayfa değişirken ekranın üstünde ince bir yükleme çubuğu ---
const LoadingScreen = () => (
  <div style={{ position: 'fixed', top: 0, left: 0, right: 0, height: 3, zIndex: 9999, overflow: 'hidden', background: 'rgba(47,59,44,.12)' }}>
    <div style={{ width: '40%', height: '100%', background: '#2f3b2c', animation: 'eg-yukle 1s ease-in-out infinite' }} />
    <style>{`@keyframes eg-yukle { 0% { transform: translateX(-100%); } 100% { transform: translateX(260%); } }`}</style>
  </div>
);

// --- GÜVENLİK GÖREVLİSİ (Senin orijinal mantığın) ---
const GuvenliGecis = ({ children }) => {
  const location = useLocation();
  const girisVarMi = sessionStorage.getItem("kullaniciGirisYapti");
  const userVarMi = sessionStorage.getItem("user");

  if (!girisVarMi && !userVarMi) {
    // Girişten sonra kullanıcı gitmek istediği sayfaya dönsün
    return <Navigate to="/login" replace state={{ from: location }} />;
  }
  return children;
};

// Satıcı ve yönetici sayfaları için koruma
const SaticiGecis = ({ children }) => {
  const location = useLocation();
  return sessionStorage.getItem("seller") ? children : <Navigate to="/seller/login" replace state={{ from: location }} />;
};
const YoneticiGecis = ({ children }) => {
  const location = useLocation();
  return sessionStorage.getItem("admin") ? children : <Navigate to="/admin/login" replace state={{ from: location }} />;
};

// Sayfa değişince en üstten başla
const ScrollToTop = () => {
  const { pathname } = useLocation();
  useEffect(() => { window.scrollTo(0, 0); }, [pathname]);
  return null;
};

function App() {
  useEffect(() => {
    const id = 'requestIdleCallback' in window ? window.requestIdleCallback(hepsiniOnYukle, { timeout: 2000 }) : setTimeout(hepsiniOnYukle, 800);
    return () => ('cancelIdleCallback' in window ? window.cancelIdleCallback(id) : clearTimeout(id));
  }, []);

  return (
    <BrowserRouter>
      <ScrollToTop />
      <Suspense fallback={<LoadingScreen />}>
        <Routes>
          {/* 1. AÇILIŞ EKRANI */}
          <Route path="/" element={<RoleSelection />} />

          {/* 2. SATICI SAYFALARI */}
          <Route path="/seller/login" element={<SellerLogin />} />
          <Route path="/seller/register" element={<SellerRegister />} />
          <Route path="/seller/dashboard" element={<SaticiGecis><SellerDashboard /></SaticiGecis>} />
          <Route path="/seller/products" element={<SaticiGecis><SellerProducts /></SaticiGecis>} />
          <Route path="/seller/orders" element={<SaticiGecis><SellerOrders /></SaticiGecis>} />
          <Route path="/seller/messages" element={<SaticiGecis><SellerQna /></SaticiGecis>} />
          <Route path="/seller/reviews" element={<SaticiGecis><SellerReviews /></SaticiGecis>} />
          
          {/* SADECE BU ROTAYI EKLEDİK */}
          <Route path="/seller/analytics" element={<SaticiGecis><SellerAnalytics /></SaticiGecis>} />
          <Route path="/seller/settings" element={<SaticiGecis><SellerSettings /></SaticiGecis>} />
          
          <Route path="/seller/add-product" element={<SaticiGecis><AddProduct /></SaticiGecis>} />
          <Route path="/seller/edit-product/:productId" element={<SaticiGecis><AddProduct /></SaticiGecis>} />

          {/* 3. MÜŞTERİ GİRİŞ VE KAYIT */}
          <Route path="/login" element={<Login />} />
          <Route path="/register" element={<Register />} />

          {/* 4. MÜŞTERİ ANA SAYFASI VE DİĞERLERİ (GuvenliGecis Korunuyor) */}
          <Route path="/home" element={<GuvenliGecis><Home /></GuvenliGecis>} />
          <Route path="/product/:id" element={<GuvenliGecis><ProductDetail /></GuvenliGecis>} />
          <Route path="/profile" element={<GuvenliGecis><Profile /></GuvenliGecis>} />
          <Route path="/cart" element={<GuvenliGecis><Cart /></GuvenliGecis>} />
          <Route path="/favorites" element={<GuvenliGecis><Favorites /></GuvenliGecis>} />
          <Route path="/ai-support" element={<GuvenliGecis><AISupport /></GuvenliGecis>} />
          <Route path="/payment" element={<GuvenliGecis><Payment /></GuvenliGecis>} />

          {/* 5. YÖNETİCİ */}
          <Route path="/admin/login" element={<AdminLogin />} />
          <Route path="/admin/dashboard" element={<YoneticiGecis><AdminDashboard /></YoneticiGecis>} />

          {/* Catch-all */}
          <Route path="*" element={<NotFound />} />
        </Routes>
      </Suspense>
    </BrowserRouter>
  );
}

export default App;