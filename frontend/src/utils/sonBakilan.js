// Son bakılan ürünler: bu cihazda saklanır (en fazla 12 ürün)
const KEY = 'egiyim_son_bakilan';
const ALANLAR = ['ProductID', 'ProductName', 'Price', 'ImageURL', 'Category', 'Rating', 'ReviewCount', 'Stock', 'FastDelivery', 'Brand', 'SellerName'];

export function sonBakilanlar() {
  try { return JSON.parse(localStorage.getItem(KEY)) || []; } catch { return []; }
}

export function sonBakilanaEkle(p) {
  if (!p?.ProductID) return;
  const kisa = Object.fromEntries(ALANLAR.map((k) => [k, p[k]]));
  const list = [kisa, ...sonBakilanlar().filter((x) => x.ProductID !== p.ProductID)].slice(0, 12);
  try { localStorage.setItem(KEY, JSON.stringify(list)); } catch { /* depolama dolu */ }
}

export function sonBakilanlariTemizle() {
  localStorage.removeItem(KEY);
}
