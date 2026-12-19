import { useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { API_URL } from '../config';
import StoreHeader from '../components/store/StoreHeader';
import StoreFooter from '../components/store/StoreFooter';
import ProductCard, { Stars } from '../components/store/ProductCard';
import { HeartIcon, TruckIcon, ReturnIcon, BoltIcon, CameraIcon, BoxIcon } from '../components/store/Icons';
import useMagaza from '../utils/useMagaza';
import { sonBakilanaEkle } from '../utils/sonBakilan';
import {
  BOS_RESIM, CINSIYET, cinsiyetAdi, cinsiyetKey, fiyat, kategoriAdi, kullanimAdi, renkAdi, renkKodu,
  resimAdresi, sayi, sezonAdi, tarih,
} from '../utils/katalog';
import '../components/store/store.css';
import './ProductDetail.css';

const BEDENLER = ['XS', 'S', 'M', 'L', 'XL', 'XXL'];
const BEDEN_TABLOSU = [
  ['XS', '80–84', '62–66', '86–90'],
  ['S', '86–90', '68–72', '92–96'],
  ['M', '92–96', '74–78', '98–102'],
  ['L', '98–102', '80–84', '104–108'],
  ['XL', '104–110', '86–92', '110–116'],
  ['XXL', '112–118', '94–100', '118–124'],
];

export default function ProductDetail() {
  const { id } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const { user, favs, cartCount, toast, notify, toggleFav, addToCart } = useMagaza();

  // Karttan gelen bilgiyle sayfa anında açılır, ayrıntılar arkadan yüklenir
  const [product, setProduct] = useState(location.state?.product || null);
  const [similar, setSimilar] = useState([]);
  const [state, setState] = useState(location.state?.product ? 'partial' : 'loading');
  const [size, setSize] = useState('');
  const [tab, setTab] = useState('ozellik');
  const [guide, setGuide] = useState(false);
  const [imgLoaded, setImgLoaded] = useState(false);

  const [reviews, setReviews] = useState([]);
  const [questions, setQuestions] = useState([]);
  const [comment, setComment] = useState('');
  const [rating, setRating] = useState(5);
  const [question, setQuestion] = useState('');
  const [sending, setSending] = useState(false);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' });
    setProduct(location.state?.product || null);
    setState(location.state?.product ? 'partial' : 'loading');
    setSize('');
    setTab('ozellik');
    setImgLoaded(false);

    fetch(`${API_URL}/api/catalog/product/${id}`)
      .then((r) => (r.ok ? r.json() : Promise.reject(r.status)))
      .then((d) => { setProduct(d.product); setSimilar(d.similar || []); setState('ready'); })
      .catch((code) => setState(code === 404 ? 'notfound' : 'error'));
    fetch(`${API_URL}/api/reviews/${id}`).then((r) => r.json()).then((d) => setReviews(Array.isArray(d) ? d : [])).catch(() => {});
    fetch(`${API_URL}/api/questions/${id}`).then((r) => r.json()).then((d) => setQuestions(Array.isArray(d) ? d : [])).catch(() => {});
  }, [id]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (product) document.title = `${product.ProductName} · E-GİYİM`;
    if (state === 'ready' && product) sonBakilanaEkle(product);
  }, [product, state]);

  // Değerlendirme özeti
  const summary = useMemo(() => {
    const dist = [5, 4, 3, 2, 1].map((s) => reviews.filter((r) => Number(r.Rating) === s).length);
    const avg = reviews.length ? reviews.reduce((t, r) => t + Number(r.Rating || 0), 0) / reviews.length : Number(product?.Rating || 0);
    return { dist, avg };
  }, [reviews, product]);

  if (state === 'notfound' || (state === 'error' && !product)) {
    return (
      <div className="gm-page">
        <StoreHeader favCount={favs.length} cartCount={cartCount} />
        <main className="gm-main">
          <div className="gm-empty pd-missing">
            <h3>{state === 'notfound' ? 'Bu ürün artık satışta değil' : 'Ürün bilgisi alınamadı'}</h3>
            <p>{state === 'notfound' ? 'Aradığın ürün kaldırılmış olabilir. Benzer ürünlere göz atabilirsin.' : 'Sunucuya ulaşılamadı. Backend\'in çalıştığından emin olup tekrar dene.'}</p>
            <Link to="/home" className="gm-btn">Alışverişe dön</Link>
          </div>
        </main>
        <StoreFooter />
      </div>
    );
  }

  if (!product) {
    return (
      <div className="gm-page">
        <StoreHeader favCount={favs.length} cartCount={cartCount} />
        <main className="gm-main">
          <div className="pd-grid pd-skeleton"><div className="gm-skel"><span /></div><div className="gm-skel"><i /><i /><i /><i /></div></div>
        </main>
      </div>
    );
  }

  const p = product;
  const stok = Number(p.Stock);
  const tukendi = stok < 1;
  const fav = favs.includes(p.ProductID);
  const gKey = cinsiyetKey(p.Gender);
  const gLabel = CINSIYET.find((g) => g.key === gKey)?.label;

  const ekle = async () => {
    if (!size) return notify('Lütfen bir beden seç.', 'err');
    await addToCart(p.ProductID, size);
  };

  const yorumGonder = async (e) => {
    e.preventDefault();
    if (!comment.trim()) return notify('Lütfen yorumunu yaz.', 'err');
    setSending(true);
    try {
      const res = await fetch(`${API_URL}/api/reviews/add`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId: user.UserID, productId: p.ProductID, rating, comment: comment.trim() }),
      });
      const data = await res.json().catch(() => ({}));
      if (data.success) {
        notify('Değerlendirmen eklendi, teşekkürler!');
        setComment('');
        fetch(`${API_URL}/api/reviews/${id}`).then((r) => r.json()).then((d) => setReviews(Array.isArray(d) ? d : []));
      } else notify(data.message || 'Değerlendirme gönderilemedi.', 'err');
    } catch { notify('Değerlendirme gönderilemedi.', 'err'); }
    setSending(false);
  };

  const soruGonder = async (e) => {
    e.preventDefault();
    if (!question.trim()) return notify('Lütfen sorunu yaz.', 'err');
    setSending(true);
    try {
      const res = await fetch(`${API_URL}/api/questions/add`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId: user.UserID, productId: p.ProductID, question: question.trim() }),
      });
      const data = await res.json().catch(() => ({}));
      if (data.success) {
        notify('Sorun satıcıya iletildi');
        setQuestion('');
        fetch(`${API_URL}/api/questions/${id}`).then((r) => r.json()).then((d) => setQuestions(Array.isArray(d) ? d : []));
      } else notify(data.message || 'Soru gönderilemedi.', 'err');
    } catch { notify('Soru gönderilemedi.', 'err'); }
    setSending(false);
  };

  const ozellikler = [
    ['Kategori', kategoriAdi(p.Category)],
    ['Cinsiyet', p.Gender && cinsiyetAdi(p.Gender)],
    ['Renk', p.Color && renkAdi(p.Color)],
    ['Marka', p.Brand],
    ['Sezon', p.Season && sezonAdi(p.Season)],
    ['Kullanım', p.Usage && kullanimAdi(p.Usage)],
    ['Koleksiyon yılı', p.Year && String(p.Year).replace('.0', '')],
    ['Satıcı', p.SellerName],
    ['Ürün kodu', `EG-${p.ProductID}`],
  ].filter(([, v]) => v);

  return (
    <div className="gm-page">
      <StoreHeader favCount={favs.length} cartCount={cartCount} activeGender={gKey} />
      {toast && <div className={`gm-toast gm-toast--${toast.type}`} role="status">{toast.text}</div>}

      <main className="gm-main">
        <nav className="gm-crumbs" aria-label="Sayfa yolu">
          <Link to="/home">Ana sayfa</Link>
          {gLabel && <><span>/</span><Link to={`/home?cinsiyet=${gKey}`}>{gLabel}</Link></>}
          <span>/</span><Link to={`/home?kategori=${encodeURIComponent(p.Category)}${gKey ? `&cinsiyet=${gKey}` : ''}`}>{kategoriAdi(p.Category)}</Link>
          <span>/</span><span className="pd-crumb-last">{p.ProductName}</span>
        </nav>

        <section className="pd-grid">
          {/* ---------- Görsel ---------- */}
          <div className="pd-media">
            <div className={`pd-media__frame ${imgLoaded ? 'is-loaded' : ''}`}>
              <img
                src={resimAdresi(p.ImageURL)}
                alt={p.ProductName}
                fetchPriority="high"
                onLoad={() => setImgLoaded(true)}
                onError={(e) => { e.currentTarget.src = BOS_RESIM; setImgLoaded(true); }}
              />
              {p.FastDelivery ? <span className="gm-badge gm-badge--fast pd-media__badge"><BoltIcon size={12} /> Hızlı teslimat</span> : null}
            </div>
            <Link to="/ai-support" className="pd-media__ai">
              <CameraIcon size={18} />
              <span><strong>Benzerini mi arıyorsun?</strong> Fotoğraf yükle, yapay zeka benzer ürünleri bulsun.</span>
            </Link>
          </div>

          {/* ---------- Bilgiler ---------- */}
          <div className="pd-info">
            <p className="pd-brand">{p.Brand || p.SellerName}</p>
            <h1 className="pd-title">{p.ProductName}</h1>
            <button type="button" className="pd-rating" onClick={() => { setTab('yorum'); document.getElementById('pd-tabs')?.scrollIntoView({ behavior: 'smooth' }); }}>
              <Stars value={summary.avg} size={15} />
              <strong>{summary.avg.toFixed(1)}</strong>
              <span>{sayi(reviews.length || p.ReviewCount || 0)} değerlendirme</span>
              {questions.length > 0 && <span>· {questions.length} soru</span>}
            </button>

            <div className="pd-price">{fiyat(p.Price)}</div>
            <p className="pd-ship">{Number(p.Price) >= 500 ? 'Bu ürünle kargo ücretsiz' : `${fiyat(500 - Number(p.Price))} daha ekle, kargo ücretsiz olsun`}</p>

            {p.Color && (
              <div className="pd-row">
                <span className="pd-label">Renk</span>
                <span className="pd-color"><i style={{ background: renkKodu(p.Color) }} />{renkAdi(p.Color)}</span>
              </div>
            )}

            <div className="pd-row pd-row--top">
              <span className="pd-label">Beden {size && <b>· {size}</b>}</span>
              <button type="button" className="gm-textbtn" onClick={() => setGuide((g) => !g)}>{guide ? 'Beden tablosunu gizle' : 'Beden tablosu'}</button>
            </div>
            <div className="pd-sizes" role="radiogroup" aria-label="Beden">
              {BEDENLER.map((b) => (
                <button key={b} type="button" role="radio" aria-checked={size === b} className={size === b ? 'is-on' : ''} disabled={tukendi} onClick={() => setSize(b)}>{b}</button>
              ))}
            </div>
            {guide && (
              <table className="pd-guide">
                <caption>Genel ölçü tablosudur; ürünün kalıbına göre küçük farklar olabilir.</caption>
                <thead><tr><th>Beden</th><th>Göğüs (cm)</th><th>Bel (cm)</th><th>Basen (cm)</th></tr></thead>
                <tbody>{BEDEN_TABLOSU.map((r) => <tr key={r[0]}>{r.map((c, i) => <td key={i}>{c}</td>)}</tr>)}</tbody>
              </table>
            )}

            <p className={`pd-stock ${tukendi ? 'is-out' : stok < 10 ? 'is-low' : ''}`}>
              {tukendi ? 'Bu ürün tükendi' : stok < 10 ? `Acele et, son ${stok} ürün!` : 'Stokta var'}
            </p>

            <div className="pd-actions">
              <button type="button" className="gm-btn pd-add" disabled={tukendi} onClick={ekle}>
                {tukendi ? 'Tükendi' : 'Sepete ekle'}
              </button>
              <button type="button" className={`pd-fav ${fav ? 'is-on' : ''}`} onClick={() => toggleFav(p.ProductID)} aria-pressed={fav} aria-label={fav ? 'Favorilerden çıkar' : 'Favorilere ekle'}>
                <HeartIcon size={22} filled={fav} />
              </button>
            </div>
            {cartCount > 0 && <button type="button" className="gm-textbtn pd-tocart" onClick={() => navigate('/cart')}>Sepete git ({cartCount} ürün) →</button>}

            <ul className="pd-perks">
              <li><TruckIcon size={20} /><span><strong>Kargo</strong>500 TL ve üzeri siparişlerde ücretsiz, altında 29,99 TL</span></li>
              {p.FastDelivery ? <li><BoltIcon size={20} /><span><strong>Hızlı teslimat</strong>Bu ürün öncelikli olarak kargoya verilir</span></li> : null}
              <li><ReturnIcon size={20} /><span><strong>Kolay iptal</strong>Hazırlanan siparişini hesabından iptal edebilirsin</span></li>
              <li><BoxIcon size={20} /><span><strong>Satıcı</strong>{p.SellerName}{p.SellerCity ? ` · ${p.SellerCity}` : ''}</span></li>
            </ul>
          </div>
        </section>

        {/* ---------- Sekmeler ---------- */}
        <section className="pd-tabs" id="pd-tabs">
          <div className="pd-tabs__bar" role="tablist">
            {[['ozellik', 'Ürün özellikleri'], ['yorum', `Değerlendirmeler (${reviews.length})`], ['soru', `Soru & Cevap (${questions.length})`]].map(([k, l]) => (
              <button key={k} type="button" role="tab" aria-selected={tab === k} className={tab === k ? 'is-on' : ''} onClick={() => setTab(k)}>{l}</button>
            ))}
          </div>

          {tab === 'ozellik' && (
            <div className="pd-panel pd-specs">
              <dl>
                {ozellikler.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}
              </dl>
              <p className="gm-muted">Ürün renkleri ekran ayarlarına göre küçük farklılıklar gösterebilir.</p>
            </div>
          )}

          {tab === 'yorum' && (
            <div className="pd-panel pd-reviews">
              <div className="pd-summary">
                <div className="pd-summary__score">
                  <strong>{summary.avg.toFixed(1)}</strong>
                  <Stars value={summary.avg} size={18} />
                  <span>{reviews.length} değerlendirme</span>
                </div>
                <div className="pd-summary__bars">
                  {summary.dist.map((n, i) => (
                    <div key={i}><span>{5 - i} yıldız</span><i><b style={{ width: `${reviews.length ? (n / reviews.length) * 100 : 0}%` }} /></i><em>{n}</em></div>
                  ))}
                </div>
              </div>

              <form className="pd-form" onSubmit={yorumGonder}>
                <p className="pd-form__title">Bu ürünü değerlendir</p>
                <div className="pd-stars-input" role="radiogroup" aria-label="Puan">
                  {[1, 2, 3, 4, 5].map((s) => (
                    <button key={s} type="button" role="radio" aria-checked={rating === s} className={s <= rating ? 'is-on' : ''} onClick={() => setRating(s)} aria-label={`${s} yıldız`}>★</button>
                  ))}
                  <span>{['', 'Hiç beğenmedim', 'Beğenmedim', 'İdare eder', 'Beğendim', 'Çok beğendim'][rating]}</span>
                </div>
                <textarea rows={3} value={comment} onChange={(e) => setComment(e.target.value)} placeholder="Kumaşı, kalıbı, rengi hakkında ne düşünüyorsun?" maxLength={1000} />
                <div className="pd-form__foot">
                  <span className="gm-muted">Değerlendirme, ürünü teslim aldıktan sonra yapılabilir.</span>
                  <button type="submit" className="gm-btn" disabled={sending}>Gönder</button>
                </div>
              </form>

              {reviews.length === 0 ? <p className="gm-muted pd-none">Henüz değerlendirme yok. İlk yorumu sen yap!</p> : (
                <ul className="pd-list">
                  {reviews.map((r) => (
                    <li key={r.ReviewID}>
                      <div className="pd-list__head">
                        <span className="pd-avatar">{(r.FullName || r.Username || 'K')[0].toUpperCase()}</span>
                        <div><strong>{r.FullName ? `${r.FullName.split(' ')[0]} ${r.FullName.split(' ').slice(1).map((x) => x[0] + '.').join(' ')}` : r.Username}</strong><small>{tarih(r.CreatedAt)}</small></div>
                        <Stars value={r.Rating} />
                      </div>
                      <p>{r.Comment}</p>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}

          {tab === 'soru' && (
            <div className="pd-panel pd-qa">
              <form className="pd-form" onSubmit={soruGonder}>
                <p className="pd-form__title">Satıcıya soru sor</p>
                <textarea rows={2} value={question} onChange={(e) => setQuestion(e.target.value)} placeholder="Ör. Bu ürünün kalıbı dar mı?" maxLength={500} />
                <div className="pd-form__foot">
                  <span className="gm-muted">Sorun ve cevabı bu sayfada herkese açık görünür.</span>
                  <button type="submit" className="gm-btn" disabled={sending}>Soruyu gönder</button>
                </div>
              </form>
              {questions.length === 0 ? <p className="gm-muted pd-none">Henüz soru sorulmamış.</p> : (
                <ul className="pd-list">
                  {questions.map((q) => (
                    <li key={q.QuestionID}>
                      <p className="pd-q"><b>S</b>{q.Question}<small>{q.Username} · {tarih(q.CreatedAt)}</small></p>
                      {q.Answer ? <p className="pd-a"><b>C</b>{q.Answer}<small>{p.SellerName}</small></p> : <p className="pd-wait">Satıcının cevabı bekleniyor</p>}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </section>

        {/* ---------- Benzer ürünler ---------- */}
        {similar.length > 0 && (
          <section className="gm-section pd-similar">
            <div className="gm-section__head">
              <h2>Benzer ürünler</h2>
              <Link to={`/home?kategori=${encodeURIComponent(p.Category)}${gKey ? `&cinsiyet=${gKey}` : ''}`} className="gm-textbtn">Tümünü gör</Link>
            </div>
            <div className="pd-similar__row">
              {similar.map((s) => (
                <ProductCard key={s.ProductID} product={s} isFav={favs.includes(s.ProductID)} onFav={(x) => toggleFav(x.ProductID)} onAdd={() => navigate(`/product/${s.ProductID}`, { state: { product: s } })} />
              ))}
            </div>
          </section>
        )}
      </main>

      <StoreFooter />
    </div>
  );
}
