// =====================================================================
//  Alışveriş modülü: sepet, favoriler, kuponlar, sipariş
//  - Kimlik her zaman oturum çerezinden alınır (req.auth.user.id); istekteki userId'ye güvenilmez.
//  - Sepet satırları sadece sahibi tarafından değiştirilebilir.
//  - Sipariş tek bir transaction içinde oluşturulur: stok kontrolü, kupon, kargo, stok düşme, sepeti boşaltma.
//  - Kart bilgileri sunucuya gönderilmez ve saklanmaz (ödeme ekranı demo amaçlıdır).
// =====================================================================

const KARGO_ESIGI = 500;
const KARGO_UCRETI = 29.99;
const yuvarla = (n) => Math.round(n * 100) / 100;

// ---------- Migrasyonlar ----------
async function runShopMigrations(pool) {
    await pool.request().query(`
        IF OBJECT_ID('dbo.Coupons', 'U') IS NULL
        BEGIN
            CREATE TABLE dbo.Coupons (
                CouponID INT IDENTITY(1,1) PRIMARY KEY,
                Code NVARCHAR(30) NOT NULL UNIQUE,
                Title NVARCHAR(100) NOT NULL,
                Description NVARCHAR(300) NULL,
                DiscountType NVARCHAR(10) NOT NULL,      -- percent | amount | shipping
                DiscountValue DECIMAL(18,2) NOT NULL DEFAULT 0,
                MaxDiscount DECIMAL(18,2) NULL,
                MinAmount DECIMAL(18,2) NOT NULL DEFAULT 0,
                PerUserLimit INT NOT NULL DEFAULT 1,
                StartsAt DATETIME NULL,
                ExpiresAt DATETIME NULL,
                IsActive BIT NOT NULL DEFAULT 1,
                CreatedAt DATETIME NOT NULL DEFAULT GETDATE()
            );
            INSERT INTO dbo.Coupons (Code, Title, Description, DiscountType, DiscountValue, MaxDiscount, MinAmount, PerUserLimit, ExpiresAt) VALUES
              ('HOSGELDIN', 'Hoş geldin indirimi', 'İlk alışverişine özel %10 indirim.', 'percent', 10, 250, 300, 1, NULL),
              ('KARGOBEDAVA', 'Kargo bizden', '250 TL ve üzeri siparişlerde kargo ücretsiz.', 'shipping', 0, NULL, 250, 3, NULL),
              ('YENIYIL150', 'Yeni yıl fırsatı', '1.000 TL ve üzeri alışverişte 150 TL indirim.', 'amount', 150, NULL, 1000, 1, '2027-01-15T23:59:59'),
              ('STIL15', 'Sezon stili', '1.500 TL ve üzeri alışverişte %15 indirim (en fazla 400 TL).', 'percent', 15, 400, 1500, 1, '2027-03-31T23:59:59');
            PRINT 'Coupons tablosu oluşturuldu';
        END
    `);

    // Orders tablosuna kupon / kargo / adres sütunları
    const addCol = async (col, type) => {
        await pool.request().query(`IF COL_LENGTH('dbo.Orders', '${col}') IS NULL ALTER TABLE dbo.Orders ADD ${col} ${type} NULL`);
    };
    await addCol('Subtotal', 'DECIMAL(18,2)');
    await addCol('DiscountAmount', 'DECIMAL(18,2)');
    await addCol('ShippingFee', 'DECIMAL(18,2)');
    await addCol('CouponCode', 'NVARCHAR(30)');
    await addCol('ShippingAddress', 'NVARCHAR(500)');
}

// ---------- Kupon hesabı (saf fonksiyon, test edilebilir) ----------
function hesaplaKupon(coupon, subtotal, kullanimSayisi = 0, simdi = new Date()) {
    if (!coupon || !coupon.IsActive) return { ok: false, message: 'Bu kupon geçerli değil.' };
    if (coupon.StartsAt && new Date(coupon.StartsAt) > simdi) return { ok: false, message: 'Bu kupon henüz kullanıma açılmadı.' };
    if (coupon.ExpiresAt && new Date(coupon.ExpiresAt) < simdi) return { ok: false, message: 'Bu kuponun süresi dolmuş.' };
    if (kullanimSayisi >= coupon.PerUserLimit) return { ok: false, message: 'Bu kuponu daha önce kullandın.' };
    const min = Number(coupon.MinAmount) || 0;
    if (subtotal < min) {
        return { ok: false, message: `Bu kupon ${min.toLocaleString('tr-TR')} TL ve üzeri sepetlerde geçerli. ${yuvarla(min - subtotal).toLocaleString('tr-TR')} TL daha ekle.` };
    }
    let discount = 0;
    let freeShipping = false;
    const val = Number(coupon.DiscountValue) || 0;
    if (coupon.DiscountType === 'percent') {
        discount = subtotal * val / 100;
        if (coupon.MaxDiscount != null) discount = Math.min(discount, Number(coupon.MaxDiscount));
    } else if (coupon.DiscountType === 'amount') {
        discount = Math.min(val, subtotal);
    } else if (coupon.DiscountType === 'shipping') {
        freeShipping = true;
    }
    return { ok: true, discount: yuvarla(discount), freeShipping };
}

function hesaplaToplam(subtotal, kupon) {
    const discount = kupon && kupon.ok ? kupon.discount : 0;
    const kargo = subtotal >= KARGO_ESIGI || (kupon && kupon.ok && kupon.freeShipping) || subtotal === 0 ? 0 : KARGO_UCRETI;
    return { subtotal: yuvarla(subtotal), discount, shipping: kargo, total: yuvarla(Math.max(0, subtotal - discount) + kargo) };
}

function registerShopRoutes(app, sql, getPool) {
    const uid = (req) => req.auth.user.id;
    const fail = (res, status, message, extra = {}) => res.status(status).json({ success: false, message, ...extra });

    async function kuponBul(pool, userId, code) {
        const c = (await pool.request().input('code', sql.NVarChar(30), String(code || '').trim().toUpperCase())
            .query('SELECT * FROM dbo.Coupons WHERE Code = @code')).recordset[0];
        if (!c) return { coupon: null, used: 0 };
        const used = (await pool.request().input('u', sql.Int, userId).input('code', sql.NVarChar(30), c.Code)
            .query(`SELECT COUNT(DISTINCT O.OrderID) AS n FROM Orders O
                    WHERE O.UserID = @u AND O.CouponCode = @code
                      AND EXISTS (SELECT 1 FROM OrderDetails D WHERE D.OrderID = O.OrderID AND D.ItemStatus NOT LIKE N'%ptal%')`)).recordset[0].n;
        return { coupon: c, used };
    }

    async function sepetiGetir(reqOrPool, userId) {
        const r = await reqOrPool.request().input('u', sql.Int, userId).query(`
            SELECT C.CartID, C.Quantity, C.Size, P.ProductID, P.ProductName, P.Price, P.ImageURL, P.Stock, P.Category,
                   ISNULL(S.StoreName, 'E-GİYİM') AS SellerName
            FROM Cart C INNER JOIN Products P ON C.ProductID = P.ProductID
            LEFT JOIN Sellers S ON P.SellerID = S.SellerID
            WHERE C.UserID = @u ORDER BY C.CartID DESC`);
        return r.recordset;
    }

    // ===================== SEPET =====================
    app.get('/api/cart/:userId', async (req, res) => {
        try { res.json(await sepetiGetir(await getPool(), uid(req))); }
        catch (err) { console.error('❌ Sepet hatası:', err.message); fail(res, 500, 'Sepet alınamadı.'); }
    });

    app.post('/api/cart/add', async (req, res) => {
        const productId = parseInt(req.body.productId, 10);
        const size = String(req.body.size || 'M').slice(0, 10);
        const qty = Math.max(1, Math.min(10, parseInt(req.body.quantity, 10) || 1));
        if (!productId) return fail(res, 400, 'Ürün seçilmedi.');
        try {
            const pool = await getPool();
            const p = (await pool.request().input('p', sql.Int, productId)
                .query(`SELECT P.Stock, CASE WHEN ISNULL(P.IsActive, 1) = 1 AND ISNULL(S.IsActive, 1) = 1 THEN 1 ELSE 0 END AS IsActive
                        FROM Products P LEFT JOIN Sellers S ON P.SellerID = S.SellerID WHERE P.ProductID = @p`)).recordset[0];
            if (!p || !p.IsActive) return fail(res, 404, 'Ürün bulunamadı.');
            const inCart = (await pool.request().input('u', sql.Int, uid(req)).input('p', sql.Int, productId)
                .query('SELECT ISNULL(SUM(Quantity), 0) AS q FROM Cart WHERE UserID = @u AND ProductID = @p')).recordset[0].q;
            if (inCart + qty > p.Stock) return fail(res, 409, p.Stock < 1 ? 'Bu ürün tükendi.' : `Bu üründen en fazla ${p.Stock} adet alabilirsin.`);

            await pool.request().input('u', sql.Int, uid(req)).input('p', sql.Int, productId)
                .input('s', sql.NVarChar(10), size).input('q', sql.Int, qty)
                .query(`IF EXISTS (SELECT 1 FROM Cart WHERE UserID = @u AND ProductID = @p AND Size = @s)
                            UPDATE Cart SET Quantity = Quantity + @q WHERE UserID = @u AND ProductID = @p AND Size = @s
                        ELSE
                            INSERT INTO Cart (UserID, ProductID, Quantity, Size) VALUES (@u, @p, @q, @s)`);
            res.json({ success: true, message: 'Ürün sepete eklendi.' });
        } catch (err) { console.error('❌ Sepete ekleme hatası:', err.message); fail(res, 500, 'Ürün sepete eklenemedi.'); }
    });

    app.post('/api/cart/update', async (req, res) => {
        const cartId = parseInt(req.body.cartId, 10);
        try {
            const pool = await getPool();
            const row = (await pool.request().input('c', sql.Int, cartId).input('u', sql.Int, uid(req))
                .query(`SELECT C.Quantity, P.Stock FROM Cart C INNER JOIN Products P ON C.ProductID = P.ProductID
                        WHERE C.CartID = @c AND C.UserID = @u`)).recordset[0];
            if (!row) return fail(res, 404, 'Sepet satırı bulunamadı.');
            let q = row.Quantity;
            if (req.body.action === 'increase') q += 1;
            else if (req.body.action === 'decrease') q -= 1;
            else if (req.body.quantity !== undefined) q = parseInt(req.body.quantity, 10) || 1;
            q = Math.max(1, Math.min(10, q));
            if (q > row.Stock) return fail(res, 409, `Stokta ${row.Stock} adet var.`);
            await pool.request().input('c', sql.Int, cartId).input('u', sql.Int, uid(req)).input('q', sql.Int, q)
                .query('UPDATE Cart SET Quantity = @q WHERE CartID = @c AND UserID = @u');
            res.json({ success: true, quantity: q });
        } catch (err) { console.error('❌ Sepet güncelleme hatası:', err.message); fail(res, 500, 'Sepet güncellenemedi.'); }
    });

    app.post('/api/cart/remove', async (req, res) => {
        try {
            const pool = await getPool();
            await pool.request().input('c', sql.Int, parseInt(req.body.cartId, 10) || 0).input('u', sql.Int, uid(req))
                .query('DELETE FROM Cart WHERE CartID = @c AND UserID = @u');
            res.json({ success: true });
        } catch (err) { console.error('❌ Sepetten silme hatası:', err.message); fail(res, 500, 'Ürün sepetten çıkarılamadı.'); }
    });

    // ===================== FAVORİLER =====================
    app.get('/api/favorites/:userId', async (req, res) => {
        try {
            const pool = await getPool();
            const r = await pool.request().input('u', sql.Int, uid(req)).query(`
                SELECT P.ProductID, P.ProductName, P.Price, P.ImageURL, P.Category, P.Rating, P.ReviewCount, P.Stock, P.FastDelivery,
                       ISNULL(S.StoreName, 'E-GİYİM') AS SellerName
                FROM Favorites F INNER JOIN Products P ON F.ProductID = P.ProductID
                LEFT JOIN Sellers S ON P.SellerID = S.SellerID
                WHERE F.UserID = @u ORDER BY F.ProductID DESC`);
            res.json(r.recordset);
        } catch (err) { console.error('❌ Favori listesi hatası:', err.message); fail(res, 500, 'Favoriler alınamadı.'); }
    });

    app.post('/api/favorites/toggle', async (req, res) => {
        const productId = parseInt(req.body.productId, 10);
        if (!productId) return fail(res, 400, 'Ürün seçilmedi.');
        try {
            const pool = await getPool();
            const r = await pool.request().input('u', sql.Int, uid(req)).input('p', sql.Int, productId).query(`
                IF EXISTS (SELECT 1 FROM Favorites WHERE UserID = @u AND ProductID = @p)
                BEGIN DELETE FROM Favorites WHERE UserID = @u AND ProductID = @p; SELECT 'removed' AS action; END
                ELSE
                BEGIN INSERT INTO Favorites (UserID, ProductID) VALUES (@u, @p); SELECT 'added' AS action; END`);
            const action = r.recordset[0].action;
            res.json({ success: true, action, message: action === 'added' ? 'Favorilere eklendi' : 'Favorilerden çıkarıldı' });
        } catch (err) { console.error('❌ Favori hatası:', err.message); fail(res, 500, 'Favori güncellenemedi.'); }
    });

    // ===================== KUPONLAR =====================
    app.get('/api/coupons', async (req, res) => {
        try {
            const pool = await getPool();
            const list = (await pool.request().input('u', sql.Int, uid(req)).query(`
                SELECT C.*, (SELECT COUNT(DISTINCT O.OrderID) FROM Orders O
                             WHERE O.UserID = @u AND O.CouponCode = C.Code
                               AND EXISTS (SELECT 1 FROM OrderDetails D WHERE D.OrderID = O.OrderID AND D.ItemStatus NOT LIKE N'%ptal%')) AS Used
                FROM dbo.Coupons C WHERE C.IsActive = 1 ORDER BY C.CouponID`)).recordset;
            const now = new Date();
            res.json(list.map((c) => ({
                code: c.Code, title: c.Title, description: c.Description, type: c.DiscountType,
                value: Number(c.DiscountValue), maxDiscount: c.MaxDiscount != null ? Number(c.MaxDiscount) : null,
                minAmount: Number(c.MinAmount), expiresAt: c.ExpiresAt, used: c.Used, limit: c.PerUserLimit,
                status: c.ExpiresAt && new Date(c.ExpiresAt) < now ? 'expired' : c.Used >= c.PerUserLimit ? 'used' : 'active',
            })));
        } catch (err) { console.error('❌ Kupon listesi hatası:', err.message); fail(res, 500, 'Kuponlar alınamadı.'); }
    });

    // Sepete kupon uygula (sadece hesaplar, sipariş oluşturmaz)
    app.post('/api/coupons/check', async (req, res) => {
        try {
            const pool = await getPool();
            const items = await sepetiGetir(pool, uid(req));
            const subtotal = items.reduce((t, i) => t + Number(i.Price) * i.Quantity, 0);
            const { coupon, used } = await kuponBul(pool, uid(req), req.body.code);
            if (!coupon) return fail(res, 404, 'Böyle bir kupon bulunamadı.');
            const k = hesaplaKupon(coupon, subtotal, used);
            if (!k.ok) return fail(res, 400, k.message);
            res.json({ success: true, code: coupon.Code, title: coupon.Title, ...hesaplaToplam(subtotal, k), freeShipping: k.freeShipping });
        } catch (err) { console.error('❌ Kupon kontrol hatası:', err.message); fail(res, 500, 'Kupon kontrol edilemedi.'); }
    });

    // ===================== YORUM VE SORU =====================
    // Sadece teslim alınmış ürüne, kişi başı bir yorum. Ürünün puanı ve yorum sayısı güncellenir.
    app.post('/api/reviews/add', async (req, res) => {
        const productId = parseInt(req.body.productId, 10) || 0;
        const rating = Math.max(1, Math.min(5, parseInt(req.body.rating, 10) || 0));
        const comment = String(req.body.comment || '').trim().slice(0, 1000);
        if (!comment) return fail(res, 400, 'Lütfen yorumunu yaz.');
        try {
            const pool = await getPool();
            const rq = () => pool.request().input('u', sql.Int, uid(req)).input('p', sql.Int, productId);
            const aldi = (await rq().query(`SELECT TOP 1 1 AS x FROM OrderDetails OD INNER JOIN Orders O ON OD.OrderID = O.OrderID
                                           WHERE O.UserID = @u AND OD.ProductID = @p AND OD.ItemStatus = N'Teslim Edildi'`)).recordset.length;
            if (!aldi) return fail(res, 403, 'Değerlendirme yapabilmek için ürünü teslim almış olmalısın.');
            const var_ = (await rq().query('SELECT TOP 1 1 AS x FROM Reviews WHERE UserID = @u AND ProductID = @p')).recordset.length;
            if (var_) return fail(res, 409, 'Bu ürünü zaten değerlendirdin. Teşekkürler!');
            await rq().input('r', sql.Int, rating).input('c', sql.NVarChar(1000), comment).query(`
                INSERT INTO Reviews (ProductID, UserID, Rating, Comment, CreatedAt, IsApproved) VALUES (@p, @u, @r, @c, GETDATE(), 1);
                UPDATE Products SET
                    Rating = ROUND(((ISNULL(Rating, 0) * ISNULL(ReviewCount, 0)) + @r) / (ISNULL(ReviewCount, 0) + 1.0), 1),
                    ReviewCount = ISNULL(ReviewCount, 0) + 1
                WHERE ProductID = @p;`);
            res.json({ success: true, message: 'Değerlendirmen eklendi, teşekkürler!' });
        } catch (err) { console.error('❌ Yorum hatası:', err.message); fail(res, 500, 'Değerlendirme kaydedilemedi.'); }
    });

    app.post('/api/questions/add', async (req, res) => {
        const productId = parseInt(req.body.productId, 10) || 0;
        const question = String(req.body.question || '').trim().slice(0, 500);
        if (question.length < 3) return fail(res, 400, 'Lütfen sorunu yaz.');
        try {
            const pool = await getPool();
            const ok = (await pool.request().input('p', sql.Int, productId)
                .query('SELECT TOP 1 1 AS x FROM Products WHERE ProductID = @p AND ISNULL(IsActive, 1) = 1')).recordset.length;
            if (!ok) return fail(res, 404, 'Ürün bulunamadı.');
            await pool.request().input('p', sql.Int, productId).input('u', sql.Int, uid(req)).input('q', sql.NVarChar(500), question)
                .query('INSERT INTO Questions (ProductID, UserID, Question, CreatedAt) VALUES (@p, @u, @q, GETDATE())');
            res.json({ success: true, message: 'Sorun satıcıya iletildi!' });
        } catch (err) { console.error('❌ Soru hatası:', err.message); fail(res, 500, 'Soru gönderilemedi.'); }
    });

    // ===================== KULLANICI BİLGİLERİ =====================
    app.post('/api/user/update', async (req, res) => {
        const fullName = String(req.body.fullName || '').trim().slice(0, 100);
        const address = String(req.body.address || '').trim().slice(0, 500);
        const phone = String(req.body.phone || '').trim().slice(0, 30);
        if (fullName.length < 3) return fail(res, 400, 'Ad soyad en az 3 karakter olmalı.');
        if (phone.replace(/\D/g, '').length < 10) return fail(res, 400, 'Geçerli bir telefon numarası gir.');
        try {
            const pool = await getPool();
            const r = await pool.request().input('u', sql.Int, uid(req))
                .input('n', sql.NVarChar(100), fullName).input('a', sql.NVarChar(500), address).input('p', sql.NVarChar(30), phone)
                .query(`UPDATE Users SET FullName = @n, Address = @a, PhoneNumber = @p WHERE UserID = @u;
                        SELECT * FROM Users WHERE UserID = @u;`);
            const { Password, PasswordHash, ...user } = r.recordset[0] || {};
            res.json({ success: true, user, message: 'Bilgilerin güncellendi.' });
        } catch (err) { console.error('❌ Kullanıcı güncelleme hatası:', err.message); fail(res, 500, 'Bilgiler güncellenemedi.'); }
    });

    // ===================== SİPARİŞ =====================
    app.post('/api/orders/create', async (req, res) => {
        const userId = uid(req);
        const address = String(req.body.address || '').trim().slice(0, 500);
        const code = String(req.body.couponCode || '').trim().toUpperCase();
        if (address.length < 10) return fail(res, 400, 'Lütfen teslimat adresini eksiksiz yaz.');

        const pool = await getPool();
        const tx = new sql.Transaction(pool);
        try {
            await tx.begin();
            const rq = () => new sql.Request(tx);

            // Sepet + stok (satırları kilitleyerek)
            const items = (await rq().input('u', sql.Int, userId).query(`
                SELECT C.CartID, C.ProductID, C.Quantity, C.Size, P.Price, P.Stock, P.ProductName
                FROM Cart C INNER JOIN Products P WITH (UPDLOCK, ROWLOCK) ON C.ProductID = P.ProductID
                WHERE C.UserID = @u`)).recordset;
            if (!items.length) { await tx.rollback(); return fail(res, 400, 'Sepetin boş.'); }

            const need = {};
            items.forEach((i) => { need[i.ProductID] = (need[i.ProductID] || 0) + i.Quantity; });
            const eksik = items.filter((i) => need[i.ProductID] > i.Stock);
            if (eksik.length) {
                await tx.rollback();
                return fail(res, 409, `Stokta yeterli ürün yok: ${[...new Set(eksik.map((e) => e.ProductName))].join(', ')}`, { code: 'STOCK' });
            }

            const subtotal = items.reduce((t, i) => t + Number(i.Price) * i.Quantity, 0);
            let kupon = null;
            if (code) {
                const { coupon, used } = await kuponBul(pool, userId, code);
                kupon = coupon ? hesaplaKupon(coupon, subtotal, used) : { ok: false, message: 'Böyle bir kupon bulunamadı.' };
                if (!kupon.ok) { await tx.rollback(); return fail(res, 400, kupon.message, { code: 'COUPON' }); }
            }
            const t = hesaplaToplam(subtotal, kupon);

            const order = (await rq().input('u', sql.Int, userId)
                .input('total', sql.Decimal(18, 2), t.total).input('sub', sql.Decimal(18, 2), t.subtotal)
                .input('disc', sql.Decimal(18, 2), t.discount).input('ship', sql.Decimal(18, 2), t.shipping)
                .input('code', sql.NVarChar(30), code || null).input('addr', sql.NVarChar(500), address)
                .query(`INSERT INTO Orders (UserID, TotalAmount, Status, OrderDate, Subtotal, DiscountAmount, ShippingFee, CouponCode, ShippingAddress)
                        OUTPUT INSERTED.OrderID
                        VALUES (@u, @total, N'Hazırlanıyor', GETDATE(), @sub, @disc, @ship, @code, @addr)`)).recordset[0];

            for (const i of items) {
                await rq().input('o', sql.Int, order.OrderID).input('p', sql.Int, i.ProductID).input('q', sql.Int, i.Quantity)
                    .input('price', sql.Decimal(18, 2), Number(i.Price)).input('s', sql.NVarChar(10), i.Size || 'M')
                    .query(`INSERT INTO OrderDetails (OrderID, ProductID, Quantity, UnitPrice, Size, ItemStatus)
                            VALUES (@o, @p, @q, @price, @s, N'Hazırlanıyor')`);
                await rq().input('p', sql.Int, i.ProductID).input('q', sql.Int, i.Quantity)
                    .query('UPDATE Products SET Stock = Stock - @q WHERE ProductID = @p');
            }
            await rq().input('u', sql.Int, userId).query('DELETE FROM Cart WHERE UserID = @u');
            await tx.commit();

            res.json({ success: true, orderId: order.OrderID, ...t, message: 'Siparişin alındı!' });
        } catch (err) {
            try { await tx.rollback(); } catch { /* zaten geri alındı */ }
            console.error('❌ Sipariş hatası:', err.message);
            fail(res, 500, 'Sipariş oluşturulamadı. Lütfen tekrar dene.');
        }
    });

    // Siparişlerim (her satır bir ürün; frontend siparişe göre gruplar)
    app.get('/api/orders/:userId', async (req, res) => {
        try {
            const pool = await getPool();
            const r = await pool.request().input('u', sql.Int, uid(req)).query(`
                SELECT O.OrderID, O.OrderDate, O.TotalAmount, O.Subtotal, O.DiscountAmount, O.ShippingFee, O.CouponCode, O.ShippingAddress,
                       D.ItemStatus AS Status, D.ItemStatus, D.Quantity, D.Size, ISNULL(D.UnitPrice, P.Price) AS UnitPrice,
                       P.ProductID, P.ProductName, P.ImageURL, P.Price, ISNULL(S.StoreName, 'E-GİYİM') AS SellerName
                FROM Orders O
                INNER JOIN OrderDetails D ON O.OrderID = D.OrderID
                INNER JOIN Products P ON D.ProductID = P.ProductID
                LEFT JOIN Sellers S ON P.SellerID = S.SellerID
                WHERE O.UserID = @u
                ORDER BY O.OrderDate DESC, O.OrderID DESC`);
            res.json(r.recordset);
        } catch (err) { console.error('❌ Sipariş listesi hatası:', err.message); fail(res, 500, 'Siparişler alınamadı.'); }
    });
}

module.exports = { registerShopRoutes, runShopMigrations, hesaplaKupon, hesaplaToplam };
