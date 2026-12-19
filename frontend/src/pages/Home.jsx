import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { API_URL } from '../config';
import { getSession } from '../session';
import StoreHeader from '../components/store/StoreHeader';
import StoreFooter from '../components/store/StoreFooter';
import ProductCard from '../components/store/ProductCard';
import FilterPanel from '../components/store/FilterPanel';
import { FilterIcon, CloseIcon, TruckIcon, ReturnIcon, CameraIcon, BoltIcon, SparkIcon } from '../components/store/Icons';
import { CINSIYET, kategoriAdi, renkAdi, sayi, BOS_RESIM, kucukResim, resimHatasi } from '../utils/katalog';
import { sonBakilanlar, sonBakilanlariTemizle } from '../utils/sonBakilan';
import '../components/store/store.css';

const FILTER_KEYS = ['cinsiyet', 'kategori', 'renk', 'min', 'max', 'hizli', 'q', 'sirala'];
const PAGE_SIZE = 24;
const BEDENLER = ['XS', 'S', 'M', 'L', 'XL', 'XXL'];

// Vitrin fotoğrafları: ekrana yetecek boyutta, otomatik WebP/AVIF ve %70 kalite (hızlı yükleme)
const unsplash = (id, w = 900) => `https://images.unsplash.com/photo-${id}?auto=format&fit=crop&w=${w}&q=70`;
const HERO = {
  main: unsplash('1488161628813-04466f872be2', 900),
  kadin: unsplash('1485968579580-b6d095142e6e', 560),
  erkek: unsplash('1552374196-1ab2a1c593e8', 560),
  cocuk: unsplash('1503919545889-aef636e10ad4', 560),
};

// Kutucuklarda fotoğrafın hangi kısmı görünsün
const TILE_POS = { kadin: 'center 22%', erkek: 'center 30%', cocuk: 'center 72%' };

const SIRALAMA = [
  ['onerilen', 'Önerilen'],
  ['yeni', 'En yeniler'],
  ['artan', 'En düşük fiyat'],
  ['azalan', 'En yüksek fiyat'],
  ['puan', 'En yüksek puan'],
  ['yorum', 'En çok değerlendirilen'],
];

export default function Home() {
  const [params, setParams] = useSearchParams();
  const filters = useMemo(
    () => Object.fromEntries(FILTER_KEYS.map((k) => [k, params.get(k) || ''])),
    [params],
  );
  const queryString = useMemo(() => {
    const p = new URLSearchParams();
    FILTER_KEYS.forEach((k) => filters[k] && p.set(k, filters[k]));
    return p.toString();
  }, [filters]);
  const isLanding = !FILTER_KEYS.some((k) => k !== 'sirala' && filters[k]);

  const user = getSession('user');
  const [items, setItems] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [state, setState] = useState('loading'); // loading | more | ready | error
  const [facets, setFacets] = useState({ categories: [], colors: [] });
  const [favs, setFavs] = useState([]);
  const [cartCount, setCartCount] = useState(0);
  const [toast, setToast] = useState(null);
  const [sizeFor, setSizeFor] = useState(null);
  const [size, setSize] = useState('M');
  const [drawer, setDrawer] = useState(false);
  const [recent, setRecent] = useState(() => sonBakilanlar());
  const listRef = useRef(null);
  const toastTimer = useRef();

  const notify = (text, type = 'ok') => {
    setToast({ text, type });
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 2600);
  };

  const update = (patch) => {
    const next = new URLSearchParams(params);
    Object.entries(patch).forEach(([k, v]) => (v ? next.set(k, v) : next.delete(k)));
    setParams(next);
    setDrawer(false);
  };
  const clearAll = () => setParams(filters.sirala ? { sirala: filters.sirala } : {});

  // Ürünler
  const load = useCallback(async (pageNo) => {
    setState(pageNo === 1 ? 'loading' : 'more');
    try {
      const res = await fetch(`${API_URL}/api/catalog?${queryString}&sayfa=${pageNo}&limit=${PAGE_SIZE}`);
      if (!res.ok) throw new Error();
      const data = await res.json();
      setItems((prev) => (pageNo === 1 ? data.items : [...prev, ...data.items]));
      setTotal(data.total);
      setPage(pageNo);
      setState('ready');
    } catch {
      setState('error');
    }
  }, [queryString]);

  useEffect(() => { load(1); }, [load]);

  // Esc ile pencere / çekmece kapansın
  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') { setSizeFor(null); setDrawer(false); } };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // Filtre paneli verileri
  useEffect(() => {
    fetch(`${API_URL}/api/catalog/facets?${queryString}`)
      .then((r) => r.json())
      .then((d) => setFacets({ categories: d.categories || [], colors: d.colors || [] }))
      .catch(() => {});
  }, [queryString]);

  // Favoriler ve sepet sayısı
  useEffect(() => {
    if (!user) return;
    fetch(`${API_URL}/api/favorites/${user.UserID}`).then((r) => r.json())
      .then((d) => setFavs(Array.isArray(d) ? d.map((f) => f.ProductID) : [])).catch(() => {});
    fetch(`${API_URL}/api/cart/${user.UserID}`).then((r) => r.json())
      .then((d) => setCartCount(Array.isArray(d) ? d.reduce((s, i) => s + (Number(i.Quantity) || 1), 0) : 0)).catch(() => {});
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    document.title = isLanding ? 'E-GİYİM · Giyim Merkezi' : `${baslik()} · E-GİYİM`;
  }); // eslint-disable-line react-hooks/exhaustive-deps

  const toggleFav = async (p) => {
    if (!user) return notify('Favorilere eklemek için giriş yapmalısın.', 'err');
    const on = favs.includes(p.ProductID);
    setFavs((f) => (on ? f.filter((id) => id !== p.ProductID) : [...f, p.ProductID]));
    notify(on ? 'Favorilerden çıkarıldı' : 'Favorilere eklendi');
    try {
      await fetch(`${API_URL}/api/favorites/toggle`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId: user.UserID, productId: p.ProductID }),
      });
    } catch { /* yoksay */ }
  };

  const openSize = (p) => {
    if (!user) return notify('Sepete eklemek için giriş yapmalısın.', 'err');
    setSize('M');
    setSizeFor(p);
  };

  const addToCart = async () => {
    const p = sizeFor;
    setSizeFor(null);
    try {
      const res = await fetch(`${API_URL}/api/cart/add`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId: user.UserID, productId: p.ProductID, size }),
      });
      if (!res.ok) throw new Error();
      setCartCount((c) => c + 1);
      notify(`Sepete eklendi · Beden ${size}`);
    } catch {
      notify('Ürün sepete eklenemedi.', 'err');
    }
  };

  function baslik() {
    if (filters.q) return `“${filters.q}” için sonuçlar`;
    const g = CINSIYET.find((x) => x.key === filters.cinsiyet)?.label;
    const cats = filters.kategori.split(',').filter(Boolean);
    const c = cats.length === 1 ? kategoriAdi(cats[0]) : '';
    if (g && c) return `${g} ${c}`;
    if (g) return `${g} Giyim`;
    if (c) return c;
    if (filters.hizli) return 'Hızlı Teslimat';
    return 'Tüm Ürünler';
  }

  // Aktif filtre etiketleri
  const chips = [];
  if (filters.q) chips.push({ label: `Arama: ${filters.q}`, patch: { q: '' } });
  if (filters.cinsiyet) chips.push({ label: CINSIYET.find((x) => x.key === filters.cinsiyet)?.label, patch: { cinsiyet: '' } });
  filters.kategori.split(',').filter(Boolean).forEach((c) =>
    chips.push({ label: kategoriAdi(c), patch: { kategori: filters.kategori.split(',').filter((x) => x !== c).join(',') } }));
  filters.renk.split(',').filter(Boolean).forEach((c) =>
    chips.push({ label: renkAdi(c), patch: { renk: filters.renk.split(',').filter((x) => x !== c).join(',') } }));
  if (filters.min || filters.max) chips.push({ label: `${filters.min || 0} – ${filters.max || '∞'} TL`, patch: { min: '', max: '' } });
  if (filters.hizli) chips.push({ label: 'Hızlı teslimat', patch: { hizli: '' } });

  const scrollToList = () => listRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });

  return (
    <div className="gm-page">
      <StoreHeader
        favCount={favs.length}
        cartCount={cartCount}
        query={filters.q}
        activeGender={filters.cinsiyet}
        activeCategory={filters.kategori}
        onSearch={(q) => update({ q })}
      />

      {toast && <div className={`gm-toast gm-toast--${toast.type}`} role="status">{toast.text}</div>}

      <main className="gm-main">
        {isLanding && (
          <>
            {/* ---------- Vitrin ---------- */}
            <section className="gm-hero">
              <div className="gm-hero__main">
                <img className="gm-hero__photo" src={HERO.main} alt="" fetchPriority="high" decoding="async" width="900" height="1100" />
                <div className="gm-hero__text">
                  <span className="gm-kicker">Yeni sezon</span>
                  <h1>Sade parçalar,<br /><em>güçlü kombinler.</em></h1>
                  <p>Her gün giyeceğin temel parçalardan özel gün kombinlerine, yeni sezonu keşfet.</p>
                  <div className="gm-hero__cta">
                    <button type="button" className="gm-btn" onClick={scrollToList}>Alışverişe başla</button>
                    <Link to="/ai-support" className="gm-btn gm-btn--ghost"><CameraIcon size={18} /> Görselle ara</Link>
                  </div>
                </div>
              </div>
              <div className="gm-hero__side">
                {[['kadin', 'Kadın', 'Elbise, bluz, kot ve dahası'], ['erkek', 'Erkek', 'Gömlek, tişört, ceket'], ['cocuk', 'Çocuk', 'Rahat ve renkli parçalar']].map(([k, label, sub]) => (
                  <Link key={k} to={`/home?cinsiyet=${k}`} className="gm-tile">
                    <img className="gm-tile__img" src={HERO[k]} alt="" fetchPriority="high" decoding="async" style={{ objectPosition: TILE_POS[k] }} />
                    <span className="gm-tile__label"><strong>{label}</strong><small>{sub}</small></span>
                    <span className="gm-tile__go" aria-hidden="true">→</span>
                  </Link>
                ))}
              </div>
            </section>

            {/* ---------- Avantajlar ---------- */}
            <section className="gm-perks">
              <div><TruckIcon /><p><strong>Ücretsiz kargo</strong><span>500 TL ve üzeri siparişlerde</span></p></div>
              <div><BoltIcon /><p><strong>Hızlı teslimat</strong><span>Etiketli ürünlerde öncelikli gönderim</span></p></div>
              <div><ReturnIcon /><p><strong>Kolay iptal</strong><span>Siparişini hesabından yönet</span></p></div>
              <div><CameraIcon /><p><strong>Görselle ara</strong><span>Fotoğrafını yükle, benzerini bul</span></p></div>
            </section>

            {/* ---------- Stil Asistanı tanıtımı ---------- */}
            <section className="gm-aiband">
              <div className="gm-aiband__text">
                <span className="gm-kicker">Yapay zeka destekli</span>
                <h2>Ne giyeceğini <em>birlikte</em> bulalım.</h2>
                <p>Bütçeni ve tarzını yaz, sana uygun ürünleri ve kombinleri önerelim. Beğendiğin bir kıyafetin fotoğrafını yükle, benzerlerini saniyeler içinde göster.</p>
              </div>
              <div className="gm-aiband__actions">
                <Link to="/ai-support" className="gm-btn"><SparkIcon size={18} /> Stil Asistanı'na sor</Link>
                <Link to="/ai-support#gorsel" className="gm-btn gm-btn--ghost"><CameraIcon size={18} /> Fotoğrafla ara</Link>
              </div>
            </section>

            {/* ---------- Son baktıkların ---------- */}
            {recent.length > 0 && (
              <section className="gm-section">
                <div className="gm-section__head">
                  <h2>Son baktıkların</h2>
                  <button type="button" className="gm-textbtn" onClick={() => { sonBakilanlariTemizle(); setRecent([]); }}>Geçmişi temizle</button>
                </div>
                <div className="gm-recent">
                  {recent.slice(0, 6).map((p) => (
                    <ProductCard key={p.ProductID} product={p} isFav={favs.includes(p.ProductID)} onFav={toggleFav} onAdd={openSize} />
                  ))}
                </div>
              </section>
            )}

            {/* ---------- Kategoriler ---------- */}
            {facets.categories.length > 0 && (
              <section className="gm-section">
                <div className="gm-section__head">
                  <h2>Kategorilere göz at</h2>
                </div>
                <div className="gm-cats">
                  {facets.categories.slice(0, 10).map((c) => (
                    <Link key={c.value} to={`/home?kategori=${encodeURIComponent(c.value)}`} className="gm-cat">
                      <span className="gm-cat__img">
                        <img src={kucukResim(c.image)} alt="" loading="lazy" onError={(e) => resimHatasi(e, c.image)} />
                      </span>
                      <strong>{kategoriAdi(c.value)}</strong>
                      <small>{sayi(c.count)} ürün</small>
                    </Link>
                  ))}
                </div>
              </section>
            )}
          </>
        )}

        {/* ---------- Ürün listesi ---------- */}
        <section className="gm-listing" ref={listRef}>
          {!isLanding && (
            <nav className="gm-crumbs" aria-label="Sayfa yolu">
              <Link to="/home">Ana sayfa</Link><span>/</span><span>{baslik()}</span>
            </nav>
          )}

          <div className="gm-listing__head">
            <div>
              <h2>{isLanding ? 'Senin için seçtiklerimiz' : baslik()}</h2>
              <p className="gm-muted">{state === 'loading' ? 'Ürünler yükleniyor…' : `${sayi(total)} ürün`}</p>
            </div>
            <div className="gm-listing__tools">
              <button type="button" className="gm-filterbtn" onClick={() => setDrawer(true)}>
                <FilterIcon size={18} /> Filtrele{chips.length ? ` (${chips.length})` : ''}
              </button>
              <label className="gm-sort">
                <span>Sırala</span>
                <select value={filters.sirala || 'onerilen'} onChange={(e) => update({ sirala: e.target.value === 'onerilen' ? '' : e.target.value })}>
                  {SIRALAMA.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                </select>
              </label>
            </div>
          </div>

          {chips.length > 0 && (
            <div className="gm-chips">
              {chips.map((c) => (
                <button key={c.label} type="button" className="gm-chip" onClick={() => update(c.patch)}>
                  {c.label} <CloseIcon size={14} />
                </button>
              ))}
              <button type="button" className="gm-textbtn" onClick={clearAll}>Tümünü temizle</button>
            </div>
          )}

          <div className="gm-listing__body">
            <aside className={`gm-aside ${drawer ? 'is-open' : ''}`}>
              <div className="gm-aside__head">
                <strong>Filtreler</strong>
                <button type="button" onClick={() => setDrawer(false)} aria-label="Filtreleri kapat"><CloseIcon /></button>
              </div>
              <FilterPanel filters={filters} facets={facets} onChange={update} />
            </aside>
            {drawer && <div className="gm-scrim" onClick={() => setDrawer(false)} />}

            <div className="gm-grid-wrap">
              {state === 'error' && (
                <div className="gm-empty">
                  <h3>Ürünler yüklenemedi</h3>
                  <p>Sunucuya ulaşılamadı. Backend'in çalıştığından emin olup tekrar dene.</p>
                  <button type="button" className="gm-btn" onClick={() => load(1)}>Tekrar dene</button>
                </div>
              )}

              {state === 'loading' && (
                <div className="gm-grid">
                  {Array.from({ length: 8 }).map((_, i) => <div key={i} className="gm-skel"><span /><i /><i /><i /></div>)}
                </div>
              )}

              {state !== 'loading' && state !== 'error' && items.length === 0 && (
                <div className="gm-empty">
                  <h3>Aradığın kriterlere uygun ürün bulamadık</h3>
                  <p>Filtrelerden birkaçını kaldırmayı ya da farklı bir kelimeyle aramayı dene.</p>
                  <button type="button" className="gm-btn" onClick={clearAll}>Filtreleri temizle</button>
                </div>
              )}

              {items.length > 0 && state !== 'loading' && (
                <>
                  <div className="gm-grid">
                    {items.map((p, i) => (
                      <ProductCard key={p.ProductID} product={p} priority={i < 8} isFav={favs.includes(p.ProductID)} onFav={toggleFav} onAdd={openSize} />
                    ))}
                  </div>

                  <div className="gm-more">
                    <p>{sayi(items.length)} / {sayi(total)} ürün gösteriliyor</p>
                    <div className="gm-more__bar"><span style={{ width: `${total ? (items.length / total) * 100 : 0}%` }} /></div>
                    {items.length < total && (
                      <button type="button" className="gm-btn gm-btn--outline" disabled={state === 'more'} onClick={() => load(page + 1)}>
                        {state === 'more' ? 'Yükleniyor…' : 'Daha fazla ürün göster'}
                      </button>
                    )}
                  </div>
                </>
              )}
            </div>
          </div>
        </section>
      </main>

      <StoreFooter />

      {/* ---------- Beden seçimi ---------- */}
      {sizeFor && (
        <div className="gm-modal" role="dialog" aria-modal="true" aria-label="Beden seç" onClick={() => setSizeFor(null)}>
          <div className="gm-modal__box" onClick={(e) => e.stopPropagation()}>
            <button type="button" className="gm-modal__x" onClick={() => setSizeFor(null)} aria-label="Kapat"><CloseIcon /></button>
            <div className="gm-modal__product">
              <img src={kucukResim(sizeFor.ImageURL)} alt="" onError={(e) => resimHatasi(e, sizeFor.ImageURL)} />
              <div>
                <p className="gm-card__brand">{sizeFor.Brand || sizeFor.SellerName}</p>
                <p className="gm-modal__name">{sizeFor.ProductName}</p>
              </div>
            </div>
            <p className="gm-modal__label">Beden seç</p>
            <div className="gm-sizes">
              {BEDENLER.map((b) => (
                <button key={b} type="button" className={size === b ? 'is-on' : ''} onClick={() => setSize(b)}>{b}</button>
              ))}
            </div>
            <button type="button" className="gm-btn gm-btn--block" onClick={addToCart}>Sepete ekle</button>
          </div>
        </div>
      )}
    </div>
  );
}
