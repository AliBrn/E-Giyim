import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { fiyat, kategoriAdi, sayi, kucukResim, resimHatasi } from '../../utils/katalog';
import { HeartIcon, BoltIcon } from './Icons';

export function Stars({ value = 0, size = 13 }) {
  const pct = Math.max(0, Math.min(100, (Number(value) / 5) * 100));
  const row = (cls) => (
    <span className={cls}>
      {[0, 1, 2, 3, 4].map((i) => (
        <svg key={i} width={size} height={size} viewBox="0 0 20 20" aria-hidden="true">
          <path d="M10 1.8l2.5 5.3 5.8.7-4.3 4 1.1 5.7L10 14.7l-5.1 2.8 1.1-5.7-4.3-4 5.8-.7L10 1.8Z" />
        </svg>
      ))}
    </span>
  );
  return (
    <span className="gm-stars" aria-label={`5 üzerinden ${Number(value).toFixed(1)} puan`}>
      {row('gm-stars__bg')}
      <span className="gm-stars__fill" style={{ width: `${pct}%` }}>{row('')}</span>
    </span>
  );
}

export default function ProductCard({ product: p, isFav, onFav, onAdd, priority = false }) {
  const [loaded, setLoaded] = useState(false);
  const imgRef = useRef(null);
  // Önbellekten anında gelen resimlerde load olayı kaçabilir
  useEffect(() => { if (imgRef.current?.complete) setLoaded(true); }, []);
  const stok = Number(p.Stock);
  const tukendi = stok < 1;
  return (
    <article className={`gm-card ${tukendi ? 'is-out' : ''}`}>
      <Link to={`/product/${p.ProductID}`} state={{ product: p }} className={`gm-card__media ${loaded ? 'is-loaded' : ''}`}>
        <img
          ref={imgRef}
          src={kucukResim(p.ImageURL)}
          alt={p.ProductName}
          loading={priority ? 'eager' : 'lazy'}
          fetchPriority={priority ? 'high' : 'auto'}
          decoding="async"
          width="300"
          height="400"
          onLoad={() => setLoaded(true)}
          onError={(e) => { resimHatasi(e, p.ImageURL); setLoaded(true); }}
        />
        <span className="gm-card__badges">
          {p.FastDelivery ? <span className="gm-badge gm-badge--fast"><BoltIcon size={12} /> Hızlı teslimat</span> : null}
          {!tukendi && stok < 10 ? <span className="gm-badge gm-badge--low">Son {stok} ürün</span> : null}
          {tukendi ? <span className="gm-badge gm-badge--out">Tükendi</span> : null}
        </span>
      </Link>

      <button
        type="button"
        className={`gm-card__fav ${isFav ? 'is-on' : ''}`}
        onClick={() => onFav(p)}
        aria-label={isFav ? 'Favorilerden çıkar' : 'Favorilere ekle'}
        aria-pressed={isFav}
      >
        <HeartIcon size={19} filled={isFav} />
      </button>

      <div className="gm-card__body">
        <p className="gm-card__brand">{p.Brand || p.SellerName}</p>
        <Link to={`/product/${p.ProductID}`} state={{ product: p }} className="gm-card__name" title={p.ProductName}>
          {p.ProductName}
        </Link>
        <p className="gm-card__meta">{kategoriAdi(p.Category)}</p>
        <div className="gm-card__rating">
          <Stars value={p.Rating || 0} />
          <span>{Number(p.Rating || 0).toFixed(1)}</span>
          <span className="gm-card__reviews">({sayi(p.ReviewCount || 0)})</span>
        </div>
        <div className="gm-card__bottom">
          <span className="gm-card__price">{fiyat(p.Price)}</span>
          <button type="button" className="gm-card__add" disabled={tukendi} onClick={() => onAdd(p)}>
            {tukendi ? 'Tükendi' : 'Sepete ekle'}
          </button>
        </div>
      </div>
    </article>
  );
}
