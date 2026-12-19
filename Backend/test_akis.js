// =====================================================================
//  Satıcı ↔ Müşteri uçtan uca veri akışı testi
//  Kullanım (backend çalışırken, Backend klasöründe):   node test_akis.js
//  Yönetici bilgileri farklıysa:  set ADMIN_EMAIL=... && set ADMIN_PASSWORD=... && node test_akis.js
//
//  Betik gerçek veritabanında "TEST-<zaman>" önekli bir müşteri, bir satıcı ve bir ürün oluşturur.
//  Ürün testin sonunda satıştan kaldırılır (arşivlenir). Test kullanıcıları veritabanında kalır.
// =====================================================================
const BASE = process.env.API_URL || 'http://localhost:3000';
const ADMIN_EMAIL = process.env.ADMIN_EMAIL || 'admin@egiyim.com';
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || 'Admin123';
const ID = Date.now().toString().slice(-7);
const ETIKET = `TEST${ID}`;

let gecen = 0, kalan = 0;
const sonuc = (ok, ad, detay = '') => {
  if (ok) gecen++; else kalan++;
  console.log(`${ok ? '  ✓' : '  ✗'} ${ad}${detay ? `  — ${detay}` : ''}`);
  return ok;
};
const bolum = (ad) => console.log(`\n▶ ${ad}`);

// Basit çerez kutusu: her aktörün kendi oturumu olur (tarayıcı gibi)
function aktor() {
  const jar = {};
  return async (method, path, body, { form } = {}) => {
    const headers = { Cookie: Object.entries(jar).map(([k, v]) => `${k}=${v}`).join('; ') };
    let payload;
    if (form) payload = form;
    else if (body !== undefined) { headers['Content-Type'] = 'application/json'; payload = JSON.stringify(body); }
    const res = await fetch(BASE + path, { method, headers, body: payload });
    for (const c of res.headers.getSetCookie?.() || []) {
      const [pair] = c.split(';'); const i = pair.indexOf('=');
      const k = pair.slice(0, i).trim(), v = pair.slice(i + 1).trim();
      if (v) jar[k] = v; else delete jar[k];
    }
    let data = null;
    try { data = await res.json(); } catch { /* boş */ }
    return { status: res.status, data };
  };
}

const musteri = aktor();
const satici = aktor();
const yonetici = aktor();
const yabanci = aktor(); // hiç giriş yapmamış biri

(async () => {
  console.log(`E-GİYİM akış testi · ${BASE} · etiket ${ETIKET}`);
  try { await fetch(`${BASE}/api/catalog?limit=1`); }
  catch { console.log('\n✗ Backend\'e ulaşılamadı. Önce "node server.js" ile backend\'i başlat.'); process.exit(1); }

  const sifre = 'Test1234';
  const musteriMail = `musteri.${ID}@test.local`;
  const saticiMail = `satici.${ID}@test.local`;
  const tel = `0555${ID.slice(-7)}`;
  let productId, orderId, questionId;

  // ---------------------------------------------------------------
  bolum('1. Hesaplar');
  let r = await musteri('POST', '/api/register', { fullName: `Test Müşteri ${ID}`, username: `musteri${ID}`, email: musteriMail, phone: tel, password: sifre, address: 'Test Mah. Deneme Sok. No:1, Kadıköy / İstanbul' });
  sonuc(r.data?.success, 'Müşteri kaydı', r.data?.message);
  r = await musteri('POST', '/api/login', { email: musteriMail, password: sifre });
  const user = r.data?.user;
  sonuc(r.data?.success && user && !('Password' in user), 'Müşteri girişi (şifre yanıtta yok)');

  r = await satici('POST', '/api/seller-register', { storeName: `Test'in Butiği ${ID}`, username: `satici${ID}`, email: saticiMail, phone: tel, city: 'İstanbul', taxNumber: `12345${ID.slice(-5)}`, password: sifre });
  sonuc(r.data?.success, 'Satıcı başvurusu (adında kesme işareti var)', r.data?.message);
  r = await satici('POST', '/api/seller-login', { email: saticiMail, password: sifre });
  sonuc(r.status === 403, 'Onaysız satıcı giriş yapamıyor', `durum ${r.status}`);

  r = await yonetici('POST', '/api/admin-login', { email: ADMIN_EMAIL, password: ADMIN_PASSWORD });
  if (!sonuc(r.data?.success, 'Yönetici girişi', r.data?.message)) {
    console.log('    → ADMIN_EMAIL / ADMIN_PASSWORD ortam değişkenleriyle doğru yönetici bilgisini ver.');
  }
  r = await yonetici('GET', '/api/admin/seller-applications');
  const basvuru = (r.data?.applications || []).find((a) => a.Email === saticiMail);
  sonuc(Boolean(basvuru), 'Başvuru yönetici listesinde görünüyor');
  if (basvuru) {
    r = await yonetici('PUT', `/api/admin/seller-applications/${basvuru.SellerID}/approve`);
    sonuc(r.data?.success, 'Yönetici başvuruyu onayladı');
  }
  r = await satici('POST', '/api/seller-login', { email: saticiMail, password: sifre });
  const seller = r.data?.seller;
  sonuc(r.data?.success && seller, 'Onaylı satıcı girişi');

  // ---------------------------------------------------------------
  bolum('2. Satıcı ürün ekliyor → mağazada görünüyor');
  const form = new FormData();
  const alan = { sellerId: seller?.SellerID, name: `${ETIKET} Levi's Keten Gömlek`, price: '750', stock: '5', category: 'Shirts', brand: 'TestMarka', color: 'Beige', gender: 'Men', season: 'Summer', usage: 'Casual', tags: ETIKET, year: '2026' };
  Object.entries(alan).forEach(([k, v]) => form.append(k, String(v)));
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8/5+hHgAHggJ/PchI7wAAAABJRU5ErkJggg==', 'base64');
  form.append('image', new Blob([png], { type: 'image/png' }), 'test.png');
  r = await satici('POST', '/api/seller/add-product', undefined, { form });
  productId = r.data?.productId;
  sonuc(r.data?.success && productId, 'Ürün eklendi (adında kesme işareti + resim)', r.data?.message);

  r = await musteri('GET', `/api/catalog?q=${ETIKET}`);
  const katalogUrun = r.data?.items?.find((p) => p.ProductID === productId);
  sonuc(Boolean(katalogUrun), 'Ürün müşterinin aramasında çıkıyor');
  r = await musteri('GET', `/api/catalog/product/${productId}`);
  sonuc(r.data?.product?.SellerName === `Test'in Butiği ${ID}`, 'Ürün detayında doğru mağaza adı');
  sonuc(r.data?.product && !('ImageVector' in r.data.product), 'Detay yanıtında büyük yapay zeka vektörü yok');

  // ---------------------------------------------------------------
  bolum('3. Müşteri sepet + kupon + sipariş');
  r = await musteri('POST', '/api/favorites/toggle', { userId: user?.UserID, productId });
  sonuc(r.data?.action === 'added', 'Favoriye eklendi');
  r = await musteri('POST', '/api/cart/add', { userId: user?.UserID, productId, size: 'M', quantity: 2 });
  sonuc(r.data?.success, 'Sepete 2 adet eklendi', r.data?.message);
  r = await musteri('POST', '/api/cart/add', { userId: user?.UserID, productId, size: 'L', quantity: 4 });
  sonuc(r.status === 409, 'Stoktan fazlası sepete eklenemiyor', r.data?.message);
  r = await musteri('POST', '/api/coupons/check', { code: 'HOSGELDIN' });
  sonuc(r.data?.success && r.data.discount === 150 && r.data.total === 1350, 'HOSGELDIN kuponu: 1500 TL → 150 TL indirim, 1350 TL', r.data?.message || `toplam ${r.data?.total}`);
  r = await musteri('POST', '/api/orders/create', { userId: user?.UserID, address: `${ETIKET} Teslimat Cad. No:5 D:3, Beşiktaş / İstanbul`, couponCode: 'HOSGELDIN' });
  orderId = r.data?.orderId;
  sonuc(r.data?.success && orderId && r.data.total === 1350, 'Sipariş oluştu (1350 TL)', r.data?.message);
  r = await musteri('GET', `/api/cart/${user?.UserID}`);
  sonuc(Array.isArray(r.data) && r.data.length === 0, 'Sipariş sonrası sepet boşaldı');
  r = await musteri('GET', `/api/catalog/product/${productId}`);
  sonuc(r.data?.product?.Stock === 3, 'Stok 5 → 3 düştü', `stok ${r.data?.product?.Stock}`);
  r = await musteri('POST', '/api/coupons/check', { code: 'HOSGELDIN' });
  sonuc(!r.data?.success, 'Kullanılan kupon tekrar kullanılamıyor', r.data?.message);

  // ---------------------------------------------------------------
  bolum('4. Sipariş satıcıya düşüyor, durum müşteriye yansıyor');
  r = await satici('GET', `/api/seller/orders/${seller?.SellerID}`);
  const sip = (r.data || []).find((o) => o.OrderID === orderId);
  sonuc(Boolean(sip), 'Sipariş satıcının listesinde');
  sonuc(sip?.Address?.includes(ETIKET), 'Satıcı siparişteki teslimat adresini görüyor');
  r = await satici('GET', `/api/seller/overview/${seller?.SellerID}`);
  sonuc(r.data?.durumlar?.['Hazırlanıyor'] >= 1, 'Özet ekranında "hazırlanacak" sayısı');
  const cuzdan0 = Number(r.data?.cuzdan || 0);

  r = await satici('PUT', '/api/seller/orders/update-status', { orderId, productId, newStatus: 'Teslim Edildi', quantity: 2 });
  sonuc(r.status === 400, 'Hazırlanıyor → Teslim Edildi atlanamıyor', r.data?.message);
  r = await satici('PUT', '/api/seller/orders/update-status', { orderId, productId, newStatus: 'Kargoya Verildi', quantity: 2 });
  sonuc(r.data?.success, 'Satıcı "Kargoya Verildi" yaptı');
  r = await musteri('GET', `/api/orders/${user?.UserID}`);
  sonuc((r.data || []).some((o) => o.OrderID === orderId && o.ItemStatus === 'Kargoya Verildi'), 'Müşteri siparişini "Kargoya Verildi" görüyor');
  r = await musteri('PUT', '/api/orders/cancel-item', { userId: user?.UserID, orderId, productId });
  sonuc(!r.data?.success, 'Kargodaki ürünü müşteri iptal edemiyor', r.data?.message);
  r = await satici('PUT', '/api/seller/orders/update-status', { orderId, productId, newStatus: 'Teslim Edildi', quantity: 2 });
  sonuc(r.data?.success && r.data.earned === 1500, 'Teslim edildi, satıcıya 1500 TL yansıdı', `kazanç ${r.data?.earned}`);
  r = await satici('PUT', '/api/seller/orders/update-status', { orderId, productId, newStatus: 'Teslim Edildi', quantity: 2 });
  sonuc(r.status === 400, 'Aynı sipariş ikinci kez "Teslim Edildi" yapılamıyor');
  r = await satici('GET', `/api/seller/overview/${seller?.SellerID}`);
  sonuc(Math.abs(Number(r.data?.cuzdan) - cuzdan0 - 1500) < 0.01, 'Cüzdan sadece bir kez arttı', `${cuzdan0} → ${r.data?.cuzdan}`);

  // ---------------------------------------------------------------
  bolum('5. Soru-cevap ve değerlendirme');
  r = await musteri('POST', '/api/questions/add', { userId: user?.UserID, productId, question: `${ETIKET} Kalıbı dar mı? 38'i alsam olur mu?` });
  sonuc(r.data?.success, 'Müşteri soru sordu (kesme işaretli)', r.data?.message);
  r = await satici('GET', `/api/seller/questions/${seller?.SellerID}`);
  const soru = (r.data || []).find((q) => String(q.Question).includes(ETIKET));
  questionId = soru?.QuestionID;
  sonuc(Boolean(soru), 'Soru satıcıya düştü');
  r = await satici('PUT', '/api/seller/questions/answer', { questionId, answer: "Kalıbı normal, 38'i rahatlıkla alabilirsiniz." });
  sonuc(r.data?.success, 'Satıcı cevapladı (kesme işaretli)', r.data?.message);
  r = await musteri('GET', `/api/questions/${productId}`);
  sonuc((r.data || []).some((q) => q.QuestionID === questionId && String(q.Answer).includes("38'i")), 'Müşteri cevabı ürün sayfasında görüyor');
  r = await musteri('POST', '/api/reviews/add', { userId: user?.UserID, productId, rating: 5, comment: "Kumaşı çok güzel, 38'i tam oldu." });
  sonuc(r.data?.success, 'Teslim alınan ürüne yorum yapıldı', r.data?.message);
  r = await musteri('POST', '/api/reviews/add', { userId: user?.UserID, productId, rating: 1, comment: 'ikinci yorum' });
  sonuc(r.status === 409, 'Aynı ürüne ikinci yorum yapılamıyor');
  r = await satici('GET', `/api/seller/product-reviews/${seller?.SellerID}`);
  sonuc((r.data || []).some((v) => String(v.Comment).includes("38'i tam")), 'Yorum satıcının değerlendirmelerinde');
  r = await musteri('GET', `/api/catalog/product/${productId}`);
  sonuc(Number(r.data?.product?.ReviewCount) >= 1, 'Ürünün yorum sayısı güncellendi', `yorum ${r.data?.product?.ReviewCount}, puan ${r.data?.product?.Rating}`);

  // ---------------------------------------------------------------
  bolum('6. Güvenlik');
  r = await yabanci('GET', `/api/cart/${user?.UserID}`);
  sonuc(r.status === 401, 'Girişsiz kişi sepeti göremiyor', `durum ${r.status}`);
  r = await musteri('GET', `/api/cart/${(user?.UserID || 0) + 1}`);
  sonuc(r.status === 403, 'Müşteri başkasının sepetini göremiyor', `durum ${r.status}`);
  r = await musteri('GET', `/api/seller/orders/${seller?.SellerID}`);
  sonuc(r.status === 401, 'Müşteri satıcı paneline erişemiyor', `durum ${r.status}`);
  r = await satici('PUT', '/api/seller/orders/update-status', { orderId: 1, productId: 1, newStatus: 'Kargoya Verildi' });
  sonuc(r.status === 403 || r.status === 404 || r.status === 400, 'Satıcı başka mağazanın siparişini değiştiremiyor', `durum ${r.status}`);
  r = await yabanci('GET', '/api/products/1%20OR%201=1');
  sonuc(r.status === 400, 'Adres parametresine SQL yazılamıyor', `durum ${r.status}`);
  r = await yabanci('GET', '/api/admin/seller-applications');
  sonuc(r.status === 401, 'Girişsiz kişi yönetici verisine erişemiyor', `durum ${r.status}`);

  // ---------------------------------------------------------------
  bolum('7. Yönetici paneli');
  r = await yonetici('GET', '/api/admin/overview');
  sonuc(r.status === 200 && r.data?.sayac?.Siparis >= 1, 'Genel bakış verisi geliyor', `toplam sipariş ${r.data?.sayac?.Siparis}`);
  r = await musteri('GET', '/api/admin/overview');
  sonuc(r.status === 401, 'Müşteri yönetici paneline erişemiyor', `durum ${r.status}`);
  r = await yonetici('GET', `/api/admin/users?q=${encodeURIComponent(musteriMail)}`);
  const um = (r.data?.items || []).find((u) => u.Email === musteriMail);
  sonuc(um && um.SiparisSayisi >= 1, 'Müşteri listede, sipariş sayısıyla');
  r = await yonetici('PUT', `/api/admin/users/${um?.UserID}/status`, { active: false });
  const askida = aktor();
  r = await askida('POST', '/api/login', { email: musteriMail, password: sifre });
  sonuc(r.status === 403, 'Askıya alınan müşteri giriş yapamıyor', r.data?.message);
  await yonetici('PUT', `/api/admin/users/${um?.UserID}/status`, { active: true });
  r = await askida('POST', '/api/login', { email: musteriMail, password: sifre });
  sonuc(r.data?.success, 'Tekrar açılan müşteri giriş yapabiliyor');
  const kod = `T${ID}`;
  r = await yonetici('POST', '/api/admin/coupons', { code: kod, title: 'Test kuponu', type: 'amount', value: 50, minAmount: 100, perUserLimit: 1 });
  sonuc(r.data?.success, 'Yönetici kupon oluşturdu', r.data?.message);
  r = await musteri('GET', '/api/coupons');
  sonuc((r.data || []).some((c) => c.code === kod), 'Yeni kupon müşterinin kuponlarında');
  r = await yonetici('GET', '/api/admin/coupons');
  const kup = (r.data || []).find((c) => c.Code === kod);
  await yonetici('PUT', `/api/admin/coupons/${kup?.CouponID}/status`, { active: false });
  r = await musteri('GET', '/api/coupons');
  sonuc(!(r.data || []).some((c) => c.code === kod), 'Kapatılan kupon müşteriden gizlendi');

  // ---------------------------------------------------------------
  bolum('8. Satıcı ürünü kaldırıyor → mağazadan çıkıyor');
  r = await satici('DELETE', `/api/seller/delete-product/${productId}`);
  sonuc(r.data?.success, 'Ürün arşivlendi');
  r = await musteri('GET', `/api/catalog?q=${ETIKET}`);
  sonuc(!(r.data?.items || []).some((p) => p.ProductID === productId), 'Arşivlenen ürün mağazada görünmüyor');
  r = await musteri('GET', `/api/favorites/${user?.UserID}`);
  sonuc(!(r.data || []).some((p) => p.ProductID === productId), 'Arşivlenen ürün favorilerden çıktı');

  await musteri('POST', '/api/logout', { role: 'user' });
  r = await musteri('GET', `/api/orders/${user?.UserID}`);
  sonuc(r.status === 401, 'Çıkıştan sonra oturum kapandı', `durum ${r.status}`);

  console.log(`\n${kalan === 0 ? '✅' : '⚠️'}  ${gecen} test geçti, ${kalan} test başarısız.`);
  process.exit(kalan ? 1 : 0);
})().catch((e) => { console.error('\n✗ Test beklenmedik şekilde durdu:', e.message); process.exit(1); });
