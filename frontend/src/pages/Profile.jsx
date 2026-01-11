import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import './Home.css'; 
import './Profile.css'; 

function Profile() {
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState('orders'); // Varsayılan olarak siparişler açık gelir
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);

  // Modal State'leri
  const [modalAcik, setModalAcik] = useState(false); 
  const [sifreModalAcik, setSifreModalAcik] = useState(false); 
  const [secilenSiparis, setSecilenSiparis] = useState(null);

  const userString = sessionStorage.getItem("user");
  const [user, setUser] = useState(userString ? JSON.parse(userString) : null);

  // Profil Düzenleme Verileri
  const [editData, setEditData] = useState({
      fullName: user?.FullName || '',
      address: user?.Address || '',
      phone: user?.PhoneNumber || ''
  });

  // Şifre Değiştirme Verileri
  const [sifreData, setSifreData] = useState({
      oldPassword: '',
      newPassword: '',
      confirmPassword: ''
  });

  // --- 📸 AKILLI RESİM DÜZELTİCİ ---
  const getImageSrc = (imgUrl) => {
    if (!imgUrl) return "https://via.placeholder.com/150?text=Resim+Yok";
    if (imgUrl.startsWith('http')) return imgUrl;
    if (imgUrl.includes('clean_dataset')) return imgUrl.startsWith('/') ? imgUrl : `/${imgUrl}`;
    if (imgUrl.includes('uploads')) {
        const cleanPath = imgUrl.replace(/^\/+/, '');
        return `http://localhost:3000/${cleanPath}`;
    }
    return imgUrl;
  };

  useEffect(() => {
    if (!user) { navigate("/login"); return; }
    siparisiCek();
  }, [user, navigate]);

 const siparisiCek = () => {
    fetch(`http://localhost:3000/api/orders/${user.UserID}`)
        .then(res => res.json())
        .then(data => {
            const groupedOrders = {};
            data.forEach(row => {
                if (!groupedOrders[row.OrderID]) {
                    const dateObj = new Date(row.OrderDate);
                    const formattedDate = dateObj.toLocaleDateString('tr-TR') + ' ' + dateObj.toLocaleTimeString('tr-TR', {hour: '2-digit', minute:'2-digit'});
                    groupedOrders[row.OrderID] = {
                        id: row.OrderID, 
                        date: formattedDate, 
                        total: row.TotalAmount, 
                        status: row.Status,
                        items: []
                    };
                }
                groupedOrders[row.OrderID].items.push({
                    productId: row.ProductID, 
                    name: row.ProductName, 
                    img: getImageSrc(row.ImageURL),
                    price: row.Price, 
                    qty: row.Quantity, 
                    size: row.Size, 
                    seller: row.SellerName,
                    itemStatus: row.ItemStatus || row.Status 
                });
            });

            // Sipariş genel durumunu ürün durumlarından özetle (karışık durumlar için)
            Object.values(groupedOrders).forEach(o => {
                const statuses = (o.items || []).map(it => String(it.itemStatus || '')).filter(Boolean);
                const hasCancel = statuses.some(s => s.toLowerCase().includes('iptal'));
                const allCancel = statuses.length > 0 && statuses.every(s => s.toLowerCase().includes('iptal'));
                const allDelivered = statuses.length > 0 && statuses.every(s => s === 'Teslim Edildi');
                const anyShipped = statuses.some(s => s === 'Kargoya Verildi');
                const anyPreparing = statuses.some(s => s === 'Hazırlanıyor');

                if (allCancel) o.status = 'İptal Edildi';
                else if (hasCancel) o.status = 'Kısmi İptal';
                else if (allDelivered) o.status = 'Teslim Edildi';
                else if (anyShipped) o.status = 'Kargoya Verildi';
                else if (anyPreparing) o.status = 'Hazırlanıyor';
                else if (statuses[0]) o.status = statuses[0];
            });

            // 🚀 ÇÖZÜM BURADA: 
            // Object.values() sayısal anahtarları otomatik olarak 1, 2, 3 diye sıralar.
            // Biz burada b.id - a.id yaparak en büyük (en yeni) ID'yi en üste zorluyoruz.
            const sortedOrders = Object.values(groupedOrders).sort((a, b) => b.id - a.id);
            
            setOrders(sortedOrders);
            setLoading(false);
        });
  };

  const tekrarSiparisVer = async (siparis) => {
      if(!window.confirm("Bu siparişteki ürünler sepetinize eklenecek. Onaylıyor musunuz?")) return;
      for (const item of siparis.items) {
          try {
              await fetch('http://localhost:3000/api/cart/add', {
                  method: 'POST', headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({ userId: user.UserID, productId: item.productId, size: item.size || 'M' })
              });
          } catch (error) { console.error("Sepet hatası:", error); }
      }
      navigate('/cart');
  };

  const yorumaGit = (productId) => navigate(`/product/${productId}`);

  const handleCancelItemByUser = async (orderId, productId, currentStatus) => {
      const st = String(currentStatus || '');
      if (st === 'Teslim Edildi') { alert("Teslim edilen ürün iptal edilemez."); return; }
      if (st.toLowerCase().includes('iptal')) { alert("Bu ürün zaten iptal edilmiş."); return; }
      if (!window.confirm("Bu ürünü iptal etmek istiyor musunuz? (Teslim edilmediyse iptal olur)")) return;
      try {
          const response = await fetch('http://localhost:3000/api/orders/cancel-item', {
              method: 'PUT',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ userId: user.UserID, orderId, productId })
          });
          const data = await response.json();
          if (!response.ok || !data.success) {
              alert(data?.message || "İptal başarısız.");
              return;
          }
          // Listeyi tazele ve modal içini güncelle
          siparisiCek();
          setSecilenSiparis(prev => {
              if (!prev) return prev;
              if (prev.id !== orderId) return prev;
              return {
                  ...prev,
                  items: prev.items.map(it => it.productId === productId ? { ...it, itemStatus: 'İptal Edildi (Kullanıcı)' } : it)
              };
          });
      } catch (error) {
          alert("İptal başarısız.");
      }
  };

  const handleEditChange = (e) => {
      const { name, value } = e.target;
      if (name === 'phone') {
          const numericValue = value.replace(/\D/g, '');
          if (numericValue.length <= 11) setEditData({ ...editData, phone: numericValue });
      } else { setEditData({ ...editData, [name]: value }); }
  };

  const sifreModalKapat = () => {
      setSifreModalAcik(false);
      setSifreData({ oldPassword: '', newPassword: '', confirmPassword: '' });
  };

  const sifreDegistir = async () => {
      if (!sifreData.oldPassword || !sifreData.newPassword || !sifreData.confirmPassword) { alert("Lütfen tüm alanları doldurunuz."); return; }
      if (sifreData.newPassword !== sifreData.confirmPassword) { alert("Yeni şifreler birbiriyle uyuşmuyor!"); return; }
      try {
          const response = await fetch('http://localhost:3000/api/user/change-password', {
              method: 'POST', headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ userId: user.UserID, oldPassword: sifreData.oldPassword, newPassword: sifreData.newPassword })
          });
          const data = await response.json();
          if (data.success) { alert("✅ " + data.message); sifreModalKapat(); } else { alert("❌ " + data.message); }
      } catch (error) { console.error("Hata:", error); }
  };

  const bilgileriGuncelle = async () => {
      if(editData.phone.length < 10) { alert("Lütfen geçerli bir telefon numarası giriniz."); return; }
      try {
          const response = await fetch('http://localhost:3000/api/user/update', {
              method: 'POST', headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ userId: user.UserID, fullName: editData.fullName, address: editData.address, phone: editData.phone })
          });
          const data = await response.json();
          if (data.success) {
              alert("✅ Bilgileriniz güncellendi!");
              setUser(data.user);
              sessionStorage.setItem("user", JSON.stringify(data.user));
          }
      } catch (error) { console.error("Hata:", error); }
  };

  const cikisYap = () => { sessionStorage.clear(); navigate('/login'); };
  const detayAc = (siparis) => { setSecilenSiparis(siparis); setModalAcik(true); };

  if (loading) return <div style={{padding:'100px', textAlign:'center', fontSize:'20px'}}>⏳ Profil yükleniyor...</div>;

  return (
    <div className="page-wrapper" style={{ backgroundColor: '#f8f9fa', minHeight: '100vh' }}>
      
      {/* 🍊 YENİ: ALIŞVERİŞE DÖN NAVBARI (Tüm sayfalarda standart yaptık) */}
      <div style={{ background: 'linear-gradient(135deg, #ff9f43 0%, #ff6b6b 100%)', padding: '15px 0', boxShadow: '0 4px 15px rgba(0,0,0,0.1)', marginBottom: '30px' }}>
        <div className="container" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
           <h2 style={{ margin: 0, fontSize: '24px', color: 'white', fontWeight: '800' }}>👤 Hesabım</h2>
           <button 
             onClick={() => navigate('/home')} 
             style={{ backgroundColor: 'white', color: '#ff6b6b', border: 'none', padding: '8px 25px', borderRadius: '30px', fontWeight: 'bold', cursor: 'pointer', fontSize: '14px', boxShadow: '0 4px 8px rgba(0,0,0,0.1)' }}
           >
             &larr; Alışverişe Dön
           </button>
        </div>
      </div>

      {/* Sipariş Detay Modalı */}
      {modalAcik && secilenSiparis && (
        <div className="modal-overlay" onClick={() => setModalAcik(false)}>
            <div className="detail-modal" onClick={(e) => e.stopPropagation()}>
                <div className="dm-header">
                    <h3>Sipariş Detayı <span style={{color:'#888'}}>#{secilenSiparis.id + 1000}</span></h3>
                    <button className="dm-close" onClick={() => setModalAcik(false)}>X</button>
                </div>
                <div className="dm-info-bar">
                    <div>📅 <strong>Tarih:</strong> {secilenSiparis.date}</div>
                    <div>📦 <strong>Genel Durum:</strong> <span className="status-badge green">{secilenSiparis.status}</span></div>
                </div>
                <div className="dm-products">
                    {secilenSiparis.items.map((item, index) => (
                        <div key={index} className="dm-item">
                            <img src={item.img} alt={item.name} />
                            <div className="dm-item-info">
                                <h4>{item.name}</h4>
                                <p style={{fontSize:'13px', color:'#666'}}>Beden: <strong>{item.size || 'M'}</strong> • Satıcı: <strong>{item.seller}</strong></p>
                                {/* 🚀 ÜRÜN BAZLI BAĞIMSIZ DURUM BURADA GÖRÜNÜR */}
                                <span className={`status-badge ${String(item.itemStatus || '').toLowerCase().includes('iptal') ? 'red' : (item.itemStatus === 'Teslim Edildi' ? 'green' : 'orange')}`} style={{fontSize:'11px', padding:'2px 8px'}}>
                                    {item.itemStatus}
                                </span>
                                <div className="dm-price-row"><span>{item.qty} Ad x {item.price} TL</span><strong>{(item.qty * item.price).toFixed(2)} TL</strong></div>
                            </div>
                            <div style={{display:'flex', flexDirection:'column', gap:'8px', alignSelf:'center'}}>
                              <button onClick={() => yorumaGit(item.productId)} style={{background:'none', border:'1px solid #ff9f43', color:'#ff9f43', borderRadius:'5px', cursor:'pointer', padding:'5px 10px', fontSize:'12px', fontWeight:'bold'}}>⭐ Yorum Yap</button>
                              {!String(item.itemStatus || '').toLowerCase().includes('iptal') && item.itemStatus !== 'Teslim Edildi' && (
                                <button onClick={() => handleCancelItemByUser(secilenSiparis.id, item.productId, item.itemStatus)}
                                  style={{background:'#e74c3c', border:'none', color:'white', borderRadius:'5px', cursor:'pointer', padding:'6px 10px', fontSize:'12px', fontWeight:'bold'}}>
                                  ✖ İptal Et
                                </button>
                              )}
                            </div>
                        </div>
                    ))}
                </div>
                <div className="dm-footer"><span>Toplam Tutar:</span><span className="dm-total">{secilenSiparis.total.toFixed(2)} TL</span></div>
            </div>
        </div>
      )}

      {/* Şifre Modalı */}
      {sifreModalAcik && (
        <div className="modal-overlay"> 
            <div className="password-modal">
                <div style={{display:'flex', justifyContent:'space-between', alignItems:'center', borderBottom:'1px solid #eee', marginBottom:'20px', paddingBottom:'10px'}}>
                    <h3 style={{margin:0}}>🔑 Şifre Değiştir</h3>
                    <button onClick={sifreModalKapat} style={{background:'none', border:'none', fontSize:'20px', cursor:'pointer', color:'#999'}}>X</button>
                </div>
                <div className="form-group" style={{marginBottom:'15px'}}><label>Mevcut Şifre</label><input type="password" value={sifreData.oldPassword} onChange={(e) => setSifreData({...sifreData, oldPassword: e.target.value})} placeholder="Eski şifre" /></div>
                <div className="form-group" style={{marginBottom:'15px'}}><label>Yeni Şifre</label><input type="password" value={sifreData.newPassword} onChange={(e) => setSifreData({...sifreData, newPassword: e.target.value})} placeholder="Yeni şifre" /></div>
                <div className="form-group" style={{marginBottom:'20px'}}><label>Yeni Şifre (Tekrar)</label><input type="password" value={sifreData.confirmPassword} onChange={(e) => setSifreData({...sifreData, confirmPassword: e.target.value})} placeholder="Yeni şifre tekrar" /></div>
                <div style={{display:'flex', gap:'10px'}}>
                    <button className="btn-save" style={{gridColumn:'auto', flex:1}} onClick={sifreDegistir}>Güncelle</button>
                    <button className="btn-outline" onClick={sifreModalKapat} style={{flex:1}}>İptal</button>
                </div>
            </div>
        </div>
      )}

      {/* ANA İÇERİK */}
      <div className="dashboard-container" style={{ paddingTop: 0 }}>
        <div className="content-card">
            {activeTab === 'orders' && (
                <div className="tab-content">
                    {/* 🚀 SİPARİŞLERİ EN ÜSTE ALAN DÜZENLEME */}
                    <h2 className="tab-title" style={{ marginTop: 0 }}>Sipariş Geçmişim ({orders.length})</h2>
                    {orders.length === 0 ? <div className="no-data">Henüz siparişiniz yok.</div> : 
                        orders.map(order => (
                            <div key={order.id} className="order-item">
                                <div className="order-top">
                                    <div><span className="order-no">#{order.id + 1000}</span><span className="order-date">{order.date}</span></div>
                                    {/* 🚀 ANA ROZET: Siparişin GENEL (ORTAK) durumuna bakar */}
                                    <span className={`status-badge ${
                                      order.status === 'Hazırlanıyor' ? 'orange' :
                                      order.status === 'Kargoya Verildi' ? 'blue' :
                                      (String(order.status || '').toLowerCase().includes('iptal') ? 'red' : 'green')
                                    }`}>
                                        {order.status}
                                    </span>
                                </div>
                                <div className="order-mid">
                                    <div className="order-images">{order.items.map((item, idx) => (<img key={idx} src={item.img} title={item.name} alt="p" />))}</div>
                                    <div className="order-price">{order.total.toFixed(2)} TL</div>
                                </div>
                                <div className="order-bot">
                                    <button className="btn-outline" onClick={() => detayAc(order)}>Detayları Gör</button>
                                    <button className="btn-primary" onClick={() => tekrarSiparisVer(order)}>Tekrar Sipariş Ver</button>
                                </div>
                            </div>
                        ))
                    }
                </div>
            )}

            {activeTab === 'info' && (
                <div className="tab-content">
                    <h2 className="tab-title" style={{ marginTop: 0 }}>Profil Bilgilerim</h2>
                    <div className="info-grid">
                        <div className="info-group"><label>Kullanıcı Adı</label><input type="text" defaultValue={user?.Username || '-'} disabled className="disabled-input" /></div>
                        <div className="info-group"><label>E-Posta</label><input type="email" defaultValue={user?.Email} disabled className="disabled-input" /></div>
                        <div className="info-group"><label>Ad Soyad</label><input name="fullName" type="text" value={editData.fullName} onChange={handleEditChange} /></div>
                        <div className="info-group"><label>Telefon</label><input name="phone" type="text" value={editData.phone} onChange={handleEditChange} placeholder="05XXXXXXXXX" maxLength="11" /></div>
                        <div className="info-group full-width"><label>Kayıtlı Adres</label><textarea name="address" value={editData.address} onChange={handleEditChange} rows="4"></textarea></div>
                        <button className="btn-save" onClick={bilgileriGuncelle}>Değişiklikleri Kaydet</button>
                    </div>
                </div>
            )}

            {activeTab === 'settings' && (
                <div className="tab-content">
                    <h2 className="tab-title" style={{ marginTop: 0 }}>Hesap Ayarları</h2>
                    <div className="settings-list">
                        <div className="setting-item">
                            <div><h4>Şifre Değiştir</h4><p>Hesap güvenliğiniz için şifrenizi güncelleyin.</p></div>
                            <button className="btn-outline" onClick={() => setSifreModalAcik(true)}>Güncelle</button>
                        </div>
                        <div className="setting-item"><div><h4>Bildirimler</h4><p>Kampanya bildirimlerini yönetin.</p></div><div className="toggle-switch">Açık</div></div>
                        <div className="setting-item delete-account"><div><h4>Hesabı Sil</h4><p>Bu işlem geri alınamaz.</p></div><button className="btn-danger">Hesabı Sil</button></div>
                    </div>
                </div>
            )}
        </div>

        <div className="sidebar-card">
            <div className="user-summary">
                <div className="avatar-circle">{user?.FullName?.charAt(0).toUpperCase() || 'U'}</div>
                <h3>{user?.FullName}</h3>
                <span>{user?.Username ? `@${user?.Username}` : user?.Email}</span>
            </div>
            <nav className="sidebar-nav">
                <button className={activeTab === 'orders' ? 'active' : ''} onClick={() => setActiveTab('orders')}>📦 Siparişlerim</button>
                <button className={activeTab === 'info' ? 'active' : ''} onClick={() => setActiveTab('info')}>👤 Bilgilerim</button>
                <button className={activeTab === 'settings' ? 'active' : ''} onClick={() => setActiveTab('settings')}>⚙️ Ayarlar</button>
            </nav>
            <button className="logout-btn-large" onClick={cikisYap}>🚪 Çıkış Yap</button>
        </div>

      </div>
    </div>
  );
}

export default Profile;