// =====================================================================
//  Örnek veri: yönetici panelini dolu görmek için
//  Kullanım (backend çalışırken):  npm run demo   (ya da: cd Backend && node demo_veri.js)
//  --bir-kez : demo hesaplar zaten varsa hiçbir şey yapmaz (Docker kurulumu bunu kullanır)
//  Eklenenler (API üzerinden, gerçek kullanıcı akışıyla):
//   - Onay bekleyen 3 mağaza başvurusu
//   - 4 müşteri; her biri gerçek ürünlerden sipariş verir (bazıları kuponlu) ve soru sorar
//  Tekrar çalıştırılırsa var olan hesapları kullanır, yeni sipariş ekler.
// =====================================================================
const BASE = process.env.API_URL || 'http://localhost:3000';
const SIFRE = 'Demo1234';

function aktor() {
  const jar = {};
  return async (method, path, body) => {
    const res = await fetch(BASE + path, {
      method,
      headers: { 'Content-Type': 'application/json', Cookie: Object.entries(jar).map(([k, v]) => `${k}=${v}`).join('; ') },
      body: body ? JSON.stringify(body) : undefined,
    });
    for (const c of res.headers.getSetCookie?.() || []) {
      const [pair] = c.split(';'); const i = pair.indexOf('=');
      const k = pair.slice(0, i).trim(), v = pair.slice(i + 1).trim();
      if (v) jar[k] = v; else delete jar[k];
    }
    let data = null; try { data = await res.json(); } catch { /* boş */ }
    return { status: res.status, data };
  };
}

const MAGAZALAR = [
  { storeName: 'Lina Triko Atölyesi', username: 'linatriko', email: 'lina@demo.egiyim.com', phone: '05321112233', city: 'Bursa', taxNumber: '4810293746' },
  { storeName: 'Ege Keten', username: 'egeketen', email: 'info@demo.egiyim.com', phone: '05442223344', city: 'İzmir', taxNumber: '7720194583' },
  { storeName: "Nehir'in Butiği", username: 'nehirbutik', email: 'nehir@demo.egiyim.com', phone: '05053334455', city: 'Ankara', taxNumber: '12345678901' },
];

const MUSTERILER = [
  { fullName: 'Zeynep Kaya', username: 'zeynepkaya', email: 'zeynep@demo.egiyim.com', phone: '05551230001', address: 'Caferağa Mah. Moda Cad. No:12 D:4, Kadıköy / İstanbul', kupon: 'HOSGELDIN', ara: 'kadin', soru: 'Kumaşı terletir mi? Yazın giymeye uygun mu?' },
  { fullName: 'Mehmet Demir', username: 'mehmetdemir', email: 'mehmet@demo.egiyim.com', phone: '05551230002', address: 'Alsancak Mah. 1453 Sok. No:8, Konak / İzmir', kupon: '', ara: 'erkek', soru: "Kalıbı dar mı? Normalde L giyiyorum, L'yi alsam olur mu?" },
  { fullName: 'Elif Şahin', username: 'elifsahin', email: 'elif@demo.egiyim.com', phone: '05551230003', address: 'Kızılay Mah. Atatürk Blv. No:45 D:9, Çankaya / Ankara', kupon: 'KARGOBEDAVA', ara: 'kadin', soru: 'Bu ürünün başka rengi gelecek mi?' },
  { fullName: 'Can Yıldız', username: 'canyildiz', email: 'can@demo.egiyim.com', phone: '05551230004', address: 'Nilüfer Mah. Fatih Sultan Mehmet Blv. No:3, Nilüfer / Bursa', kupon: 'YENIYIL150', ara: 'erkek', soru: 'Yıkamada çeker mi?' },
];

const rastgele = (arr, n) => [...arr].sort(() => Math.random() - 0.5).slice(0, n);

(async () => {
  console.log(`E-GİYİM örnek veri · ${BASE}\n`);
  try { await fetch(`${BASE}/api/catalog?limit=1`); }
  catch { console.log('✗ Backend\'e ulaşılamadı. Önce "node server.js" ile backend\'i başlat.'); process.exit(1); }

  if (process.argv.includes('--bir-kez')) {
    const g = await aktor()('POST', '/api/login', { email: MUSTERILER[0].email, password: SIFRE });
    if (g.data?.success) { console.log('Örnek veriler zaten var, atlanıyor.'); return; }
  }
  console.log('▶ Mağaza başvuruları');
  for (const m of MAGAZALAR) {
    const r = await aktor()('POST', '/api/seller-register', { ...m, password: SIFRE });
    console.log(`  ${r.data?.success ? '✓' : '•'} ${m.storeName}${r.data?.success ? ' — onay bekliyor' : ` — ${r.data?.message || 'zaten var'}`}`);
  }

  console.log('\n▶ Müşteriler ve siparişler');
  for (const m of MUSTERILER) {
    const a = aktor();
    const kayit = await a('POST', '/api/register', { ...m, password: SIFRE });
    const giris = await a('POST', '/api/login', { email: m.email, password: SIFRE });
    if (!giris.data?.success) { console.log(`  ✗ ${m.fullName}: giriş yapılamadı (${giris.data?.message})`); continue; }
    const user = giris.data.user;

    const katalog = await a('GET', `/api/catalog?cinsiyet=${m.ara}&sirala=puan&limit=40`);
    const urunler = rastgele((katalog.data?.items || []).filter((p) => p.Stock >= 3), 2 + Math.floor(Math.random() * 2));
    for (const p of urunler) {
      await a('POST', '/api/cart/add', { userId: user.UserID, productId: p.ProductID, size: rastgele(['S', 'M', 'L', 'XL'], 1)[0], quantity: 1 });
    }
    let siparis = await a('POST', '/api/orders/create', { userId: user.UserID, address: `${m.fullName} · ${m.phone} — ${m.address}`, couponCode: m.kupon });
    if (!siparis.data?.success && m.kupon) {
      siparis = await a('POST', '/api/orders/create', { userId: user.UserID, address: `${m.fullName} · ${m.phone} — ${m.address}`, couponCode: '' });
    }
    if (urunler[0]) await a('POST', '/api/questions/add', { userId: user.UserID, productId: urunler[0].ProductID, question: m.soru });
    await a('POST', '/api/favorites/toggle', { userId: user.UserID, productId: urunler[urunler.length - 1]?.ProductID });

    console.log(`  ${siparis.data?.success ? '✓' : '✗'} ${m.fullName}${kayit.data?.success ? ' (yeni)' : ''} — ${siparis.data?.success
      ? `sipariş #${siparis.data.orderId}, ${siparis.data.total.toLocaleString('tr-TR')} TL${siparis.data.discount ? ` (kupon −${siparis.data.discount} TL)` : ''}`
      : siparis.data?.message}`);
  }

  console.log('\nBitti. Yönetici panelini yenile: başvurular, müşteriler, siparişler ve kupon kullanımları görünecek.');
  console.log(`Demo hesapların şifresi: ${SIFRE}  (ör. zeynep@demo.egiyim.com)`);
})().catch((e) => { console.error('✗ Beklenmeyen hata:', e.message); process.exit(1); });
