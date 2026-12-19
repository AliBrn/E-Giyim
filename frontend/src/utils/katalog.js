// Katalog yardımcıları: veritabanındaki İngilizce değerlerin Türkçe karşılıkları,
// fiyat biçimlendirme ve resim adresi düzeltme.
import { API_URL } from '../config';

export const KATEGORI_TR = {
  Tshirts: 'Tişört', Shirts: 'Gömlek', Kurtas: 'Kurta', Tops: 'Bluz', Jeans: 'Kot Pantolon',
  Shorts: 'Şort', Trousers: 'Pantolon', Dresses: 'Elbise', Sarees: 'Sari', 'Track Pants': 'Eşofman Altı',
  Sweatshirts: 'Sweatshirt', Sweaters: 'Kazak', Jackets: 'Ceket', Kurtis: 'Kurti', Tunics: 'Tunik',
  Nightdress: 'Gecelik', Leggings: 'Tayt', Capris: 'Kapri', 'Night suits': 'Pijama Takımı', Skirts: 'Etek',
  Dupatta: 'Şal', 'Kurta Sets': 'Kurta Takımı', 'Lounge Pants': 'Ev Pantolonu', Suspenders: 'Askı',
  Patiala: 'Patiala', 'Lounge Shorts': 'Ev Şortu', Jeggings: 'Jegging', Stockings: 'Çorap',
  Salwar: 'Şalvar', Churidar: 'Churidar', Tracksuits: 'Eşofman Takımı', 'Bath Robe': 'Bornoz',
  'Rain Jacket': 'Yağmurluk', Swimwear: 'Mayo', 'Baby Dolls': 'Babydoll', Jumpsuit: 'Tulum',
  Waistcoat: 'Yelek', Rompers: 'Romper', Tights: 'Külotlu Çorap', Blazers: 'Blazer Ceket',
  'Clothing Set': 'Takım', 'Salwar and Dupatta': 'Şalvar ve Şal', Shrug: 'Bolero', 'Nehru Jackets': 'Nehru Ceket',
  Robe: 'Sabahlık', 'Lehenga Choli': 'Lehenga', 'Lounge Tshirts': 'Ev Tişörtü', Belts: 'Kemer', 'Rain Trousers': 'Yağmur Pantolonu',
};

export const RENK = {
  Blue: ['Mavi', '#3b6fb6'], Black: ['Siyah', '#1d1d1d'], White: ['Beyaz', '#ffffff'], Grey: ['Gri', '#8f9197'],
  Green: ['Yeşil', '#4c8a4f'], Red: ['Kırmızı', '#c0392b'], 'Navy Blue': ['Lacivert', '#1f2d4d'], Pink: ['Pembe', '#e79ab4'],
  Purple: ['Mor', '#7a4b94'], Yellow: ['Sarı', '#e8c33f'], Brown: ['Kahverengi', '#7a5032'], Beige: ['Bej', '#d9c7a6'],
  Orange: ['Turuncu', '#e47d32'], Maroon: ['Bordo', '#6d1f2a'], Cream: ['Krem', '#f1e7cf'], Multi: ['Çok Renkli', 'conic-gradient(#e74c3c,#f1c40f,#2ecc71,#3498db,#9b59b6,#e74c3c)'],
  Olive: ['Haki Yeşil', '#6b6b2f'], 'Off White': ['Kırık Beyaz', '#f4f0e6'], Peach: ['Şeftali', '#f5b895'], Charcoal: ['Antrasit', '#3a3d40'],
  Magenta: ['Fuşya', '#c2185b'], Lavender: ['Lila', '#b8a6d9'], 'Grey Melange': ['Gri Melanj', '#a9a9ad'], Mustard: ['Hardal', '#c9a227'],
  Teal: ['Petrol', '#1f7a7a'], Rust: ['Kiremit', '#a84b2a'], Khaki: ['Haki', '#a89a6a'], 'Turquoise Blue': ['Turkuaz', '#2bb3c0'],
  Burgundy: ['Bordo', '#5b1a2a'], 'Sea Green': ['Deniz Yeşili', '#2e8b6e'],
};

export const CINSIYET = [
  { key: 'kadin', label: 'Kadın' },
  { key: 'erkek', label: 'Erkek' },
  { key: 'cocuk', label: 'Çocuk' },
];

const CINSIYET_TR = { Men: 'Erkek', Women: 'Kadın', Boys: 'Erkek Çocuk', Girls: 'Kız Çocuk', Unisex: 'Unisex' };

export const kategoriAdi = (v) => KATEGORI_TR[v] || v;
export const renkAdi = (v) => (RENK[v] ? RENK[v][0] : v);
export const renkKodu = (v) => (RENK[v] ? RENK[v][1] : '#ccc');
export const cinsiyetAdi = (v) => CINSIYET_TR[v] || v;

const tl = new Intl.NumberFormat('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export const fiyat = (n) => `${tl.format(Number(n) || 0)} TL`;
export const sayi = (n) => new Intl.NumberFormat('tr-TR').format(Number(n) || 0);

export const BOS_RESIM =
  "data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 300 400'><rect width='300' height='400' fill='%23efe9df'/><path d='M120 230c0-28 18-48 52-52-2 32-20 52-48 52' fill='%23cfc4b1'/></svg>";

// Ürün resmi adresini düzeltir (public/clean_dataset veya backend/uploads)
export function resimAdresi(url) {
  if (!url) return BOS_RESIM;
  if (url.startsWith('http') || url.startsWith('data:')) return url;
  if (url.includes('clean_dataset')) return url.startsWith('/') ? url : `/${url}`;
  if (url.includes('uploads')) return `${API_URL}/${url.replace(/^\/+/, '')}`;
  return url;
}

// Listeler ve kartlar için küçük önizleme (300x400 WebP, ~8 KB). Yoksa büyük resme döner.
export function kucukResim(url) {
  const m = /clean_dataset\/images\/(\d+)\.jpg$/i.exec(url || '');
  return m ? `/clean_dataset/thumbs/${m[1]}.webp` : resimAdresi(url);
}

// <img onError>: önizleme yoksa büyük resmi, o da yoksa boş görseli göster
export function resimHatasi(e, url) {
  const img = e.currentTarget;
  if (img.src.includes('/clean_dataset/thumbs/')) img.src = resimAdresi(url);
  else img.src = BOS_RESIM;
}

const SEZON = { Summer: 'Yaz', Fall: 'Sonbahar', Winter: 'Kış', Spring: 'İlkbahar' };
const KULLANIM = { Casual: 'Günlük', Ethnic: 'Etnik', Sports: 'Spor', Formal: 'Resmi', Party: 'Özel gün', 'Smart Casual': 'Smart casual', Travel: 'Seyahat' };
export const sezonAdi = (v) => SEZON[v] || v;
export const kullanimAdi = (v) => KULLANIM[v] || v;
export const cinsiyetKey = (g) => ({ Women: 'kadin', Girls: 'cocuk', Men: 'erkek', Boys: 'cocuk' }[g] || '');
export const tarih = (d) => {
  const t = new Date(d);
  return Number.isNaN(t.getTime()) ? '' : t.toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric' });
};

// Sepet toplamı (backend'deki hesapla aynı kurallar)
export const KARGO_ESIGI = 500;
export const KARGO_UCRETI = 29.99;
export function sepetToplam(subtotal, kupon) {
  const discount = kupon?.discount || 0;
  const shipping = subtotal === 0 || subtotal >= KARGO_ESIGI || kupon?.freeShipping ? 0 : KARGO_UCRETI;
  return { subtotal, discount, shipping, total: Math.max(0, subtotal - discount) + shipping };
}
export const KUPON_KEY = 'egiyim_kupon';
