import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import './SellerProducts.css'; 
import '../seller/SellerDashboard.css';
import SellerSidebar from './components/SellerSidebar'; 

const SellerOrders = () => {
  const navigate = useNavigate();
  const sellerString = sessionStorage.getItem("seller");
  const seller = sellerString ? JSON.parse(sellerString) : null;
  
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);

  // 1. KISIM: Verileri Çekme (Düzeltildi ve Akıcı Hale Getirildi)
  useEffect(() => {
    if (!seller) { navigate('/seller/login'); return; }

    const fetchOrders = () => {
      // t=${Date.now()} ekleyerek listenin eskiye dönmesini engelledik
      fetch(`http://localhost:3000/api/seller/orders/${seller.SellerID}?t=${Date.now()}`)
        .then(res => res.json())
        .then(data => {
          setOrders(data);
          setLoading(false);
        })
        .catch(err => {
          console.error(err);
          setLoading(false);
        });
    };

    fetchOrders();
  }, [seller?.SellerID, navigate]);

  // DURUM GÜNCELLEME (Senin mantığın üzerine eklendi)
  const handleStatusUpdate = async (orderId, newStatus, productId, quantity) => {
    const onay = window.confirm(`Siparişi "${newStatus}" olarak güncellemek istiyor musunuz?`);
    if (!onay) return;

    try {
      const response = await fetch('http://localhost:3000/api/seller/orders/update-status', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ orderId, newStatus, productId, quantity })
      });
      
      if (response.ok) {
        setOrders(prev => prev.map(order => {
            if (order.OrderID === orderId) {
                // Stok sipariş anında düşüyor (rezervasyon). Kargoya verildi aşamasında tekrar düşmüyoruz.
                return { ...order, Status: newStatus };
            }
            return order;
        }));
      }
    } catch (err) {
      alert("Güncelleme başarısız.");
    }
  };

  const handleCancelBySeller = async (orderId, productId) => {
    const onay = window.confirm("Bu ürün siparişini iptal etmek istiyor musunuz? (Teslim edilmediyse iptal olur)");
    if (!onay) return;
    try {
      const response = await fetch('http://localhost:3000/api/seller/orders/cancel-item', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sellerId: seller?.SellerID, orderId, productId })
      });
      const data = await response.json();
      if (!response.ok || !data.success) {
        alert(data?.message || "İptal başarısız.");
        return;
      }
      // En garantisi: listeyi tazele
      fetch(`http://localhost:3000/api/seller/orders/${seller.SellerID}?t=${Date.now()}`)
        .then(res => res.json())
        .then(setOrders);
    } catch (err) {
      alert("İptal başarısız.");
    }
  };

  const formatMoney = (amount) => new Intl.NumberFormat('tr-TR', { style: 'currency', currency: 'TRY' }).format(amount);
  const formatDate = (dateString) => new Date(dateString).toLocaleDateString('tr-TR') + ' ' + new Date(dateString).toLocaleTimeString('tr-TR', {hour: '2-digit', minute:'2-digit'});

  const getStatusColor = (status) => {
      if(status === 'Teslim Edildi') return '#2ecc71'; 
      if(status === 'Kargoya Verildi') return '#3498db'; 
      if((status || '').toLowerCase().includes('iptal')) return '#e74c3c';
      return '#f39c12'; 
  };

  return (
    <div className="dashboard-container">
      <SellerSidebar activePage="orders" />

      <div className="main-content">
        <div className="products-header">
          <h2>🚚 Gelen Siparişler</h2>
        </div>

        {loading ? <p style={{textAlign:'center', padding:'20px'}}>Yükleniyor...</p> : (
          <div style={{overflowX: 'auto', width: '100%'}}>
            <table style={{width: '100%', borderCollapse: 'collapse', backgroundColor: 'white', borderRadius: '10px', boxShadow: '0 2px 10px rgba(0,0,0,0.05)', tableLayout: 'fixed'}}>
              <thead>
                <tr style={{backgroundColor: '#f8f9fa', color: '#555', textAlign: 'left'}}>
                  <th style={{padding: '15px', width: '80px'}}>No</th>
                  <th style={{padding: '15px', width: '120px'}}>Tarih</th>
                  <th style={{padding: '15px', width: '180px'}}>Müşteri</th>
                  <th style={{padding: '15px', width: '250px'}}>Ürün Bilgisi</th>
                  <th style={{padding: '15px', width: '120px'}}>Adet/Tutar</th>
                  <th style={{padding: '15px', width: '130px'}}>Durum</th>
                  <th style={{padding: '15px', width: '120px'}}>İşlem</th>
                </tr>
              </thead>
              <tbody>
                {orders.length > 0 ? orders.map((order, index) => (
                  <tr key={index} style={{borderBottom: '1px solid #eee'}}>
                    <td style={{padding: '15px', fontWeight: 'bold'}}>#{order.OrderID}</td>
                    <td style={{padding: '15px', fontSize: '12px'}}>{formatDate(order.OrderDate)}</td>
                    <td style={{padding: '15px'}}>
                        <div style={{fontWeight:'600'}}>{order.FullName}</div>
                        <div style={{fontSize:'11px', color:'#999'}}>{order.Address}</div>
                    </td>
                    <td style={{padding: '15px'}}>
                        <div style={{display:'flex', alignItems:'center', gap:'10px'}}>
                            <img src={order.ImageURL} alt="Ürün" style={{width:'50px', height:'60px', objectFit:'cover', borderRadius:'4px'}} />
                            <div>
                                <div style={{fontWeight:'bold', fontSize:'13px'}}>{order.ProductName}</div>
                                <div style={{fontSize:'11px', color:'#555'}}>Stok: <b>{order.Stock}</b></div>
                            </div>
                        </div>
                    </td>
                    <td style={{padding: '15px'}}>
                        <div style={{fontSize:'13px'}}>{order.Quantity} Adet</div>
                        <div style={{fontWeight:'bold', color:'#27ae60'}}>{formatMoney(order.UnitPrice * order.Quantity)}</div>
                    </td>
                    <td style={{padding: '15px'}}>
                        <span style={{
                            padding: '4px 8px', borderRadius: '12px', fontSize: '11px', fontWeight: 'bold',
                            backgroundColor: getStatusColor(order.Status) + '20', color: getStatusColor(order.Status)
                        }}>
                            {order.Status}
                        </span>
                    </td>
                    <td style={{padding: '15px'}}>
                        {order.Status === 'Hazırlanıyor' && (
                            <div style={{display:'flex', gap:'8px', flexWrap:'wrap'}}>
                              <button onClick={() => handleStatusUpdate(order.OrderID, 'Kargoya Verildi', order.ProductID, order.Quantity)}
                                style={{padding:'7px 10px', backgroundColor:'#3498db', color:'white', border:'none', borderRadius:'4px', cursor:'pointer', fontSize:'11px'}}>
                                📦 Kargola
                              </button>
                              <button onClick={() => handleCancelBySeller(order.OrderID, order.ProductID)}
                                style={{padding:'7px 10px', backgroundColor:'#e74c3c', color:'white', border:'none', borderRadius:'4px', cursor:'pointer', fontSize:'11px'}}>
                                ✖ İptal Et
                              </button>
                            </div>
                        )}
                        {order.Status === 'Kargoya Verildi' && (
                            <div style={{display:'flex', gap:'8px', flexWrap:'wrap'}}>
                              <button onClick={() => handleStatusUpdate(order.OrderID, 'Teslim Edildi', order.ProductID, order.Quantity)}
                                  style={{padding:'7px 10px', backgroundColor:'#2ecc71', color:'white', border:'none', borderRadius:'4px', cursor:'pointer', fontSize:'11px'}}>
                                  ✅ Teslim Et
                              </button>
                              <button onClick={() => handleCancelBySeller(order.OrderID, order.ProductID)}
                                style={{padding:'7px 10px', backgroundColor:'#e74c3c', color:'white', border:'none', borderRadius:'4px', cursor:'pointer', fontSize:'11px'}}>
                                ✖ İptal Et
                              </button>
                            </div>
                        )}
                        {(order.Status || '').toLowerCase().includes('iptal') && <div style={{color:'#e74c3c', fontSize:'11px', fontWeight:'bold'}}>✖ İptal</div>}
                        {order.Status === 'Teslim Edildi' && <div style={{color:'#95a5a6', fontSize:'11px'}}>✔ Bitti</div>}
                    </td>
                  </tr>
                )) : (
                    <tr><td colSpan="7" style={{padding:'40px', textAlign:'center', color:'#999'}}>Sipariş yok.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};

export default SellerOrders;