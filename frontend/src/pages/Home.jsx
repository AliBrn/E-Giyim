import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom'; 
import './Home.css'; 

function Home() {
  const navigate = useNavigate();
  
  // --- 1. STATE YÖNETİMİ ---
  const [tumUrunler, setTumUrunler] = useState([]); 
  const [gorunenUrunler, setGorunenUrunler] = useState([]); 
  const [favoriler, setFavoriler] = useState([]); 
  const [sayfa, setSayfa] = useState(1);
  const [dahaFazlaVarMi, setDahaFazlaVarMi] = useState(true);
  const [yukleniyor, setYukleniyor] = useState(false);
  const [bildirim, setBildirim] = useState(null);
  const [modalAcik, setModalAcik] = useState(false);
  const [secilenUrun, setSecilenUrun] = useState(null);
  const [secilenBeden, setSecilenBeden] = useState('M');
  const [aramaMetni, setAramaMetni] = useState("");
  const [aktifArama, setAktifArama] = useState(""); 
  const [seciliKategori, setSeciliKategori] = useState("Hepsi");

  const user = JSON.parse(sessionStorage.getItem("user"));

  // --- 2. 📸 AKILLI RESİM DÜZELTİCİ (İKİ FARKLI KLASÖR İÇİN) ---
  const getImageSrc = (imgUrl) => {
    if (!imgUrl) return "https://via.placeholder.com/300x400?text=Resim+Yok";
    if (imgUrl.startsWith('http')) return imgUrl;

    // A. Eğer resim 'clean_dataset' içindeyse (Frontend Public Klasörü)
    // Vite /public klasörünü '/' olarak gördüğü için sadece yolu temizleriz
    if (imgUrl.includes('clean_dataset')) {
        return imgUrl.startsWith('/') ? imgUrl : `/${imgUrl}`;
    }

    // B. Eğer resim 'uploads' içindeyse (Backend Dizini)
    if (imgUrl.includes('uploads')) {
        const cleanPath = imgUrl.replace(/^\/+/, ''); // Başındaki / temizle
        return `http://localhost:3000/${cleanPath}`;
    }

    return imgUrl;
  };

  const mesajGoster = (mesaj, tur = 'success') => {
    setBildirim({ mesaj, tur });
    setTimeout(() => { setBildirim(null); }, 3000);
  };

  // --- 3. VERİ ÇEKME ---
  const urunleriGetir = (sayfaNo) => {
    setYukleniyor(true);
    fetch(`http://localhost:3000/api/products?page=${sayfaNo}&limit=40`)
      .then(res => res.json())
      .then(data => {
        const realData = data.map(urun => ({
          ...urun,
          Satici: urun.SellerName || "Genel Satıcı",
          Puan: urun.Rating || 4.5,
          YorumSayisi: urun.ReviewCount || 0,
          Stok: urun.Stock,
          HizliTeslimat: urun.FastDelivery
        }));

        if (realData.length < 40) setDahaFazlaVarMi(false);

        if (sayfaNo === 1) {
          setTumUrunler(realData);
          setGorunenUrunler(realData);
        } else {
          setTumUrunler(prev => [...prev, ...realData]);
          setGorunenUrunler(prev => [...prev, ...realData]);
        }
        setYukleniyor(false);
      })
      .catch(err => {
        console.error("Veri hatası:", err);
        setYukleniyor(false);
      });
  };

  useEffect(() => {
    urunleriGetir(1); 
    if (user) {
      fetch(`http://localhost:3000/api/favorites/${user.UserID}`)
        .then(res => res.json())
        .then(favData => setFavoriler(favData.map(f => f.ProductID)));
    }
  }, []);

  // --- 4. ARAMA VE FİLTRELEME (Tags Sütunu İle) ---
  useEffect(() => {
    let sonuc = tumUrunler;
    if (aktifArama.trim() !== "") {
      const kucukHarf = aktifArama.toLowerCase();
      sonuc = sonuc.filter(u => 
        u.ProductName.toLowerCase().includes(kucukHarf) || 
        u.Category.toLowerCase().includes(kucukHarf)
      );
    } else if (seciliKategori !== "Hepsi") {
      if (seciliKategori === "Kadın") sonuc = sonuc.filter(u => u.Tags?.includes("Women") || u.Tags?.includes("Girls"));
      else if (seciliKategori === "Erkek") sonuc = sonuc.filter(u => u.Tags?.includes("Men") || u.Tags?.includes("Boys"));
      else if (seciliKategori === "Çocuk") sonuc = sonuc.filter(u => u.Tags?.includes("Boys") || u.Tags?.includes("Girls"));
    }
    setGorunenUrunler(sonuc);
  }, [aktifArama, seciliKategori, tumUrunler]);

  // --- 5. ETKİLEŞİM FONKSİYONLARI ---
  const toggleFavori = async (e, urun) => {
    e.stopPropagation();
    if (!user) { mesajGoster("Giriş yapmalısınız!", "error"); return; }
    const isFav = favoriler.includes(urun.ProductID);
    setFavoriler(isFav ? favoriler.filter(id => id !== urun.ProductID) : [...favoriler, urun.ProductID]);
    mesajGoster(isFav ? "Favorilerden çıkarıldı." : "Favorilere eklendi! ❤️", isFav ? "info" : "success");
    try {
      await fetch('http://localhost:3000/api/favorites/toggle', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId: user.UserID, productId: urun.ProductID })
      });
    } catch (e) { console.error(e); }
  };

  const modalAc = (e, urun) => {
    e.stopPropagation();
    if (!user) { mesajGoster("Giriş yapmalısınız!", "error"); return; }
    if (urun.Stok < 1) { mesajGoster("Stok yok.", "error"); return; }
    setSecilenUrun(urun); setSecilenBeden('M'); setModalAcik(true);
  };

  const sepeteEkleOnayla = async () => {
    try {
      const res = await fetch('http://localhost:3000/api/cart/add', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId: user.UserID, productId: secilenUrun.ProductID, size: secilenBeden })
      });
      if (res.ok) { mesajGoster(`Ürün (${secilenBeden}) sepete eklendi! 🛒`); setModalAcik(false); }
    } catch (e) { console.error(e); }
  };

  return (
    <div className="page-wrapper">
      {bildirim && <div className={`toast-notification ${bildirim.tur}`}>{bildirim.mesaj}</div>}

      {modalAcik && (
        <div className="modal-overlay" onClick={() => setModalAcik(false)}>
          <div className="modal-content" onClick={e => e.stopPropagation()}>
            <h3>Beden Seçiniz</h3>
            <div className="size-options">
              {['S', 'M', 'L', 'XL', 'XXL'].map(b => (
                <button key={b} className={`size-btn ${secilenBeden === b ? 'active' : ''}`} onClick={() => setSecilenBeden(b)}>{b}</button>
              ))}
            </div>
            <div className="modal-actions">
              <button className="cancel-btn" onClick={() => setModalAcik(false)}>Vazgeç</button>
              <button className="confirm-btn" onClick={sepeteEkleOnayla}>Sepete Ekle</button>
            </div>
          </div>
        </div>
      )}

      <header className="main-header">
        <div className="header-content">
          <div className="brand" onClick={() => window.location.reload()}><h1>✨ Moda Dünyası</h1></div>
          <div className="search-wrapper">
            <input type="text" placeholder="Ürün ara..." value={aramaMetni} onChange={e => setAramaMetni(e.target.value)} onKeyDown={e => e.key === 'Enter' && setAktifArama(aramaMetni)} />
            <button onClick={() => setAktifArama(aramaMetni)}>🔍</button>
          </div>
          <div className="user-menu">
            <div className="menu-link" onClick={() => navigate('/favorites')}><span className="icon">❤️</span><span>Favoriler</span></div>
            <div className="menu-link" onClick={() => navigate('/cart')}><span className="icon">🛒</span><span>Sepetim</span></div>
            <div className="menu-link" onClick={() => navigate('/profile')}><span className="icon">👤</span><span>Hesabım</span></div>
            <div className="menu-link ai-btn" onClick={() => navigate('/ai-support')}><span className="icon">🤖</span><span>AI Destek</span></div>
            <div className="menu-link logout-btn" onClick={() => {sessionStorage.clear(); navigate('/');}}><span className="icon">🚪</span><span>Çıkış</span></div>
          </div>
        </div>
      </header>

      <div className="container">
        <div className="category-strip">
          {["Hepsi", "Kadın", "Erkek", "Çocuk"].map(kat => (
            <button key={kat} className={`cat-btn ${seciliKategori === kat ? 'active' : ''}`} onClick={() => setSeciliKategori(kat)}>{kat.toUpperCase()}</button>
          ))}
        </div>

        {aktifArama === "" && seciliKategori === "Hepsi" && (
          <div className="promo-banner">
            <div className="banner-text"><h2>🎉 SEZON FIRSATLARI</h2><p>Seçili ürünlerde ek %20 indirim!</p><button onClick={() => setSeciliKategori("Kadın")}>Alışverişe Başla</button></div>
          </div>
        )}

        <div className="product-grid">
          {gorunenUrunler.length > 0 ? (
            gorunenUrunler.map(urun => (
              <div key={urun.ProductID} className="product-card" onClick={() => navigate(`/product/${urun.ProductID}`)}>
                {/* 📸 RESİM ALANI (ROZETLER ARTIK İÇERİDE) */}
                <div className="card-image-container">
                  <img src={getImageSrc(urun.ImageURL)} alt={urun.ProductName} loading="lazy" />
                  
                  {urun.HizliTeslimat && <div className="fast-delivery-badge">🚚 Hızlı Teslimat</div>}
                  
                  <button className={`card-fav-btn ${favoriler.includes(urun.ProductID) ? 'active' : ''}`} onClick={e => toggleFavori(e, urun)}>
                    {favoriler.includes(urun.ProductID) ? '❤️' : '🤍'}
                  </button>
                </div>

                <div className="card-info">
                  <div className="card-title-row">
                    <span className="brand-name">{urun.Satici}</span>
                    <h3 className="product-name">{urun.ProductName}</h3>
                  </div>
                  <div className="card-rating-row">
                    <span className="stars">⭐⭐⭐⭐★</span>
                    <span className="rating-score">{urun.Puan}</span>
                    <span className="review-count">({urun.YorumSayisi})</span>
                  </div>
                  <div className="card-price-row">
                    <span className="price-discounted">{urun.Price} TL</span>
                  </div>
                  <div className="card-footer-row">
                    <span className="coupon-badge">🏷️ Kupon</span>
                    {urun.Stok < 10 && <span className="stock-warning">🔥 Son {urun.Stok} Ürün</span>}
                  </div>
                  <button className="card-add-btn" onClick={e => modalAc(e, urun)}>Sepete Ekle</button>
                </div>
              </div>
            ))
          ) : (
            <div className="no-result">{yukleniyor ? "Yükleniyor..." : "Ürün bulunamadı."}</div>
          )}
        </div>

        {dahaFazlaVarMi && (
          <div style={{textAlign: 'center', padding: '50px'}}>
            <button className="confirm-btn" style={{width: 'auto', padding: '15px 40px', borderRadius: '30px'}} onClick={() => { setSayfa(sayfa + 1); urunleriGetir(sayfa + 1); }}>
              {yukleniyor ? "Yükleniyor..." : `Daha Fazla Ürün Gör (${gorunenUrunler.length} yüklendi)`}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

export default Home;