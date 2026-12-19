import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { API_URL } from '../config';
import { getSession } from '../session';
import StoreHeader from '../components/store/StoreHeader';
import StoreFooter from '../components/store/StoreFooter';
import { BagIcon, CloseIcon, HeartIcon, TruckIcon } from '../components/store/Icons';
import { BOS_RESIM, KARGO_ESIGI, KUPON_KEY, fiyat, kategoriAdi, sepetToplam, kucukResim, resimHatasi } from '../utils/katalog';
import '../components/store/store.css';
import './checkout.css';

const kuponOzet = (c) =>
  c.type === 'percent' ? `%${c.value} indirim` : c.type === 'amount' ? `${fiyat(c.value)} indirim` : 'Kargo bedava';

export default function Cart() {
  const navigate = useNavigate();
  const user = getSession('user');
  const [items, setItems] = useState([]);
  const [state, setState] = useState('loading');
  const [busy, setBusy] = useState(null);
  const [toast, setToast] = useState(null);
  const [coupons, setCoupons] = useState([]);
  const [code, setCode] = useState('');
  const [kupon, setKupon] = useState(null); // { code, title, discount, freeShipping }
  const [kuponMsg, setKuponMsg] = useState(null);

  const notify = (text, type = 'ok') => { setToast({ text, type }); setTimeout(() => setToast(null), 2600); };

  const load = useCallback(async () => {
    try {
      const r = await fetch(`${API_URL}/api/cart/${user.UserID}`);
      if (!r.ok) throw new Error();
      setItems(await r.json());
      setState('ready');
    } catch { setState('error'); }
  }, [user?.UserID]); // eslint-disable-line react-hooks/exhaustive-deps

  const kuponUygula = useCallback(async (kod, sessiz = false) => {
    const c = String(kod || '').trim().toUpperCase();
    if (!c) return;
    try {
      const r = await fetch(`${API_URL}/api/coupons/check`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code: c }),
      });
      const d = await r.json();
      if (d.success) {
        setKupon({ code: d.code, title: d.title, discount: d.discount, freeShipping: d.freeShipping });
        sessionStorage.setItem(KUPON_KEY, d.code);
        setKuponMsg({ type: 'ok', text: `“${d.code}” uygulandı` });
        setCode('');
      } else {
        setKupon(null);
        sessionStorage.removeItem(KUPON_KEY);
        if (!sessiz) setKuponMsg({ type: 'err', text: d.message || 'Kupon uygulanamadı.' });
      }
    } catch { if (!sessiz) setKuponMsg({ type: 'err', text: 'Kupon kontrol edilemedi.' }); }
  }, []);

  useEffect(() => {
    document.title = 'Sepetim · E-GİYİM';
    load();
    fetch(`${API_URL}/api/coupons`).then((r) => r.json()).then((d) => setCoupons(Array.isArray(d) ? d : [])).catch(() => {});
  }, [load]);

  // Sepet değiştikçe seçili kuponu yeniden doğrula
  const subtotal = items.reduce((t, i) => t + Number(i.Price) * i.Quantity, 0);
  useEffect(() => {
    const saved = kupon?.code || sessionStorage.getItem(KUPON_KEY);
    if (state === 'ready' && saved && items.length) kuponUygula(saved, true);
  }, [subtotal, state]); // eslint-disable-line react-hooks/exhaustive-deps

  const kuponKaldir = () => { setKupon(null); setKuponMsg(null); sessionStorage.removeItem(KUPON_KEY); };

  const adet = async (item, action) => {
    setBusy(item.CartID);
    const r = await fetch(`${API_URL}/api/cart/update`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ cartId: item.CartID, action }),
    }).catch(() => null);
    const d = r ? await r.json().catch(() => ({})) : {};
    if (!r || !r.ok) notify(d.message || 'Adet güncellenemedi.', 'err');
    else setItems((list) => list.map((x) => (x.CartID === item.CartID ? { ...x, Quantity: d.quantity } : x)));
    setBusy(null);
  };

  const sil = async (item, mesaj = 'Ürün sepetten çıkarıldı') => {
    setBusy(item.CartID);
    const r = await fetch(`${API_URL}/api/cart/remove`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ cartId: item.CartID }),
    }).catch(() => null);
    if (r && r.ok) { setItems((list) => list.filter((x) => x.CartID !== item.CartID)); notify(mesaj); }
    else notify('Ürün çıkarılamadı.', 'err');
    setBusy(null);
  };

  const favoriyeTasi = async (item) => {
    await fetch(`${API_URL}/api/favorites/toggle`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ userId: user.UserID, productId: item.ProductID }),
    }).catch(() => {});
    sil(item, 'Ürün favorilerine taşındı');
  };

  const toplam = sepetToplam(subtotal, kupon);
  const adetToplam = items.reduce((t, i) => t + i.Quantity, 0);
  const kalan = Math.max(0, KARGO_ESIGI - subtotal);
  const stokSorunu = items.some((i) => i.Quantity > i.Stock);
  const aktifKuponlar = coupons.filter((c) => c.status === 'active');

  return (
    <div className="gm-page">
      <StoreHeader cartCount={adetToplam} />
      {toast && <div className={`gm-toast gm-toast--${toast.type}`} role="status">{toast.text}</div>}

      <main className="gm-main">
        <ol className="co-steps" aria-label="Sipariş adımları">
          <li className="is-on"><span>1</span>Sepet</li>
          <li><span>2</span>Teslimat ve ödeme</li>
          <li><span>3</span>Onay</li>
        </ol>

        {state === 'loading' && <div className="co-loading"><div className="gm-skel"><i /><i /><i /></div></div>}
        {state === 'error' && (
          <div className="gm-empty"><h3>Sepetin yüklenemedi</h3><p>Sunucuya ulaşılamadı.</p><button type="button" className="gm-btn" onClick={load}>Tekrar dene</button></div>
        )}

        {state === 'ready' && items.length === 0 && (
          <div className="gm-empty co-empty">
            <span className="co-empty__icon"><BagIcon size={34} /></span>
            <h3>Sepetin şu an boş</h3>
            <p>Beğendiğin ürünleri sepete ekle, siparişini birkaç adımda tamamla.</p>
            <div className="co-empty__cta">
              <Link to="/home" className="gm-btn">Alışverişe başla</Link>
              <Link to="/favorites" className="gm-btn gm-btn--outline">Favorilerime git</Link>
            </div>
          </div>
        )}

        {state === 'ready' && items.length > 0 && (
          <div className="co-layout">
            <section className="co-main">
              <div className="co-head">
                <h1>Sepetim <span>({adetToplam} ürün)</span></h1>
                <Link to="/home" className="gm-textbtn">Alışverişe devam et</Link>
              </div>

              <div className={`co-ship ${kalan === 0 ? 'is-done' : ''}`}>
                <TruckIcon size={20} />
                <div>
                  <p>{kalan === 0 ? <><strong>Kargo bedava!</strong> Siparişin ücretsiz gönderilecek.</> : <><strong>{fiyat(kalan)}</strong> daha ekle, kargo bedava olsun.</>}</p>
                  <i><b style={{ width: `${Math.min(100, (subtotal / KARGO_ESIGI) * 100)}%` }} /></i>
                </div>
              </div>

              <ul className="co-items">
                {items.map((it) => (
                  <li key={it.CartID} className={busy === it.CartID ? 'is-busy' : ''}>
                    <Link to={`/product/${it.ProductID}`} className="co-item__img">
                      <img src={kucukResim(it.ImageURL)} alt="" onError={(e) => resimHatasi(e, it.ImageURL)} />
                    </Link>
                    <div className="co-item__info">
                      <p className="gm-card__brand">{it.SellerName}</p>
                      <Link to={`/product/${it.ProductID}`} className="co-item__name">{it.ProductName}</Link>
                      <p className="co-item__meta">{kategoriAdi(it.Category)} · Beden <strong>{it.Size}</strong></p>
                      {it.Quantity > it.Stock && <p className="co-item__warn">Stokta sadece {it.Stock} adet kaldı, adedi azalt.</p>}
                      <div className="co-item__links">
                        <button type="button" onClick={() => favoriyeTasi(it)}><HeartIcon size={15} /> Favorilere taşı</button>
                        <button type="button" onClick={() => sil(it)}><CloseIcon size={15} /> Sil</button>
                      </div>
                    </div>
                    <div className="co-qty" aria-label="Adet">
                      <button type="button" onClick={() => adet(it, 'decrease')} disabled={it.Quantity <= 1 || busy === it.CartID} aria-label="Azalt">−</button>
                      <span>{it.Quantity}</span>
                      <button type="button" onClick={() => adet(it, 'increase')} disabled={it.Quantity >= Math.min(10, it.Stock) || busy === it.CartID} aria-label="Artır">+</button>
                    </div>
                    <div className="co-item__price">
                      <strong>{fiyat(Number(it.Price) * it.Quantity)}</strong>
                      {it.Quantity > 1 && <small>Adet: {fiyat(it.Price)}</small>}
                    </div>
                  </li>
                ))}
              </ul>
            </section>

            <aside className="co-side">
              <div className="co-card">
                <h2>Sipariş özeti</h2>
                <dl className="co-sum">
                  <div><dt>Ürünler ({adetToplam})</dt><dd>{fiyat(toplam.subtotal)}</dd></div>
                  <div><dt>Kargo</dt><dd>{toplam.shipping === 0 ? <span className="co-free">Ücretsiz</span> : fiyat(toplam.shipping)}</dd></div>
                  {kupon && toplam.discount > 0 && <div className="co-sum__disc"><dt>Kupon ({kupon.code})</dt><dd>−{fiyat(toplam.discount)}</dd></div>}
                  <div className="co-sum__total"><dt>Toplam</dt><dd>{fiyat(toplam.total)}</dd></div>
                </dl>

                <div className="co-coupon">
                  {kupon ? (
                    <div className="co-coupon__applied">
                      <div><strong>{kupon.code}</strong><span>{kupon.title}</span></div>
                      <button type="button" onClick={kuponKaldir}>Kaldır</button>
                    </div>
                  ) : (
                    <form onSubmit={(e) => { e.preventDefault(); kuponUygula(code); }}>
                      <input value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="Kupon kodu" aria-label="Kupon kodu" />
                      <button type="submit" disabled={!code.trim()}>Uygula</button>
                    </form>
                  )}
                  {kuponMsg && <p className={`co-coupon__msg co-coupon__msg--${kuponMsg.type}`}>{kuponMsg.text}</p>}
                  {!kupon && aktifKuponlar.length > 0 && (
                    <div className="co-coupon__list">
                      <p>Kuponların</p>
                      {aktifKuponlar.map((c) => (
                        <button key={c.code} type="button" onClick={() => kuponUygula(c.code)}>
                          <strong>{c.code}</strong><span>{kuponOzet(c)}{c.minAmount ? ` · ${fiyat(c.minAmount)} üzeri` : ''}</span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                <button type="button" className="gm-btn co-go" disabled={stokSorunu} onClick={() => navigate('/payment')}>
                  Ödemeye geç
                </button>
                {stokSorunu && <p className="co-item__warn">Stokta olmayan adetleri düzelt.</p>}
                <p className="co-note">Siparişini hazırlanma aşamasında hesabından iptal edebilirsin.</p>
              </div>
            </aside>
          </div>
        )}
      </main>

      <StoreFooter />
    </div>
  );
}
