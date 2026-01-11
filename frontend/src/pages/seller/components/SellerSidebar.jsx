import React from 'react';
import { useNavigate } from 'react-router-dom';
// 🔥 DÜZELTME: Dosya 'components' içinde olduğu için bir üst klasöre (seller) çıkıp CSS'i alıyoruz
import '../SellerDashboard.css'; 

const SellerSidebar = ({ activePage }) => { 
  const navigate = useNavigate();

  const cikisYap = () => {
    sessionStorage.removeItem("seller");
    navigate('/seller/login');
  };

  return (
    <div className="sidebar">
        <h2>🛍️ Satıcı Paneli</h2>
        
        <div 
          className={`menu-item ${activePage === 'dashboard' ? 'active' : ''}`} 
          onClick={() => navigate('/seller/dashboard')}
        >
            <span>📊</span> Özet Rapor
        </div>
        
        <div 
          className={`menu-item ${activePage === 'products' ? 'active' : ''}`} 
          onClick={() => navigate('/seller/products')}
        >
            <span>📦</span> Ürünlerim
        </div>
        
        <div 
          className={`menu-item ${activePage === 'add-product' ? 'active' : ''}`} 
          onClick={() => navigate('/seller/add-product')}
        >
            <span>➕</span> Yeni Ürün Ekle
        </div>
        
        <div 
          className={`menu-item ${activePage === 'orders' ? 'active' : ''}`} 
          onClick={() => navigate('/seller/orders')}
        >
            <span>🚚</span> Siparişler
        </div>

        <div 
          className={`menu-item ${activePage === 'messages' ? 'active' : ''}`} 
          onClick={() => navigate('/seller/messages')}
        >
            <span>💬</span> Sorular (Q&A)
        </div>

        <div 
          className={`menu-item ${activePage === 'reviews' ? 'active' : ''}`} 
          onClick={() => navigate('/seller/reviews')}
        >
             <span>⭐</span> Değerlendirmeler
        </div>

        <div
          className={`menu-item ${activePage === 'analytics' ? 'active' : ''}`}
          onClick={() => navigate('/seller/analytics')}
        >
            <span>📈</span> Satıcı Analiz
        </div>
        
        {/* Şimdi sıra burada 👇 */}
        <div 
            className={`menu-item ${activePage === 'settings' ? 'active' : ''}`}
            onClick={() => navigate('/seller/settings')}
        >
            <span>⚙️</span> Mağaza Ayarları
        </div>

        <div className="menu-item logout-btn" onClick={cikisYap}>
            <span>🚪</span> Çıkış Yap
        </div>
      </div>
  );
};

export default SellerSidebar;