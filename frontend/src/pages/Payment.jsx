import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import './Payment.css'; 

function Payment() {
  const navigate = useNavigate();
  const [cartItems, setCartItems] = useState([]);
  const [loading, setLoading] = useState(true);
  
  // Modal State
  const [showSuccess, setShowSuccess] = useState(false);
  const [orderNumber, setOrderNumber] = useState('');

  const [cardData, setCardData] = useState({
    number: '',
    name: '',
    expiry: '',
    cvc: ''
  });

  const userString = sessionStorage.getItem("user");
  const user = userString ? JSON.parse(userString) : null;

  useEffect(() => {
    if (!user) {
        navigate("/login");
        return;
    }
    fetch(`http://localhost:3000/api/cart/${user.UserID}`)
      .then(res => res.json())
      .then(data => {
        if(data.length === 0) {
            alert("Sepetiniz boş!");
            navigate("/");
        }
        setCartItems(data);
        setLoading(false);
      });
  }, []);

  const araToplam = cartItems.reduce((acc, item) => acc + (item.Price * item.Quantity), 0);
  const kargo = araToplam > 500 ? 0 : 29.99;
  const toplamTutar = araToplam + kargo;

  const handleInputChange = (e) => {
    const { name, value } = e.target;

    if (name === 'number') {
        const rawValue = value.replace(/\D/g, '').slice(0, 16); 
        const formatted = rawValue.replace(/(\d{4})/g, '$1 ').trim();
        setCardData({ ...cardData, number: formatted });
    }
    else if (name === 'expiry') {
        const rawValue = value.replace(/\D/g, '').slice(0, 4);
        if (rawValue.length >= 3) {
            const formatted = `${rawValue.slice(0, 2)}/${rawValue.slice(2)}`;
            setCardData({ ...cardData, expiry: formatted });
        } else {
            setCardData({ ...cardData, expiry: rawValue });
        }
    }
    else if (name === 'cvc') {
        const formatted = value.replace(/\D/g, '').slice(0, 3);
        setCardData({ ...cardData, cvc: formatted });
    }
    else if (name === 'name') {
        const formatted = value.replace(/[^a-zA-ZğüşıöçĞÜŞİÖÇ\s]/g, '');
        setCardData({ ...cardData, name: formatted.toUpperCase() });
    }
  };

  const siparisiTamamla = async () => {
    if (cardData.number.replace(/\s/g, '').length < 16) {
        alert("Kart numarası 16 haneli olmalıdır."); return;
    }
    if (cardData.expiry.length < 5) {
        alert("Son kullanma tarihini AA/YY formatında giriniz."); return;
    }
    if (cardData.cvc.length < 3) {
        alert("CVC kodu 3 haneli olmalıdır."); return;
    }

    try {
        const response = await fetch('http://localhost:3000/api/orders/create', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ 
                userId: user.UserID,
                address: user.Address, 
                cardName: cardData.name,
                cardNumber: cardData.number
            })
        });

        const data = await response.json();

        if (data.success) {
            const pnrCode = `SIP-2025${data.orderId.toString().padStart(4, '0')}`;
            setOrderNumber(pnrCode);
            setShowSuccess(true);
        } else {
            alert("Hata: " + data.message);
        }

    } catch (error) {
        console.error("Ödeme Hatası:", error);
        alert("Sunucu ile iletişim kurulamadı.");
    }
  };

  if (loading) return <div style={{padding:'50px', textAlign:'center'}}>Yükleniyor...</div>;

  return (
    <div className="payment-container">
      
      {showSuccess && (
        <div className="success-overlay">
            <div className="success-modal">
                <div className="check-icon">✅</div>
                <h2>Siparişiniz Alındı!</h2>
                <p>Ödemeniz başarıyla gerçekleşti.</p>
                <div className="order-box">
                    <span>Sipariş Numaranız:</span>
                    <strong>{orderNumber}</strong>
                </div>
                <button className="go-home-btn" onClick={() => navigate('/profile')}>
                    Siparişlerime Git
                </button>
            </div>
        </div>
      )}

      {/* SOL TARAF */}
      <div className="payment-left">
        <h2>💳 Ödeme Bilgileri</h2>
        
        <div className="credit-card-visual">
            <div className="card-front">
                <div className="chip"></div>
                <div className="card-number">{cardData.number || '#### #### #### ####'}</div>
                <div className="card-details">
                    <div className="card-holder">
                        <label>Kart Sahibi</label>
                        <span>{cardData.name || 'AD SOYAD'}</span>
                    </div>
                    <div className="card-expiry">
                        <label>SKT</label>
                        <span>{cardData.expiry || 'MM/YY'}</span>
                    </div>
                </div>
            </div>
        </div>

        <div className="payment-form">
            <div className="form-group">
                <label>Kart Numarası</label>
                <input type="text" name="number" value={cardData.number} placeholder="0000 0000 0000 0000" onChange={handleInputChange} />
            </div>
            <div className="form-group">
                <label>Kart Üzerindeki İsim</label>
                <input type="text" name="name" value={cardData.name} placeholder="AD SOYAD" onChange={handleInputChange} />
            </div>
            <div className="form-row">
                <div className="form-group">
                    <label>Son Kullanma (Ay/Yıl)</label>
                    <input type="text" name="expiry" value={cardData.expiry} placeholder="MM/YY" onChange={handleInputChange} />
                </div>
                <div className="form-group">
                    <label>CVC</label>
                    <input type="text" name="cvc" value={cardData.cvc} placeholder="123" onChange={handleInputChange} />
                </div>
            </div>
        </div>

        {/* ADRES VE TELEFON ALANI (GÜNCELLENDİ) */}
        <div className="address-section">
            <h3>📍 Teslimat Adresi</h3>
            <p style={{marginBottom: '15px', color:'#555', lineHeight:'1.5'}}>{user.Address || "Adres bilgisi girilmemiş."}</p>
            
            <h3>📞 İletişim Bilgisi</h3>
            <p style={{color:'#333', fontWeight:'bold', fontSize:'16px'}}>
                {user.PhoneNumber || "Telefon numarası kayıtlı değil."}
            </p>
        </div>
      </div>

      {/* SAĞ TARAF */}
      <div className="payment-right">
        <div className="checkout-summary">
            <h3>Sipariş Özeti</h3>
            <div className="summary-item"><span>Ara Toplam</span><span>{araToplam.toFixed(2)} TL</span></div>
            <div className="summary-item"><span>Kargo</span><span>{kargo.toFixed(2)} TL</span></div>
            <div className="summary-total">
                <span>Toplam Ödenecek</span>
                <span>{toplamTutar.toFixed(2)} TL</span>
            </div>
            <button className="pay-btn" onClick={siparisiTamamla}>
                {toplamTutar.toFixed(2)} TL Öde ve Bitir
            </button>
            <div className="secure-badge">🔒 256-Bit SSL Güvenli Ödeme</div>
        </div>
      </div>

    </div>
  );
}

export default Payment;