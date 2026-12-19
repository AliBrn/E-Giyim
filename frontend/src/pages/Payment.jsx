import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { API_URL } from '../config';
import { getSession } from '../session';
import StoreHeader from '../components/store/StoreHeader';
import StoreFooter from '../components/store/StoreFooter';
import { BOS_RESIM, KUPON_KEY, fiyat, sepetToplam, kucukResim, resimHatasi } from '../utils/katalog';
import '../components/store/store.css';
import './checkout.css';

const ILLER = ['Adana', 'Ankara', 'Antalya', 'Bursa', 'Diyarbakır', 'Eskişehir', 'Gaziantep', 'İstanbul', 'İzmir', 'Kayseri', 'Kocaeli', 'Konya', 'Mersin', 'Samsun', 'Trabzon'];

const kartNo = (v) => v.replace(/\D/g, '').slice(0, 16).replace(/(.{4})/g, '$1 ').trim();
const skt = (v) => { const d = v.replace(/\D/g, '').slice(0, 4); return d.length > 2 ? `${d.slice(0, 2)}/${d.slice(2)}` : d; };

export default function Payment() {
  const navigate = useNavigate();
  const user = getSession('user');
  const [items, setItems] = useState([]);
  const [state, setState] = useState('loading');
  const [kupon, setKupon] = useState(null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(null);
  const [onay, setOnay] = useState(false);

  const [adres, setAdres] = useState({
    ad: user?.FullName || '', telefon: user?.PhoneNumber || '', il: '', ilce: '', acik: user?.Address || '',
  });
  const [kart, setKart] = useState({ ad: '', no: '', skt: '', cvc: '' });

  useEffect(() => {
    document.title = 'Ödeme · E-GİYİM';
    fetch(`${API_URL}/api/cart/${user.UserID}`)
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((d) => {
        setItems(d);
        setState(d.length ? 'ready' : 'empty');
        const code = sessionStorage.getItem(KUPON_KEY);
        if (code && d.length) {
          fetch(`${API_URL}/api/coupons/check`, {
            method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code }),
          }).then((r) => r.json()).then((k) => {
            if (k.success) setKupon({ code: k.code, title: k.title, discount: k.discount, freeShipping: k.freeShipping });
            else sessionStorage.removeItem(KUPON_KEY);
          }).catch(() => {});
        }
      })
      .catch(() => setState('error'));
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const subtotal = items.reduce((t, i) => t + Number(i.Price) * i.Quantity, 0);
  const toplam = sepetToplam(subtotal, kupon);
  const adet = items.reduce((t, i) => t + i.Quantity, 0);

  const setA = (e) => setAdres({ ...adres, [e.target.name]: e.target.value });

  const tamamla = async (e) => {
    e.preventDefault();
    setError(null);
    const tel = adres.telefon.replace(/\D/g, '');
    if (tel.length < 10) return setError('Geçerli bir telefon numarası gir.');
    if (!adres.il || !adres.ilce.trim() || adres.acik.trim().length < 10) return setError('Teslimat adresini eksiksiz doldur.');
    if (kart.no.replace(/\s/g, '').length !== 16) return setError('Kart numarası 16 haneli olmalı.');
    const [ay, yil] = kart.skt.split('/').map(Number);
    const simdi = new Date();
    if (!ay || ay > 12 || !yil || (2000 + yil < simdi.getFullYear()) || (2000 + yil === simdi.getFullYear() && ay < simdi.getMonth() + 1)) return setError('Kartın son kullanma tarihini kontrol et.');
    if (kart.cvc.length < 3) return setError('Güvenlik kodu (CVC) 3 haneli olmalı.');
    if (!onay) return setError('Devam etmek için satış sözleşmesini onaylamalısın.');

    setBusy(true);
    try {
      // Not: kart bilgileri sunucuya GÖNDERİLMEZ; ödeme demo amaçlıdır.
      const address = `${adres.ad.trim()} · ${adres.telefon.trim()} — ${adres.acik.trim()}, ${adres.ilce.trim()} / ${adres.il}`;
      const r = await fetch(`${API_URL}/api/orders/create`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId: user.UserID, address, couponCode: kupon?.code || '' }),
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok || !d.success) {
        setError(d.message || 'Sipariş oluşturulamadı.');
        if (d.code === 'COUPON') { setKupon(null); sessionStorage.removeItem(KUPON_KEY); }
        return;
      }
      sessionStorage.removeItem(KUPON_KEY);
      setDone(d);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch {
      setError('Sunucuya ulaşılamadı. Lütfen tekrar dene.');
    } finally {
      setBusy(false);
    }
  };

  if (done) {
    return (
      <div className="gm-page">
        <StoreHeader cartCount={0} />
        <main className="gm-main">
          <ol className="co-steps"><li className="is-done"><span>✓</span>Sepet</li><li className="is-done"><span>✓</span>Teslimat ve ödeme</li><li className="is-on"><span>3</span>Onay</li></ol>
          <section className="co-success">
            <div className="co-success__mark" aria-hidden="true">✓</div>
            <h1>Siparişin alındı!</h1>
            <p>Teşekkürler {user?.FullName?.split(' ')[0]}. Siparişin hazırlanmaya başladı; durumunu hesabından takip edebilirsin.</p>
            <dl className="co-success__info">
              <div><dt>Sipariş no</dt><dd>#{done.orderId}</dd></div>
              <div><dt>Ödenen tutar</dt><dd>{fiyat(done.total)}</dd></div>
              {done.discount > 0 && <div><dt>Kupon indirimi</dt><dd>−{fiyat(done.discount)}</dd></div>}
              <div><dt>Kargo</dt><dd>{done.shipping ? fiyat(done.shipping) : 'Ücretsiz'}</dd></div>
            </dl>
            <div className="co-empty__cta">
              <Link to="/profile?sekme=siparisler" className="gm-btn">Siparişlerime git</Link>
              <Link to="/home" className="gm-btn gm-btn--outline">Alışverişe devam et</Link>
            </div>
          </section>
        </main>
        <StoreFooter />
      </div>
    );
  }

  return (
    <div className="gm-page">
      <StoreHeader cartCount={adet} />
      <main className="gm-main">
        <ol className="co-steps" aria-label="Sipariş adımları">
          <li className="is-done"><Link to="/cart"><span>✓</span>Sepet</Link></li>
          <li className="is-on"><span>2</span>Teslimat ve ödeme</li>
          <li><span>3</span>Onay</li>
        </ol>

        {state === 'loading' && <div className="co-loading"><div className="gm-skel"><i /><i /><i /></div></div>}
        {state === 'error' && <div className="gm-empty"><h3>Sepet bilgisi alınamadı</h3><p>Sunucuya ulaşılamadı.</p></div>}
        {state === 'empty' && (
          <div className="gm-empty"><h3>Sepetin boş</h3><p>Ödeme yapabilmek için sepete ürün eklemelisin.</p><button type="button" className="gm-btn" onClick={() => navigate('/home')}>Alışverişe başla</button></div>
        )}

        {state === 'ready' && (
          <form className="co-layout" onSubmit={tamamla} noValidate>
            <section className="co-main">
              <div className="co-card co-block">
                <h2><span className="co-num">1</span>Teslimat adresi</h2>
                <div className="co-fields">
                  <label className="co-field"><span>Ad soyad</span><input name="ad" value={adres.ad} onChange={setA} autoComplete="name" required /></label>
                  <label className="co-field"><span>Telefon</span><input name="telefon" type="tel" inputMode="tel" value={adres.telefon} onChange={setA} autoComplete="tel" placeholder="05xx xxx xx xx" required /></label>
                  <label className="co-field"><span>İl</span>
                    <select name="il" value={adres.il} onChange={setA} required>
                      <option value="">Seçiniz</option>
                      {ILLER.map((i) => <option key={i}>{i}</option>)}
                      <option value="Diğer">Diğer</option>
                    </select>
                  </label>
                  <label className="co-field"><span>İlçe</span><input name="ilce" value={adres.ilce} onChange={setA} autoComplete="address-level2" required /></label>
                  <label className="co-field co-field--wide"><span>Açık adres</span><textarea name="acik" rows={2} value={adres.acik} onChange={setA} autoComplete="street-address" placeholder="Mahalle, sokak, bina ve daire no" required /></label>
                </div>
              </div>

              <div className="co-card co-block">
                <h2><span className="co-num">2</span>Ödeme bilgileri</h2>
                  <div className="co-fields">
                    <label className="co-field co-field--wide"><span>Kart üzerindeki isim</span><input value={kart.ad} onChange={(e) => setKart({ ...kart, ad: e.target.value.toLocaleUpperCase('tr-TR').replace(/[^A-ZÇĞİÖŞÜ ]/g, '') })} autoComplete="cc-name" /></label>
                    <label className="co-field co-field--wide"><span>Kart numarası</span><input inputMode="numeric" value={kart.no} onChange={(e) => setKart({ ...kart, no: kartNo(e.target.value) })} autoComplete="cc-number" placeholder="0000 0000 0000 0000" /></label>
                    <label className="co-field"><span>Son kullanma</span><input inputMode="numeric" value={kart.skt} onChange={(e) => setKart({ ...kart, skt: skt(e.target.value) })} autoComplete="cc-exp" placeholder="AA/YY" /></label>
                    <label className="co-field"><span>CVC</span><input inputMode="numeric" value={kart.cvc} onChange={(e) => setKart({ ...kart, cvc: e.target.value.replace(/\D/g, '').slice(0, 3) })} autoComplete="cc-csc" placeholder="000" /></label>
                  </div>
                <p className="co-demo">Bu bir demo ödeme ekranıdır: kart bilgilerin sunucuya gönderilmez ve hiçbir yerde saklanmaz.</p>
              </div>
            </section>

            <aside className="co-side">
              <div className="co-card">
                <h2>Sipariş özeti</h2>
                <ul className="co-mini">
                  {items.map((i) => (
                    <li key={i.CartID}>
                      <span className="co-mini__img"><img src={kucukResim(i.ImageURL)} alt="" onError={(e) => resimHatasi(e, i.ImageURL)} /><b>{i.Quantity}</b></span>
                      <span className="co-mini__name">{i.ProductName}<small>Beden {i.Size}</small></span>
                      <span className="co-mini__price">{fiyat(Number(i.Price) * i.Quantity)}</span>
                    </li>
                  ))}
                </ul>
                <dl className="co-sum">
                  <div><dt>Ürünler ({adet})</dt><dd>{fiyat(toplam.subtotal)}</dd></div>
                  <div><dt>Kargo</dt><dd>{toplam.shipping === 0 ? <span className="co-free">Ücretsiz</span> : fiyat(toplam.shipping)}</dd></div>
                  {kupon && toplam.discount > 0 && <div className="co-sum__disc"><dt>Kupon ({kupon.code})</dt><dd>−{fiyat(toplam.discount)}</dd></div>}
                  {kupon && kupon.freeShipping && <div className="co-sum__disc"><dt>Kupon ({kupon.code})</dt><dd>Kargo bedava</dd></div>}
                  <div className="co-sum__total"><dt>Ödenecek tutar</dt><dd>{fiyat(toplam.total)}</dd></div>
                </dl>
                {!kupon && <p className="co-note">Kuponun mu var? <Link to="/cart">Sepette uygula</Link></p>}

                <label className="eg-check-lite">
                  <input type="checkbox" checked={onay} onChange={(e) => setOnay(e.target.checked)} />
                  <span>Ön bilgilendirme formunu ve mesafeli satış sözleşmesini okudum, onaylıyorum.</span>
                </label>

                {error && <p className="co-error" role="alert">{error}</p>}

                <button type="submit" className="gm-btn co-go" disabled={busy}>
                  {busy ? 'Sipariş oluşturuluyor…' : `${fiyat(toplam.total)} öde ve siparişi tamamla`}
                </button>
              </div>
            </aside>
          </form>
        )}
      </main>
      <StoreFooter />
    </div>
  );
}
