import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import './Home.css'; 

function ProductDetail() {
  const { id } = useParams(); 
  const navigate = useNavigate();
  
  const [product, setProduct] = useState(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('desc'); 
  const [selectedSize, setSelectedSize] = useState('M'); 
  
  const [reviews, setReviews] = useState([]);
  const [newComment, setNewComment] = useState("");
  const [newRating, setNewRating] = useState(5);
  
  const [questions, setQuestions] = useState([]);
  const [newQuestion, setNewQuestion] = useState("");

  const [favoriler, setFavoriler] = useState([]); 
  const [bildirim, setBildirim] = useState(null);

  const userString = sessionStorage.getItem("user");
  const user = userString ? JSON.parse(userString) : null;

  // --- 📸 1. DÜZELTİLEN RESİM MANTIĞI (Dataset ve Uploads Ayrımı) ---
  const getImageSrc = (imgUrl) => {
    if (!imgUrl) return "https://via.placeholder.com/400x500?text=Resim+Yok";
    if (imgUrl.startsWith('http')) return imgUrl;

    // A. Clean Dataset (Frontend Public Klasörü)
    if (imgUrl.includes('clean_dataset')) {
        return imgUrl.startsWith('/') ? imgUrl : `/${imgUrl}`;
    }

    // B. Uploads (Backend Dizini)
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

  useEffect(() => {
    if (!user) {
        navigate("/login");
        return;
    }

    const API_BASE = "http://localhost:3000";

    // 1. Ürün Detayı
    fetch(`${API_BASE}/api/products/${id}`)
      .then(res => res.json())
      .then(data => { 
          if(data && !data.error) { setProduct(data); } 
          setLoading(false); 
      })
      .catch(err => { console.error("Hata:", err); setLoading(false); });

    // 2. Yorumları Çek
    fetch(`${API_BASE}/api/reviews/${id}`).then(res => res.json()).then(data => setReviews(data));

    // 3. Soruları Çek
    fetch(`${API_BASE}/api/questions/${id}`).then(res => res.json()).then(data => setQuestions(data));

    // 4. Favoriler
    fetch(`${API_BASE}/api/favorites/${user.UserID}`)
      .then(res => res.json())
      .then(favData => { setFavoriler(favData.map(f => f.ProductID)); });
  }, [id, user, navigate]);

  const toggleFavori = async () => {
    if (!user) { mesajGoster("Giriş yapmalısınız!", "error"); return; }
    const urunId = parseInt(id); 
    const isFav = favoriler.includes(urunId);
    
    setFavoriler(isFav ? favoriler.filter(fid => fid !== urunId) : [...favoriler, urunId]);
    mesajGoster(isFav ? "Favorilerinden çıkarıldı." : "Favorilere eklendi! ❤️", isFav ? "info" : "success");

    try {
        await fetch('http://localhost:3000/api/favorites/toggle', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ userId: user.UserID, productId: urunId })
        });
    } catch (error) { console.error("Favori hatası:", error); }
  };

  const sepeteEkle = async () => {
    if (!user) { mesajGoster("Giriş yapmalısınız!", "error"); return; }
    if (product.Stock < 1) { mesajGoster("Stokta yok.", "error"); return; }
    try {
      const response = await fetch('http://localhost:3000/api/cart/add', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId: user.UserID, productId: product.ProductID, size: selectedSize })
      });
      if (response.ok) { mesajGoster(`Ürün (${selectedSize}) sepete eklendi! 🛒`); }
    } catch (error) { console.error(error); }
  };

  const yorumGonder = async () => {
      if (!user) { alert("Yorum yapmak için giriş yapmalısınız."); return; }
      if (!newComment.trim()) { alert("Lütfen bir yorum yazın."); return; }
      try {
          const response = await fetch('http://localhost:3000/api/reviews/add', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ userId: user.UserID, productId: product.ProductID, rating: newRating, comment: newComment })
          });
          const data = await response.json();
          if (data.success) {
              mesajGoster("Yorumunuz eklendi!", "success"); setNewComment("");
              fetch(`http://localhost:3000/api/reviews/${id}`).then(res => res.json()).then(d => setReviews(d));
          } else { alert("⚠️ " + data.message); }
      } catch (error) { console.error("Yorum hatası", error); }
  };

  const soruSor = async () => {
    if (!user) { alert("Soru sormak için giriş yapmalısınız."); return; }
    if (!newQuestion.trim()) { alert("Lütfen sorunuzu yazın."); return; }
    try {
        const response = await fetch('http://localhost:3000/api/questions/add', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ userId: user.UserID, productId: product.ProductID, question: newQuestion })
        });
        const data = await response.json();
        if (data.success) {
            mesajGoster("Sorunuz satıcıya iletildi!", "success");
            setNewQuestion("");
            fetch(`http://localhost:3000/api/questions/${id}`).then(res => res.json()).then(d => setQuestions(d));
        }
    } catch (error) { console.error("Soru hatası", error); }
  };

  if (loading) return <div style={{padding:'50px', textAlign:'center'}}>⏳ Ürün yükleniyor...</div>;
  if (!product) return <div style={{padding:'50px', textAlign:'center'}}>❌ Ürün bulunamadı!</div>;

  const indirimliFiyat = product.Price > 500 ? (product.Price * 0.85).toFixed(2) : null;
  const isFavorite = favoriler.includes(parseInt(id)); 

  return (
    <div className="page-wrapper">
      {bildirim && <div className={`toast-notification ${bildirim.tur}`}>{bildirim.mesaj}</div>}

      {/* 🚀 2. DÜZELTİLEN BUTON: navigate('/') YERİNE navigate('/home') YAPILDI */}
      <div style={{ padding: '15px 40px', background: '#ff9f43', color: 'white', display: 'flex', alignItems: 'center' }}>
          <button onClick={() => navigate('/home')} style={{ background: 'none', border: 'none', color: 'white', cursor: 'pointer', fontSize: '16px', fontWeight: 'bold' }}>
            <span>&larr;</span> Alışverişe Dön
          </button>
      </div>

      <div className="container" style={{ marginTop: '30px', paddingBottom: '50px' }}>
        <div className="detail-wrapper" style={{ display: 'flex', gap: '40px', background: 'white', padding: '30px', borderRadius: '15px', boxShadow: '0 5px 20px rgba(0,0,0,0.05)', flexWrap: 'wrap' }}>
          
          <div className="detail-left" style={{ flex: '1 1 400px', textAlign: 'center', background: '#f9f9f9', borderRadius: '10px', padding: '20px' }}>
            <img 
                src={getImageSrc(product.ImageURL)} 
                alt={product.ProductName} 
                onError={(e) => { e.target.src = "https://via.placeholder.com/400x500?text=Resim+Yok"; }} 
                style={{ width: '100%', maxHeight: '500px', objectFit: 'contain' }} 
            />
          </div>

          <div className="detail-right" style={{ flex: '1 1 400px' }}>
            <h1 style={{ fontSize: '26px', color: '#333', margin: '0 0 10px 0', lineHeight: '1.3' }}>{product.ProductName}</h1>
            <p style={{ color: '#7f8c8d', fontSize: '14px', marginBottom: '20px' }}>
              Satıcı: <span style={{ color: '#ff9f43', fontWeight: 'bold' }}>{product.SellerName || "Mağaza"}</span> • 
              <span style={{ color: '#f39c12', fontWeight: 'bold', marginLeft: '10px' }}>⭐ {product.Rating || 4.5}</span>
            </p>

            <div style={{ margin: '20px 0', padding: '20px', background: '#fffaf0', border: '1px solid #ffeaa7', borderRadius: '10px' }}>
              {indirimliFiyat ? (
                <div>
                  <span style={{ fontSize: '36px', color: '#d35400', fontWeight: 'bold' }}>{indirimliFiyat} TL</span>
                  <span style={{ textDecoration: 'line-through', color: '#999', marginLeft: '15px', fontSize: '20px' }}>{product.Price} TL</span>
                </div>
              ) : (
                <span style={{ fontSize: '36px', color: '#333', fontWeight: 'bold' }}>{product.Price} TL</span>
              )}
            </div>

            <div style={{ marginBottom: '25px' }}>
              <p style={{ fontWeight: 'bold', marginBottom: '10px', fontSize: '14px' }}>Beden Seç:</p>
              <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
                {['S', 'M', 'L', 'XL', 'XXL'].map(size => (
                  <button key={size} onClick={() => setSelectedSize(size)} 
                    style={{ 
                        minWidth: '45px', padding: '0 10px', height: '45px', 
                        border: selectedSize === size ? '2px solid #333' : '1px solid #ddd', 
                        borderRadius: '8px', cursor: 'pointer', fontWeight: 'bold', 
                        backgroundColor: selectedSize === size ? '#333' : 'white', 
                        color: selectedSize === size ? 'white' : '#333', 
                        transition: 'all 0.2s', display: 'flex', alignItems: 'center', justifyContent: 'center'
                    }}
                  >{size}</button>
                ))}
              </div>
            </div>

            <div style={{ display: 'flex', gap: '15px', marginBottom: '20px' }}>
              <button onClick={sepeteEkle} style={{ flex: 3, padding: '16px', background: '#ff9f43', color: 'white', border: 'none', borderRadius: '8px', fontSize: '18px', fontWeight: 'bold', cursor: 'pointer', boxShadow: '0 4px 10px rgba(255, 159, 67, 0.3)' }}>Sepete Ekle</button>
              <button onClick={toggleFavori} style={{ flex: 1, padding: '16px', background: 'white', color: isFavorite ? '#e74c3c' : '#555', border: isFavorite ? '2px solid #e74c3c' : '2px solid #eee', borderRadius: '8px', fontSize: '24px', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>{isFavorite ? '❤️' : '🤍'}</button>
            </div>
          </div>
        </div>

        <div className="detail-bottom" style={{ marginTop: '40px', background: 'white', borderRadius: '15px', padding: '30px', minHeight: '300px', boxShadow: '0 5px 20px rgba(0,0,0,0.05)' }}>
            <div style={{ display: 'flex', borderBottom: '2px solid #f0f0f0', marginBottom: '30px' }}>
              <button onClick={() => setActiveTab('desc')} className={`tab-btn ${activeTab==='desc' ? 'active' : ''}`}>Ürün Açıklaması</button>
              <button onClick={() => setActiveTab('reviews')} className={`tab-btn ${activeTab==='reviews' ? 'active' : ''}`}>Değerlendirmeler ({reviews.length})</button>
              <button onClick={() => setActiveTab('qa')} className={`tab-btn ${activeTab==='qa' ? 'active' : ''}`}>Soru & Cevap ({questions.length})</button>
            </div>

            {activeTab === 'desc' && (
              <div style={{ lineHeight: '1.8', color: '#555' }}>
                <h3 style={{color: '#333'}}>Ürün Özellikleri</h3>
                <p>Bu ürün <strong>{product.SellerName}</strong> satıcısı tarafından gönderilecektir.</p>
                <ul style={{ listStyleType: 'disc', paddingLeft: '20px', marginTop: '10px' }}>
                  <li><strong>Kumaş Tipi:</strong> %100 Pamuk</li>
                  <li><strong>Kategori:</strong> {product.Category}</li>
                  <li><strong>Stok Kodu:</strong> {product.ProductID}</li>
                </ul>
              </div>
            )}
            
            {activeTab === 'reviews' && (
              <div className="reviews-section">
                {user ? (
                   <div className="add-review-box">
                     <h4>Bu ürünü değerlendir</h4>
                     <div className="star-rating-input">
                         {[1,2,3,4,5].map(star => (
                             <span key={star} onClick={() => setNewRating(star)} style={{color: star <= newRating ? '#f39c12' : '#ddd', cursor:'pointer', fontSize:'24px'}}>★</span>
                         ))}
                         <span style={{marginLeft:'10px', fontSize:'14px', color:'#666'}}>{newRating} Puan</span>
                     </div>
                     <textarea placeholder="Deneyimlerinizi yazın..." value={newComment} onChange={(e) => setNewComment(e.target.value)} rows="3"></textarea>
                     <button className="submit-review-btn" onClick={yorumGonder}>Yorumu Gönder</button>
                   </div>
                ) : ( <div className="login-to-review">Yorum yapmak için <span onClick={()=>navigate('/login')} style={{color:'#ff9f43', cursor:'pointer', fontWeight:'bold'}}>Giriş Yapın</span></div> )}

                <h3 style={{margin: '30px 0 20px 0'}}>Kullanıcı Yorumları ({reviews.length})</h3>
                {reviews.length === 0 ? <p style={{color:'#999'}}>Henüz yorum yapılmamış.</p> : 
                    reviews.map(review => (
                      <div key={review.ReviewID} className="review-card">
                        <div style={{ display: 'flex', alignItems: 'center', marginBottom: '8px' }}>
                          <div className="review-avatar">{review.Username ? review.Username[0].toUpperCase() : 'U'}</div>
                          <div><div style={{fontWeight:'bold', color:'#333'}}>{review.Username || "Misafir"}</div><div style={{fontSize:'12px', color:'#999'}}>{new Date(review.CreatedAt).toLocaleDateString()}</div></div>
                        </div>
                        <div style={{ color: '#f39c12', marginBottom:'5px' }}>{'★'.repeat(review.Rating)}<span style={{color:'#ddd'}}>{'★'.repeat(5-review.Rating)}</span></div>
                        <p style={{ margin: 0, color: '#555', lineHeight:'1.5' }}>{review.Comment}</p>
                      </div>
                    ))
                }
              </div>
            )}

            {activeTab === 'qa' && (
              <div className="qa-section">
                 <div className="add-review-box">
                      <h4>Satıcıya Soru Sor</h4>
                      <textarea placeholder="Ürünle ilgili merak ettikleriniz..." value={newQuestion} onChange={(e) => setNewQuestion(e.target.value)} rows="2"></textarea>
                      <button className="submit-review-btn" onClick={soruSor}>Soruyu Gönder</button>
                 </div>

                {questions.length === 0 ? <p style={{color:'#999'}}>Henüz soru sorulmamış. İlk soruyu sen sor!</p> :
                  questions.map(qa => (
                    <div key={qa.QuestionID} className="qa-item">
                      <div style={{ fontWeight: 'bold', color: '#333', display:'flex', justifyContent:'space-between' }}>
                          <span>Soru: {qa.Question}</span>
                          <span style={{fontSize:'12px', color:'#999', fontWeight:'normal'}}>{qa.Username}</span>
                      </div>
                      {qa.Answer ? (
                          <div style={{ color: '#555', marginTop: '10px', background:'#f1f8e9', padding:'10px', borderRadius:'5px' }}>
                              <strong>Satıcı:</strong> {qa.Answer}
                          </div>
                      ) : (
                          <div style={{ color: '#999', marginTop: '5px', fontSize:'13px', fontStyle:'italic' }}>Satıcı henüz cevaplamadı.</div>
                      )}
                    </div>
                  ))
                }
              </div>
            )}
        </div>
      </div>
    </div>
  );
}

export default ProductDetail;