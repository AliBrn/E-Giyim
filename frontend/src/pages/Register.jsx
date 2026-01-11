import { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import '../App.css'; // veya './Auth.css' (CSS dosyan hangisiyse)

function Register() {
  const navigate = useNavigate();
  
  // 1. STATE GÜNCELLENDİ (Yeni alanlar eklendi)
  const [formData, setFormData] = useState({
    fullName: "",
    username: "", // YENİ
    email: "",
    phone: "",    // YENİ
    password: "",
    address: ""
  });

  const handleChange = (e) => {
    setFormData({ ...formData, [e.target.name]: e.target.value });
  };

  const kayitOl = async (e) => {
    e.preventDefault();
    
    // 2. BASİT VALIDATION (Boş alan kontrolü)
    if (!formData.username || !formData.phone) {
        alert("Lütfen kullanıcı adı ve telefon bilgilerini giriniz.");
        return;
    }

    try {
      const response = await fetch('http://localhost:3000/api/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(formData)
      });

      const data = await response.json();

      if (data.success) {
        alert("✅ Kayıt Başarılı! Şimdi giriş yapabilirsiniz.");
        navigate("/login");
      } else {
        alert("❌ Hata: " + data.message);
      }

    } catch (error) {
      console.error("Bağlantı Hatası:", error);
      alert("Sunucuya bağlanılamadı!");
    }
  };

  return (
    <div className="auth-container">
      <div className="auth-box">
        <h2>🚀 Yeni Hesap Oluştur</h2>
        <p>Aramıza katıl, fırsatları kaçırma!</p>
        
        <form onSubmit={kayitOl}>
          
          {/* AD SOYAD */}
          <div className="form-group">
            <label>Ad Soyad</label>
            <input name="fullName" type="text" onChange={handleChange} required />
          </div>

          {/* --- YENİ: KULLANICI ADI --- */}
          <div className="form-group">
            <label>Kullanıcı Adı</label>
            <input 
                name="username" 
                type="text" 
                placeholder="Örn: baran23" 
                onChange={handleChange} 
                required 
            />
          </div>

          {/* --- YENİ: TELEFON --- */}
          <div className="form-group">
            <label>Telefon</label>
            <input 
                name="phone" 
                type="text" 
                placeholder="0555..." 
                onChange={handleChange} 
                required 
            />
          </div>

          {/* E-POSTA */}
          <div className="form-group">
            <label>E-Posta</label>
            <input name="email" type="email" onChange={handleChange} required />
          </div>

          {/* ŞİFRE */}
          <div className="form-group">
            <label>Şifre</label>
            <input name="password" type="password" onChange={handleChange} required />
          </div>

          {/* ADRES */}
          <div className="form-group">
            <label>Adres</label>
            <textarea name="address" onChange={handleChange} required rows="2"></textarea>
          </div>

          <button type="submit" className="auth-btn">Kayıt Ol</button>
        </form>

        <p className="auth-footer">
          Zaten hesabın var mı? <Link to="/login">Giriş Yap</Link>
        </p>
      </div>
    </div>
  );
}

export default Register;