import { Fragment, useCallback, useEffect, useState } from 'react';
import { Link, NavLink, useNavigate, useSearchParams } from 'react-router-dom';
import Logo from '../../components/Logo';
import SatisGrafigi from '../../components/SatisGrafigi';
import { API_URL } from '../../config';
import { clearSession, getSession } from '../../session';
import { BOS_RESIM, fiyat, kategoriAdi, sayi, tarih, kucukResim, resimHatasi } from '../../utils/katalog';
import '../seller/SellerDashboard.css';
import '../seller/SellerHome.css';
import '../seller/SellerPages.css';
import './AdminPanel.css';

const ic = (d) => <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{d}</svg>;
const SEKMELER = [
  ['Platform', [
    ['genel', 'Genel bakış', ic(<><rect x="3.5" y="3.5" width="7" height="8" rx="1.5" /><rect x="13.5" y="3.5" width="7" height="5" rx="1.5" /><rect x="13.5" y="11.5" width="7" height="9" rx="1.5" /><rect x="3.5" y="14.5" width="7" height="6" rx="1.5" /></>)],
    ['siparisler', 'Siparişler', ic(<><path d="M3 7h11v9H3zM14 10h4l3 3v3h-7" /><circle cx="7" cy="17.5" r="1.6" /><circle cx="17" cy="17.5" r="1.6" /></>)],
    ['urunler', 'Ürünler', ic(<><path d="m12 3 8 4v10l-8 4-8-4V7l8-4Z" /><path d="m4 7 8 4 8-4M12 11v10" /></>)],
    ['kuponlar', 'Kuponlar', ic(<><path d="M4 7h16v3a2 2 0 0 0 0 4v3H4v-3a2 2 0 0 0 0-4V7Z" /><path d="M10 9v6" strokeDasharray="1.5 2" /></>)],
  ]],
  ['Denetim', [
    ['yorumlar', 'Yorumlar', ic(<><path d="m12 3.5 2.5 5.2 5.6.7-4.1 3.9 1 5.6-5-2.7-5 2.7 1-5.6-4.1-3.9 5.6-.7L12 3.5Z" /></>)],
    ['sorular', 'Sorular', ic(<><path d="M4 5h16v11H9l-5 4V5Z" /><path d="M10 9a2 2 0 1 1 2.8 1.8c-.5.3-.8.7-.8 1.2M12 14h.01" /></>)],
  ]],
  ['Hesaplar', [
    ['basvurular', 'Mağaza başvuruları', ic(<><path d="M7 3.5h7l4 4v13H7z" /><path d="M14 3.5v4h4M10 13l2 2 3-4" /></>)],
    ['saticilar', 'Satıcılar', ic(<><path d="M4 9l1.5-4h13L20 9M4 9h16M4 9v10h16V9M9 19v-5h6v5" /></>)],
    ['musteriler', 'Müşteriler', ic(<><circle cx="9" cy="8" r="3.2" /><path d="M3.5 19c.9-3 3-4.6 5.5-4.6s4.6 1.6 5.5 4.6M16 5.2a3 3 0 0 1 0 5.6M18 14.6c1.4.6 2.3 2 2.7 4.4" /></>)],
  ]],
];
const HESAP_IKON = ic(<><circle cx="12" cy="8" r="3.5" /><path d="M5 20c1.2-3.6 4-5.5 7-5.5s5.8 1.9 7 5.5" /></>);
const TUM = Object.fromEntries(SEKMELER.flatMap(([, x]) => x).map(([k, l]) => [k, l]));
TUM.hesap = 'Hesabım';

const zaman = (d) => new Date(d).toLocaleString('tr-TR', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });

async function istek(method, path, body) {
  const r = await fetch(`${API_URL}${path}`, {
    method, headers: body ? { 'Content-Type': 'application/json' } : undefined, body: body ? JSON.stringify(body) : undefined,
  });
  const d = await r.json().catch(() => ({}));
  if (!r.ok || d.success === false) throw new Error(d.message || 'İşlem başarısız.');
  return d;
}

/* Sayfalı liste: arama + "daha fazla" */
function useListe(path, params) {
  const [items, setItems] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [state, setState] = useState('loading');
  const qs = new URLSearchParams(Object.entries(params).filter(([, v]) => v)).toString();
  const load = useCallback(async (p = 1) => {
    setState(p === 1 ? 'loading' : 'more');
    try {
      const d = await istek('GET', `${path}?${qs}&sayfa=${p}&limit=20`);
      setItems((x) => (p === 1 ? d.items : [...x, ...d.items]));
      setTotal(d.total); setPage(p); setState('ready');
    } catch { setState('error'); }
  }, [path, qs]);
  useEffect(() => { const t = setTimeout(() => load(1), 250); return () => clearTimeout(t); }, [load]);
  return { items, setItems, total, state, more: () => load(page + 1), reload: () => load(1) };
}

function Liste({ liste, bos, children }) {
  if (liste.state === 'loading') return <div className="sd-card sd-skel" />;
  if (liste.state === 'error') return <div className="sd-card sd-empty"><h3>Veriler alınamadı</h3><p>Sunucuya ulaşılamadı.</p><button type="button" className="sd-btn" onClick={liste.reload}>Tekrar dene</button></div>;
  if (!liste.items.length) return <div className="sd-card sd-empty"><h3>{bos}</h3></div>;
  return (
    <>
      {children}
      <div className="adm-more">
        <span className="sd-muted">{sayi(liste.items.length)} / {sayi(liste.total)} kayıt</span>
        {liste.items.length < liste.total && <button type="button" className="sd-btn sd-btn--ghost" disabled={liste.state === 'more'} onClick={liste.more}>{liste.state === 'more' ? 'Yükleniyor…' : 'Daha fazla göster'}</button>}
      </div>
    </>
  );
}

/* ------------------------- Yorum denetimi ------------------------- */
const yildiz = (n) => '★'.repeat(n) + '☆'.repeat(5 - n);
function Yorumlar({ notify }) {
  const [q, setQ] = useState('');
  const [puan, setPuan] = useState('');
  const liste = useListe('/api/admin/reviews', { q, puan });
  const kaldir = async (r) => {
    if (!window.confirm(`${r.FullName || 'Müşteri'} kullanıcısının yorumu kaldırılsın mı? Ürün puanı da güncellenir.`)) return;
    try {
      await istek('DELETE', `/api/admin/reviews/${r.ReviewID}`);
      liste.setItems((x) => x.filter((y) => y.ReviewID !== r.ReviewID));
      notify('Yorum kaldırıldı');
    } catch (e) { notify(e.message, 'err'); }
  };
  return (
    <>
      <div className="adm-tools">
        <div className="spx-tabs">{[['', 'Tümü'], ['1', '1 yıldız'], ['2', '2 yıldız'], ['3', '3'], ['4', '4'], ['5', '5']].map(([k, l]) => <button key={k} type="button" className={puan === k ? 'is-on' : ''} onClick={() => setPuan(k)}>{l}</button>)}</div>
        <input className="spx-search adm-search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Yorum, ürün, müşteri veya mağaza" />
      </div>
      <Liste liste={liste} bos="Yorum bulunamadı">
        <div className="sd-card adm-tablecard"><div className="sd-table-wrap">
          <table className="sd-table">
            <thead><tr><th>Ürün</th><th>Müşteri</th><th>Puan</th><th>Yorum</th><th>Tarih</th><th /></tr></thead>
            <tbody>{liste.items.map((r) => (
              <tr key={r.ReviewID}>
                <td><div className="sd-prod"><img src={kucukResim(r.ImageURL)} alt="" onError={(e) => resimHatasi(e, r.ImageURL)} /><div><Link to={`/product/${r.ProductID}`} target="_blank"><strong>{r.ProductName}</strong></Link><small>{r.StoreName}</small></div></div></td>
                <td>{r.FullName || '—'}<br /><small className="sd-muted">{r.Email}</small></td>
                <td className="adm-stars" title={`${r.Rating} / 5`}>{yildiz(r.Rating)}</td>
                <td className="adm-text">{r.Comment}</td>
                <td className="sd-muted">{tarih(r.CreatedAt)}</td>
                <td><button type="button" className="spx-ghost adm-danger" onClick={() => kaldir(r)}>Kaldır</button></td>
              </tr>
            ))}</tbody>
          </table>
        </div></div>
      </Liste>
    </>
  );
}

/* ------------------------- Soru denetimi ------------------------- */
function Sorular({ notify }) {
  const [q, setQ] = useState('');
  const [durum, setDurum] = useState('hepsi');
  const liste = useListe('/api/admin/questions', { q, durum });
  const soruSil = async (x) => {
    if (!window.confirm('Bu soru (ve varsa cevabı) kaldırılsın mı?')) return;
    try {
      await istek('DELETE', `/api/admin/questions/${x.QuestionID}`);
      liste.setItems((l) => l.filter((y) => y.QuestionID !== x.QuestionID));
      notify('Soru kaldırıldı');
    } catch (e) { notify(e.message, 'err'); }
  };
  const cevapSil = async (x) => {
    if (!window.confirm('Satıcının cevabı kaldırılsın mı? Soru satıcıya tekrar cevapsız olarak düşer.')) return;
    try {
      await istek('DELETE', `/api/admin/questions/${x.QuestionID}/answer`);
      liste.setItems((l) => (durum === 'cevapli' ? l.filter((y) => y.QuestionID !== x.QuestionID) : l.map((y) => (y.QuestionID === x.QuestionID ? { ...y, Answer: null } : y))));
      notify('Cevap kaldırıldı');
    } catch (e) { notify(e.message, 'err'); }
  };
  return (
    <>
      <div className="adm-tools">
        <div className="spx-tabs">{[['hepsi', 'Tümü'], ['cevapsiz', 'Cevap bekleyen'], ['cevapli', 'Cevaplanan']].map(([k, l]) => <button key={k} type="button" className={durum === k ? 'is-on' : ''} onClick={() => setDurum(k)}>{l}</button>)}</div>
        <input className="spx-search adm-search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Soru, cevap, ürün, müşteri veya mağaza" />
      </div>
      <Liste liste={liste} bos="Soru bulunamadı">
        <div className="sd-card adm-tablecard"><div className="sd-table-wrap">
          <table className="sd-table">
            <thead><tr><th>Ürün</th><th>Soran</th><th>Soru ve cevap</th><th>Tarih</th><th /></tr></thead>
            <tbody>{liste.items.map((x) => (
              <tr key={x.QuestionID}>
                <td><div className="sd-prod"><img src={kucukResim(x.ImageURL)} alt="" onError={(e) => resimHatasi(e, x.ImageURL)} /><div><Link to={`/product/${x.ProductID}`} target="_blank"><strong>{x.ProductName}</strong></Link><small>{x.StoreName}</small></div></div></td>
                <td>{x.FullName || '—'}<br /><small className="sd-muted">{x.Email}</small></td>
                <td className="adm-text"><b>S:</b> {x.Question}<br />{x.Answer ? <><b>C:</b> {x.Answer}</> : <span className="sd-muted">Cevap bekleniyor</span>}</td>
                <td className="sd-muted">{tarih(x.CreatedAt)}</td>
                <td className="adm-acts">
                  {x.Answer && <button type="button" className="spx-ghost" onClick={() => cevapSil(x)}>Cevabı kaldır</button>}
                  <button type="button" className="spx-ghost adm-danger" onClick={() => soruSil(x)}>Soruyu kaldır</button>
                </td>
              </tr>
            ))}</tbody>
          </table>
        </div></div>
      </Liste>
    </>
  );
}

/* ------------------------- Genel bakış ------------------------- */
function Genel({ git }) {
  const [d, setD] = useState(null);
  const [err, setErr] = useState(false);
  useEffect(() => { istek('GET', '/api/admin/overview').then(setD).catch(() => setErr(true)); }, []);
  if (err) return <div className="sd-card sd-empty"><h3>Özet alınamadı</h3><p>Sunucuya ulaşılamadı.</p></div>;
  if (!d) return <div className="sd-kpis">{Array.from({ length: 4 }).map((_, i) => <div key={i} className="sd-card sd-skel" />)}</div>;
  const s = d.sayac;
  const ciro14 = d.gunler.reduce((t, g) => t + g.ciro, 0);
  return (
    <>
      <section className="sd-kpis">
        <div className="sd-card sd-kpi sd-kpi--main"><span>Toplam satış</span><strong>{fiyat(s.Ciro)}</strong><small>{sayi(s.Siparis)} sipariş · bugün {sayi(s.BugunSiparis)}</small></div>
        <div className="sd-card sd-kpi"><span>Müşteri</span><strong>{sayi(s.Musteri)}</strong><small>Kayıtlı hesap</small></div>
        <div className="sd-card sd-kpi"><span>Aktif satıcı</span><strong>{sayi(s.Satici)}</strong><small>{sayi(s.Bekleyen)} başvuru bekliyor</small></div>
        <div className="sd-card sd-kpi"><span>Satıştaki ürün</span><strong>{sayi(s.Urun)}</strong><small>Tüm mağazalar</small></div>
      </section>
      <section className="sd-todo">
        <button type="button" className={`sd-card sd-task ${s.Bekleyen ? 'is-hot' : ''}`} onClick={() => git('basvurular')}><b>{sayi(s.Bekleyen)}</b><span>Onay bekleyen mağaza</span></button>
        <button type="button" className="sd-card sd-task" onClick={() => git('siparisler')}><b>{sayi(d.durumlar['Hazırlanıyor'] || 0)}</b><span>Hazırlanan ürün</span></button>
        <button type="button" className="sd-card sd-task" onClick={() => git('siparisler')}><b>{sayi(d.durumlar['Kargoya Verildi'] || 0)}</b><span>Kargodaki ürün</span></button>
        <div className={`sd-card sd-task ${s.CevapsizSoru ? 'is-warn' : ''}`}><b>{sayi(s.CevapsizSoru)}</b><span>Satıcı cevabı bekleyen soru</span></div>
      </section>
      <div className="sd-grid">
        <section className="sd-card sd-panel">
          <div className="sd-panel__head"><h2>Platform satışları</h2><span className="sd-muted">Son 14 gün · {fiyat(ciro14)}</span></div>
          {ciro14 > 0 ? <SatisGrafigi gunler={d.gunler} /> : <div className="sd-empty sd-empty--soft"><p>Son 14 günde sipariş yok.</p></div>}
        </section>
        <section className="sd-card sd-panel">
          <div className="sd-panel__head"><h2>En çok satan mağazalar</h2><button type="button" className="sd-link adm-linkbtn" onClick={() => git('saticilar')}>Tümü</button></div>
          {d.enIyiSaticilar.length === 0 ? <p className="sd-muted sd-none">Henüz satış yok.</p> : (
            <ol className="adm-rank">
              {d.enIyiSaticilar.map((x, i) => (
                <li key={x.SellerID}><b>{i + 1}</b><div><strong>{x.StoreName}</strong><small>{sayi(x.Siparis)} sipariş</small></div><span>{fiyat(x.Ciro)}</span></li>
              ))}
            </ol>
          )}
        </section>
        <section className="sd-card sd-panel sd-panel--wide">
          <div className="sd-panel__head"><h2>Son siparişler</h2><button type="button" className="sd-link adm-linkbtn" onClick={() => git('siparisler')}>Tüm siparişler</button></div>
          <div className="sd-table-wrap">
            <table className="sd-table">
              <thead><tr><th>Sipariş</th><th>Müşteri</th><th>Tarih</th><th>Kalem</th><th>Kupon</th><th>Tutar</th></tr></thead>
              <tbody>{d.sonSiparisler.map((o) => (
                <tr key={o.OrderID}><td>#{o.OrderID}</td><td>{o.FullName}</td><td>{zaman(o.OrderDate)}</td><td>{o.Kalem}</td><td>{o.CouponCode || '—'}</td><td className="sd-num">{fiyat(o.TotalAmount)}</td></tr>
              ))}</tbody>
            </table>
          </div>
        </section>
      </div>
    </>
  );
}

/* ------------------------- Başvurular ------------------------- */
function Basvurular({ notify }) {
  const liste = useListe('/api/admin/sellers', { durum: 'bekleyen' });
  const islem = async (s, onay) => {
    try {
      if (onay) await istek('PUT', `/api/admin/sellers/${s.SellerID}/status`, { active: true });
      else {
        if (!window.confirm(`“${s.StoreName}” başvurusu reddedilsin mi? Bu işlem geri alınamaz.`)) return;
        await istek('DELETE', `/api/admin/sellers/${s.SellerID}`);
      }
      liste.setItems((x) => x.filter((y) => y.SellerID !== s.SellerID));
      notify(onay ? `${s.StoreName} onaylandı, artık giriş yapabilir` : 'Başvuru reddedildi');
    } catch (e) { notify(e.message, 'err'); }
  };
  return (
    <Liste liste={liste} bos="Onay bekleyen başvuru yok">
      <div className="adm-apps">
        {liste.items.map((s) => (
          <article key={s.SellerID} className="sd-card adm-app">
            <div className="adm-app__head"><span className="adm-avatar">{(s.StoreName || 'M')[0]}</span><div><strong>{s.StoreName}</strong><small>@{s.Username}</small></div></div>
            <dl>
              <div><dt>E-posta</dt><dd>{s.Email}</dd></div>
              <div><dt>Telefon</dt><dd>{s.PhoneNumber || '—'}</dd></div>
              <div><dt>Şehir</dt><dd>{s.City || '—'}</dd></div>
              <div><dt>Vergi / T.C. no</dt><dd>{s.TaxNumber || '—'}</dd></div>
            </dl>
            <div className="adm-app__acts">
              <button type="button" className="sd-btn" onClick={() => islem(s, true)}>Onayla</button>
              <button type="button" className="spx-ghost" onClick={() => islem(s, false)}>Reddet</button>
            </div>
          </article>
        ))}
      </div>
    </Liste>
  );
}

/* ------------------------- Satıcılar ------------------------- */
function Saticilar({ notify }) {
  const [q, setQ] = useState('');
  const [durum, setDurum] = useState('hepsi');
  const liste = useListe('/api/admin/sellers', { q, durum });
  const degistir = async (s) => {
    const aktif = !s.IsActive;
    if (!aktif && !window.confirm(`“${s.StoreName}” askıya alınsın mı? Satıcı panele giriş yapamaz.`)) return;
    try {
      await istek('PUT', `/api/admin/sellers/${s.SellerID}/status`, { active: aktif });
      liste.setItems((x) => x.map((y) => (y.SellerID === s.SellerID ? { ...y, IsActive: aktif } : y)));
      notify(aktif ? 'Mağaza aktifleştirildi' : 'Mağaza askıya alındı');
    } catch (e) { notify(e.message, 'err'); }
  };
  return (
    <>
      <div className="adm-tools">
        <div className="spx-tabs">{[['hepsi', 'Tümü'], ['aktif', 'Aktif'], ['bekleyen', 'Pasif / bekleyen']].map(([k, l]) => <button key={k} type="button" className={durum === k ? 'is-on' : ''} onClick={() => setDurum(k)}>{l}</button>)}</div>
        <input className="spx-search adm-search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Mağaza, e-posta veya kullanıcı adı" />
      </div>
      <Liste liste={liste} bos="Satıcı bulunamadı">
        <div className="sd-card adm-tablecard"><div className="sd-table-wrap">
          <table className="sd-table">
            <thead><tr><th>Mağaza</th><th>İletişim</th><th>Şehir</th><th>Ürün</th><th>Toplam kazanç</th><th>Cüzdan</th><th>Durum</th><th /></tr></thead>
            <tbody>{liste.items.map((s) => (
              <tr key={s.SellerID}>
                <td><strong>{s.StoreName}</strong><br /><small className="sd-muted">@{s.Username}</small></td>
                <td>{s.Email}<br /><small className="sd-muted">{s.PhoneNumber || ''}</small></td>
                <td>{s.City || '—'}</td>
                <td>{sayi(s.UrunSayisi)}</td>
                <td className="sd-num">{fiyat(s.Earnings)}</td>
                <td className="sd-num">{fiyat(s.Wallet)}</td>
                <td><span className={`sd-status ${s.IsActive ? 'is-done' : 'is-cancel'}`}>{s.IsActive ? 'Aktif' : 'Pasif'}</span></td>
                <td><button type="button" className={s.IsActive ? 'spx-ghost' : 'sd-btn'} onClick={() => degistir(s)}>{s.IsActive ? 'Askıya al' : 'Aktifleştir'}</button></td>
              </tr>
            ))}</tbody>
          </table>
        </div></div>
      </Liste>
    </>
  );
}

/* ------------------------- Müşteriler ------------------------- */
function Musteriler({ notify }) {
  const [q, setQ] = useState('');
  const liste = useListe('/api/admin/users', { q });
  const degistir = async (u) => {
    const aktif = !u.IsActive;
    if (!aktif && !window.confirm(`${u.FullName} hesabı askıya alınsın mı? Giriş yapamaz.`)) return;
    try {
      await istek('PUT', `/api/admin/users/${u.UserID}/status`, { active: aktif });
      liste.setItems((x) => x.map((y) => (y.UserID === u.UserID ? { ...y, IsActive: aktif } : y)));
      notify(aktif ? 'Hesap aktifleştirildi' : 'Hesap askıya alındı');
    } catch (e) { notify(e.message, 'err'); }
  };
  return (
    <>
      <div className="adm-tools"><input className="spx-search adm-search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Ad, e-posta, kullanıcı adı veya telefon" /></div>
      <Liste liste={liste} bos="Müşteri bulunamadı">
        <div className="sd-card adm-tablecard"><div className="sd-table-wrap">
          <table className="sd-table">
            <thead><tr><th>Müşteri</th><th>E-posta</th><th>Telefon</th><th>Sipariş</th><th>Harcama</th><th>Durum</th><th /></tr></thead>
            <tbody>{liste.items.map((u) => (
              <tr key={u.UserID}>
                <td><strong>{u.FullName}</strong><br /><small className="sd-muted">@{u.Username}</small></td>
                <td>{u.Email}</td><td>{u.PhoneNumber || '—'}</td><td>{sayi(u.SiparisSayisi)}</td>
                <td className="sd-num">{fiyat(u.Harcama)}</td>
                <td><span className={`sd-status ${u.IsActive ? 'is-done' : 'is-cancel'}`}>{u.IsActive ? 'Aktif' : 'Askıda'}</span></td>
                <td><button type="button" className={u.IsActive ? 'spx-ghost' : 'sd-btn'} onClick={() => degistir(u)}>{u.IsActive ? 'Askıya al' : 'Aktifleştir'}</button></td>
              </tr>
            ))}</tbody>
          </table>
        </div></div>
      </Liste>
    </>
  );
}

/* ------------------------- Ürünler ------------------------- */
function Urunler({ notify }) {
  const [q, setQ] = useState('');
  const [durum, setDurum] = useState('aktif');
  const liste = useListe('/api/admin/products', { q, durum });
  const degistir = async (p) => {
    const aktif = !p.IsActive;
    try {
      await istek('PUT', `/api/admin/products/${p.ProductID}/status`, { active: aktif });
      liste.setItems((x) => (durum === 'hepsi' ? x.map((y) => (y.ProductID === p.ProductID ? { ...y, IsActive: aktif } : y)) : x.filter((y) => y.ProductID !== p.ProductID)));
      notify(aktif ? 'Ürün yayına alındı' : 'Ürün yayından kaldırıldı');
    } catch (e) { notify(e.message, 'err'); }
  };
  return (
    <>
      <div className="adm-tools">
        <div className="spx-tabs">{[['aktif', 'Yayında'], ['azstok', 'Stoğu azalan'], ['pasif', 'Yayından kaldırılan'], ['hepsi', 'Tümü']].map(([k, l]) => <button key={k} type="button" className={durum === k ? 'is-on' : ''} onClick={() => setDurum(k)}>{l}</button>)}</div>
        <input className="spx-search adm-search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Ürün adı, kategori, mağaza veya ürün no" />
      </div>
      <Liste liste={liste} bos="Ürün bulunamadı">
        <div className="sd-card adm-tablecard"><div className="sd-table-wrap">
          <table className="sd-table">
            <thead><tr><th>Ürün</th><th>Mağaza</th><th>Kategori</th><th>Fiyat</th><th>Stok</th><th>Puan</th><th /></tr></thead>
            <tbody>{liste.items.map((p) => (
              <tr key={p.ProductID} className={p.IsActive ? '' : 'adm-off'}>
                <td><div className="sd-prod"><img src={kucukResim(p.ImageURL)} alt="" onError={(e) => resimHatasi(e, p.ImageURL)} /><div><Link to={`/product/${p.ProductID}`} target="_blank"><strong>{p.ProductName}</strong></Link><small>#{p.ProductID}</small></div></div></td>
                <td>{p.StoreName}</td><td>{kategoriAdi(p.Category)}</td>
                <td className="sd-num">{fiyat(p.Price)}</td>
                <td><span className={`sd-stock ${p.Stock < 1 ? 'is-out' : p.Stock < 10 ? '' : 'adm-ok'}`}>{p.Stock < 1 ? 'Tükendi' : sayi(p.Stock)}</span></td>
                <td>{p.Rating ? Number(p.Rating).toFixed(1) : '—'} <small className="sd-muted">({sayi(p.ReviewCount || 0)})</small></td>
                <td><button type="button" className={p.IsActive ? 'spx-ghost' : 'sd-btn'} onClick={() => degistir(p)}>{p.IsActive ? 'Yayından kaldır' : 'Yayına al'}</button></td>
              </tr>
            ))}</tbody>
          </table>
        </div></div>
      </Liste>
    </>
  );
}

/* ------------------------- Siparişler ------------------------- */
function Siparisler() {
  const [q, setQ] = useState('');
  const [acik, setAcik] = useState(null);
  const liste = useListe('/api/admin/orders', { q });
  const durum = (o) => (o.Iptal === o.Kalem ? ['İptal', 'is-cancel'] : o.Teslim === o.Kalem ? ['Teslim edildi', 'is-done'] : o.Kargo ? ['Kargoda', 'is-ship'] : o.Iptal ? ['Kısmi iptal', 'is-cancel'] : ['Hazırlanıyor', 'is-prep']);
  return (
    <>
      <div className="adm-tools"><input className="spx-search adm-search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Sipariş no, müşteri adı veya e-posta" /></div>
      <Liste liste={liste} bos="Sipariş bulunamadı">
        <div className="sd-card adm-tablecard"><div className="sd-table-wrap">
          <table className="sd-table">
            <thead><tr><th>Sipariş</th><th>Müşteri</th><th>Tarih</th><th>Kalem</th><th>Kupon</th><th>Tutar</th><th>Durum</th></tr></thead>
            <tbody>{liste.items.map((o) => {
              const [l, c] = durum(o);
              return (
                <Fragment key={o.OrderID}>
                  <tr className="adm-click" onClick={() => setAcik(acik === o.OrderID ? null : o.OrderID)}>
                    <td><strong>#{o.OrderID}</strong></td><td>{o.FullName}<br /><small className="sd-muted">{o.Email}</small></td>
                    <td>{zaman(o.OrderDate)}</td><td>{o.Kalem}</td><td>{o.CouponCode || '—'}</td>
                    <td className="sd-num">{fiyat(o.TotalAmount)}</td><td><span className={`sd-status ${c}`}>{l}</span></td>
                  </tr>
                  {acik === o.OrderID && (
                    <tr className="adm-detail"><td colSpan={7}>
                      <div><b>Teslimat:</b> {o.ShippingAddress || 'Kayıtlı değil (eski sipariş)'}</div>
                      <div><b>Ürünler:</b> {o.Subtotal != null ? fiyat(o.Subtotal) : '—'} · <b>İndirim:</b> {o.DiscountAmount ? `−${fiyat(o.DiscountAmount)}` : '—'} · <b>Kargo:</b> {o.ShippingFee != null ? (Number(o.ShippingFee) ? fiyat(o.ShippingFee) : 'Ücretsiz') : '—'}</div>
                    </td></tr>
                  )}
                </Fragment>
              );
            })}</tbody>
          </table>
        </div></div>
      </Liste>
    </>
  );
}

/* ------------------------- Kuponlar ------------------------- */
const BOS_KUPON = { code: '', title: '', description: '', type: 'percent', value: '', maxDiscount: '', minAmount: '', perUserLimit: '1', expiresAt: '' };
function Kuponlar({ notify }) {
  const [list, setList] = useState(null);
  const [f, setF] = useState(BOS_KUPON);
  const [acik, setAcik] = useState(false);
  const load = () => istek('GET', '/api/admin/coupons').then(setList).catch(() => setList([]));
  useEffect(() => { load(); }, []);
  const kaydet = async (e) => {
    e.preventDefault();
    try { await istek('POST', '/api/admin/coupons', f); notify('Kupon oluşturuldu'); setF(BOS_KUPON); setAcik(false); load(); }
    catch (er) { notify(er.message, 'err'); }
  };
  const degistir = async (c) => {
    try { await istek('PUT', `/api/admin/coupons/${c.CouponID}/status`, { active: !c.IsActive }); setList((x) => x.map((y) => (y.CouponID === c.CouponID ? { ...y, IsActive: !c.IsActive } : y))); }
    catch (e) { notify(e.message, 'err'); }
  };
  const set = (e) => setF({ ...f, [e.target.name]: e.target.name === 'code' ? e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '') : e.target.value });
  const deger = (c) => (c.DiscountType === 'percent' ? `%${Number(c.DiscountValue)}` : c.DiscountType === 'amount' ? fiyat(c.DiscountValue) : 'Kargo bedava');
  return (
    <>
      <div className="adm-tools"><span className="sd-muted">Kuponlar müşterilerin Hesabım → Kuponlarım sayfasında görünür.</span><button type="button" className="sd-btn" onClick={() => setAcik((a) => !a)}>{acik ? 'Vazgeç' : '+ Yeni kupon'}</button></div>
      {acik && (
        <form className="sd-card adm-form" onSubmit={kaydet}>
          <label><span>Kod</span><input name="code" value={f.code} onChange={set} placeholder="ÖR. BAHAR20" required /></label>
          <label><span>Başlık</span><input name="title" value={f.title} onChange={set} placeholder="Bahar indirimi" required /></label>
          <label className="adm-form__wide"><span>Açıklama</span><input name="description" value={f.description} onChange={set} placeholder="Müşterinin göreceği kısa açıklama" /></label>
          <label><span>Tür</span><select name="type" value={f.type} onChange={set}><option value="percent">Yüzde indirim</option><option value="amount">Tutar indirim (TL)</option><option value="shipping">Kargo bedava</option></select></label>
          {f.type !== 'shipping' && <label><span>{f.type === 'percent' ? 'Yüzde (%)' : 'Tutar (TL)'}</span><input name="value" type="number" min="1" value={f.value} onChange={set} required /></label>}
          {f.type === 'percent' && <label><span>En fazla indirim (TL)</span><input name="maxDiscount" type="number" min="0" value={f.maxDiscount} onChange={set} placeholder="Sınırsız" /></label>}
          <label><span>En az sepet (TL)</span><input name="minAmount" type="number" min="0" value={f.minAmount} onChange={set} placeholder="0" /></label>
          <label><span>Kişi başı kullanım</span><input name="perUserLimit" type="number" min="1" value={f.perUserLimit} onChange={set} /></label>
          <label><span>Son gün</span><input name="expiresAt" type="date" value={f.expiresAt} onChange={set} /></label>
          <div className="adm-form__wide adm-form__foot"><button type="submit" className="sd-btn">Kuponu oluştur</button></div>
        </form>
      )}
      {!list ? <div className="sd-card sd-skel" /> : (
        <div className="sd-card adm-tablecard"><div className="sd-table-wrap">
          <table className="sd-table">
            <thead><tr><th>Kod</th><th>Başlık</th><th>İndirim</th><th>Şart</th><th>Son gün</th><th>Kullanım</th><th>Verilen indirim</th><th>Durum</th><th /></tr></thead>
            <tbody>{list.map((c) => (
              <tr key={c.CouponID} className={c.IsActive ? '' : 'adm-off'}>
                <td><strong className="adm-code">{c.Code}</strong></td><td>{c.Title}</td><td>{deger(c)}{c.MaxDiscount ? <small className="sd-muted"> (en fazla {fiyat(c.MaxDiscount)})</small> : null}</td>
                <td>{Number(c.MinAmount) ? `${fiyat(c.MinAmount)} üzeri` : '—'}<br /><small className="sd-muted">kişi başı {c.PerUserLimit}</small></td>
                <td>{c.ExpiresAt ? tarih(c.ExpiresAt) : 'Süresiz'}</td><td>{sayi(c.Kullanim)}</td><td className="sd-num">{fiyat(c.ToplamIndirim)}</td>
                <td><span className={`sd-status ${c.IsActive ? 'is-done' : 'is-cancel'}`}>{c.IsActive ? 'Aktif' : 'Kapalı'}</span></td>
                <td><button type="button" className={c.IsActive ? 'spx-ghost' : 'sd-btn'} onClick={() => degistir(c)}>{c.IsActive ? 'Kapat' : 'Aç'}</button></td>
              </tr>
            ))}</tbody>
          </table>
        </div></div>
      )}
    </>
  );
}

/* ------------------------- Hesabım ------------------------- */
function Hesap({ admin, notify }) {
  const [f, setF] = useState({ eski: '', yeni: '', tekrar: '' });
  const kaydet = async (e) => {
    e.preventDefault();
    if (f.yeni !== f.tekrar) return notify('Yeni şifreler aynı değil.', 'err');
    try { await istek('PUT', '/api/admin/password', { currentPassword: f.eski, newPassword: f.yeni }); notify('Şifren güncellendi'); setF({ eski: '', yeni: '', tekrar: '' }); }
    catch (er) { notify(er.message, 'err'); }
  };
  return (
    <div className="adm-account">
      <div className="sd-card adm-me"><span className="adm-avatar adm-avatar--lg">{(admin?.FullName || 'Y')[0]}</span><div><strong>{admin?.FullName}</strong><small>{admin?.Email}</small></div></div>
      <form className="sd-card adm-form adm-form--narrow" onSubmit={kaydet}>
        <h2>Şifre değiştir</h2>
        <p className="sd-muted">Varsayılan şifreyle kurulduysa ilk iş olarak değiştir. En az 8 karakter, harf ve rakam.</p>
        <label className="adm-form__wide"><span>Mevcut şifre</span><input type="password" value={f.eski} onChange={(e) => setF({ ...f, eski: e.target.value })} autoComplete="current-password" required /></label>
        <label className="adm-form__wide"><span>Yeni şifre</span><input type="password" value={f.yeni} onChange={(e) => setF({ ...f, yeni: e.target.value })} autoComplete="new-password" required /></label>
        <label className="adm-form__wide"><span>Yeni şifre (tekrar)</span><input type="password" value={f.tekrar} onChange={(e) => setF({ ...f, tekrar: e.target.value })} autoComplete="new-password" required /></label>
        <div className="adm-form__wide adm-form__foot"><button type="submit" className="sd-btn">Şifreyi güncelle</button></div>
      </form>
    </div>
  );
}

/* ------------------------- Sayfa ------------------------- */
export default function AdminDashboard() {
  const navigate = useNavigate();
  const admin = getSession('admin');
  const [params, setParams] = useSearchParams();
  const sekme = TUM[params.get('sekme')] ? params.get('sekme') : 'genel';
  const [menu, setMenu] = useState(false);
  const [toast, setToast] = useState(null);
  const notify = (text, type = 'ok') => { setToast({ text, type }); setTimeout(() => setToast(null), 2800); };
  const git = (k) => { setParams({ sekme: k }); setMenu(false); window.scrollTo(0, 0); };

  useEffect(() => { document.title = `${TUM[sekme]} · Yönetim · E-GİYİM`; }, [sekme]);
  const cikis = () => { clearSession('admin'); navigate('/admin/login', { replace: true }); };

  return (
    <div className="dashboard-container adm">
      <button type="button" className="sp-burger" onClick={() => setMenu(true)} aria-label="Menüyü aç">{ic(<path d="M4 7h16M4 12h16M4 17h16" />)}</button>
      {menu && <div className="sp-scrim" onClick={() => setMenu(false)} />}
      <aside className={`sidebar sp-sidebar adm-sidebar ${menu ? 'is-open' : ''}`}>
        <button type="button" className="sp-sidebar__logo adm-logo" onClick={() => git('genel')}><Logo tagline="Yönetim" inverse /></button>
        <nav className="sp-nav">
          {SEKMELER.map(([g, items]) => (
            <div key={g} className="sp-nav__group">
              <p>{g}</p>
              {items.map(([k, l, icon]) => (
                <button key={k} type="button" className={`menu-item ${sekme === k ? 'active' : ''}`} onClick={() => git(k)}>{icon}<span>{l}</span></button>
              ))}
            </div>
          ))}
        </nav>
        <div className="sp-sidebar__foot">
          <button type="button" className={`menu-item ${sekme === 'hesap' ? 'active' : ''}`} onClick={() => git('hesap')}>{HESAP_IKON}<span>{admin?.FullName || 'Hesabım'}</span></button>
          <NavLink to="/home" className="menu-item">{ic(<path d="M5 8h14l-1 12H6L5 8Zm4 0V6.5a3 3 0 0 1 6 0V8" />)}<span>Mağazayı görüntüle</span></NavLink>
          <Link to="/" className="menu-item">{ic(<path d="M15 6l-6 6 6 6" />)}<span>Giriş seçimine dön</span></Link>
          <button type="button" className="menu-item sp-out" onClick={cikis}>{ic(<path d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3M10 16l-4-4 4-4M6 12h10" />)}<span>Çıkış yap</span></button>
        </div>
      </aside>

      <main className="main-content sd spx">
        {toast && <div className={`spx-toast spx-toast--${toast.type}`} role="status">{toast.text}</div>}
        <div className="sd-head">
          <div>
            <p className="sd-date">{sekme === 'genel' ? new Date().toLocaleDateString('tr-TR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }) : 'Yönetim paneli'}</p>
            <h1>{sekme === 'genel' ? <>Merhaba, <em>{!admin?.FullName || admin.FullName === 'Site Yöneticisi' ? 'Yönetici' : admin.FullName.split(' ')[0]}</em></> : TUM[sekme]}</h1>
          </div>
        </div>
        {sekme === 'genel' && <Genel git={git} />}
        {sekme === 'basvurular' && <Basvurular notify={notify} />}
        {sekme === 'saticilar' && <Saticilar notify={notify} />}
        {sekme === 'musteriler' && <Musteriler notify={notify} />}
        {sekme === 'urunler' && <Urunler notify={notify} />}
        {sekme === 'siparisler' && <Siparisler />}
        {sekme === 'kuponlar' && <Kuponlar notify={notify} />}
        {sekme === 'yorumlar' && <Yorumlar notify={notify} />}
        {sekme === 'sorular' && <Sorular notify={notify} />}
        {sekme === 'hesap' && <Hesap admin={admin} notify={notify} />}
      </main>
    </div>
  );
}
