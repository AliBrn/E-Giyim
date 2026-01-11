import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import './Home.css'; 
import './Cart.css'; 

function Cart() {
  const navigate = useNavigate();
  const [cartItems, setCartItems] = useState([]);
  const [loading, setLoading] = useState(true);

  const userString = sessionStorage.getItem("user");
  const user = userString ? JSON.parse(userString) : null;

  // --- 📸 AKILLI RESİM DÜZELTİCİ ---
  const getImageSrc = (imgUrl) => {
    if (!imgUrl) return "https://via.placeholder.com/150?text=Resim+Yok";
    if (imgUrl.startsWith('http')) return imgUrl;
    if (imgUrl.includes('clean_dataset')) {
        return imgUrl.startsWith('/') ? imgUrl : `/${imgUrl}`;
    }
    if (imgUrl.includes('uploads')) {
        const cleanPath = imgUrl.replace(/^\/+/, '');
        return `http://localhost:3000/${cleanPath}`;
    }
    return imgUrl;
  };

  const fetchCart = () => {
    if (!user) return;
    fetch(`http://localhost:3000/api/cart/${user.UserID}`)
      .then(res => res.json())
      .then(data => {
        setCartItems(data);
        setLoading(false);
      })
      .catch(err => {
          console.error("Sepet yükleme hatası:", err);
          setLoading(false);
      });
  };

  useEffect(() => {
    // 🚀 ÇİFT ALERT SORUNU KÖKTEN ÇÖZÜLDÜ: alert() fonksiyonu tamamen kaldırıldı.
    if (!user) {
      navigate("/login");
    } else {
      fetchCart();
    }
  }, [user, navigate]);

  const updateQuantity = async (cartId, action) => {
    await fetch('http://localhost:3000/api/cart/update', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ cartId, action })
    });
    fetchCart(); 
  };

  const removeItem = async (cartId) => {
    if(!window.confirm("Silmek istediğinize emin misiniz?")) return;
    await fetch('http://localhost:3000/api/cart/remove', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ cartId })
    });
    fetchCart();
  };

  const araToplam = cartItems.reduce((acc, item) => acc + (item.Price * item.Quantity), 0);
  const kargoUcreti = araToplam > 500 ? 0 : 29.99; 
  const genelToplam = araToplam + kargoUcreti;

  if (loading) return <div style={{padding:'100px', textAlign:'center', fontSize:'20px'}}>⏳ Sepetiniz hazırlanıyor...</div>;

  return (
    <div className="page-wrapper" style={{ backgroundColor: '#f8f9fa', minHeight: '100vh', display: 'flex', flexDirection: 'column' }}>
      
      {/* 🍊 NAVBAR ŞERİDİ (image_a09b1c.png tasarımı) */}
      <div style={{ background: 'linear-gradient(135deg, #ff9f43 0%, #ff6b6b 100%)', padding: '20px 0', boxShadow: '0 4px 15px rgba(0,0,0,0.1)' }}>
        <div className="container" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
           <h2 style={{ margin: 0, fontSize: '24px', color: 'white', fontWeight: '800' }}>🛒 Sepetim ({cartItems.length} Ürün)</h2>
           <button 
             onClick={() => navigate('/home')} 
             style={{ 
               backgroundColor: 'white', color: '#ff6b6b', border: 'none', 
               padding: '8px 25px', borderRadius: '30px', fontWeight: 'bold', 
               cursor: 'pointer', fontSize: '14px', boxShadow: '0 4px 8px rgba(0,0,0,0.1)'
             }}
           >
             &larr; Alışverişe Dön
           </button>
        </div>
      </div>

      <div className="container" style={{ flex: 1, display: 'flex', flexDirection: 'column', paddingTop: '30px' }}>
        
        {cartItems.length === 0 ? (
          /* 🚀 TAM ORTALANMIŞ BOŞ SEPET KUTUSU */
          <div style={{ flex: 1, display: 'flex', justifyContent: 'center', alignItems: 'center', paddingBottom: '100px' }}>
            <div style={{ 
              backgroundColor: 'white', padding: '50px 80px', borderRadius: '20px', 
              textAlign: 'center', boxShadow: '0 10px 30px rgba(0,0,0,0.05)', 
              maxWidth: '600px', width: '90%' 
            }}>
              <div style={{ marginBottom: '20px' }}>
                <img src="https://cdn-icons-png.flaticon.com/512/11329/11329073.png" alt="Empty" style={{ width: '120px', opacity: 0.8 }} />
              </div>
              <h3 style={{ color: '#333', fontSize: '28px', fontWeight: '800', marginBottom: '10px' }}>Sepetiniz Şu An Boş</h3>
              <p style={{ color: '#777', marginBottom: '30px' }}>Görünüşe göre henüz bir ürün eklememişsiniz.</p>
              <button onClick={() => navigate('/home')} className="confirm-btn" style={{ width: 'auto', padding: '15px 50px', borderRadius: '50px', fontSize: '16px', fontWeight: 'bold' }}>Alışverişe Başla</button>
            </div>
          </div>
        ) : (
          /* DOLU SEPET DÜZENİ */
          <div className="cart-layout" style={{ display: 'flex', gap: '25px', alignItems: 'flex-start' }}>
            <div className="cart-left" style={{ flex: 2.5 }}>
              {cartItems.map(item => (
                <div key={item.CartID} className="cart-item" style={{ backgroundColor: 'white', marginBottom: '15px', borderRadius: '15px', padding: '20px', display: 'flex', alignItems: 'center', border: '1px solid #eee' }}>
                  <div style={{ width: '110px', height: '140px', marginRight: '25px', flexShrink: 0 }}>
                    <img src={getImageSrc(item.ImageURL)} alt={item.ProductName} style={{ width: '100%', height: '100%', objectFit: 'contain', borderRadius: '8px' }} />
                  </div>
                  
                  <div style={{ flex: 2 }}>
                    <h4 style={{ margin: '0 0 5px 0', fontSize: '19px', fontWeight: '700', color: '#333' }}>{item.ProductName}</h4>
                    <p style={{ color: '#777', fontSize: '14px', margin: '0 0 10px 0' }}>Satıcı: <span style={{ color: '#ff9f43', fontWeight: 'bold' }}>{item.SellerName}</span></p>
                    <div style={{ display: 'inline-block', background: '#f4f4f4', color: '#555', padding: '4px 12px', borderRadius: '6px', fontSize: '13px', fontWeight: '600', border: '1px solid #e0e0e0' }}>
                      Beden: {item.Size}
                    </div>
                  </div>

                  {/* 🚀 TAM YUVARLAK VE HİZALANMIŞ BUTONLAR */}
                  <div style={{ display: 'flex', alignItems: 'center', gap: '15px', margin: '0 40px' }}>
                     <button 
                        onClick={() => updateQuantity(item.CartID, 'decrease')} 
                        style={{ 
                          width: '36px', height: '36px', borderRadius: '50%', border: '1px solid #ddd', 
                          backgroundColor: 'white', cursor: 'pointer', display: 'flex', 
                          alignItems: 'center', justifyContent: 'center', fontSize: '20px', 
                          fontWeight: 'bold', transition: '0.2s', padding: 0, color: '#555'
                        }}
                        onMouseOver={(e) => { e.target.style.backgroundColor = '#ff9f43'; e.target.style.color = 'white'; }}
                        onMouseOut={(e) => { e.target.style.backgroundColor = 'white'; e.target.style.color = '#555'; }}
                     > - </button>
                     
                     <span style={{ fontWeight: 'bold', fontSize: '17px', minWidth: '20px', textAlign: 'center' }}>{item.Quantity}</span>
                     
                     <button 
                        onClick={() => updateQuantity(item.CartID, 'increase')} 
                        style={{ 
                          width: '36px', height: '36px', borderRadius: '50%', border: '1px solid #ddd', 
                          backgroundColor: 'white', cursor: 'pointer', display: 'flex', 
                          alignItems: 'center', justifyContent: 'center', fontSize: '20px', 
                          fontWeight: 'bold', transition: '0.2s', padding: 0, color: '#555'
                        }}
                        onMouseOver={(e) => { e.target.style.backgroundColor = '#ff9f43'; e.target.style.color = 'white'; }}
                        onMouseOut={(e) => { e.target.style.backgroundColor = 'white'; e.target.style.color = '#555'; }}
                     > + </button>
                  </div>

                  <div style={{ textAlign: 'right', minWidth: '140px' }}>
                     <div style={{ fontWeight: '800', fontSize: '22px', color: '#333' }}>{(item.Price * item.Quantity).toFixed(2)} TL</div>
                     <button onClick={() => removeItem(item.CartID)} style={{ background: 'none', border: 'none', color: '#e74c3c', cursor: 'pointer', marginTop: '10px', fontSize: '14px', fontWeight: '600' }}>Sil</button>
                  </div>
                </div>
              ))}
            </div>

            <div className="cart-right" style={{ flex: 1 }}>
              <div className="summary-card" style={{ backgroundColor: 'white', padding: '30px', borderRadius: '20px', boxShadow: '0 10px 30px rgba(0,0,0,0.05)', border: '1px solid #eee' }}>
                <h3 style={{ margin: '0 0 20px 0', fontSize: '20px', borderBottom: '1px solid #f0f0f0', paddingBottom: '15px' }}>Sipariş Özeti</h3>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '18px', fontSize: '15px', color: '#555' }}>
                  <span>Ürün Toplamı</span>
                  <span>{araToplam.toFixed(2)} TL</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '20px', fontSize: '15px', color: '#555' }}>
                  <span>Kargo</span>
                  <span>{kargoUcreti === 0 ? <span style={{color:'#27ae60', fontWeight:'bold'}}>Bedava</span> : kargoUcreti + " TL"}</span>
                </div>
                <hr style={{ border: 'none', borderTop: '1px solid #eee', margin: '20px 0' }} />
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '30px' }}>
                  <span style={{ fontWeight: 'bold', fontSize: '20px' }}>Toplam</span>
                  <span style={{ color: '#ff9f43', fontSize: '24px', fontWeight: '900' }}>{genelToplam.toFixed(2)} TL</span>
                </div>
                <button 
                  onClick={() => navigate('/payment')} 
                  className="checkout-btn" 
                  style={{ width: '100%', padding: '18px', borderRadius: '10px', fontSize: '18px', fontWeight: 'bold', backgroundColor: '#ff9f43', color: 'white', border: 'none', cursor: 'pointer', boxShadow: '0 4px 10px rgba(255, 159, 67, 0.3)' }}
                >
                  Sepeti Onayla ➔
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export default Cart;