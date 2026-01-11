import { useState, useEffect } from 'react';
import { useNavigate, Link } from 'react-router-dom';

function Login() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const navigate = useNavigate();

  useEffect(() => {
    sessionStorage.clear();
    localStorage.clear();
    setEmail("");
    setPassword("");
  }, []);

  const girisYap = async (e) => {
    e.preventDefault(); 
    try {
      const response = await fetch('http://localhost:3000/api/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password })
      });
      const data = await response.json();

      if (data.success) {
        sessionStorage.setItem("kullaniciGirisYapti", "true");
        sessionStorage.setItem("user", JSON.stringify(data.user)); 
        navigate("/home"); 
        alert("✅ Hoşgeldin, " + data.user.FullName);
      } else {
        alert("❌ " + data.message);
      }
    } catch (error) {
      console.error("Hata:", error);
      alert("Sunucuya bağlanılamadı!");
    }
  };

  return (
    <div className="auth-container">
      {/* --- DAHİLİ CSS KODLARI --- */}
      <style>{`
        .auth-container {
          display: flex;
          justify-content: center;
          align-items: center;
          min-height: 100vh;
          background: linear-gradient(135deg, #f5f7fa 0%, #c3cfe2 100%);
          position: relative;
          font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif;
        }

        .auth-box {
          background: white;
          padding: 40px;
          border-radius: 20px;
          box-shadow: 0 15px 35px rgba(0,0,0,0.1);
          width: 100%;
          max-width: 400px;
          text-align: center;
        }

        .auth-box h2 {
          margin-bottom: 30px;
          color: #2c3e50;
          font-size: 28px;
          font-weight: 800;
        }

        .form-group {
          text-align: left;
          margin-bottom: 20px;
        }

        .form-group label {
          display: block;
          margin-bottom: 8px;
          color: #7f8c8d;
          font-weight: 600;
        }

        .form-group input {
          width: 100%;
          padding: 12px 15px;
          border: 2px solid #eee;
          border-radius: 12px;
          font-size: 16px;
          transition: border-color 0.3s;
          outline: none;
        }

        .form-group input:focus {
          border-color: #ff9f43;
        }

        .auth-btn {
          width: 100%;
          padding: 14px;
          border: none;
          border-radius: 12px;
          background: linear-gradient(135deg, #ff9f43 0%, #ff6b6b 100%);
          color: white;
          font-size: 18px;
          font-weight: bold;
          cursor: pointer;
          transition: transform 0.2s, box-shadow 0.2s;
          margin-top: 10px;
        }

        .auth-btn:hover {
          transform: translateY(-2px);
          box-shadow: 0 5px 15px rgba(255, 107, 107, 0.4);
        }

        .auth-footer {
          margin-top: 25px;
          color: #7f8c8d;
        }

        .auth-footer a {
          color: #ff6b6b;
          text-decoration: none;
          font-weight: bold;
        }

        /* 🚀 GERİ DÖN BUTONU STİLİ */
        .login-back-btn {
          position: absolute;
          top: 30px;
          left: 30px;
          background: white;
          color: #ff6b6b;
          border: 1px solid #ff6b6b;
          padding: 10px 20px;
          border-radius: 30px;
          font-weight: bold;
          cursor: pointer;
          transition: all 0.3s ease;
          box-shadow: 0 4px 10px rgba(0, 0, 0, 0.05);
          display: flex;
          align-items: center;
          gap: 8px;
          z-index: 10;
        }

        .login-back-btn:hover {
          background: linear-gradient(135deg, #ff9f43 0%, #ff6b6b 100%);
          color: white;
          border-color: transparent;
          transform: translateX(-5px);
          box-shadow: 0 6px 15px rgba(255, 107, 107, 0.3);
        }

        @media (max-width: 480px) {
          .auth-box { padding: 25px; margin: 20px; }
          .login-back-btn { top: 15px; left: 15px; font-size: 13px; }
        }
      `}</style>

      {/* ROL SEÇİMİNE DÖNÜŞ BUTONU */}
      <button 
        className="login-back-btn" 
        onClick={() => navigate('/')} 
      >
        &larr; Rol Seçimine Dön
      </button>

      <div className="auth-box">
        <h2>Giriş Yap</h2>
        
        <form onSubmit={girisYap} autoComplete="off">
          <div className="form-group">
            <label>E-Posta</label>
            <input 
              type="email" 
              value={email} 
              onChange={(e) => setEmail(e.target.value)} 
              required 
              placeholder="E-postanızı giriniz"
            />
          </div>

          <div className="form-group">
            <label>Şifre</label>
            <input 
              type="password" 
              value={password} 
              onChange={(e) => setPassword(e.target.value)} 
              required 
              placeholder="Şifrenizi giriniz"
            />
          </div>

          <button type="submit" className="auth-btn">Giriş Yap</button>
        </form>

        <p className="auth-footer">Hesabın yok mu? <Link to="/register">Kayıt Ol</Link></p>
      </div>
    </div>
  );
}

export default Login;