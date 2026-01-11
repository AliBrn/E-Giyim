import React, { Suspense } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import './App.css';

// 🚀 LAZY IMPORTLAR (Senin orijinal listen)
const RoleSelection = React.lazy(() => import('./pages/RoleSelection'));

// Satıcı Sayfaları
const SellerLogin = React.lazy(() => import('./pages/seller/SellerLogin'));
const SellerDashboard = React.lazy(() => import('./pages/seller/SellerDashboard'));
const SellerProducts = React.lazy(() => import('./pages/seller/SellerProducts'));
const AddProduct = React.lazy(() => import('./pages/seller/AddProduct'));
const SellerOrders = React.lazy(() => import('./pages/seller/SellerOrders'));
const SellerQna = React.lazy(() => import('./pages/seller/SellerQna'));
const SellerReviews = React.lazy(() => import('./pages/seller/SellerReviews'));
// BURAYA SADECE BU SATIRI EKLEDİK (DİĞERLERİNE DOKUNULMADI)
const SellerSettings = React.lazy(() => import('./pages/seller/SellerSettings'));
const SellerAnalytics = React.lazy(() => import('./pages/seller/SellerAnalytics'));

// Müşteri Sayfaları
const Login = React.lazy(() => import('./pages/Login'));
const Register = React.lazy(() => import('./pages/Register'));
const Home = React.lazy(() => import('./pages/Home'));
const ProductDetail = React.lazy(() => import('./pages/ProductDetail'));
const Profile = React.lazy(() => import('./pages/Profile'));
const Cart = React.lazy(() => import('./pages/Cart'));
const Favorites = React.lazy(() => import('./pages/Favorites'));
const AISupport = React.lazy(() => import('./pages/AISupport'));
const Payment = React.lazy(() => import('./pages/Payment'));

// --- YÜKLENİYOR EKRANI (Senin orijinal tasarımın) ---
const LoadingScreen = () => (
  <div style={{ 
      display: 'flex', justifyContent: 'center', alignItems: 'center', height: '100vh', 
      fontSize: '20px', color: '#555', flexDirection: 'column', gap: '15px'
  }}>
      <div className="spinner" style={{
          width: '50px', height: '50px', border: '5px solid #f3f3f3', 
          borderTop: '5px solid #3498db', borderRadius: '50%', animation: 'spin 1s linear infinite'
      }}></div>
      <style>{`@keyframes spin { 0% { transform: rotate(0deg); } 100% { transform: rotate(360deg); } }`}</style>
      <span>Sayfa Yükleniyor...</span>
  </div>
);

// --- GÜVENLİK GÖREVLİSİ (Senin orijinal mantığın) ---
const GuvenliGecis = ({ children }) => {
  const girisVarMi = sessionStorage.getItem("kullaniciGirisYapti");
  const userVarMi = sessionStorage.getItem("user");

  if (!girisVarMi && !userVarMi) {
    return <Navigate to="/login" replace />;
  }
  return children;
};

function App() {
  return (
    <BrowserRouter>
      <Suspense fallback={<LoadingScreen />}>
        <Routes>
          {/* 1. AÇILIŞ EKRANI */}
          <Route path="/" element={<RoleSelection />} />

          {/* 2. SATICI SAYFALARI */}
          <Route path="/seller/login" element={<SellerLogin />} />
          <Route path="/seller/dashboard" element={<SellerDashboard />} />
          <Route path="/seller/products" element={<SellerProducts />} />
          <Route path="/seller/orders" element={<SellerOrders />} />
          <Route path="/seller/messages" element={<SellerQna />} />
          <Route path="/seller/reviews" element={<SellerReviews />} />
          
          {/* SADECE BU ROTAYI EKLEDİK */}
          <Route path="/seller/analytics" element={<SellerAnalytics />} />
          <Route path="/seller/settings" element={<SellerSettings />} />
          
          <Route path="/seller/add-product" element={<AddProduct />} />
          <Route path="/seller/edit-product/:productId" element={<AddProduct />} />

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
          <Route path="/payment" element={<Payment />} />

          {/* Catch-all */}
          <Route path="*" element={<Navigate to="/" />} />
        </Routes>
      </Suspense>
    </BrowserRouter>
  );
}

export default App;