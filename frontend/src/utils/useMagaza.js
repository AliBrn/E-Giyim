// Mağaza sayfalarında ortak kullanılan durum: favoriler, sepet sayısı ve kısa bildirimler
import { useEffect, useRef, useState } from 'react';
import { API_URL } from '../config';
import { getSession } from '../session';

export default function useMagaza() {
  const user = getSession('user');
  const [favs, setFavs] = useState([]);
  const [cartCount, setCartCount] = useState(0);
  const [toast, setToast] = useState(null);
  const timer = useRef();

  useEffect(() => {
    if (!user) return;
    fetch(`${API_URL}/api/favorites/${user.UserID}`).then((r) => r.json())
      .then((d) => setFavs(Array.isArray(d) ? d.map((f) => f.ProductID) : [])).catch(() => {});
    fetch(`${API_URL}/api/cart/${user.UserID}`).then((r) => r.json())
      .then((d) => setCartCount(Array.isArray(d) ? d.reduce((s, i) => s + (Number(i.Quantity) || 1), 0) : 0)).catch(() => {});
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const notify = (text, type = 'ok') => {
    setToast({ text, type });
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setToast(null), 2600);
  };

  const toggleFav = async (productId) => {
    if (!user) return notify('Favorilere eklemek için giriş yapmalısın.', 'err');
    const on = favs.includes(productId);
    setFavs((f) => (on ? f.filter((id) => id !== productId) : [...f, productId]));
    notify(on ? 'Favorilerden çıkarıldı' : 'Favorilere eklendi');
    try {
      await fetch(`${API_URL}/api/favorites/toggle`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId: user.UserID, productId }),
      });
    } catch { /* yoksay */ }
  };

  const addToCart = async (productId, size) => {
    if (!user) { notify('Sepete eklemek için giriş yapmalısın.', 'err'); return false; }
    try {
      const res = await fetch(`${API_URL}/api/cart/add`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId: user.UserID, productId, size }),
      });
      if (!res.ok) throw new Error();
      setCartCount((c) => c + 1);
      notify(`Sepete eklendi · Beden ${size}`);
      return true;
    } catch {
      notify('Ürün sepete eklenemedi.', 'err');
      return false;
    }
  };

  return { user, favs, cartCount, toast, notify, toggleFav, addToCart };
}
