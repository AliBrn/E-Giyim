import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { API_URL } from '../config';
import StoreHeader from '../components/store/StoreHeader';
import StoreFooter from '../components/store/StoreFooter';
import ProductCard from '../components/store/ProductCard';
import SizeModal from '../components/store/SizeModal';
import { HeartIcon } from '../components/store/Icons';
import useMagaza from '../utils/useMagaza';
import { sayi } from '../utils/katalog';
import '../components/store/store.css';
import './checkout.css';

export default function Favorites() {
  const { user, cartCount, toast, notify, addToCart } = useMagaza();
  const [items, setItems] = useState([]);
  const [state, setState] = useState('loading');
  const [sizeFor, setSizeFor] = useState(null);
  const [sirala, setSirala] = useState('son');

  useEffect(() => {
    document.title = 'Favorilerim · E-GİYİM';
    fetch(`${API_URL}/api/favorites/${user.UserID}`)
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((d) => { setItems(Array.isArray(d) ? d : []); setState('ready'); })
      .catch(() => setState('error'));
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const cikar = async (p) => {
    setItems((list) => list.filter((x) => x.ProductID !== p.ProductID));
    notify('Favorilerden çıkarıldı');
    await fetch(`${API_URL}/api/favorites/toggle`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ userId: user.UserID, productId: p.ProductID }),
    }).catch(() => {});
  };

  const sirali = [...items].sort((a, b) =>
    sirala === 'artan' ? a.Price - b.Price : sirala === 'azalan' ? b.Price - a.Price : 0);

  return (
    <div className="gm-page">
      <StoreHeader favCount={items.length} cartCount={cartCount} />
      {toast && <div className={`gm-toast gm-toast--${toast.type}`} role="status">{toast.text}</div>}

      <main className="gm-main">
        <div className="co-head co-head--fav">
          <div>
            <h1>Favorilerim</h1>
            <p className="gm-muted">{state === 'ready' ? `${sayi(items.length)} ürün` : 'Yükleniyor…'}</p>
          </div>
          {items.length > 1 && (
            <label className="gm-sort">
              <span>Sırala</span>
              <select value={sirala} onChange={(e) => setSirala(e.target.value)}>
                <option value="son">Son eklenen</option>
                <option value="artan">En düşük fiyat</option>
                <option value="azalan">En yüksek fiyat</option>
              </select>
            </label>
          )}
        </div>

        {state === 'loading' && (
          <div className="gm-grid">{Array.from({ length: 4 }).map((_, i) => <div key={i} className="gm-skel"><span /><i /><i /></div>)}</div>
        )}
        {state === 'error' && <div className="gm-empty"><h3>Favorilerin yüklenemedi</h3><p>Sunucuya ulaşılamadı.</p></div>}
        {state === 'ready' && items.length === 0 && (
          <div className="gm-empty co-empty">
            <span className="co-empty__icon"><HeartIcon size={32} /></span>
            <h3>Henüz favori ürünün yok</h3>
            <p>Beğendiğin ürünlerdeki kalbe dokun, burada seni beklesinler. Fiyatlarını ve stoklarını kolayca takip et.</p>
            <div className="co-empty__cta"><Link to="/home" className="gm-btn">Ürünleri keşfet</Link></div>
          </div>
        )}
        {state === 'ready' && items.length > 0 && (
          <div className="gm-grid co-favgrid">
            {sirali.map((p, i) => (
              <ProductCard key={p.ProductID} product={p} priority={i < 8} isFav onFav={cikar} onAdd={setSizeFor} />
            ))}
          </div>
        )}
      </main>

      <StoreFooter />

      {sizeFor && (
        <SizeModal
          product={sizeFor}
          onClose={() => setSizeFor(null)}
          onConfirm={async (size) => { const p = sizeFor; setSizeFor(null); await addToCart(p.ProductID, size); }}
        />
      )}
    </div>
  );
}
