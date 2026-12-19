const rag = require('./rag');
// =====================================================================
//  Yönetici paneli API'si  (tüm /api/admin/* yolları session.js ile yönetici oturumu ister)
//  Genel bakış, mağaza başvuruları, satıcılar, müşteriler, ürünler, siparişler, kuponlar, şifre
// =====================================================================
const { hashPassword, verifyPassword } = require('./auth');

async function runAdminMigrations(pool) {
    // Müşteri hesabını askıya alabilmek için
    await pool.request().query(`IF COL_LENGTH('dbo.Users', 'IsActive') IS NULL ALTER TABLE dbo.Users ADD IsActive BIT NOT NULL CONSTRAINT DF_Users_IsActive DEFAULT 1`);
}

function registerAdminRoutes(app, sql, getPool) {
    const fail = (res, status, message) => res.status(status).json({ success: false, message });
    const sayfala = (req, max = 50) => {
        const limit = Math.min(max, Math.max(5, parseInt(req.query.limit, 10) || 20));
        const page = Math.max(1, parseInt(req.query.sayfa, 10) || 1);
        return { limit, offset: (page - 1) * limit, page };
    };
    const ara = (req) => String(req.query.q || '').trim().slice(0, 80);
    const hata = (res, ad) => (err) => { console.error(`❌ Yönetici ${ad} hatası:`, err.message); fail(res, 500, `${ad} alınamadı.`); };

    // ---------------- Genel bakış ----------------
    app.get('/api/admin/overview', async (req, res) => {
        try {
            const pool = await getPool();
            const q = (t) => pool.request().query(t);
            const [gunluk, durum, sonSiparis, enIyi] = await Promise.all([
                q(`SELECT CONVERT(CHAR(10), O.OrderDate, 23) AS Gun, COUNT(DISTINCT O.OrderID) AS Siparis, SUM(O.TotalAmount) AS Ciro
                   FROM Orders O WHERE O.OrderDate >= DATEADD(DAY, -13, CAST(GETDATE() AS DATE))
                   GROUP BY CONVERT(CHAR(10), O.OrderDate, 23)`),
                q(`SELECT ItemStatus AS Durum, COUNT(*) AS Adet FROM OrderDetails GROUP BY ItemStatus`),
                q(`SELECT TOP 8 O.OrderID, O.OrderDate, O.TotalAmount, O.CouponCode, U.FullName,
                          (SELECT COUNT(*) FROM OrderDetails D WHERE D.OrderID = O.OrderID) AS Kalem
                   FROM Orders O INNER JOIN Users U ON O.UserID = U.UserID ORDER BY O.OrderDate DESC, O.OrderID DESC`),
                q(`SELECT TOP 5 S.SellerID, S.StoreName, SUM(D.Quantity * ISNULL(D.UnitPrice, 0)) AS Ciro, COUNT(DISTINCT D.OrderID) AS Siparis
                   FROM OrderDetails D INNER JOIN Products P ON D.ProductID = P.ProductID INNER JOIN Sellers S ON P.SellerID = S.SellerID
                   WHERE D.ItemStatus NOT LIKE N'%ptal%' GROUP BY S.SellerID, S.StoreName ORDER BY Ciro DESC`),
            ]);
            const sayac = (await q(`SELECT
                (SELECT COUNT(*) FROM Users) AS Musteri,
                (SELECT COUNT(*) FROM Sellers WHERE ISNULL(IsActive, 0) = 1) AS Satici,
                (SELECT COUNT(*) FROM Sellers WHERE ISNULL(IsActive, 0) = 0) AS Bekleyen,
                (SELECT COUNT(*) FROM Products WHERE ISNULL(IsActive, 1) = 1) AS Urun,
                (SELECT COUNT(*) FROM Orders) AS Siparis,
                (SELECT ISNULL(SUM(TotalAmount), 0) FROM Orders) AS Ciro,
                (SELECT COUNT(*) FROM Orders WHERE CAST(OrderDate AS DATE) = CAST(GETDATE() AS DATE)) AS BugunSiparis,
                (SELECT COUNT(*) FROM Questions WHERE Answer IS NULL OR Answer = '') AS CevapsizSoru`)).recordset[0];

            const map = new Map(gunluk.recordset.map((r) => [String(r.Gun).trim(), r]));
            const gunler = [];
            const b = new Date();
            for (let i = 13; i >= 0; i--) {
                const d = new Date(b.getFullYear(), b.getMonth(), b.getDate() - i);
                const k = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
                const r = map.get(k);
                gunler.push({ gun: k, ciro: r ? Number(r.Ciro) : 0, siparis: r ? r.Siparis : 0 });
            }
            res.json({
                sayac, gunler,
                durumlar: Object.fromEntries(durum.recordset.map((r) => [r.Durum || 'Hazırlanıyor', r.Adet])),
                sonSiparisler: sonSiparis.recordset,
                enIyiSaticilar: enIyi.recordset,
            });
        } catch (err) { hata(res, 'Genel bakış')(err); }
    });

    // ---------------- Satıcılar ----------------
    app.get('/api/admin/sellers', async (req, res) => {
        const { limit, offset } = sayfala(req);
        const durum = req.query.durum; // bekleyen | aktif | hepsi
        try {
            const pool = await getPool();
            const rq = pool.request().input('q', sql.NVarChar(90), `%${ara(req)}%`).input('o', sql.Int, offset).input('l', sql.Int, limit);
            const where = [`(S.StoreName LIKE @q OR S.Email LIKE @q OR S.Username LIKE @q)`];
            if (durum === 'bekleyen') where.push('ISNULL(S.IsActive, 0) = 0');
            if (durum === 'aktif') where.push('ISNULL(S.IsActive, 0) = 1');
            const r = await rq.query(`
                SELECT S.SellerID, S.StoreName, S.Username, S.Email, S.PhoneNumber, S.City, S.TaxNumber, ISNULL(S.IsActive, 0) AS IsActive,
                       ISNULL(S.WalletBalance, 0) AS Wallet, ISNULL(S.TotalEarnings, 0) AS Earnings,
                       (SELECT COUNT(*) FROM Products P WHERE P.SellerID = S.SellerID AND ISNULL(P.IsActive, 1) = 1) AS UrunSayisi,
                       COUNT(*) OVER() AS Toplam
                FROM Sellers S WHERE ${where.join(' AND ')}
                ORDER BY ISNULL(S.IsActive, 0) ASC, S.SellerID DESC
                OFFSET @o ROWS FETCH NEXT @l ROWS ONLY`);
            res.json({ items: r.recordset, total: r.recordset[0]?.Toplam || 0 });
        } catch (err) { hata(res, 'Satıcı listesi')(err); }
    });

    // Onayla / askıya al / tekrar aç
    app.put('/api/admin/sellers/:id/status', async (req, res) => {
        try {
            const pool = await getPool();
            await pool.request().input('id', sql.Int, parseInt(req.params.id, 10)).input('a', sql.Bit, req.body.active ? 1 : 0)
                .query('UPDATE Sellers SET IsActive = @a WHERE SellerID = @id');
            res.json({ success: true });
        } catch (err) { hata(res, 'Satıcı durumu')(err); }
    });

    // Başvuruyu reddet: sadece hiç ürünü olmayan, onaylanmamış başvuru silinir
    app.delete('/api/admin/sellers/:id', async (req, res) => {
        try {
            const pool = await getPool();
            const r = await pool.request().input('id', sql.Int, parseInt(req.params.id, 10)).query(`
                DELETE FROM Sellers WHERE SellerID = @id AND ISNULL(IsActive, 0) = 0
                  AND NOT EXISTS (SELECT 1 FROM Products WHERE SellerID = @id);
                SELECT @@ROWCOUNT AS n;`);
            if (!r.recordset[0].n) return fail(res, 400, 'Sadece ürünü olmayan, onay bekleyen başvurular reddedilebilir.');
            res.json({ success: true });
        } catch (err) { hata(res, 'Başvuru reddi')(err); }
    });

    // ---------------- Müşteriler ----------------
    app.get('/api/admin/users', async (req, res) => {
        const { limit, offset } = sayfala(req);
        try {
            const pool = await getPool();
            const r = await pool.request().input('q', sql.NVarChar(90), `%${ara(req)}%`).input('o', sql.Int, offset).input('l', sql.Int, limit).query(`
                SELECT U.UserID, U.FullName, U.Username, U.Email, U.PhoneNumber, ISNULL(U.IsActive, 1) AS IsActive,
                       (SELECT COUNT(*) FROM Orders O WHERE O.UserID = U.UserID) AS SiparisSayisi,
                       (SELECT ISNULL(SUM(TotalAmount), 0) FROM Orders O WHERE O.UserID = U.UserID) AS Harcama,
                       COUNT(*) OVER() AS Toplam
                FROM Users U
                WHERE U.FullName LIKE @q OR U.Email LIKE @q OR U.Username LIKE @q OR U.PhoneNumber LIKE @q
                ORDER BY U.UserID DESC
                OFFSET @o ROWS FETCH NEXT @l ROWS ONLY`);
            res.json({ items: r.recordset, total: r.recordset[0]?.Toplam || 0 });
        } catch (err) { hata(res, 'Müşteri listesi')(err); }
    });

    app.put('/api/admin/users/:id/status', async (req, res) => {
        try {
            const pool = await getPool();
            await pool.request().input('id', sql.Int, parseInt(req.params.id, 10)).input('a', sql.Bit, req.body.active ? 1 : 0)
                .query('UPDATE Users SET IsActive = @a WHERE UserID = @id');
            res.json({ success: true });
        } catch (err) { hata(res, 'Müşteri durumu')(err); }
    });

    // ---------------- Ürünler ----------------
    app.get('/api/admin/products', async (req, res) => {
        const { limit, offset } = sayfala(req);
        const durum = req.query.durum; // aktif | pasif | azstok | hepsi
        try {
            const pool = await getPool();
            const where = ['(P.ProductName LIKE @q OR P.Category LIKE @q OR S.StoreName LIKE @q OR CAST(P.ProductID AS NVARCHAR(12)) = @t)'];
            if (durum === 'aktif') where.push('ISNULL(P.IsActive, 1) = 1');
            if (durum === 'pasif') where.push('ISNULL(P.IsActive, 1) = 0');
            if (durum === 'azstok') where.push('ISNULL(P.IsActive, 1) = 1 AND P.Stock < 10');
            const r = await pool.request().input('q', sql.NVarChar(90), `%${ara(req)}%`).input('t', sql.NVarChar(12), ara(req))
                .input('o', sql.Int, offset).input('l', sql.Int, limit).query(`
                SELECT P.ProductID, P.ProductName, P.Price, P.Stock, P.Category, P.ImageURL, ISNULL(P.IsActive, 1) AS IsActive,
                       P.Rating, P.ReviewCount, ISNULL(S.StoreName, '—') AS StoreName, COUNT(*) OVER() AS Toplam
                FROM Products P LEFT JOIN Sellers S ON P.SellerID = S.SellerID
                WHERE ${where.join(' AND ')}
                ORDER BY P.ProductID DESC
                OFFSET @o ROWS FETCH NEXT @l ROWS ONLY`);
            res.json({ items: r.recordset, total: r.recordset[0]?.Toplam || 0 });
        } catch (err) { hata(res, 'Ürün listesi')(err); }
    });

    app.put('/api/admin/products/:id/status', async (req, res) => {
        try {
            const pool = await getPool();
            const id = parseInt(req.params.id, 10);
            await pool.request().input('id', sql.Int, id).input('a', sql.Bit, req.body.active ? 1 : 0)
                .query(`UPDATE Products SET IsActive = @a WHERE ProductID = @id;
                        IF @a = 0 BEGIN DELETE FROM Cart WHERE ProductID = @id; END`);
            rag.urunDegisti(id);
            res.json({ success: true });
        } catch (err) { hata(res, 'Ürün durumu')(err); }
    });

    // ---------------- Yorumlar (denetim) ----------------
    app.get('/api/admin/reviews', async (req, res) => {
        const { limit, offset } = sayfala(req);
        const puan = parseInt(req.query.puan, 10); // 1-5 ya da boş
        try {
            const pool = await getPool();
            const r = await pool.request().input('q', sql.NVarChar(90), `%${ara(req)}%`).input('pu', sql.Int, puan >= 1 && puan <= 5 ? puan : null)
                .input('o', sql.Int, offset).input('l', sql.Int, limit).query(`
                SELECT R.ReviewID, R.ProductID, R.Rating, R.Comment, R.CreatedAt, P.ProductName, P.ImageURL,
                       ISNULL(S.StoreName, 'E-GİYİM') AS StoreName, U.FullName, U.Email, COUNT(*) OVER() AS Toplam
                FROM Reviews R
                INNER JOIN Products P ON R.ProductID = P.ProductID
                LEFT JOIN Sellers S ON P.SellerID = S.SellerID
                LEFT JOIN Users U ON R.UserID = U.UserID
                WHERE (R.Comment LIKE @q OR P.ProductName LIKE @q OR U.FullName LIKE @q OR U.Email LIKE @q OR S.StoreName LIKE @q)
                  AND (@pu IS NULL OR R.Rating = @pu)
                ORDER BY R.CreatedAt DESC
                OFFSET @o ROWS FETCH NEXT @l ROWS ONLY`);
            res.json({ items: r.recordset, total: r.recordset[0]?.Toplam || 0 });
        } catch (err) { hata(res, 'Yorum listesi')(err); }
    });

    app.delete('/api/admin/reviews/:id', async (req, res) => {
        try {
            const pool = await getPool();
            // Yorumu siler, ürünün puanından o yorumun etkisini geri alır
            const r = await pool.request().input('id', sql.Int, parseInt(req.params.id, 10) || 0).query(`
                DECLARE @p INT, @r INT;
                SELECT @p = ProductID, @r = Rating FROM Reviews WHERE ReviewID = @id;
                IF @p IS NULL BEGIN SELECT 0 AS n; RETURN; END
                DELETE FROM Reviews WHERE ReviewID = @id;
                UPDATE Products SET
                    Rating = CASE WHEN ISNULL(ReviewCount, 0) <= 1 THEN 0
                                  ELSE ROUND(((ISNULL(Rating, 0) * ReviewCount) - @r) / (ReviewCount - 1.0), 1) END,
                    ReviewCount = CASE WHEN ISNULL(ReviewCount, 0) <= 1 THEN 0 ELSE ReviewCount - 1 END
                WHERE ProductID = @p;
                SELECT 1 AS n;`);
            if (!r.recordset[0]?.n) return fail(res, 404, 'Yorum bulunamadı.');
            res.json({ success: true, message: 'Yorum kaldırıldı.' });
        } catch (err) { hata(res, 'Yorum silme')(err); }
    });

    // ---------------- Sorular (denetim) ----------------
    app.get('/api/admin/questions', async (req, res) => {
        const { limit, offset } = sayfala(req);
        const durum = req.query.durum; // cevapsiz | cevapli | hepsi
        try {
            const pool = await getPool();
            const where = ['(Q.Question LIKE @q OR Q.Answer LIKE @q OR P.ProductName LIKE @q OR U.FullName LIKE @q OR S.StoreName LIKE @q)'];
            if (durum === 'cevapsiz') where.push(`(Q.Answer IS NULL OR Q.Answer = '')`);
            if (durum === 'cevapli') where.push(`(Q.Answer IS NOT NULL AND Q.Answer <> '')`);
            const r = await pool.request().input('q', sql.NVarChar(90), `%${ara(req)}%`).input('o', sql.Int, offset).input('l', sql.Int, limit).query(`
                SELECT Q.QuestionID, Q.ProductID, Q.Question, Q.Answer, Q.CreatedAt, P.ProductName, P.ImageURL,
                       ISNULL(S.StoreName, 'E-GİYİM') AS StoreName, U.FullName, U.Email, COUNT(*) OVER() AS Toplam
                FROM Questions Q
                INNER JOIN Products P ON Q.ProductID = P.ProductID
                LEFT JOIN Sellers S ON P.SellerID = S.SellerID
                LEFT JOIN Users U ON Q.UserID = U.UserID
                WHERE ${where.join(' AND ')}
                ORDER BY Q.CreatedAt DESC
                OFFSET @o ROWS FETCH NEXT @l ROWS ONLY`);
            res.json({ items: r.recordset, total: r.recordset[0]?.Toplam || 0 });
        } catch (err) { hata(res, 'Soru listesi')(err); }
    });

    app.delete('/api/admin/questions/:id', async (req, res) => {
        try {
            const pool = await getPool();
            const r = await pool.request().input('id', sql.Int, parseInt(req.params.id, 10) || 0)
                .query('DELETE FROM Questions WHERE QuestionID = @id; SELECT @@ROWCOUNT AS n;');
            if (!r.recordset[0].n) return fail(res, 404, 'Soru bulunamadı.');
            res.json({ success: true, message: 'Soru kaldırıldı.' });
        } catch (err) { hata(res, 'Soru silme')(err); }
    });

    // Uygunsuz cevabı kaldırır; soru satıcıya tekrar "cevapsız" düşer
    app.delete('/api/admin/questions/:id/answer', async (req, res) => {
        try {
            const pool = await getPool();
            const r = await pool.request().input('id', sql.Int, parseInt(req.params.id, 10) || 0)
                .query('UPDATE Questions SET Answer = NULL WHERE QuestionID = @id; SELECT @@ROWCOUNT AS n;');
            if (!r.recordset[0].n) return fail(res, 404, 'Soru bulunamadı.');
            res.json({ success: true, message: 'Cevap kaldırıldı.' });
        } catch (err) { hata(res, 'Cevap silme')(err); }
    });

    // ---------------- Siparişler ----------------
    app.get('/api/admin/orders', async (req, res) => {
        const { limit, offset } = sayfala(req);
        try {
            const pool = await getPool();
            const r = await pool.request().input('q', sql.NVarChar(90), `%${ara(req)}%`).input('t', sql.NVarChar(12), ara(req).replace('#', ''))
                .input('o', sql.Int, offset).input('l', sql.Int, limit).query(`
                SELECT O.OrderID, O.OrderDate, O.TotalAmount, O.Subtotal, O.DiscountAmount, O.ShippingFee, O.CouponCode, O.ShippingAddress,
                       U.FullName, U.Email,
                       (SELECT COUNT(*) FROM OrderDetails D WHERE D.OrderID = O.OrderID) AS Kalem,
                       (SELECT COUNT(*) FROM OrderDetails D WHERE D.OrderID = O.OrderID AND D.ItemStatus LIKE N'%ptal%') AS Iptal,
                       (SELECT COUNT(*) FROM OrderDetails D WHERE D.OrderID = O.OrderID AND D.ItemStatus = N'Teslim Edildi') AS Teslim,
                       (SELECT COUNT(*) FROM OrderDetails D WHERE D.OrderID = O.OrderID AND D.ItemStatus = N'Kargoya Verildi') AS Kargo,
                       COUNT(*) OVER() AS Toplam
                FROM Orders O INNER JOIN Users U ON O.UserID = U.UserID
                WHERE U.FullName LIKE @q OR U.Email LIKE @q OR CAST(O.OrderID AS NVARCHAR(12)) = @t
                ORDER BY O.OrderDate DESC, O.OrderID DESC
                OFFSET @o ROWS FETCH NEXT @l ROWS ONLY`);
            res.json({ items: r.recordset, total: r.recordset[0]?.Toplam || 0 });
        } catch (err) { hata(res, 'Sipariş listesi')(err); }
    });

    // ---------------- Kuponlar ----------------
    app.get('/api/admin/coupons', async (req, res) => {
        try {
            const pool = await getPool();
            const r = await pool.request().query(`
                SELECT C.*, (SELECT COUNT(*) FROM Orders O WHERE O.CouponCode = C.Code) AS Kullanim,
                       (SELECT ISNULL(SUM(O.DiscountAmount), 0) FROM Orders O WHERE O.CouponCode = C.Code) AS ToplamIndirim
                FROM dbo.Coupons C ORDER BY C.CouponID DESC`);
            res.json(r.recordset);
        } catch (err) { hata(res, 'Kupon listesi')(err); }
    });

    app.post('/api/admin/coupons', async (req, res) => {
        const code = String(req.body.code || '').trim().toUpperCase();
        const type = req.body.type;
        const value = Number(req.body.value) || 0;
        if (!/^[A-Z0-9]{3,30}$/.test(code)) return fail(res, 400, 'Kod 3-30 karakter, sadece harf ve rakam olmalı.');
        if (!['percent', 'amount', 'shipping'].includes(type)) return fail(res, 400, 'İndirim türünü seç.');
        if (type === 'percent' && (value <= 0 || value > 90)) return fail(res, 400, 'Yüzde 1 ile 90 arasında olmalı.');
        if (type === 'amount' && value <= 0) return fail(res, 400, 'İndirim tutarı 0\'dan büyük olmalı.');
        const title = String(req.body.title || '').trim().slice(0, 100);
        if (title.length < 3) return fail(res, 400, 'Kupon başlığı yaz.');
        try {
            const pool = await getPool();
            const ex = await pool.request().input('c', sql.NVarChar(30), code).query('SELECT 1 AS x FROM dbo.Coupons WHERE Code = @c');
            if (ex.recordset.length) return fail(res, 409, 'Bu kod zaten var.');
            await pool.request()
                .input('c', sql.NVarChar(30), code).input('t', sql.NVarChar(100), title)
                .input('d', sql.NVarChar(300), String(req.body.description || '').trim().slice(0, 300) || null)
                .input('ty', sql.NVarChar(10), type).input('v', sql.Decimal(18, 2), type === 'shipping' ? 0 : value)
                .input('mx', sql.Decimal(18, 2), req.body.maxDiscount ? Number(req.body.maxDiscount) : null)
                .input('mn', sql.Decimal(18, 2), Number(req.body.minAmount) || 0)
                .input('lim', sql.Int, Math.max(1, parseInt(req.body.perUserLimit, 10) || 1))
                .input('ex', sql.DateTime, req.body.expiresAt ? new Date(`${req.body.expiresAt}T23:59:59`) : null)
                .query(`INSERT INTO dbo.Coupons (Code, Title, Description, DiscountType, DiscountValue, MaxDiscount, MinAmount, PerUserLimit, ExpiresAt)
                        VALUES (@c, @t, @d, @ty, @v, @mx, @mn, @lim, @ex)`);
            res.json({ success: true, message: 'Kupon oluşturuldu.' });
        } catch (err) { hata(res, 'Kupon oluşturma')(err); }
    });

    app.put('/api/admin/coupons/:id/status', async (req, res) => {
        try {
            const pool = await getPool();
            await pool.request().input('id', sql.Int, parseInt(req.params.id, 10)).input('a', sql.Bit, req.body.active ? 1 : 0)
                .query('UPDATE dbo.Coupons SET IsActive = @a WHERE CouponID = @id');
            res.json({ success: true });
        } catch (err) { hata(res, 'Kupon durumu')(err); }
    });

    // ---------------- Yönetici şifresi ----------------
    app.put('/api/admin/password', async (req, res) => {
        const { currentPassword, newPassword } = req.body;
        if (typeof newPassword !== 'string' || newPassword.length < 8 || !/\d/.test(newPassword) || !/[A-Za-zÇĞİÖŞÜçğıöşü]/.test(newPassword)) {
            return fail(res, 400, 'Yeni şifre en az 8 karakter olmalı, harf ve rakam içermeli.');
        }
        try {
            const pool = await getPool();
            const id = req.auth.admin.id;
            const row = (await pool.request().input('id', sql.Int, id).query('SELECT PasswordHash FROM dbo.Admins WHERE AdminID = @id')).recordset[0];
            if (!row || !verifyPassword(row.PasswordHash, currentPassword)) return fail(res, 400, 'Mevcut şifre hatalı.');
            await pool.request().input('id', sql.Int, id).input('p', sql.NVarChar(255), hashPassword(newPassword))
                .query('UPDATE dbo.Admins SET PasswordHash = @p WHERE AdminID = @id');
            res.json({ success: true, message: 'Şifren güncellendi.' });
        } catch (err) { hata(res, 'Şifre')(err); }
    });
}

module.exports = { registerAdminRoutes, runAdminMigrations };
