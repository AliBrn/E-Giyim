import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import './SellerDashboard.css';
import SellerSidebar from './components/SellerSidebar';
import { API_URL } from '../../config';

const API_BASE = `${API_URL}`;

function formatMoney(amount) {
  return new Intl.NumberFormat('tr-TR', { style: 'currency', currency: 'TRY' }).format(Number(amount || 0));
}

function formatDateTime(dateString) {
  if (!dateString) return '';
  try {
    return new Date(dateString).toLocaleString('tr-TR');
  } catch {
    return String(dateString);
  }
}

function getImageSrc(imgUrl) {
  if (!imgUrl) return 'https://via.placeholder.com/300x400?text=Resim+Yok';
  if (imgUrl.startsWith('http')) return imgUrl;
  // backend serves /uploads
  if (imgUrl.includes('uploads')) {
    const cleanPath = imgUrl.replace(/^\/+/, '');
    return `${API_BASE}/${cleanPath}`;
  }
  // dataset/public images can be served by frontend if path is absolute
  return imgUrl.startsWith('/') ? imgUrl : `/${imgUrl}`;
}

const SellerAnalytics = () => {
  const navigate = useNavigate();
  const sellerString = sessionStorage.getItem('seller');
  const seller = sellerString ? JSON.parse(sellerString) : null;

  const [days, setDays] = useState(30);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [data, setData] = useState(null);

  const [insightsLoading, setInsightsLoading] = useState(false);
  const [insightsError, setInsightsError] = useState(null);
  const [insightsText, setInsightsText] = useState('');
  const [llmComment, setLlmComment] = useState([]);
  const [insightsStatus, setInsightsStatus] = useState('');
  const [elapsedSec, setElapsedSec] = useState(0);
  const insightsRef = useRef(null);

  const sellerId = seller?.SellerID;

  useEffect(() => {
    if (!seller) {
      navigate('/seller/login');
      return;
    }
  }, [seller, navigate]);

  useEffect(() => {
    if (!sellerId) return;
    setLoading(true);
    setError(null);
    setData(null);
    setInsightsText('');
    setLlmComment([]);
    setInsightsError(null);

    fetch(`${API_BASE}/api/seller/analytics/${sellerId}?days=${encodeURIComponent(days)}`)
      .then((r) => r.json().then((j) => ({ ok: r.ok, j })))
      .then(({ ok, j }) => {
        if (!ok) throw new Error(j?.error || 'Analiz verisi alınamadı');
        setData(j);
      })
      .catch((e) => setError(e.message || 'Hata'))
      .finally(() => setLoading(false));
  }, [sellerId, days]);

  const kpis = data?.kpis || {};
  const topProducts = Array.isArray(data?.topProducts) ? data.topProducts : [];
  const lowStock = Array.isArray(data?.lowStock) ? data.lowStock : [];
  const recentReviews = Array.isArray(data?.recentReviews) ? data.recentReviews : [];

  const deliveredRate = useMemo(() => {
    const items = Number(kpis.items || 0);
    const delivered = Number(kpis.deliveredQty || 0);
    if (!items) return 0;
    return Math.round((delivered / items) * 100);
  }, [kpis.items, kpis.deliveredQty]);

  const loadInsights = async () => {
    if (!sellerId) return;
    setInsightsLoading(true);
    setInsightsError(null);
    setInsightsText('');
    setLlmComment([]);
    setInsightsStatus('AI analiz hazırlanıyor...');
    setElapsedSec(0);
    // Kullanıcı görsün diye AI kartına kaydır
    setTimeout(() => insightsRef.current?.scrollIntoView?.({ behavior: 'smooth', block: 'start' }), 50);
    try {
      const controller = new AbortController();
      const t = setTimeout(() => controller.abort(), 90000); // 90sn timeout (UI kilitlenmesin)
      const resp = await fetch(`${API_BASE}/api/seller/analytics/${sellerId}/insights?days=${encodeURIComponent(days)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ days }),
        signal: controller.signal
      });
      clearTimeout(t);
      const j = await resp.json();
      if (!resp.ok) throw new Error(j?.error || 'AI analiz alınamadı');
      setInsightsText((j?.text || j?.insightsText || '').toString());
      setLlmComment(Array.isArray(j?.llmComment) ? j.llmComment : []);
      setInsightsStatus('Tamamlandı.');
    } catch (e) {
      const msg = (e?.message || 'Hata').toString();
      if (msg.includes('aborted') || msg.includes('AbortError')) {
        setInsightsError('AI çok uzun sürdü (90sn). Ollama yoğun olabilir. Biraz sonra tekrar dene veya daha küçük model kullan.');
        setInsightsStatus('');
        return;
      }
      const friendly = msg.includes('ECONNREFUSED') || msg.includes('11434')
        ? 'Ollama kapalı veya erişilemiyor. (Örn: “ollama serve” çalışıyor mu?)'
        : msg;
      setInsightsError(friendly);
      setInsightsStatus('');
    } finally {
      setInsightsLoading(false);
    }
  };

  // Basit sayaç: kullanıcı beklerken canlı hissetsin
  useEffect(() => {
    if (!insightsLoading) return;
    const t = setInterval(() => setElapsedSec((s) => s + 1), 1000);
    return () => clearInterval(t);
  }, [insightsLoading]);

  return (
    <div className="dashboard-container analytics-page">
      <SellerSidebar activePage="analytics" />

      <div className="main-content">
        <div className="header-bar">
          <h1>Satıcı Analiz</h1>
          <div className="user-info" style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
            <span style={{ color: '#6f6b61' }}>Zaman:</span>
            <select
              value={days}
              onChange={(e) => setDays(parseInt(e.target.value, 10))}
              style={{ padding: '8px 12px', borderRadius: 10, border: '1px solid #e1d8c8', fontWeight: 700 }}
              disabled={loading || insightsLoading}
            >
              <option value={7}>Son 7 gün</option>
              <option value={30}>Son 30 gün</option>
              <option value={90}>Son 90 gün</option>
            </select>
            <button
              type="button"
              onClick={loadInsights}
              disabled={loading || !!error || insightsLoading || !data}
              style={{
                background: '#a8603c',
                color: '#fff',
                border: 'none',
                padding: '9px 12px',
                borderRadius: 10,
                fontWeight: 800,
                cursor: (loading || insightsLoading) ? 'not-allowed' : 'pointer',
                opacity: (loading || insightsLoading) ? 0.7 : 1
              }}
            >
              {insightsLoading ? `AI analiz ediyor... (${elapsedSec}s)` : 'AI Analiz'}
            </button>
            {insightsLoading && (
              <span style={{ color: '#555', fontWeight: 800 }}>{insightsStatus || 'Çalışıyor...'}</span>
            )}
            {!insightsLoading && insightsError && (
              <span style={{ color: '#9a3a27', fontWeight: 800 }}>{insightsError}</span>
            )}
          </div>
        </div>

        {error && (
          <div style={{ background: '#fff', border: '1px solid #ecc9bf', color: '#9a3a27', padding: 14, borderRadius: 12, fontWeight: 800 }}>
            {error}
          </div>
        )}

        {loading ? (
          <div style={{ padding: 20, color: '#777' }}>Yükleniyor...</div>
        ) : (
          <>
            <div className="stats-grid">
              <div className="stat-card">
                <div className="stat-icon">🧾</div>
                <div className="stat-info">
                  <h3>{kpis.orders || 0}</h3>
                  <p>Sipariş (benzersiz)</p>
                </div>
              </div>
              <div className="stat-card">
                <div className="stat-icon">🛒</div>
                <div className="stat-info">
                  <h3>{kpis.items || 0}</h3>
                  <p>Satılan Adet (toplam)</p>
                </div>
              </div>
              <div className="stat-card">
                <div className="stat-icon">✅</div>
                <div className="stat-info">
                  <h3>%{deliveredRate}</h3>
                  <p>Teslim Oranı</p>
                </div>
              </div>
              <div className="stat-card">
                <div className="stat-icon">💰</div>
                <div className="stat-info">
                  <h3>{formatMoney(kpis.deliveredRevenue)}</h3>
                  <p>Teslim Cirosu</p>
                </div>
              </div>
              <div className="stat-card">
                <div className="stat-icon">↩️</div>
                <div className="stat-info">
                  <h3>{kpis.returnQty || 0}</h3>
                  <p>İade Adedi</p>
                </div>
              </div>
              <div className="stat-card">
                <div className="stat-icon">⛔</div>
                <div className="stat-info">
                  <h3>{kpis.cancelQty || 0}</h3>
                  <p>İptal Adedi</p>
                </div>
              </div>
              <div className="stat-card">
                <div className="stat-icon">⭐</div>
                <div className="stat-info">
                  <h3>{Number(kpis.avgRating || 0).toFixed(1)} / 5</h3>
                  <p>Yorum Ortalaması</p>
                </div>
              </div>
              <div className="stat-card">
                <div className="stat-icon">🏷️</div>
                <div className="stat-info">
                  <h3>{kpis.activeProducts || 0}</h3>
                  <p>Aktif Ürün</p>
                </div>
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1.2fr 0.8fr', gap: 16, marginTop: 16 }}>
              <div style={{ background: '#fff', border: '1px solid #e1d8c8', borderRadius: 12, padding: 16 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                  <h2 style={{ margin: 0, fontSize: 18 }}>🔥 Top Satılan 5 Ürün</h2>
                  <span style={{ color: '#6f6b61', fontSize: 12 }}>Sıralama: teslim cirosu</span>
                </div>

                {topProducts.length === 0 ? (
                  <div style={{ color: '#777' }}>Bu aralıkta satış yok.</div>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                    {topProducts.map((p) => (
                      <div
                        key={p.ProductID}
                        style={{
                          display: 'flex',
                          gap: 12,
                          border: '1px solid #ebe3d5',
                          borderRadius: 12,
                          padding: 12,
                          alignItems: 'center'
                        }}
                      >
                        <img
                          src={getImageSrc(p.ImageURL)}
                          alt={p.ProductName}
                          style={{ width: 56, height: 56, borderRadius: 10, objectFit: 'cover', border: '1px solid #e1d8c8' }}
                        />
                        <div style={{ flex: 1 }}>
                          <div style={{ fontWeight: 900, color: '#1e231c' }}>{p.ProductName}</div>
                          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 6, color: '#666', fontSize: 12 }}>
                            {p.Category && <span>🏷️ {p.Category}</span>}
                            {p.Color && <span>🎨 {p.Color}</span>}
                            {p.Brand && <span>🏢 {p.Brand}</span>}
                            <span>📦 Stok: {p.Stock ?? '-'}</span>
                          </div>
                        </div>
                        <div style={{ textAlign: 'right' }}>
                          <div style={{ fontWeight: 900 }}>{formatMoney(p.DeliveredRevenue)}</div>
                          <div style={{ fontSize: 12, color: '#666' }}>Teslim adet: {p.DeliveredQty || 0}</div>
                          <div style={{ fontSize: 12, color: '#999' }}>İade: {p.ReturnQty || 0} · İptal: {p.CancelQty || 0}</div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div style={{ background: '#fff', border: '1px solid #e1d8c8', borderRadius: 12, padding: 16 }}>
                <h2 style={{ margin: 0, fontSize: 18, marginBottom: 10 }}>⚠️ Düşük Stok</h2>
                {lowStock.length === 0 ? (
                  <div style={{ color: '#777' }}>Düşük stok uyarısı yok (≤10).</div>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                    {lowStock.map((p) => (
                      <div
                        key={p.ProductID}
                        style={{
                          display: 'flex',
                          gap: 10,
                          alignItems: 'center',
                          border: '1px solid #ebe3d5',
                          borderRadius: 12,
                          padding: 12
                        }}
                      >
                        <img
                          src={getImageSrc(p.ImageURL)}
                          alt={p.ProductName}
                          style={{ width: 44, height: 44, borderRadius: 10, objectFit: 'cover', border: '1px solid #e1d8c8' }}
                        />
                        <div style={{ flex: 1 }}>
                          <div style={{ fontWeight: 900, fontSize: 13, color: '#1e231c' }}>{p.ProductName}</div>
                          <div style={{ fontSize: 12, color: '#666' }}>{formatMoney(p.Price)} · Stok: <b>{p.Stock}</b></div>
                        </div>
                        <button
                          type="button"
                          onClick={() => navigate(`/seller/edit-product/${p.ProductID}`)}
                          style={{
                            border: '1px solid #e1d8c8',
                            background: '#fff',
                            padding: '8px 10px',
                            borderRadius: 10,
                            fontWeight: 800,
                            cursor: 'pointer'
                          }}
                        >
                          Düzenle
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16, marginTop: 16 }}>
              <div style={{ background: '#fff', border: '1px solid #e1d8c8', borderRadius: 12, padding: 16 }}>
                <h2 style={{ margin: 0, fontSize: 18, marginBottom: 10 }}>📝 Son Yorumlar</h2>
                {recentReviews.length === 0 ? (
                  <div style={{ color: '#777' }}>Bu aralıkta yorum yok.</div>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                    {recentReviews.map((r) => (
                      <div key={r.ReviewID} style={{ border: '1px solid #ebe3d5', borderRadius: 12, padding: 12 }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10 }}>
                          <div style={{ fontWeight: 900, color: '#1e231c' }}>{r.ProductName}</div>
                          <div style={{ color: '#6f6b61', fontSize: 12 }}>{formatDateTime(r.CreatedAt)}</div>
                        </div>
                        <div style={{ marginTop: 6, color: '#666', fontSize: 12 }}>⭐ {r.Rating} · {r.FullName}</div>
                        <div style={{ marginTop: 8, color: '#555', fontSize: 13, lineHeight: 1.4 }}>
                          “{r.Comment || ''}”
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div ref={insightsRef} style={{ background: '#fff', border: '1px solid #e1d8c8', borderRadius: 12, padding: 16 }}>
                <h2 style={{ margin: 0, fontSize: 18, marginBottom: 10 }}>🤖 AI Analiz</h2>
                {insightsError && (
                  <div style={{ color: '#9a3a27', fontWeight: 800, marginBottom: 10 }}>{insightsError}</div>
                )}
                {insightsLoading && (
                  <div style={{ color: '#555', fontWeight: 800, marginBottom: 10 }}>
                    {insightsStatus || 'AI analiz ediyor...'} ({elapsedSec}s)
                  </div>
                )}
                {!insightsText && !insightsLoading && (
                  <div style={{ color: '#777' }}>
                    "AI Analiz" butonuna basınca, satış + yorum + stok + iade verilerini okuyup sana
                    uydurmadan bir analiz çıkarırım.
                  </div>
                )}
                {insightsText && (
                  <div style={{
                    whiteSpace: 'pre-wrap',
                    lineHeight: 1.5,
                    color: '#1e231c',
                    background: '#fff',
                    border: '1px solid #ebe3d5',
                    borderRadius: 12,
                    padding: 12
                  }}>
                    {insightsText}
                  </div>
                )}

                {Array.isArray(llmComment) && llmComment.length > 0 && (
                  <div style={{
                    marginTop: 12,
                    background: '#fffdf8',
                    border: '1px solid #ebe3d5',
                    borderRadius: 12,
                    padding: 12
                  }}>
                    <div style={{ fontWeight: 900, marginBottom: 8 }}>Kısa AI Yorumu</div>
                    <ul style={{ margin: 0, paddingLeft: 18, color: '#1e231c', lineHeight: 1.5 }}>
                      {llmComment.slice(0, 6).map((b, idx) => (
                        <li key={idx}>{b}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
};

export default SellerAnalytics;

