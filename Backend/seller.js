const rag = require('./rag');
// =====================================================================
//  Satıcı paneli: özet ekranı verisi
//  GET /api/seller/overview/:sellerId  → tek istekte tüm özet (parametreli sorgular)
//  Erişim: session.js satıcı oturumunu ve sellerId eşleşmesini kontrol eder.
// =====================================================================
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const multer = require('multer');

// Ürün resmi yükleme: sadece resim, en fazla 5 MB
const UPLOAD_DIR = path.join(__dirname, 'uploads');
const upload = multer({
    storage: multer.diskStorage({
        destination: (req, file, cb) => { fs.mkdirSync(UPLOAD_DIR, { recursive: true }); cb(null, UPLOAD_DIR); },
        filename: (req, file, cb) => {
            const ext = (path.extname(file.originalname) || '.jpg').toLowerCase().replace(/[^.a-z0-9]/g, '');
            cb(null, `${Date.now()}-${crypto.randomBytes(5).toString('hex')}${ext}`);
        },
    }),
    limits: { fileSize: 5 * 1024 * 1024 },
    fileFilter: (req, file, cb) => (/^image\/(jpeg|png|webp|gif)$/.test(file.mimetype)
        ? cb(null, true)
        : cb(Object.assign(new Error('Resim değil'), { code: 'RESIM_DEGIL' }))),
});

// Resim yükleme hatalarını açıklayıcı 400 cevabına çevirir (eskiden PDF sessizce yok sayılıyor,
// 5 MB üstü dosya ise "sunucu hatası" dönüyordu)
const resimYukle = (req, res, next) => upload.single('image')(req, res, (err) => {
    if (!err) return next();
    const message = err.code === 'LIMIT_FILE_SIZE' ? 'Resim en fazla 5 MB olabilir.'
        : err.code === 'RESIM_DEGIL' ? 'Sadece JPG, PNG, WEBP veya GIF resim yükleyebilirsin.'
            : 'Resim yüklenemedi.';
    res.status(400).json({ success: false, message });
});

// Sipariş kalemi durumları ve izin verilen geçişler
const DURUM = { HAZIR: 'Hazırlanıyor', KARGO: 'Kargoya Verildi', TESLIM: 'Teslim Edildi' };
const GECIS = {
    [DURUM.HAZIR]: [DURUM.KARGO],
    [DURUM.KARGO]: [DURUM.TESLIM],
};

function registerSellerRoutes(app, sql, getPool) {
    const sid = (req) => req.auth.seller.id;
    const fail = (res, status, message) => res.status(status).json({ success: false, message });
    const txt = (v, max) => String(v ?? '').trim().slice(0, max);

    // Ürün bu satıcıya mı ait?
    async function urunSahibi(pool, productId, sellerId) {
        const r = await pool.request().input('p', sql.Int, productId)
            .query('SELECT ProductID, SellerID, ImageURL FROM Products WHERE ProductID = @p');
        const row = r.recordset[0];
        if (!row) return { hata: [404, 'Ürün bulunamadı.'] };
        if (row.SellerID !== sellerId) return { hata: [403, 'Bu ürün senin mağazana ait değil.'] };
        return { row };
    }

    function urunAlanlari(body) {
        const f = {
            name: txt(body.name, 200), category: txt(body.category, 60), brand: txt(body.brand, 60),
            color: txt(body.color, 40), gender: txt(body.gender, 20), season: txt(body.season, 20),
            usage: txt(body.usage, 30), tags: txt(body.tags, 300),
            price: Number(String(body.price).replace(',', '.')), stock: parseInt(body.stock, 10), year: parseInt(body.year, 10) || new Date().getFullYear(),
        };
        if (f.name.length < 3) return { hata: 'Ürün adı en az 3 karakter olmalı.' };
        if (!f.category) return { hata: 'Kategori seçmelisin.' };
        if (!Number.isFinite(f.price) || f.price <= 0 || f.price > 1000000) return { hata: 'Geçerli bir fiyat gir.' };
        if (!Number.isInteger(f.stock) || f.stock < 0 || f.stock > 100000) return { hata: 'Stok 0 veya daha büyük bir tam sayı olmalı.' };
        return { f };
    }

    const urunParam = (rq, f) => rq
        .input('name', sql.NVarChar(200), f.name).input('price', sql.Decimal(18, 2), f.price).input('stock', sql.Int, f.stock)
        .input('category', sql.NVarChar(60), f.category).input('brand', sql.NVarChar(60), f.brand).input('color', sql.NVarChar(40), f.color)
        .input('gender', sql.NVarChar(20), f.gender).input('season', sql.NVarChar(20), f.season).input('usage', sql.NVarChar(30), f.usage)
        .input('tags', sql.NVarChar(300), f.tags).input('year', sql.Int, f.year);

    const eskiResmiSil = (url) => {
        if (!url || !String(url).includes('/uploads/')) return;
        const file = path.join(UPLOAD_DIR, path.basename(String(url)));
        if (file.startsWith(UPLOAD_DIR)) fs.promises.unlink(file).catch(() => {});
    };

    // ===================== ÜRÜNLER =====================
    app.post('/api/seller/add-product', resimYukle, async (req, res) => {
        const { f, hata } = urunAlanlari(req.body);
        if (hata) return fail(res, 400, hata);
        try {
            const pool = await getPool();
            const imageUrl = req.file ? `/uploads/${req.file.filename}` : null;
            const r = await urunParam(pool.request(), f).input('s', sql.Int, sid(req)).input('img', sql.NVarChar(400), imageUrl).query(`
                INSERT INTO Products (SellerID, ProductName, Price, Stock, Category, Brand, Color, Gender, Season, Usage, Tags, [Year], ImageURL, IsActive, CreatedAt)
                OUTPUT INSERTED.ProductID
                VALUES (@s, @name, @price, @stock, @category, @brand, @color, @gender, @season, @usage, @tags, @year, @img, 1, GETDATE())`);
            rag.urunDegisti(r.recordset[0].ProductID);
            if (req.file) rag.gorselHesapla(r.recordset[0].ProductID, req.file.path);
            res.json({ success: true, productId: r.recordset[0].ProductID, message: 'Ürün başarıyla eklendi!' });
        } catch (err) { console.error('❌ Ürün ekleme hatası:', err.message); fail(res, 500, 'Ürün eklenemedi.'); }
    });

    app.get('/api/seller/product-details/:productId', async (req, res) => {
        try {
            const pool = await getPool();
            const { hata } = await urunSahibi(pool, parseInt(req.params.productId, 10) || 0, sid(req));
            if (hata) return fail(res, ...hata);
            const r = await pool.request().input('p', sql.Int, parseInt(req.params.productId, 10)).query(`
                SELECT ProductID, ProductName, Price, Stock, Category, Brand, Color, Gender, Season, Usage, ImageURL, Tags, [Year], IsActive
                FROM Products WHERE ProductID = @p`);
            res.json(r.recordset[0]);
        } catch (err) { console.error('❌ Ürün detay hatası:', err.message); fail(res, 500, 'Ürün bilgisi alınamadı.'); }
    });

    app.put('/api/seller/update-product/:productId', resimYukle, async (req, res) => {
        const productId = parseInt(req.params.productId, 10) || 0;
        const { f, hata } = urunAlanlari(req.body);
        if (hata) return fail(res, 400, hata);
        try {
            const pool = await getPool();
            const sahip = await urunSahibi(pool, productId, sid(req));
            if (sahip.hata) return fail(res, ...sahip.hata);
            const rq = urunParam(pool.request(), f).input('p', sql.Int, productId);
            let resim = '';
            if (req.file) { rq.input('img', sql.NVarChar(400), `/uploads/${req.file.filename}`); resim = ', ImageURL = @img'; }
            await rq.query(`UPDATE Products SET ProductName = @name, Price = @price, Stock = @stock, Category = @category, Brand = @brand,
                            Color = @color, Gender = @gender, Season = @season, Usage = @usage, Tags = @tags, [Year] = @year ${resim}
                            WHERE ProductID = @p`);
            if (req.file) eskiResmiSil(sahip.row.ImageURL);
            rag.urunDegisti(productId);
            if (req.file) rag.gorselHesapla(productId, req.file.path);
            res.json({ success: true, message: 'Ürün güncellendi!' });
        } catch (err) { console.error('❌ Ürün güncelleme hatası:', err.message); fail(res, 500, 'Ürün güncellenemedi.'); }
    });

    app.delete('/api/seller/delete-product/:productId', async (req, res) => {
        const productId = parseInt(req.params.productId, 10) || 0;
        try {
            const pool = await getPool();
            const { hata } = await urunSahibi(pool, productId, sid(req));
            if (hata) return fail(res, ...hata);
            await pool.request().input('p', sql.Int, productId).query(`
                UPDATE Products SET IsActive = 0 WHERE ProductID = @p;
                DELETE FROM Cart WHERE ProductID = @p;
                DELETE FROM Favorites WHERE ProductID = @p;`);
            rag.urunDegisti(productId);
            res.json({ success: true, message: 'Ürün satıştan kaldırıldı (arşivlendi).' });
        } catch (err) { console.error('❌ Ürün silme hatası:', err.message); fail(res, 500, 'Ürün kaldırılamadı.'); }
    });

    // ===================== SİPARİŞLER =====================
    app.get('/api/seller/orders/:sellerId', async (req, res) => {
        try {
            const pool = await getPool();
            const r = await pool.request().input('s', sql.Int, sid(req)).query(`
                SELECT O.OrderID, O.OrderDate, O.TotalAmount, OD.ItemStatus AS Status, OD.DetailID, OD.Quantity, OD.Size,
                       ISNULL(OD.UnitPrice, P.Price) AS UnitPrice, P.ProductID, P.ProductName, P.ImageURL, P.Stock,
                       U.FullName, ISNULL(O.ShippingAddress, U.Address) AS Address, U.PhoneNumber
                FROM OrderDetails OD
                INNER JOIN Orders O ON OD.OrderID = O.OrderID
                INNER JOIN Products P ON OD.ProductID = P.ProductID
                INNER JOIN Users U ON O.UserID = U.UserID
                WHERE P.SellerID = @s
                ORDER BY O.OrderDate DESC, O.OrderID DESC`);
            res.json(r.recordset);
        } catch (err) { console.error('❌ Satıcı sipariş listesi hatası:', err.message); fail(res, 500, 'Siparişler alınamadı.'); }
    });

    // Durum: Hazırlanıyor → Kargoya Verildi → Teslim Edildi
    // Teslim edildiğinde satıcı cüzdanına (sipariş anındaki fiyat × adet) bir kez eklenir.
    app.put('/api/seller/orders/update-status', async (req, res) => {
        const orderId = parseInt(req.body.orderId, 10) || 0;
        const productId = parseInt(req.body.productId, 10) || 0;
        const yeni = String(req.body.newStatus || '');
        const pool = await getPool();
        const tx = new sql.Transaction(pool);
        try {
            await tx.begin();
            const rows = (await new sql.Request(tx).input('o', sql.Int, orderId).input('p', sql.Int, productId).query(`
                SELECT OD.DetailID, OD.ItemStatus, OD.Quantity, ISNULL(OD.UnitPrice, P.Price) AS UnitPrice, P.SellerID
                FROM OrderDetails OD WITH (UPDLOCK, ROWLOCK) INNER JOIN Products P ON OD.ProductID = P.ProductID
                WHERE OD.OrderID = @o AND OD.ProductID = @p`)).recordset;
            if (!rows.length) { await tx.rollback(); return fail(res, 404, 'Sipariş kalemi bulunamadı.'); }
            if (rows[0].SellerID !== sid(req)) { await tx.rollback(); return fail(res, 403, 'Bu sipariş senin mağazana ait değil.'); }
            const mevcut = rows[0].ItemStatus || DURUM.HAZIR;
            if (!(GECIS[mevcut] || []).includes(yeni)) {
                await tx.rollback();
                return fail(res, 400, `“${mevcut}” durumundaki ürün “${yeni}” yapılamaz.`);
            }
            await new sql.Request(tx).input('o', sql.Int, orderId).input('p', sql.Int, productId).input('d', sql.NVarChar(40), yeni)
                .query('UPDATE OrderDetails SET ItemStatus = @d WHERE OrderID = @o AND ProductID = @p');
            let kazanc = 0;
            if (yeni === DURUM.TESLIM) {
                kazanc = rows.reduce((t, r) => t + Number(r.UnitPrice) * r.Quantity, 0);
                await new sql.Request(tx).input('s', sql.Int, sid(req)).input('k', sql.Decimal(18, 2), kazanc).query(`
                    UPDATE Sellers SET WalletBalance = ISNULL(WalletBalance, 0) + @k, TotalEarnings = ISNULL(TotalEarnings, 0) + @k
                    WHERE SellerID = @s`);
            }
            await tx.commit();
            res.json({ success: true, status: yeni, earned: kazanc, message: 'Sipariş durumu güncellendi.' });
        } catch (err) {
            try { await tx.rollback(); } catch { /* yoksay */ }
            console.error('❌ Sipariş durumu hatası:', err.message);
            fail(res, 500, 'Durum güncellenemedi.');
        }
    });

    // ===================== MAĞAZA PROFİLİ =====================
    app.put('/api/seller/profile/update', async (req, res) => {
        const storeName = txt(req.body.storeName, 100);
        const phone = txt(req.body.phone, 30);
        if (storeName.length < 2) return fail(res, 400, 'Mağaza adı en az 2 karakter olmalı.');
        if (phone && phone.replace(/\D/g, '').length < 10) return fail(res, 400, 'Geçerli bir telefon numarası gir.');
        try {
            const pool = await getPool();
            await pool.request().input('s', sql.Int, sid(req))
                .input('n', sql.NVarChar(100), storeName).input('p', sql.NVarChar(30), phone)
                .input('a', sql.NVarChar(500), txt(req.body.address, 500)).input('c', sql.NVarChar(50), txt(req.body.city, 50))
                .input('t', sql.NVarChar(20), txt(req.body.taxNumber, 20))
                .query('UPDATE Sellers SET StoreName = @n, PhoneNumber = @p, Address = @a, City = @c, TaxNumber = @t WHERE SellerID = @s');
            res.json({ success: true, message: 'Mağaza bilgileri güncellendi.' });
        } catch (err) { console.error('❌ Mağaza profil hatası:', err.message); fail(res, 500, 'Bilgiler güncellenemedi.'); }
    });

    // ===================== SORULAR =====================
    app.put('/api/seller/questions/answer', async (req, res) => {
        const questionId = parseInt(req.body.questionId, 10) || 0;
        const answer = txt(req.body.answer, 1000);
        if (answer.length < 2) return fail(res, 400, 'Cevap boş olamaz.');
        try {
            const pool = await getPool();
            const r = await pool.request().input('q', sql.Int, questionId).input('s', sql.Int, sid(req)).input('a', sql.NVarChar(1000), answer).query(`
                UPDATE Q SET Q.Answer = @a
                FROM Questions Q INNER JOIN Products P ON Q.ProductID = P.ProductID
                WHERE Q.QuestionID = @q AND P.SellerID = @s;
                SELECT @@ROWCOUNT AS n;`);
            if (!r.recordset[0].n) return fail(res, 404, 'Soru bulunamadı ya da senin ürününe ait değil.');
            res.json({ success: true, message: 'Cevap kaydedildi.' });
        } catch (err) { console.error('❌ Soru cevaplama hatası:', err.message); fail(res, 500, 'Cevap kaydedilemedi.'); }
    });

    app.get('/api/seller/overview/:sellerId', async (req, res) => {
        const id = req.auth.seller.id;
        try {
            const pool = await getPool();
            const q = (text) => pool.request().input('s', sql.Int, id).query(text);

            const [magaza, urun, durum, gunluk, sonSiparis, azStok, sorular, puan] = await Promise.all([
                q('SELECT StoreName, ISNULL(WalletBalance, 0) AS Wallet, ISNULL(TotalEarnings, 0) AS Earnings FROM Sellers WHERE SellerID = @s'),
                q(`SELECT COUNT(*) AS Toplam,
                          SUM(CASE WHEN ISNULL(IsActive, 1) = 1 THEN 1 ELSE 0 END) AS Aktif,
                          SUM(CASE WHEN ISNULL(IsActive, 1) = 1 AND Stock < 10 THEN 1 ELSE 0 END) AS AzStok,
                          SUM(CASE WHEN ISNULL(IsActive, 1) = 1 AND Stock < 1 THEN 1 ELSE 0 END) AS Tukenen
                   FROM Products WHERE SellerID = @s`),
                q(`SELECT OD.ItemStatus AS Durum, COUNT(*) AS Adet
                   FROM OrderDetails OD INNER JOIN Products P ON OD.ProductID = P.ProductID
                   WHERE P.SellerID = @s GROUP BY OD.ItemStatus`),
                q(`SELECT CONVERT(CHAR(10), O.OrderDate, 23) AS Gun, SUM(OD.Quantity * OD.UnitPrice) AS Ciro, COUNT(DISTINCT O.OrderID) AS Siparis
                   FROM OrderDetails OD
                   INNER JOIN Orders O ON OD.OrderID = O.OrderID
                   INNER JOIN Products P ON OD.ProductID = P.ProductID
                   WHERE P.SellerID = @s AND O.OrderDate >= DATEADD(DAY, -13, CAST(GETDATE() AS DATE))
                     AND OD.ItemStatus NOT LIKE N'%ptal%'
                   GROUP BY CONVERT(CHAR(10), O.OrderDate, 23)`),
                q(`SELECT TOP 6 O.OrderID, O.OrderDate, OD.ItemStatus AS Durum, OD.Quantity, OD.UnitPrice, OD.Size,
                          P.ProductID, P.ProductName, P.ImageURL, U.FullName
                   FROM OrderDetails OD
                   INNER JOIN Orders O ON OD.OrderID = O.OrderID
                   INNER JOIN Products P ON OD.ProductID = P.ProductID
                   INNER JOIN Users U ON O.UserID = U.UserID
                   WHERE P.SellerID = @s ORDER BY O.OrderDate DESC, O.OrderID DESC`),
                q(`SELECT TOP 6 ProductID, ProductName, ImageURL, Stock, Price
                   FROM Products WHERE SellerID = @s AND ISNULL(IsActive, 1) = 1 AND Stock < 10
                   ORDER BY Stock ASC, ProductID DESC`),
                q(`SELECT TOP 5 Q.QuestionID, Q.Question, Q.CreatedAt, P.ProductName, P.ImageURL, U.FullName,
                          (SELECT COUNT(*) FROM Questions Q2 INNER JOIN Products P2 ON Q2.ProductID = P2.ProductID
                           WHERE P2.SellerID = @s AND (Q2.Answer IS NULL OR Q2.Answer = '')) AS Bekleyen
                   FROM Questions Q
                   INNER JOIN Products P ON Q.ProductID = P.ProductID
                   INNER JOIN Users U ON Q.UserID = U.UserID
                   WHERE P.SellerID = @s AND (Q.Answer IS NULL OR Q.Answer = '')
                   ORDER BY Q.CreatedAt DESC`),
                q(`SELECT AVG(CAST(R.Rating AS FLOAT)) AS Puan, COUNT(*) AS Yorum
                   FROM Reviews R INNER JOIN Products P ON R.ProductID = P.ProductID WHERE P.SellerID = @s`),
            ]);

            // Son 14 gün: boş günleri 0 ile doldur
            const map = new Map(gunluk.recordset.map((r) => [String(r.Gun).trim(), r])); // 'yyyy-mm-dd' (saat dilimi kayması olmasın diye metin)
            const gunler = [];
            const bugun = new Date();
            for (let i = 13; i >= 0; i--) {
                const d = new Date(bugun.getFullYear(), bugun.getMonth(), bugun.getDate() - i);
                const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
                const r = map.get(key);
                gunler.push({ gun: key, ciro: r ? Number(r.Ciro) : 0, siparis: r ? r.Siparis : 0 });
            }

            const durumlar = Object.fromEntries(durum.recordset.map((r) => [r.Durum || 'Hazırlanıyor', r.Adet]));
            const p = urun.recordset[0] || {};
            const s = magaza.recordset[0] || {};
            res.json({
                magaza: s.StoreName,
                cuzdan: Number(s.Wallet),
                toplamKazanc: Number(s.Earnings),
                urun: { toplam: p.Toplam || 0, aktif: p.Aktif || 0, azStok: p.AzStok || 0, tukenen: p.Tukenen || 0 },
                durumlar,
                gunler,
                sonSiparisler: sonSiparis.recordset,
                azStokUrunler: azStok.recordset,
                bekleyenSorular: sorular.recordset,
                bekleyenSoruSayisi: sorular.recordset[0]?.Bekleyen || 0,
                puan: { ortalama: puan.recordset[0]?.Puan || 0, yorum: puan.recordset[0]?.Yorum || 0 },
            });
        } catch (err) {
            console.error('❌ Satıcı özet hatası:', err.message);
            res.status(500).json({ error: 'Özet bilgileri alınamadı.' });
        }
    });
}

module.exports = { registerSellerRoutes };
