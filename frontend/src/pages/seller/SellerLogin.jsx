import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import './SellerLogin.css';

const SellerLogin = () => {
  const [formData, setFormData] = useState({
    email: '',
    password: ''
  });

  const navigate = useNavigate();

  // Güvenlik için açılışta temizlik
  useEffect(() => {
    sessionStorage.clear();
    localStorage.clear();
  }, []);

  const handleChange = (e) => {
    setFormData({
      ...formData,
      [e.target.name]: e.target.value
    });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    try {
      const response = await fetch('http://localhost:3000/api/seller-login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(formData)
      });

      const data = await response.json();

      if (data.success) {
        sessionStorage.setItem("seller", JSON.stringify(data.seller));
        alert("Hoşgeldin, " + data.seller.StoreName);
        navigate('/seller/dashboard');
      } else {
        alert("❌ " + data.message);
      }
    } catch (error) {
      console.error("Giriş Hatası:", error);
      alert("Sunucuya bağlanılamadı!");
    }
  };

  return (
    <div className="seller-login-container">
      {/* 🚀 YENİ: ROL SEÇİMİNE DÖNÜŞ BUTONU */}
      <button 
        className="sl-back-btn" 
        onClick={() => navigate('/')}
      >
        &larr; Rol Seçimine Dön
      </button>

      <div className="seller-login-card">
        <div className="seller-logo-area">
          <div className="sl-badge">Satici Yönetimi</div>
          <h2>Mağaza Girişi</h2>
          <p>Lütfen mağaza yetkilisi bilgilerini giriniz.</p>
        </div>

        <form onSubmit={handleSubmit} autoComplete="off">
          <div className="form-group">
            <label>E-Posta veya Kullanıcı Adı</label>
            <input 
              type="text" 
              name="email" 
              placeholder="nekara@magaza.com veya nekara"
              value={formData.email}
              onChange={handleChange}
              required 
            />
          </div>

          <div className="form-group">
            <label>Şifre</label>
            <input 
              type="password" 
              name="password" 
              placeholder="******"
              value={formData.password}
              onChange={handleChange}
              required 
            />
          </div>

          <button type="submit" className="seller-login-btn">
            Giriş Yap
          </button>
        </form>

        <div className="sl-footer">
          Henüz mağaza başvurusu yapmadınız mı? <span>Başvur</span>
        </div>
      </div>
    </div>
  );
};

export default SellerLogin;