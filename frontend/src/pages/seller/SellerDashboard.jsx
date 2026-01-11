import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import './SellerDashboard.css';
// 🔥 1. IMPORT EKLE
import SellerSidebar from './components/SellerSidebar'; 

const SellerDashboard = () => {
  const navigate = useNavigate();
  const sellerString = sessionStorage.getItem("seller");
  const seller = sellerString ? JSON.parse(sellerString) : null;

  // Başlangıç değerleri
  const [stats, setStats] = useState({
    wallet: 0,
    earnings: 0,
    rating: 0,
    products: 0,
    orders: 0
  });

  useEffect(() => {
    if (!seller) {
      navigate('/seller/login');
      return;
    }

    // Backend'den veriyi al
    fetch(`http://localhost:3000/api/seller/stats/${seller.SellerID}`)
      .then(res => res.json())
      .then(data => setStats(data))
      .catch(err => console.error(err));
  }, [seller, navigate]);

  const formatMoney = (amount) => {
    return new Intl.NumberFormat('tr-TR', { style: 'currency', currency: 'TRY' }).format(amount || 0);
  };

  return (
    <div className="dashboard-container">
      
      {/* 🔥 2. ESKİ KODU SİLDİK, YERİNE SADECE BUNU KOYDUK */}
      <SellerSidebar activePage="dashboard" />

      {/* İÇERİK (Buraya dokunma, aynen kalsın) */}
      <div className="main-content">
        
        <div className="header-bar">
          <h1>Hoşgeldin, {seller?.StoreName} 👋</h1>
          <div className="user-info">
            Cüzdan: <span style={{color: '#27ae60'}}>{formatMoney(stats.wallet)}</span>
          </div>
        </div>

        <div className="stats-grid">
          {/* 1. TOPLAM KAZANÇ */}
          <div className="stat-card">
            <div className="stat-icon">💰</div>
            <div className="stat-info">
              <h3>{formatMoney(stats.earnings)}</h3>
              <p>Toplam Kazanç</p>
            </div>
          </div>

          {/* 2. SİPARİŞ SAYISI */}
          <div className="stat-card">
            <div className="stat-icon">📦</div>
            <div className="stat-info">
              <h3>{stats.orders}</h3>
              <p>Toplam Sipariş</p>
            </div>
          </div>

          {/* 3. MAĞAZA PUANI */}
          <div className="stat-card">
            <div className="stat-icon">⭐</div>
            <div className="stat-info">
              <h3>{Number(stats.rating).toFixed(1)} / 5.0</h3>
              <p>Mağaza Puanı</p>
            </div>
          </div>

          {/* 4. ÜRÜN SAYISI */}
          <div className="stat-card">
            <div className="stat-icon">🏷️</div>
            <div className="stat-info">
              <h3>{stats.products}</h3>
              <p>Aktif Ürün Sayısı</p>
            </div>
          </div>
        </div>

        <div className="welcome-area">
          <h2>🚀 İşleri Büyütmeye Hazır Mısın?</h2>
          <p>Sol menüden "Yeni Ürün Ekle" butonuna basarak satışa başlayabilirsin.</p>
        </div>

      </div>
    </div>
  );
};

export default SellerDashboard;