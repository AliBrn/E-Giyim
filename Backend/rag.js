// =====================================================================
//  RAG köprüsü: Node backend <-> Python yapay zeka servisi (ai-service)
//  - Açılışta ve servis yeniden başladığında tüm aktif ürünleri servise gönderir
//    (servis metni değişmeyen ürünü yeniden vektörlemez, bu yüzden tekrar senkron ucuzdur).
//  - Satıcı ürün ekleyip/güncelleyip sildiğinde o ürünü anında günceller.
//  - Sohbette ürün arama ve kombin sorularını servise yönlendirir; servis kapalıysa
//    eski kural tabanlı bot devam eder.
// =====================================================================
const RAG_URL = (process.env.RAG_URL || 'http://127.0.0.1:8000').replace(/\/$/, '');
const RAG_TOKEN = process.env.RAG_TOKEN || '';
const PARTI = 500;

let getPool = null;
let sql = null;
let durum = { hazir: false, zaman: 0, bilgi: null };
let senkronInstance = null;
let senkronda = false;
let kolonlar = null;

const basliklar = (ek = {}) => ({ 'Content-Type': 'application/json', ...(RAG_TOKEN ? { 'X-Rag-Token': RAG_TOKEN } : {}), ...ek });

async function istek(yol, { method = 'GET', govde, zaman = 15000 } = {}) {
    const r = await fetch(RAG_URL + yol, {
        method, headers: basliklar(), body: govde ? JSON.stringify(govde) : undefined, signal: AbortSignal.timeout(zaman),
    });
    if (!r.ok) throw new Error(`RAG ${yol} -> ${r.status}`);
    return r.json();
}

async function hazirMi(zorla = false) {
    if (!zorla && Date.now() - durum.zaman < 15000) return durum.hazir;
    try {
        const d = await istek('/health', { zaman: 2500 });
        durum = { hazir: !!d.ok, zaman: Date.now(), bilgi: d };
    } catch {
        durum = { hazir: false, zaman: Date.now(), bilgi: null };
    }
    return durum.hazir;
}

async function urunKolonlari(pool) {
    if (kolonlar) return kolonlar;
    const r = await pool.request().query("SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME = 'Products'");
    const var_ = new Set(r.recordset.map((c) => c.COLUMN_NAME));
    const istenen = ['ProductName', 'Brand', 'Category', 'Color', 'Gender', 'Season', 'Usage', 'Price', 'Rating',
        'ReviewCount', 'Stock', 'IsActive', 'ImageURL'];
    const sec = istenen.filter((k) => var_.has(k)).map((k) => `P.[${k}]`);
    if (var_.has('LLM_Context')) sec.push('LEFT(CAST(P.LLM_Context AS NVARCHAR(MAX)), 400) AS LLM_Context');
    kolonlar = { secim: sec.join(', '), aktif: var_.has('IsActive') ? 'ISNULL(P.IsActive, 1) = 1' : '1 = 1' };
    return kolonlar;
}

async function urunleriOku(pool, id = null) {
    const k = await urunKolonlari(pool);
    const rq = pool.request();
    let where = k.aktif;
    if (id != null) { rq.input('id', sql.Int, id); where = 'P.ProductID = @id'; }
    const r = await rq.query(`
        SELECT P.ProductID, ${k.secim}, ISNULL(S.StoreName, N'E-GİYİM') AS SellerName
        FROM Products P LEFT JOIN Sellers S ON P.SellerID = S.SellerID
        WHERE ${where}`);
    return r.recordset;
}

async function tamSenkron() {
    if (senkronda || !getPool) return;
    senkronda = true;
    const bas = Date.now();
    try {
        const pool = await getPool();
        const urunler = await urunleriOku(pool);
        for (let i = 0; i < urunler.length; i += PARTI) {
            await istek('/index/urunler', { method: 'POST', govde: { urunler: urunler.slice(i, i + PARTI) }, zaman: 60000 });
        }
        await istek('/index/tut', { method: 'POST', govde: { tut: urunler.map((u) => u.ProductID) }, zaman: 60000 });
        senkronInstance = durum.bilgi?.instance || null;
        console.log(`🧠 RAG: ${urunler.length} ürün yapay zeka servisine gönderildi (${Math.round((Date.now() - bas) / 1000)} sn). Vektörleme arka planda sürüyor.`);
        await gorselSenkron(pool);
    } catch (err) {
        console.warn('⚠️  RAG senkronu yapılamadı:', err.message);
    } finally {
        senkronda = false;
    }
}

// Görsel arama: Products.ImageVector değerlerini servise gönderir (servis bunları diske kaydeder;
// sayılar tutuyorsa tekrar göndermez).
async function gorselSenkron(pool) {
    const g = durum.bilgi?.gorsel;
    if (!g?.acik) return;
    const k = await urunKolonlari(pool);
    const { recordset: [{ n }] } = await pool.request().query(
        `SELECT COUNT(*) AS n FROM Products P WHERE P.ImageVector IS NOT NULL AND ${k.aktif}`);
    if (Number(g.vektor) === n) return;
    const bas = Date.now();
    let son = 0;
    let toplam = 0;
    for (;;) {
        const r = await pool.request().input('son', sql.Int, son).query(`
            SELECT TOP 400 P.ProductID AS id, P.ImageVector AS v FROM Products P
            WHERE P.ImageVector IS NOT NULL AND P.ProductID > @son AND ${k.aktif}
            ORDER BY P.ProductID`);
        if (!r.recordset.length) break;
        await istek('/gorsel/vektorler', { method: 'POST', govde: { vektorler: r.recordset }, zaman: 60000 });
        son = r.recordset[r.recordset.length - 1].id;
        toplam += r.recordset.length;
    }
    console.log(`🖼️  Görsel arama: ${toplam} ürün vektörü servise gönderildi (${Math.round((Date.now() - bas) / 1000)} sn).`);
}

// Kullanıcının fotoğrafıyla arama. Sonuç: { kategori, kategori_tr, sonuclar: [{id, skor}] }
async function gorselAra(bayt, dosyaAdi, k = 8) {
    const fd = new FormData();
    fd.append('resim', new Blob([bayt]), dosyaAdi || 'foto.jpg');
    const r = await fetch(`${RAG_URL}/gorsel/ara?k=${k}`, {
        method: 'POST', body: fd, headers: RAG_TOKEN ? { 'X-Rag-Token': RAG_TOKEN } : {}, signal: AbortSignal.timeout(60000),
    });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) { const e = new Error(d.detail || `RAG /gorsel/ara -> ${r.status}`); e.durum = r.status; throw e; }
    return d;
}

// Satıcı yeni resim yüklediğinde: vektörü çıkar, veritabanına ve arama dizinine yaz (beklenmez)
function gorselHesapla(id, dosyaYolu) {
    if (!getPool || !id || !dosyaYolu) return;
    (async () => {
        if (!(await hazirMi())) return;
        const bayt = await require('fs').promises.readFile(dosyaYolu);
        const fd = new FormData();
        fd.append('resim', new Blob([bayt]), 'urun.jpg');
        const r = await fetch(`${RAG_URL}/gorsel/hesapla?id=${Number(id)}`, {
            method: 'POST', body: fd, headers: RAG_TOKEN ? { 'X-Rag-Token': RAG_TOKEN } : {}, signal: AbortSignal.timeout(60000),
        });
        if (!r.ok) throw new Error(`RAG /gorsel/hesapla -> ${r.status}`);
        const { v } = await r.json();
        const pool = await getPool();
        await pool.request().input('id', sql.Int, Number(id)).input('v', sql.NVarChar(sql.MAX), JSON.stringify(v))
            .query('UPDATE Products SET ImageVector = @v WHERE ProductID = @id');
    })().catch((e) => console.warn('⚠️  Ürün görsel vektörü çıkarılamadı:', e.message));
}

async function kontrolEt() {
    if (!(await hazirMi(true))) return;
    if (durum.bilgi?.instance !== senkronInstance) await tamSenkron();
}

// Satıcı/yönetici bir ürünü değiştirdiğinde çağrılır (beklenmez, hata akışı bozmaz)
function urunDegisti(id) {
    if (!getPool || !id) return;
    (async () => {
        if (!(await hazirMi())) return;
        const pool = await getPool();
        const [u] = await urunleriOku(pool, Number(id));
        const aktif = u && (u.IsActive == null || u.IsActive === true || u.IsActive === 1);
        if (aktif) await istek('/index/urunler', { method: 'POST', govde: { urunler: [u] } });
        else await istek(`/index/urunler/${Number(id)}`, { method: 'DELETE' });
    })().catch((e) => console.warn('⚠️  RAG ürün güncellemesi:', e.message));
}

// Sohbet: Python servisinin SSE akışını tarayıcıya aktarır, tam metni döndürür.
// Akış başlamadan hata olursa istisna fırlatır (çağıran klasik bota döner).
async function sohbet({ mesaj, gecmis, res }) {
    const r = await fetch(RAG_URL + '/sohbet', {
        method: 'POST', headers: basliklar(), body: JSON.stringify({ mesaj, gecmis }),
        signal: AbortSignal.timeout(180000),
    });
    if (!r.ok || !r.body) throw new Error(`RAG /sohbet -> ${r.status}`);
    res.status(200);
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();
    const dec = new TextDecoder('utf-8');
    let tampon = '';
    let tam = '';
    for await (const parca of r.body) {
        res.write(Buffer.from(parca));
        tampon += dec.decode(parca, { stream: true });
        const olaylar = tampon.split('\n\n');
        tampon = olaylar.pop() || '';
        for (const o of olaylar) {
            const veri = o.split('\n').filter((l) => l.startsWith('data:')).map((l) => l.slice(5).trim()).join('');
            try { const d = JSON.parse(veri); if (d.done) tam = d.metin || tam; else if (d.chunk) tam += d.chunk; } catch { /* yoksay */ }
        }
    }
    res.end();
    return tam;
}

function registerRagRoutes(app) {
    // Yönetici: servis durumu ve elle yeniden senkron
    app.get('/api/admin/rag', async (req, res) => {
        await hazirMi(true);
        res.json({ adres: RAG_URL, hazir: durum.hazir, ...(durum.bilgi || {}), senkronda });
    });
    app.post('/api/admin/rag/senkron', async (req, res) => {
        if (!(await hazirMi(true))) return res.status(503).json({ success: false, message: 'Yapay zeka servisi çalışmıyor.' });
        senkronInstance = null;
        tamSenkron();
        res.json({ success: true, message: 'Senkron başlatıldı.' });
    });
}

function baslat(_getPool, _sql) {
    getPool = _getPool;
    sql = _sql;
    setTimeout(kontrolEt, 4000);
    setInterval(kontrolEt, 60000).unref();
}

module.exports = { baslat, hazirMi, sohbet, urunDegisti, registerRagRoutes, gorselAra, gorselHesapla };
