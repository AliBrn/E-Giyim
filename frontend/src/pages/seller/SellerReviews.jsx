import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import './SellerProducts.css'; 
import '../seller/SellerDashboard.css';
// 🔥 DÜZELTİLEN SATIR: Dosya senin 'seller/components' klasöründe
import SellerSidebar from './components/SellerSidebar'; 

const SellerReviews = () => {
  const navigate = useNavigate();
  const sellerString = sessionStorage.getItem("seller");
  const seller = sellerString ? JSON.parse(sellerString) : null;
  
  const [reviews, setReviews] = useState([]);
  const [loading, setLoading] = useState(true);
  const [averageRating, setAverageRating] = useState(0);

  useEffect(() => {
    if (!seller) { navigate('/seller/login'); return; }

    fetch(`http://localhost:3000/api/seller/product-reviews/${seller.SellerID}`)
      .then(res => res.json())
      .then(data => {
        setReviews(data);
        
        // Ortalamayı Hesapla
        if (data.length > 0) {
            const total = data.reduce((acc, curr) => acc + curr.Rating, 0);
            setAverageRating((total / data.length).toFixed(1));
        }
        
        setLoading(false);
      })
      .catch(err => {
        console.error(err);
        setLoading(false);
      });
  }, [seller, navigate]);

  const cikisYap = () => { sessionStorage.removeItem("seller"); navigate('/seller/login'); };
  const formatDate = (dateString) => new Date(dateString).toLocaleDateString('tr-TR');

  const renderStars = (rating) => {
    const stars = [];
    for (let i = 1; i <= 5; i++) {
        if (i <= rating) {
            stars.push(<span key={i} style={{color:'#f1c40f'}}>★</span>); 
        } else {
            stars.push(<span key={i} style={{color:'#ddd'}}>★</span>); 
        }
    }
    return stars;
  };

  return (
    <div className="dashboard-container">
      {/* SIDEBAR */}
      <SellerSidebar activePage="reviews" />

      <div className="main-content">
        <div className="products-header">
          <h2>⭐ Ürün Değerlendirmeleri</h2>
        </div>

        {/* ÖZET KARTI */}
        <div style={{
            backgroundColor: 'white', 
            padding: '20px', 
            borderRadius: '10px', 
            marginBottom: '20px', 
            display: 'flex', 
            alignItems: 'center', 
            gap: '20px',
            boxShadow: '0 2px 10px rgba(0,0,0,0.05)'
        }}>
            <div style={{fontSize: '40px', fontWeight: 'bold', color: '#2c3e50'}}>{averageRating}</div>
            <div>
                <div style={{fontSize: '20px', color: '#f1c40f'}}>
                    {'★'.repeat(Math.round(averageRating))}<span style={{color:'#ddd'}}>{'★'.repeat(5 - Math.round(averageRating))}</span>
                </div>
                <div style={{color: '#7f8c8d', fontSize:'14px'}}>Genel Mağaza Puanı ({reviews.length} Değerlendirme)</div>
            </div>
        </div>

        {loading ? <p>Yükleniyor...</p> : (
          <div className="reviews-list" style={{display:'flex', flexDirection:'column', gap:'15px'}}>
            
            {reviews.length > 0 ? reviews.map((review) => (
              <div key={review.ReviewID} style={{
                  backgroundColor:'white', 
                  padding:'20px', 
                  borderRadius:'10px', 
                  boxShadow:'0 2px 5px rgba(0,0,0,0.03)', 
                  display:'flex', 
                  gap:'20px',
                  borderLeft: review.Rating >= 4 ? '5px solid #2ecc71' : (review.Rating <= 2 ? '5px solid #e74c3c' : '5px solid #f1c40f')
              }}>
                <img 
                    src={review.ImageURL} 
                    alt="Ürün" 
                    style={{width:'70px', height:'70px', objectFit:'cover', borderRadius:'8px', border:'1px solid #eee'}} 
                />
                <div style={{flex:1}}>
                    <div style={{display:'flex', justifyContent:'space-between', marginBottom:'5px'}}>
                        <span style={{fontWeight:'bold', fontSize:'15px', color:'#2c3e50'}}>{review.ProductName}</span>
                        <span style={{fontSize:'12px', color:'#95a5a6'}}>{formatDate(review.ReviewDate)}</span>
                    </div>

                    <div style={{display:'flex', alignItems:'center', gap:'10px', marginBottom:'10px'}}>
                        <div style={{fontSize:'18px'}}>{renderStars(review.Rating)}</div>
                        <span style={{fontSize:'13px', fontWeight:'600', color:'#555'}}>{review.FullName}</span>
                    </div>

                    <div style={{color:'#666', fontSize:'14px', lineHeight:'1.5'}}>
                        "{review.Comment}"
                    </div>
                </div>
              </div>
            )) : (
                <div style={{textAlign:'center', padding:'40px', color:'#999'}}>
                    <h3>Henüz hiç değerlendirme yapılmamış. ⭐</h3>
                </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

export default SellerReviews;