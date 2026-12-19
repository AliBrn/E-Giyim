import { useCallback, useEffect, useMemo, useState } from 'react';
import SellerSidebar from './components/SellerSidebar';
import { API_URL } from '../../config';
import { getSession } from '../../session';
import { BOS_RESIM, fiyat, sayi, kucukResim, resimHatasi } from '../../utils/katalog';
import './SellerDashboard.css';
import './SellerHome.css';
import './SellerPages.css';

const SEKMELER = [
  ['hepsi', 'Tümü'],
  ['hazir', 'Hazırlanacak'],
  ['kargo', 'Kargoda'],
  ['teslim', 'Teslim edildi'],
  ['iptal', 'İptal'],
];
const grup = (s) => {
  const x = String(s || '').toLowerCase();
  if (x.includes('iptal')) return 'iptal';
  if (x.includes('teslim')) return 'teslim';
  if (x.includes('kargo')) return 'kargo';
  return 'hazir';
};
const durumSinifi = { hazir: 'is-prep', kargo: 'is-ship', teslim: 'is-done', iptal: 'is-cancel' };
const zaman = (d) => new Date(d).toLocaleString('tr-TR', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });

export default function SellerOrders() {
  const seller = getSession('seller');
  const [rows, setRows] = useState([]);
  const [state, setState] = useState('loading');
  const [sekme, setSekme] = useState('hazir');
  const [ara, setAra] = useState('');
  const [busy, setBusy] = useState(null);
  const [toast, setToast] = useState(null);

  const notify = (text, type = 'ok') => { setToast({ text, type }); setTimeout(() => setToast(null), 2800); };

  const load = useCallback(async () => {
    try {
      const r = await fetch(`${API_URL}/api/seller/orders/${seller.SellerID}`);
      if (!r.ok) throw new Error();
      setRows(await r.json());
      setState('ready');
    } catch { setState('error'); }
  }, [seller?.SellerID]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { document.title = 'Siparişler · Satıcı Paneli'; load(); }, [load]);

  // Satırları siparişe göre grupla
  const siparisler = useMemo(() => {
    const m = new Map();
    rows.forEach((r) => {
      if (!m.has(r.OrderID)) m.set(r.OrderID, { ...r, items: [] });
      m.get(r.OrderID).items.push(r);
    });
    return [...m.values()];
  }, [rows]);

  const sayac = useMemo(() => {
    const c = { hepsi: siparisler.length, hazir: 0, kargo: 0, teslim: 0, iptal: 0 };
    siparisler.forEach((o) => { new Set(o.items.map((i) => grup(i.Status))).forEach((g) => { c[g]++; }); });
    return c;
  }, [siparisler]);

  const liste = siparisler.filter((o) => {
    if (sekme !== 'hepsi' && !o.items.some((i) => grup(i.Status) === sekme)) return false;
    const q = ara.trim().toLocaleLowerCase('tr-TR');
    if (!q) return true;
    return String(o.OrderID).includes(q.replace('#', '')) || String(o.FullName || '').toLocaleLowerCase('tr-TR').includes(q)
      || o.items.some((i) => String(i.ProductName).toLocaleLowerCase('tr-TR').includes(q));
  });

  const durumGuncelle = async (it, newStatus) => {
    setBusy(`${it.OrderID}-${it.ProductID}`);
    try {
      const r = await fetch(`${API_URL}/api/seller/orders/update-status`, {
        method: 'PUT', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ orderId: it.OrderID, productId: it.ProductID, newStatus, quantity: it.Quantity }),
      });
      const d = await r.json().catch(() => ({}));
      if (r.ok && d.success) {
        setRows((list) => list.map((x) => (x.OrderID === it.OrderID && x.ProductID === it.ProductID ? { ...x, Status: newStatus } : x)));
        notify(newStatus === 'Teslim Edildi' && d.earned ? `Teslim edildi · ${fiyat(d.earned)} cüzdanına eklendi` : `Durum: ${newStatus}`);
      } else notify(d.message || 'Durum güncellenemedi.', 'err');
    } catch { notify('Durum güncellenemedi.', 'err'); }
    setBusy(null);
  };

  const iptal = async (it) => {
    if (!window.confirm(`“${it.ProductName}” kalemini iptal etmek istiyor musun? Stok geri eklenecek.`)) return;
    setBusy(`${it.OrderID}-${it.ProductID}`);
    try {
      const r = await fetch(`${API_URL}/api/seller/orders/cancel-item`, {
        method: 'PUT', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sellerId: seller.SellerID, orderId: it.OrderID, productId: it.ProductID }),
      });
      const d = await r.json().catch(() => ({}));
      if (r.ok && d.success) { notify('Kalem iptal edildi'); load(); }
      else notify(d.message || 'İptal edilemedi.', 'err');
    } catch { notify('İptal edilemedi.', 'err'); }
    setBusy(null);
  };

  return (
    <div className="dashboard-container">
      <SellerSidebar activePage="orders" />
      <main className="main-content sd spx">
        {toast && <div className={`spx-toast spx-toast--${toast.type}`} role="status">{toast.text}</div>}

        <div className="sd-head">
          <div>
            <p className="sd-date">Mağaza</p>
            <h1>Siparişler</h1>
          </div>
          <input className="spx-search" value={ara} onChange={(e) => setAra(e.target.value)} placeholder="Sipariş no, müşteri veya ürün ara" aria-label="Siparişlerde ara" />
        </div>

        <div className="spx-tabs" role="tablist">
          {SEKMELER.map(([k, l]) => (
            <button key={k} type="button" role="tab" aria-selected={sekme === k} className={sekme === k ? 'is-on' : ''} onClick={() => setSekme(k)}>
              {l}<em>{sayi(sayac[k] || 0)}</em>
            </button>
          ))}
        </div>

        {state === 'loading' && <div className="sd-card sd-skel" />}
        {state === 'error' && <div className="sd-card sd-empty"><h3>Siparişler yüklenemedi</h3><p>Sunucuya ulaşılamadı.</p><button type="button" className="sd-btn" onClick={load}>Tekrar dene</button></div>}
        {state === 'ready' && liste.length === 0 && (
          <div className="sd-card sd-empty"><h3>{sekme === 'hazir' ? 'Hazırlanacak sipariş yok' : 'Bu filtrede sipariş yok'}</h3><p>Yeni siparişler geldiğinde burada göreceksin.</p></div>
        )}

        <div className="spx-orders">
          {liste.map((o) => {
            const toplam = o.items.reduce((t, i) => t + Number(i.UnitPrice) * i.Quantity, 0);
            return (
              <article key={o.OrderID} className="sd-card spx-order">
                <div className="spx-order__head">
                  <div><span>Sipariş</span><strong>#{o.OrderID}</strong></div>
                  <div><span>Tarih</span><strong>{zaman(o.OrderDate)}</strong></div>
                  <div><span>Müşteri</span><strong>{o.FullName}</strong></div>
                  <div><span>Mağazana düşen</span><strong>{fiyat(toplam)}</strong></div>
                </div>
                <p className="spx-order__addr"><b>Teslimat:</b> {o.Address || 'Adres bilgisi yok'}{o.PhoneNumber ? ` · ${o.PhoneNumber}` : ''}</p>
                <ul className="spx-order__items">
                  {o.items.map((it) => {
                    const g = grup(it.Status);
                    const k = `${it.OrderID}-${it.ProductID}`;
                    return (
                      <li key={`${k}-${it.Size}`}>
                        <img src={kucukResim(it.ImageURL)} alt="" onError={(e) => resimHatasi(e, it.ImageURL)} />
                        <div className="spx-order__info">
                          <strong>{it.ProductName}</strong>
                          <small>Beden {it.Size} · {it.Quantity} adet × {fiyat(it.UnitPrice)} · Stok {it.Stock}</small>
                        </div>
                        <span className={`sd-status ${durumSinifi[g]}`}>{it.Status || 'Hazırlanıyor'}</span>
                        <div className="spx-order__acts">
                          {g === 'hazir' && <>
                            <button type="button" className="sd-btn" disabled={busy === k} onClick={() => durumGuncelle(it, 'Kargoya Verildi')}>Kargoya ver</button>
                            <button type="button" className="spx-ghost" disabled={busy === k} onClick={() => iptal(it)}>İptal et</button>
                          </>}
                          {g === 'kargo' && <button type="button" className="sd-btn" disabled={busy === k} onClick={() => durumGuncelle(it, 'Teslim Edildi')}>Teslim edildi</button>}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </article>
            );
          })}
        </div>
      </main>
    </div>
  );
}
