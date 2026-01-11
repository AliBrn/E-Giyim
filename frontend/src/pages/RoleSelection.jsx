import React from 'react';
import { useNavigate } from 'react-router-dom';
import './RoleSelection.css';

const RoleSelection = () => {
  const navigate = useNavigate();

  return (
    <div className="rs-main-container">
      {/* Arkaplan Süslemeleri */}
      <div className="rs-bg-circle rs-circle-1"></div>
      <div className="rs-bg-circle rs-circle-2"></div>

      <div className="rs-header-area">
        <div className="rs-logo-badge">🚀 PROJE ADI</div>
        <h1 className="rs-title">Hoş Geldiniz</h1>
        <p className="rs-subtitle">Devam etmek için hesabınıza uygun paneli seçiniz.</p>
      </div>

      <div className="rs-cards-wrapper">
        
        {/* 🛍️ MÜŞTERİ KARTI */}
        <div className="rs-card rs-user-type" onClick={() => navigate('/login')}>
          <div className="rs-card-status">Alışveriş</div>
          <div className="rs-icon-box">🛍️</div>
          <h3 className="rs-card-title">Müşteri Girişi</h3>
          <p className="rs-card-desc">En iyi ürünleri keşfetmek ve siparişlerinizi takip etmek için burayı kullanın.</p>
          <button className="rs-action-btn">Panele Git &rarr;</button>
        </div>

        {/* 🏪 SATICI KARTI */}
        <div className="rs-card rs-seller-type" onClick={() => navigate('/seller/login')}>
          <div className="rs-card-status">Mağaza</div>
          <div className="rs-icon-box">🏪</div>
          <h3 className="rs-card-title">Satıcı Paneli</h3>
          <p className="rs-card-desc">Ürünlerinizi listeleyin, siparişlerinizi yönetin ve kazancınızı artırın.</p>
          <button className="rs-action-btn">Panele Git &rarr;</button>
        </div>

        {/* 🛡️ ADMİN KARTI */}
        <div className="rs-card rs-admin-type" onClick={() => navigate('/admin/login')}>
          <div className="rs-card-status">Yönetim</div>
          <div className="rs-icon-box">🛡️</div>
          <h3 className="rs-card-title">Yönetici Girişi</h3>
          <p className="rs-card-desc">Sistem genelini denetlemek, onay ve ayarları yönetmek için giriş yapın.</p>
          <button className="rs-action-btn">Panele Git &rarr;</button>
        </div>

      </div>

      <div className="rs-page-footer">
        © 2025 E-Ticaret Platformu. Tüm Hakları Saklıdır.
      </div>
    </div>
  );
};

export default RoleSelection;