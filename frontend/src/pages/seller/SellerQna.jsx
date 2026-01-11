import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import './SellerProducts.css'; 
import '../seller/SellerDashboard.css';
// 🔥 1. DÜZELTME: Dosya yolu senin klasörüne göre ayarlandı
import SellerSidebar from './components/SellerSidebar'; 

const SellerQna = () => {
  const navigate = useNavigate();
  const sellerString = sessionStorage.getItem("seller");
  const seller = sellerString ? JSON.parse(sellerString) : null;
  
  const [questions, setQuestions] = useState([]);
  const [loading, setLoading] = useState(true);
  
  // Cevap verme state'leri
  const [answerText, setAnswerText] = useState("");
  const [activeQuestionId, setActiveQuestionId] = useState(null); 

  useEffect(() => {
    if (!seller) { navigate('/seller/login'); return; }

    fetch(`http://localhost:3000/api/seller/questions/${seller.SellerID}`)
      .then(res => res.json())
      .then(data => {
        setQuestions(data);
        setLoading(false);
      })
      .catch(err => {
        console.error(err);
        setLoading(false);
      });
  }, [seller, navigate]);

  const handleAnswerSubmit = async (questionId) => {
    if (!answerText.trim()) return alert("Lütfen bir cevap yazın.");

    try {
      const response = await fetch('http://localhost:3000/api/seller/questions/answer', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ questionId, answer: answerText })
      });

      if (response.ok) {
        alert("Cevabınız gönderildi! 💬");
        
        setQuestions(prev => prev.map(q => 
            q.QuestionID === questionId 
            ? { ...q, Answer: answerText } 
            : q
        ));
        
        setAnswerText("");
        setActiveQuestionId(null); 
      }
    } catch (err) {
      alert("Hata oluştu.");
    }
  };

  const cikisYap = () => { sessionStorage.removeItem("seller"); navigate('/seller/login'); };
  const formatDate = (dateString) => new Date(dateString).toLocaleDateString('tr-TR') + ' ' + new Date(dateString).toLocaleTimeString('tr-TR', {hour:'2-digit', minute:'2-digit'});

  return (
    <div className="dashboard-container">
      {/* SIDEBAR */}
      {/* 🔥 2. DÜZELTME: Burası 'messages' olmalı ki menüde 'Sorular' yansın */}
      <SellerSidebar activePage="messages" />

      <div className="main-content">
        <div className="products-header">
          <h2>💬 Ürün Soruları (Soru - Cevap)</h2>
        </div>

        {loading ? <p>Yükleniyor...</p> : (
          <div className="reviews-list" style={{display:'flex', flexDirection:'column', gap:'20px'}}>
            
            {questions.length > 0 ? questions.map((q) => (
              <div key={q.QuestionID} style={{backgroundColor:'white', padding:'20px', borderRadius:'10px', boxShadow:'0 2px 10px rgba(0,0,0,0.05)', display:'flex', gap:'20px'}}>
                
                {/* Sol: Ürün Resmi */}
                <img 
                    src={q.ImageURL} 
                    alt="Ürün" 
                    style={{width:'80px', height:'80px', objectFit:'cover', borderRadius:'8px', border:'1px solid #eee'}} 
                />

                {/* Sağ: İçerik */}
                <div style={{flex:1}}>
                    <div style={{display:'flex', justifyContent:'space-between', marginBottom:'10px'}}>
                        <div>
                            <span style={{fontWeight:'bold', fontSize:'16px'}}>{q.ProductName}</span>
                            <div style={{fontSize:'13px', color:'#777'}}>
                                <span style={{fontWeight:'600'}}>{q.FullName}</span> • {formatDate(q.CreatedAt)}
                            </div>
                        </div>
                        <div style={{fontSize:'20px'}}>❓</div>
                    </div>

                    {/* Müşteri Sorusu */}
                    <div style={{backgroundColor:'#fff3cd', padding:'15px', borderRadius:'8px', color:'#856404', border:'1px solid #ffeeba'}}>
                        "{q.Question}"
                    </div>

                    {/* SATICI CEVABI ALANI */}
                    <div style={{marginTop:'15px'}}>
                        {q.Answer ? (
                            <div style={{borderLeft:'4px solid #27ae60', paddingLeft:'15px', marginLeft:'5px'}}>
                                <div style={{fontSize:'12px', fontWeight:'bold', color:'#27ae60', marginBottom:'5px'}}>
                                    ✅ Satıcı Cevabı:
                                </div>
                                <div style={{color:'#333'}}>{q.Answer}</div>
                            </div>
                        ) : (
                            <div>
                                {activeQuestionId === q.QuestionID ? (
                                    <div style={{marginTop:'10px'}}>
                                        <textarea 
                                            rows="3"
                                            placeholder="Müşteriye yanıtınızı yazın..."
                                            value={answerText}
                                            onChange={(e) => setAnswerText(e.target.value)}
                                            style={{width:'100%', padding:'10px', borderRadius:'6px', border:'1px solid #ddd', fontSize:'14px', marginBottom:'10px'}}
                                        />
                                        <div style={{display:'flex', gap:'10px'}}>
                                            <button 
                                                onClick={() => handleAnswerSubmit(q.QuestionID)}
                                                style={{padding:'8px 20px', backgroundColor:'#2ecc71', color:'white', border:'none', borderRadius:'5px', cursor:'pointer', fontWeight:'600'}}
                                            >
                                                Gönder
                                            </button>
                                            <button 
                                                onClick={() => setActiveQuestionId(null)}
                                                style={{padding:'8px 15px', backgroundColor:'#e74c3c', color:'white', border:'none', borderRadius:'5px', cursor:'pointer'}}
                                            >
                                                İptal
                                            </button>
                                        </div>
                                    </div>
                                ) : (
                                    <button 
                                        onClick={() => { setActiveQuestionId(q.QuestionID); setAnswerText(""); }}
                                        style={{marginTop:'5px', fontSize:'13px', color:'#3498db', background:'none', border:'none', cursor:'pointer', textDecoration:'underline', fontWeight:'bold'}}
                                    >
                                        ↪ Yanıtla
                                    </button>
                                )}
                            </div>
                        )}
                    </div>

                </div>
              </div>
            )) : (
                <div style={{textAlign:'center', padding:'40px', color:'#999'}}>
                    <h3>Henüz ürünlerinize gelen bir soru yok. 📭</h3>
                </div>
            )}

          </div>
        )}
      </div>
    </div>
  );
};

export default SellerQna;