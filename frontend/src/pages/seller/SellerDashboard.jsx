import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import SellerSidebar from './components/SellerSidebar';
import { API_URL } from '../../config';
import { getSession } from '../../session';
import { BOS_RESIM, fiyat, sayi, tarih, kucukResim, resimHatasi } from '../../utils/katalog';
import SatisGrafigi from '../../components/SatisGrafigi';
import './SellerDashboard.css';
import './SellerHome.css';

const selam = () => {
  const s = new Date().getHours();
  return s < 6 ? 'İyi geceler' : s < 12 ? 'Günaydın' : s < 18 ? 'İyi günler' : 'İyi akşamlar';
};
const durumSinifi = (s) => {
  const x = String(s || '').toLowerCase();
  if (x.includes('iptal')) return 'is-cancel';
  if (x.includes('teslim')) return 'is-done';
  if (x.includes('kargo')) return 'is-ship';
  return 'is-prep';
};

export default function SellerDashboard() {
  const seller = getSession('seller');
  const [d, setD] = useState(null);
  const [state, setState] = useState('loading');

  const load = () => {
    setState('loading');
    fetch(`${API_URL}/api/seller/overview/${seller.SellerID}`)
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((x) => { setD(x); setState('ready'); })
      .catch(() => setState('error'));
  };
  useEffect(() => { document.title = 'Satıcı Paneli · E-GİYİM'; load(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const ciro14 = d ? d.gunler.reduce((t, g) => t + g.ciro, 0) : 0;
  const siparis14 = d ? d.gunler.reduce((t, g) => t + g.siparis, 0) : 0;
  const hazirlanacak = d ? (d.durumlar['Hazırlanıyor'] || 0) : 0;
  const kargoda = d ? (d.durumlar['Kargoya Verildi'] || 0) : 0;

  return (
    <div className="dashboard-container">
      <SellerSidebar activePage="dashboard" />
      <main className="main-content sd">
        <div className="sd-head">
          <div>
            <p className="sd-date">{new Date().toLocaleDateString('tr-TR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</p>
            <h1>{selam()}, <em>{d?.magaza || seller?.StoreName}</em></h1>
          </div>
          <div className="sd-head__acts">
            <Link to="/seller/products" className="sd-btn sd-btn--ghost">Ürünlerim</Link>
            <Link to="/seller/add-product" className="sd-btn">+ Yeni ürün ekle</Link>
          </div>
        </div>

        {state === 'error' && (
          <div className="sd-card sd-empty"><h3>Özet bilgileri alınamadı</h3><p>Sunucuya ulaşılamadı.</p><button type="button" className="sd-btn" onClick={load}>Tekrar dene</button></div>
        )}
        {state === 'loading' && <div className="sd-kpis">{Array.from({ length: 4 }).map((_, i) => <div key={i} className="sd-card sd-skel" />)}</div>}

        {state === 'ready' && d && (
          <>
            {/* Göstergeler */}
            <section className="sd-kpis">
              <div className="sd-card sd-kpi sd-kpi--main">
                <span>Son 14 gün satış</span>
                <strong>{fiyat(ciro14)}</strong>
                <small>{sayi(siparis14)} sipariş</small>
              </div>
              <div className="sd-card sd-kpi">
                <span>Cüzdan bakiyesi</span>
                <strong>{fiyat(d.cuzdan)}</strong>
                <small>Toplam kazanç {fiyat(d.toplamKazanc)}</small>
              </div>
              <div className="sd-card sd-kpi">
                <span>Mağaza puanı</span>
                <strong>{d.puan.yorum ? Number(d.puan.ortalama).toFixed(1) : '—'}<em>/5</em></strong>
                <small>{sayi(d.puan.yorum)} değerlendirme</small>
              </div>
              <div className="sd-card sd-kpi">
                <span>Satıştaki ürün</span>
                <strong>{sayi(d.urun.aktif)}</strong>
                <small>Toplam {sayi(d.urun.toplam)} ürün</small>
              </div>
            </section>

            {/* Bekleyen işler */}
            <section className="sd-todo">
              <Link to="/seller/orders" className={`sd-card sd-task ${hazirlanacak ? 'is-hot' : ''}`}>
                <b>{sayi(hazirlanacak)}</b><span>Hazırlanacak ürün</span>
              </Link>
              <Link to="/seller/orders" className="sd-card sd-task">
                <b>{sayi(kargoda)}</b><span>Kargoda</span>
              </Link>
              <Link to="/seller/messages" className={`sd-card sd-task ${d.bekleyenSoruSayisi ? 'is-hot' : ''}`}>
                <b>{sayi(d.bekleyenSoruSayisi)}</b><span>Cevap bekleyen soru</span>
              </Link>
              <Link to="/seller/products" className={`sd-card sd-task ${d.urun.azStok ? 'is-warn' : ''}`}>
                <b>{sayi(d.urun.azStok)}</b><span>Stoğu azalan ürün{d.urun.tukenen ? ` · ${d.urun.tukenen} tükendi` : ''}</span>
              </Link>
            </section>

            <div className="sd-grid">
              {/* Grafik */}
              <section className="sd-card sd-panel sd-panel--chart">
                <div className="sd-panel__head">
                  <h2>Satışlar</h2>
                  <span className="sd-muted">Son 14 gün · iptaller hariç</span>
                </div>
                {ciro14 > 0 ? <SatisGrafigi gunler={d.gunler} /> : (
                  <div className="sd-empty sd-empty--soft"><p>Son 14 günde satış yok. Ürünlerini güncel tutmak ve sorulara hızlı cevap vermek satışları artırır.</p></div>
                )}
              </section>

              {/* Cevap bekleyen sorular */}
              <section className="sd-card sd-panel">
                <div className="sd-panel__head">
                  <h2>Cevap bekleyen sorular</h2>
                  <Link to="/seller/messages" className="sd-link">Tümü</Link>
                </div>
                {d.bekleyenSorular.length === 0 ? <p className="sd-muted sd-none">Bekleyen soru yok, harika!</p> : (
                  <ul className="sd-list">
                    {d.bekleyenSorular.map((q) => (
                      <li key={q.QuestionID}>
                        <img src={kucukResim(q.ImageURL)} alt="" onError={(e) => resimHatasi(e, q.ImageURL)} />
                        <div><p className="sd-q">“{q.Question}”</p><small>{q.FullName} · {q.ProductName}</small></div>
                      </li>
                    ))}
                  </ul>
                )}
              </section>

              {/* Son siparişler */}
              <section className="sd-card sd-panel sd-panel--wide">
                <div className="sd-panel__head">
                  <h2>Son siparişler</h2>
                  <Link to="/seller/orders" className="sd-link">Tüm siparişler</Link>
                </div>
                {d.sonSiparisler.length === 0 ? <p className="sd-muted sd-none">Henüz sipariş yok.</p> : (
                  <div className="sd-table-wrap">
                    <table className="sd-table">
                      <thead><tr><th>Ürün</th><th>Müşteri</th><th>Tarih</th><th>Adet</th><th>Tutar</th><th>Durum</th></tr></thead>
                      <tbody>
                        {d.sonSiparisler.map((o) => (
                          <tr key={`${o.OrderID}-${o.ProductID}-${o.Size}`}>
                            <td>
                              <div className="sd-prod">
                                <img src={kucukResim(o.ImageURL)} alt="" onError={(e) => resimHatasi(e, o.ImageURL)} />
                                <div><strong>{o.ProductName}</strong><small>#{o.OrderID} · Beden {o.Size}</small></div>
                              </div>
                            </td>
                            <td>{o.FullName}</td>
                            <td>{tarih(o.OrderDate)}</td>
                            <td>{o.Quantity}</td>
                            <td className="sd-num">{fiyat(o.Quantity * o.UnitPrice)}</td>
                            <td><span className={`sd-status ${durumSinifi(o.Durum)}`}>{o.Durum || 'Hazırlanıyor'}</span></td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>

              {/* Stoğu azalanlar */}
              <section className="sd-card sd-panel">
                <div className="sd-panel__head">
                  <h2>Stoğu azalanlar</h2>
                  <Link to="/seller/products" className="sd-link">Ürünler</Link>
                </div>
                {d.azStokUrunler.length === 0 ? <p className="sd-muted sd-none">Tüm ürünlerin stoğu yeterli.</p> : (
                  <ul className="sd-list">
                    {d.azStokUrunler.map((p) => (
                      <li key={p.ProductID}>
                        <img src={kucukResim(p.ImageURL)} alt="" onError={(e) => resimHatasi(e, p.ImageURL)} />
                        <div><p>{p.ProductName}</p><small>{fiyat(p.Price)}</small></div>
                        <span className={`sd-stock ${p.Stock < 1 ? 'is-out' : ''}`}>{p.Stock < 1 ? 'Tükendi' : `${p.Stock} adet`}</span>
                        <Link to={`/seller/edit-product/${p.ProductID}`} className="sd-link">Düzenle</Link>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            </div>
          </>
        )}
      </main>
    </div>
  );
}
