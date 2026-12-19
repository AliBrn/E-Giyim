import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { API_URL } from '../config';
import { clearSession, getSession, saveSession } from '../session';
import StoreHeader from '../components/store/StoreHeader';
import StoreFooter from '../components/store/StoreFooter';
import { BoxIcon, HeartIcon, LogoutIcon, UserIcon, SparkIcon } from '../components/store/Icons';
import useMagaza from '../utils/useMagaza';
import { BOS_RESIM, KUPON_KEY, fiyat, tarih, kucukResim, resimHatasi } from '../utils/katalog';
import '../components/store/store.css';
import './checkout.css';
import './Account.css';

const SEKMELER = [
  ['siparisler', 'Siparişlerim', BoxIcon],
  ['kuponlar', 'Kuponlarım', SparkIcon],
  ['bilgiler', 'Kullanıcı bilgilerim', UserIcon],
  ['sifre', 'Şifre değiştir', LockIcon],
];

function LockIcon(p) {
  return (
    <svg width={p.size || 22} height={p.size || 22} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true">
      <rect x="5" y="10.5" width="14" height="10" rx="2" /><path d="M8.5 10.5V7.5a3.5 3.5 0 0 1 7 0v3" />
    </svg>
  );
}

const durumSinifi = (s) => {
  const x = String(s || '').toLowerCase();
  if (x.includes('iptal')) return 'is-cancel';
  if (x.includes('teslim')) return 'is-done';
  if (x.includes('kargo')) return 'is-ship';
  return 'is-prep';
};

function siparisDurumu(items) {
  const st = items.map((i) => String(i.ItemStatus || ''));
  if (st.every((s) => s.toLowerCase().includes('iptal'))) return 'İptal edildi';
  if (st.some((s) => s.toLowerCase().includes('iptal'))) return 'Kısmi iptal';
  if (st.every((s) => s === 'Teslim Edildi')) return 'Teslim edildi';
  if (st.some((s) => s === 'Kargoya Verildi')) return 'Kargoda';
  return 'Hazırlanıyor';
}

/* ------------------------- Siparişlerim ------------------------- */
function Siparisler({ user, notify }) {
  const navigate = useNavigate();
  const [orders, setOrders] = useState([]);
  const [state, setState] = useState('loading');
  const [open, setOpen] = useState(null);
  const [busy, setBusy] = useState(null);

  const load = useCallback(async () => {
    try {
      const r = await fetch(`${API_URL}/api/orders/${user.UserID}`);
      if (!r.ok) throw new Error();
      const rows = await r.json();
      const map = new Map();
      rows.forEach((row) => {
        if (!map.has(row.OrderID)) map.set(row.OrderID, { ...row, items: [] });
        map.get(row.OrderID).items.push(row);
      });
      setOrders([...map.values()].sort((a, b) => b.OrderID - a.OrderID));
      setState('ready');
    } catch { setState('error'); }
  }, [user.UserID]);

  useEffect(() => { load(); }, [load]);

  const iptal = async (o, it) => {
    if (!window.confirm(`“${it.ProductName}” ürününü iptal etmek istediğine emin misin?`)) return;
    setBusy(`${o.OrderID}-${it.ProductID}`);
    try {
      const r = await fetch(`${API_URL}/api/orders/cancel-item`, {
        method: 'PUT', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId: user.UserID, orderId: o.OrderID, productId: it.ProductID }),
      });
      const d = await r.json().catch(() => ({}));
      if (r.ok && d.success) { notify('Ürün iptal edildi'); load(); }
      else notify(d.message || 'İptal edilemedi.', 'err');
    } catch { notify('İptal edilemedi.', 'err'); }
    setBusy(null);
  };

  const tekrarAl = async (o) => {
    let ok = 0;
    for (const it of o.items) {
      const r = await fetch(`${API_URL}/api/cart/add`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId: user.UserID, productId: it.ProductID, size: it.Size, quantity: it.Quantity }),
      }).catch(() => null);
      if (r && r.ok) ok++;
    }
    if (ok) navigate('/cart');
    else notify('Ürünler sepete eklenemedi (stokta olmayabilir).', 'err');
  };

  if (state === 'loading') return <div className="gm-skel ac-skel"><i /><i /><i /></div>;
  if (state === 'error') return <div className="gm-empty"><h3>Siparişler yüklenemedi</h3><p>Sunucuya ulaşılamadı.</p></div>;
  if (!orders.length) {
    return (
      <div className="gm-empty co-empty">
        <span className="co-empty__icon"><BoxIcon size={30} /></span>
        <h3>Henüz siparişin yok</h3>
        <p>İlk siparişini verdiğinde burada takip edebileceksin. HOSGELDIN kuponunu unutma!</p>
        <div className="co-empty__cta"><Link to="/home" className="gm-btn">Alışverişe başla</Link></div>
      </div>
    );
  }

  return (
    <div className="ac-orders">
      {orders.map((o) => {
        const durum = siparisDurumu(o.items);
        const acik = open === o.OrderID;
        return (
          <article key={o.OrderID} className="ac-order">
            <div className="ac-order__head">
              <div><span>Sipariş no</span><strong>#{o.OrderID}</strong></div>
              <div><span>Tarih</span><strong>{tarih(o.OrderDate)}</strong></div>
              <div><span>Tutar</span><strong>{fiyat(o.TotalAmount)}</strong></div>
              <span className={`ac-status ${durumSinifi(durum)}`}>{durum}</span>
              <button type="button" className="ac-order__toggle" onClick={() => setOpen(acik ? null : o.OrderID)} aria-expanded={acik}>
                {acik ? 'Gizle' : 'Detaylar'}
              </button>
            </div>

            <ul className="ac-order__items">
              {o.items.map((it) => {
                const st = String(it.ItemStatus || '');
                const iptalEdilebilir = !st.toLowerCase().includes('iptal') && st !== 'Teslim Edildi' && st !== 'Kargoya Verildi';
                return (
                  <li key={`${it.ProductID}-${it.Size}`}>
                    <Link to={`/product/${it.ProductID}`} className="ac-thumb"><img src={kucukResim(it.ImageURL)} alt="" onError={(e) => resimHatasi(e, it.ImageURL)} /></Link>
                    <div className="ac-order__info">
                      <Link to={`/product/${it.ProductID}`}>{it.ProductName}</Link>
                      <small>{it.SellerName} · Beden {it.Size} · {it.Quantity} adet · {fiyat(it.UnitPrice)}</small>
                      <span className={`ac-status ac-status--sm ${durumSinifi(st)}`}>{st || 'Hazırlanıyor'}</span>
                    </div>
                    <div className="ac-order__acts">
                      {st === 'Teslim Edildi' && <Link to={`/product/${it.ProductID}`} className="gm-btn gm-btn--outline ac-small">Değerlendir</Link>}
                      {iptalEdilebilir && (
                        <button type="button" className="ac-link" disabled={busy === `${o.OrderID}-${it.ProductID}`} onClick={() => iptal(o, it)}>İptal et</button>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>

            {acik && (
              <div className="ac-order__detail">
                <div>
                  <h4>Teslimat adresi</h4>
                  <p>{o.ShippingAddress || 'Bu sipariş için adres kaydı yok.'}</p>
                </div>
                <dl className="co-sum">
                  {o.Subtotal != null && <div><dt>Ürünler</dt><dd>{fiyat(o.Subtotal)}</dd></div>}
                  {o.ShippingFee != null && <div><dt>Kargo</dt><dd>{Number(o.ShippingFee) ? fiyat(o.ShippingFee) : 'Ücretsiz'}</dd></div>}
                  {Number(o.DiscountAmount) > 0 && <div className="co-sum__disc"><dt>Kupon {o.CouponCode ? `(${o.CouponCode})` : ''}</dt><dd>−{fiyat(o.DiscountAmount)}</dd></div>}
                  <div className="co-sum__total"><dt>Toplam</dt><dd>{fiyat(o.TotalAmount)}</dd></div>
                </dl>
                <button type="button" className="gm-btn gm-btn--outline" onClick={() => tekrarAl(o)}>Tekrar sipariş ver</button>
              </div>
            )}
          </article>
        );
      })}
    </div>
  );
}

/* ------------------------- Kuponlarım ------------------------- */
function Kuponlar({ notify }) {
  const navigate = useNavigate();
  const [list, setList] = useState(null);
  useEffect(() => {
    fetch(`${API_URL}/api/coupons`).then((r) => r.json()).then((d) => setList(Array.isArray(d) ? d : [])).catch(() => setList([]));
  }, []);
  if (!list) return <div className="gm-skel ac-skel"><i /><i /></div>;
  if (!list.length) return <div className="gm-empty"><h3>Şu an tanımlı kupon yok</h3><p>Yeni kampanyalar eklendiğinde burada göreceksin.</p></div>;

  const kopyala = async (code) => {
    try { await navigator.clipboard.writeText(code); notify(`${code} kopyalandı`); } catch { notify(code); }
  };
  const kullan = (code) => { sessionStorage.setItem(KUPON_KEY, code); navigate('/cart'); };
  const etiket = (c) => (c.type === 'percent' ? `%${c.value}` : c.type === 'amount' ? fiyat(c.value).replace(',00', '') : 'Kargo');
  const durumYazi = { active: 'Kullanılabilir', used: 'Kullanıldı', expired: 'Süresi doldu' };

  return (
    <div className="ac-coupons">
      {list.map((c) => (
        <article key={c.code} className={`ac-coupon ${c.status !== 'active' ? 'is-off' : ''}`}>
          <div className="ac-coupon__value">
            <strong>{etiket(c)}</strong>
            <span>{c.type === 'shipping' ? 'bedava' : 'indirim'}</span>
          </div>
          <div className="ac-coupon__body">
            <p className="ac-coupon__title">{c.title}</p>
            <p className="ac-coupon__desc">{c.description}</p>
            <ul>
              {c.minAmount > 0 && <li>En az {fiyat(c.minAmount)} sepet</li>}
              {c.maxDiscount && <li>En fazla {fiyat(c.maxDiscount)} indirim</li>}
              <li>{c.expiresAt ? `Son gün: ${tarih(c.expiresAt)}` : 'Süresiz'}</li>
              <li>{c.limit > 1 ? `${c.limit} kez kullanılabilir (${c.used} kullanıldı)` : 'Tek kullanımlık'}</li>
            </ul>
            <div className="ac-coupon__foot">
              <button type="button" className="ac-code" onClick={() => kopyala(c.code)} title="Kodu kopyala">{c.code}</button>
              {c.status === 'active'
                ? <button type="button" className="gm-btn ac-small" onClick={() => kullan(c.code)}>Sepette kullan</button>
                : <span className={`ac-status ${c.status === 'used' ? 'is-done' : 'is-cancel'}`}>{durumYazi[c.status]}</span>}
            </div>
          </div>
        </article>
      ))}
    </div>
  );
}

/* ------------------------- Bilgilerim ------------------------- */
function Bilgiler({ user, onSaved, notify }) {
  const [f, setF] = useState({ fullName: user.FullName || '', phone: user.PhoneNumber || '', address: user.Address || '' });
  const [busy, setBusy] = useState(false);
  const kaydet = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      const r = await fetch(`${API_URL}/api/user/update`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ userId: user.UserID, ...f }),
      });
      const d = await r.json().catch(() => ({}));
      if (r.ok && d.success) { onSaved(d.user); notify('Bilgilerin güncellendi'); }
      else notify(d.message || 'Kaydedilemedi.', 'err');
    } catch { notify('Kaydedilemedi.', 'err'); }
    setBusy(false);
  };
  return (
    <form className="co-card ac-form" onSubmit={kaydet}>
      <div className="co-fields">
        <label className="co-field"><span>Ad soyad</span><input value={f.fullName} onChange={(e) => setF({ ...f, fullName: e.target.value })} required /></label>
        <label className="co-field"><span>Telefon</span><input type="tel" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} required /></label>
        <label className="co-field"><span>E-posta</span><input value={user.Email || ''} disabled /></label>
        <label className="co-field"><span>Kullanıcı adı</span><input value={user.Username || ''} disabled /></label>
        <label className="co-field co-field--wide"><span>Varsayılan teslimat adresi</span><textarea rows={3} value={f.address} onChange={(e) => setF({ ...f, address: e.target.value })} /></label>
      </div>
      <p className="gm-muted ac-hint">E-posta ve kullanıcı adı değiştirilemez. Telefon numaran şifreni unuttuğunda doğrulama için kullanılır.</p>
      <button type="submit" className="gm-btn" disabled={busy}>{busy ? 'Kaydediliyor…' : 'Değişiklikleri kaydet'}</button>
    </form>
  );
}

/* ------------------------- Şifre ------------------------- */
function Sifre({ user, notify }) {
  const [f, setF] = useState({ eski: '', yeni: '', tekrar: '' });
  const [busy, setBusy] = useState(false);
  const kaydet = async (e) => {
    e.preventDefault();
    if (f.yeni.length < 6 || !/\d/.test(f.yeni) || !/[A-Za-zÇĞİÖŞÜçğıöşü]/.test(f.yeni)) return notify('Yeni şifre en az 6 karakter olmalı, harf ve rakam içermeli.', 'err');
    if (f.yeni !== f.tekrar) return notify('Yeni şifreler birbiriyle aynı değil.', 'err');
    setBusy(true);
    try {
      const r = await fetch(`${API_URL}/api/user/change-password`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId: user.UserID, oldPassword: f.eski, newPassword: f.yeni }),
      });
      const d = await r.json().catch(() => ({}));
      if (r.ok && d.success) { notify('Şifren güncellendi'); setF({ eski: '', yeni: '', tekrar: '' }); }
      else notify(d.message || 'Şifre değiştirilemedi.', 'err');
    } catch { notify('Şifre değiştirilemedi.', 'err'); }
    setBusy(false);
  };
  return (
    <form className="co-card ac-form ac-form--narrow" onSubmit={kaydet}>
      <div className="co-fields">
        <label className="co-field co-field--wide"><span>Mevcut şifre</span><input type="password" value={f.eski} onChange={(e) => setF({ ...f, eski: e.target.value })} autoComplete="current-password" required /></label>
        <label className="co-field co-field--wide"><span>Yeni şifre</span><input type="password" value={f.yeni} onChange={(e) => setF({ ...f, yeni: e.target.value })} autoComplete="new-password" required /></label>
        <label className="co-field co-field--wide"><span>Yeni şifre (tekrar)</span><input type="password" value={f.tekrar} onChange={(e) => setF({ ...f, tekrar: e.target.value })} autoComplete="new-password" required /></label>
      </div>
      <p className="gm-muted ac-hint">En az 6 karakter; en az bir harf ve bir rakam.</p>
      <button type="submit" className="gm-btn" disabled={busy}>{busy ? 'Kaydediliyor…' : 'Şifreyi güncelle'}</button>
    </form>
  );
}

/* ------------------------- Sayfa ------------------------- */
export default function Profile() {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const sekme = SEKMELER.some(([k]) => k === params.get('sekme')) ? params.get('sekme') : 'siparisler';
  const { favs, cartCount, toast, notify } = useMagaza();
  const [user, setUser] = useState(getSession('user'));

  useEffect(() => {
    document.title = `${SEKMELER.find(([k]) => k === sekme)[1]} · E-GİYİM`;
    window.scrollTo({ top: 0 });
  }, [sekme]);

  const cikis = () => { clearSession('user'); navigate('/login'); };
  const kaydedildi = (u) => {
    setUser(u);
    saveSession('user', u, Boolean(localStorage.getItem('egiyim_session_user')));
  };
  const bas = (user?.FullName || 'K').split(' ').map((x) => x[0]).slice(0, 2).join('').toUpperCase();
  const baslik = SEKMELER.find(([k]) => k === sekme)[1];

  return (
    <div className="gm-page">
      <StoreHeader favCount={favs.length} cartCount={cartCount} />
      {toast && <div className={`gm-toast gm-toast--${toast.type}`} role="status">{toast.text}</div>}

      <main className="gm-main">
        <div className="ac-layout">
          <aside className="ac-side">
            <div className="ac-user">
              <span className="ac-avatar">{bas}</span>
              <div><strong>{user?.FullName}</strong><small>{user?.Email}</small></div>
            </div>
            <nav className="ac-nav">
              {SEKMELER.map(([k, l, Icon]) => (
                <button key={k} type="button" className={sekme === k ? 'is-on' : ''} onClick={() => setParams({ sekme: k })}>
                  <Icon size={19} />{l}
                </button>
              ))}
              <Link to="/favorites"><HeartIcon size={19} />Favorilerim{favs.length ? <em>{favs.length}</em> : null}</Link>
              <button type="button" className="ac-nav__out" onClick={cikis}><LogoutIcon size={19} />Çıkış yap</button>
            </nav>
          </aside>

          <section className="ac-content">
            <h1>{baslik}</h1>
            {sekme === 'siparisler' && <Siparisler user={user} notify={notify} />}
            {sekme === 'kuponlar' && <Kuponlar notify={notify} />}
            {sekme === 'bilgiler' && <Bilgiler user={user} onSaved={kaydedildi} notify={notify} />}
            {sekme === 'sifre' && <Sifre user={user} notify={notify} />}
          </section>
        </div>
      </main>

      <StoreFooter />
    </div>
  );
}
