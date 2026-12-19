import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import './SellerProducts.css'; 
import './SellerDashboard.css'; // 🚀 BURASI DÜZELTİLDİ: ../ yerine ./ yapıldı
import SellerSidebar from './components/SellerSidebar'; 
import { API_URL } from '../../config';

const SellerSettings = () => {
  const navigate = useNavigate();
  
  // Güvenli veri çekme
  const sellerString = sessionStorage.getItem("seller");
  const sellerObj = sellerString ? JSON.parse(sellerString) : null;
  const sellerId = sellerObj?.SellerID;

  // Form Verileri (Olduğu gibi korundu)
  const [formData, setFormData] = useState({
    storeName: '',
    email: '',
    username: '',
    phone: '',
    address: '',
    city: '',
    taxNumber: ''
  });

  const [passwordData, setPasswordData] = useState({
    currentPassword: '',
    newPassword: '',
    confirmPassword: ''
  });

  const [loading, setLoading] = useState(true);

  // 1. Mevcut Bilgileri Çek
  useEffect(() => {
    if (!sellerId) {
      navigate('/seller/login');
      return;
    }

    const fetchProfile = async () => {
      try {
        const res = await fetch(`${API_URL}/api/seller/profile/${sellerId}?t=${Date.now()}`);
        const data = await res.json();
        
        setFormData({
          storeName: data.StoreName || '',
          email: data.Email || '',
          username: data.Username || '',
          phone: data.PhoneNumber || '',
          address: data.Address || '',
          city: data.City || '',
          taxNumber: data.TaxNumber || ''
        });
      } catch (err) {
        console.error("Profil çekme hatası:", err);
      } finally {
        setLoading(false);
      }
    };

    fetchProfile();
  }, [sellerId, navigate]);

  // 2. Profil Bilgilerini Güncelle
  const handleUpdateProfile = async (e) => {
    e.preventDefault();
    try {
      const res = await fetch(`${API_URL}/api/seller/profile/update`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sellerId, ...formData })
      });
      
      if (res.ok) {
        alert("Mağaza bilgileriniz başarıyla güncellendi.");
      }
    } catch (err) {
      alert("Güncelleme hatası.");
    }
  };

  // 3. Şifre Değiştirme
  const handleChangePassword = async (e) => {
    e.preventDefault();
    if (passwordData.newPassword !== passwordData.confirmPassword) {
      alert("Yeni şifreler uyuşmuyor!");
      return;
    }

    try {
      const res = await fetch(`${API_URL}/api/seller/profile/change-password`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sellerId, ...passwordData })
      });
      
      const result = await res.json();
      if (res.ok) {
        alert("Şifreniz başarıyla değiştirildi.");
        setPasswordData({ currentPassword: '', newPassword: '', confirmPassword: '' });
      } else {
        alert(result.message);
      }
    } catch (err) {
      alert("Şifre güncellenemedi.");
    }
  };

  return (
    <div className="dashboard-container">
      <SellerSidebar activePage="settings" />

      <div className="main-content">
        <div className="products-header">
          <h2>⚙️ Mağaza Ayarları</h2>
        </div>

        {loading ? (
          <p style={{textAlign:'center', padding:'50px'}}>Yükleniyor...</p>
        ) : (
          <div className="settings-wrapper" style={{display:'grid', gridTemplateColumns:'1fr 1fr', gap:'20px', alignItems:'start'}}>
            
            {/* SOL TARAF: GENEL BİLGİLER */}
            <div style={{backgroundColor:'white', padding:'25px', borderRadius:'10px', boxShadow:'0 2px 10px rgba(0,0,0,0.05)'}}>
              <h3 style={{marginBottom:'20px', color:'#1e231c', borderBottom:'1px solid #e1d8c8', paddingBottom:'10px'}}>Mağaza Bilgileri</h3>
              <form onSubmit={handleUpdateProfile}>
                <div style={inputBoxStyle}>
                  <label>Mağaza Adı</label>
                  <input style={inputStyle} type="text" value={formData.storeName} onChange={(e) => setFormData({...formData, storeName: e.target.value})} />
                </div>
                <div style={inputBoxStyle}>
                  <label>E-Posta (Değiştirilemez)</label>
                  <input style={{...inputStyle, backgroundColor:'#fbf8f2'}} type="text" value={formData.email} disabled />
                </div>
                <div style={inputBoxStyle}>
                  <label>Telefon</label>
                  <input style={inputStyle} type="text" value={formData.phone} onChange={(e) => setFormData({...formData, phone: e.target.value})} />
                </div>
                <div style={inputBoxStyle}>
                  <label>Vergi Numarası</label>
                  <input style={inputStyle} type="text" value={formData.taxNumber} onChange={(e) => setFormData({...formData, taxNumber: e.target.value})} />
                </div>
                <div style={inputBoxStyle}>
                  <label>Şehir</label>
                  <input style={inputStyle} type="text" value={formData.city} onChange={(e) => setFormData({...formData, city: e.target.value})} />
                </div>
                <div style={inputBoxStyle}>
                  <label>Adres</label>
                  <textarea style={{...inputStyle, height:'80px', resize:'none'}} value={formData.address} onChange={(e) => setFormData({...formData, address: e.target.value})} />
                </div>
                <button type="submit" style={btnStyle}>Bilgileri Güncelle</button>
              </form>
            </div>

            {/* SAĞ TARAF: ŞİFRE DEĞİŞTİRME */}
            <div style={{backgroundColor:'white', padding:'25px', borderRadius:'10px', boxShadow:'0 2px 10px rgba(0,0,0,0.05)'}}>
              <h3 style={{marginBottom:'20px', color:'#1e231c', borderBottom:'1px solid #e1d8c8', paddingBottom:'10px'}}>Şifre Değiştir</h3>
              <form onSubmit={handleChangePassword}>
                <div style={inputBoxStyle}>
                  <label>Mevcut Şifre</label>
                  <input style={inputStyle} type="password" value={passwordData.currentPassword} onChange={(e) => setPasswordData({...passwordData, currentPassword: e.target.value})} required />
                </div>
                <div style={inputBoxStyle}>
                  <label>Yeni Şifre</label>
                  <input style={inputStyle} type="password" value={passwordData.newPassword} onChange={(e) => setPasswordData({...passwordData, newPassword: e.target.value})} required />
                </div>
                <div style={inputBoxStyle}>
                  <label>Yeni Şifre (Tekrar)</label>
                  <input style={inputStyle} type="password" value={passwordData.confirmPassword} onChange={(e) => setPasswordData({...passwordData, confirmPassword: e.target.value})} required />
                </div>
                <button type="submit" style={{...btnStyle, backgroundColor:'#2f3b2c'}}>Şifreyi Güncelle</button>
              </form>
            </div>

          </div>
        )}
      </div>
    </div>
  );
};

// CSS Nesneleri (Kaymaları önlemek için sabitlendi)
const inputBoxStyle = { display:'flex', flexDirection:'column', gap:'5px', marginBottom:'15px' };
const inputStyle = { padding: '10px', borderRadius: '5px', border: '1px solid #d8cfbf', outline: 'none' };
const btnStyle = { width:'100%', padding:'12px', backgroundColor:'#2f3b2c', color:'white', border:'none', borderRadius:'6px', cursor:'pointer', fontWeight:'bold' };

export default SellerSettings;