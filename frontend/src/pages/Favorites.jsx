import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import './Home.css'; 

function Favorites() {
  const navigate = useNavigate();
  const [favoriteItems, setFavoriteItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [bildirim, setBildirim] = useState(null);

  // --- 1. MODAL VE BEDEN STATE'LERİN (Aynen Korundu) ---
  const [modalAcik, setModalAcik] = useState(false);
  const [secilenUrun, setSecilenUrun] = useState(null); 
  const [secilenBeden, setSecilenBeden] = useState('M'); 

  const userString = sessionStorage.getItem("user");
  const user = userString ? JSON.parse(userString) : null;

  // --- 2. 📸 AKILLI RESİM DÜZELTİCİ (Home.jsx İle Senkronize) ---
  const getImageSrc = (imgUrl) => {
    if (!imgUrl) return "https://via.placeholder.com/300x400?text=Resim+Yok";
    if (imgUrl.startsWith('http')) return imgUrl;

    // A. Eğer resim 'clean_dataset' içindeyse (Frontend Public Klasörü)
    if (imgUrl.includes('clean_dataset')) {
        return imgUrl.startsWith('/') ? imgUrl : `/${imgUrl}`;
    }

    // B. Eğer resim 'uploads' içindeyse (Backend Dizini)
    if (imgUrl.includes('uploads')) {
        const cleanPath = imgUrl.replace(/^\/+/, '');
        return `http://localhost:3000/${cleanPath}`;
    }

    return imgUrl;
  };

  const mesajGoster = (mesaj, tur = 'success') => {
    setBildirim({ mesaj, tur });
    setTimeout(() => setBildirim(null), 3000);
  };

  // --- 3. VERİ ÇEKME VE GÜVENLİK KONTROLÜ ---
  useEffect(() => {
    if (!user) {
        navigate("/login");
        return;
    }
    fetch(`http://localhost:3000/api/favorites/${user.UserID}`)
        .then(res => res.json())
        .then(data => {
            const formattedData = data.map(urun => ({
                ...urun,
                Satici: urun.SellerName || "Genel Satıcı",
                Puan: urun.Rating || 4.5,
                YorumSayisi: urun.ReviewCount || 0,
                Stok: urun.Stock,
                HizliTeslimat: urun.FastDelivery,
                IndirimliFiyat: urun.Price > 500 ? (urun.Price * 0.85).toFixed(2) : null
            }));
            setFavoriteItems(formattedData);
            setLoading(false);
        })
        .catch(err => {
            console.error(err);
            setLoading(false);
        });
  }, [user, navigate]);

  const removeFromFavorites = async (id) => {
    setFavoriteItems(favoriteItems.filter(item => item.ProductID !== id));
    await fetch('http://localhost:3000/api/favorites/toggle', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId: user.UserID, productId: id })
    });
    mesajGoster("Favorilerden kaldırıldı.", "info");
  };

  const modalAc = (e, urun) => {
    e.stopPropagation();
    if (urun.Stok < 1) {
        mesajGoster("Üzgünüz, ürün stokta yok.", "error");
        return;
    }
    setSecilenUrun(urun); 
    setSecilenBeden('M'); 
    setModalAcik(true);
  };

  const sepeteEkleOnayla = async () => {
    if (!secilenUrun) return;
    try {
      const response = await fetch('http://localhost:3000/api/cart/add', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId: user.UserID, productId: secilenUrun.ProductID, size: secilenBeden })
      });
      if (response.ok) {
        mesajGoster(`Ürün (${secilenBeden}) sepete eklendi! 🛒`, "success");
        setModalAcik(false);
      }
    } catch (error) { console.error(error); }
  };

  if (loading) return <div style={{padding:'50px', textAlign:'center'}}>⏳ Yükleniyor...</div>;

  return (
    <div className="page-wrapper">
      {bildirim && <div className={`toast-notification ${bildirim.tur}`}>{bildirim.mesaj}</div>}

      {/* --- BEDEN SEÇİM MODALI --- */}
      {modalAcik && (
        <div className="modal-overlay" onClick={() => setModalAcik(false)}>
            <div className="modal-content" onClick={(e) => e.stopPropagation()}>
                <h3>Beden Seçiniz</h3>
                <div className="size-options">
                    {['S', 'M', 'L', 'XL', 'XXL'].map(beden => (
                        <button key={beden} className={`size-btn ${secilenBeden === beden ? 'active' : ''}`} onClick={() => setSecilenBeden(beden)}>{beden}</button>
                    ))}
                </div>
                <div className="modal-actions">
                    <button className="cancel-btn" onClick={() => setModalAcik(false)}>Vazgeç</button>
                    <button className="confirm-btn" onClick={sepeteEkleOnayla}>Sepete Ekle</button>
                </div>
            </div>
        </div>
      )}

      {/* --- HEADER: ROTA /home OLARAK DÜZELTİLDİ --- */}
      <div style={{ padding: '20px 40px', background: '#ff9f43', color: 'white', display: 'flex', alignItems: 'center', justifycontent: 'space-between' }}>
          <button onClick={() => navigate('/home')} style={{ background: 'none', border: 'none', color: 'white', cursor: 'pointer', fontWeight: 'bold', fontSize: '18px', display: 'flex', alignItems: 'center', gap: '5px' }}>
              <span>&larr;</span> Ana Sayfaya Dön
          </button>
          <h1 style={{margin: 0, fontSize: '26px'}}>❤️ Favorilerim ({favoriteItems.length})</h1>
      </div>

      <div className="container" style={{ marginTop: '30px' }}>
        {favoriteItems.length === 0 ? (
          <div style={{ textAlign: 'center', padding: '80px', background: 'white', borderRadius: '15px', boxShadow: '0 5px 15px rgba(0,0,0,0.05)' }}>
            <span style={{ fontSize: '50px', display: 'block', marginBottom: '10px' }}>💔</span>
            <h3 style={{color: '#555'}}>Henüz favorilere bir ürün eklemediniz.</h3>
            {/* 🚀 BURADAKİ TIRNAK HATASI DÜZELTİLDİ */}
            <button onClick={() => navigate('/home')} className="confirm-btn" style={{width: '200px', margin: '20px auto'}}>Alışverişe Başla</button>
          </div>
        ) : (
          <div className="product-grid"> 
            {favoriteItems.map(urun => (
              <div key={urun.ProductID} className="product-card" onClick={() => navigate(`/product/${urun.ProductID}`)}>
                <div className="card-image-container">
                  <img src={getImageSrc(urun.ImageURL)} alt={urun.ProductName} onError={(e) => { e.target.src = "https://via.placeholder.com/300x400?text=Resim+Yok"; }} />
                  <button className="card-fav-btn active" onClick={(e) => { e.stopPropagation(); removeFromFavorites(urun.ProductID); }}>❌</button>
                  {urun.HizliTeslimat && <div className="fast-delivery-badge">🚚 Hızlı Teslimat</div>}
                </div>
                <div className="card-info">
                  <div className="card-title-row"><span className="brand-name">{urun.Satici}</span><span className="product-name"> {urun.ProductName}</span></div>
                  <div className="card-price-row">
                    <div className="price-discounted">{urun.IndirimliFiyat || urun.Price} TL</div>
                    {urun.IndirimliFiyat && <div className="price-original">{urun.Price} TL</div>}
                  </div>
                  <button className="card-add-btn" onClick={(e) => modalAc(e, urun)}>Sepete Ekle</button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

export default Favorites;