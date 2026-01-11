const express = require('express');
const sql = require('mssql/msnodesqlv8');
const cors = require('cors');
const multer = require('multer');
const path = require('path');
const fs = require('fs');

const OLLAMA_URL = "http://localhost:11434/api/generate";
const MODEL_NAME = "llama3.2";
const axios = require('axios');

const app = express();
app.use(cors());
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));
app.use('/clean_dataset', express.static(path.join(__dirname, 'clean_dataset')));

app.use(express.json());

// Veritabanı Ayarları
const dbAyarlari = {
    connectionString: 'Driver={SQL Server};Server=.\\SQLEXPRESS;Database=fotograf_db;Trusted_Connection=yes;'
};

// Bağlantı
sql.connect(dbAyarlari)
    .then(() => console.log("✅ Veritabanına Bağlandı!"))
    .catch(err => console.log("❌ Bağlantı Hatası:", err));

// API ENDPOINTS

// 1. Vitrin: Tüm Aktif Ürünleri Getir
app.get('/api/products', async (req, res) => {
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 40;
    const offset = (page - 1) * limit;

    try {
        const pool = await sql.connect(dbAyarlari); 
        
        const query = `
            SELECT 
                P.ProductID, P.ProductName, P.Price, P.ImageURL, 
                P.Category, P.Rating, P.ReviewCount, P.Stock, 
                P.FastDelivery, P.Tags,
                ISNULL(S.StoreName, 'Genel Satıcı') AS SellerName 
            FROM Products P
            LEFT JOIN Sellers S ON P.SellerID = S.SellerID
            WHERE ISNULL(P.IsActive, 1) = 1
            ORDER BY P.ProductID DESC
            OFFSET ${offset} ROWS 
            FETCH NEXT ${limit} ROWS ONLY
        `;
        
        const result = await pool.request().query(query);
        res.json(result.recordset);
    } catch (err) {
        console.error("❌ Vitrin Hatası:", err);
        res.status(500).json({ error: err.message });
    }
});

// 2. Arama: İsime veya Kategoriye Göre Ara
app.get('/api/search', async (req, res) => {
    const kelime = req.query.q; 
    try {
        if (!kelime) {
             const result = await sql.query("SELECT * FROM Products WHERE IsActive = 1");
             return res.json(result.recordset);
        }
        const result = await sql.query(`
            SELECT * FROM Products 
            WHERE IsActive = 1 AND (ProductName LIKE '%${kelime}%' OR Etiketler LIKE '%${kelime}%' OR Category LIKE '%${kelime}%')
        `);
        res.json(result.recordset);
    } catch (err) { res.status(500).send(err.message); }
});

// 3. Yeni Kullanıcı Kaydı (Register)
app.post('/api/register', async (req, res) => {
    const { fullName, username, email, phone, password, address } = req.body;
    try {
        const check = await sql.query(`SELECT * FROM Users WHERE Email = '${email}' OR Username = '${username}'`);
        if (check.recordset.length > 0) {
            return res.status(400).json({ success: false, message: 'Bu E-Posta veya Kullanıcı Adı zaten kayıtlı!' });
        }
        await sql.query(`
            INSERT INTO Users (FullName, Username, Email, PhoneNumber, Password, Address) 
            VALUES ('${fullName}', '${username}', '${email}', '${phone}', '${password}', '${address}')
        `);
        res.json({ success: true, message: 'Kayıt başarılı' });
    } catch (err) {
        res.status(500).send(err.message);
    }
});

// 4. Kullanıcı Girişi (Login)
app.post('/api/login', async (req, res) => {
    const { email, password } = req.body;
    try {
        const sonuc = await sql.query(`SELECT * FROM Users WHERE Email = '${email}' AND Password = '${password}'`);
        if (sonuc.recordset.length > 0) {
            res.json({ success: true, user: sonuc.recordset[0] });
        } else {
            res.status(401).json({ success: false, message: "Hatalı E-posta veya Şifre!" });
        }
    } catch (err) {
        res.status(500).json({ success: false, message: err.message });
    }
});

// 5. TEK ÜRÜN DETAYI (ID'ye Göre Getir)
app.get('/api/products/:id', async (req, res) => {
    const id = req.params.id; 
    try {
        const query = `
            SELECT P.*, ISNULL(S.StoreName, 'Genel Satıcı') AS SellerName 
            FROM Products P
            LEFT JOIN Sellers S ON P.SellerID = S.SellerID
            WHERE P.ProductID = ${id}
        `;
        const result = await sql.query(query);
        if (result.recordset.length > 0) {
            res.json(result.recordset[0]); 
        } else {
            res.status(404).json({ message: 'Ürün bulunamadı' });
        }
    } catch (err) {
        res.status(500).send(err.message);
    }
});

// --- FAVORİ İŞLEMLERİ ---

// 6. Favori Listesini Getir
app.get('/api/favorites/:userId', async (req, res) => {
    const userId = req.params.userId;
    try {
        const query = `
            SELECT P.*, ISNULL(S.StoreName, 'Genel Satıcı') AS SellerName 
            FROM Favorites F
            INNER JOIN Products P ON F.ProductID = P.ProductID
            LEFT JOIN Sellers S ON P.SellerID = S.SellerID
            WHERE F.UserID = ${userId}
        `;
        const result = await sql.query(query);
        res.json(result.recordset);
    } catch (err) {
        res.status(500).send(err.message);
    }
});

// 7. Favori Ekle / Çıkar
app.post('/api/favorites/toggle', async (req, res) => {
    const { userId, productId } = req.body;
    try {
        const check = await sql.query(`SELECT * FROM Favorites WHERE UserID = ${userId} AND ProductID = ${productId}`);
        if (check.recordset.length > 0) {
            await sql.query(`DELETE FROM Favorites WHERE UserID = ${userId} AND ProductID = ${productId}`);
            res.json({ action: 'removed', message: 'Favorilerden çıkarıldı' });
        } else {
            await sql.query(`INSERT INTO Favorites (UserID, ProductID) VALUES (${userId}, ${productId})`);
            res.json({ action: 'added', message: 'Favorilere eklendi' });
        }
    } catch (err) {
        res.status(500).send(err.message);
    }
});

// --- SEPET İŞLEMLERİ ---

// 8. Sepeti Getir
app.get('/api/cart/:userId', async (req, res) => {
    const userId = req.params.userId;
    try {
        const query = `
            SELECT C.CartID, C.Quantity, C.Size, 
                P.ProductID, P.ProductName, P.Price, P.ImageURL, P.Stock,
                ISNULL(S.StoreName, 'Genel Satıcı') AS SellerName 
            FROM Cart C
            INNER JOIN Products P ON C.ProductID = P.ProductID
            LEFT JOIN Sellers S ON P.SellerID = S.SellerID
            WHERE C.UserID = ${userId}
        `;
        const result = await sql.query(query);
        res.json(result.recordset);
    } catch (err) {
        res.status(500).send(err.message);
    }
});

// 9. Sepete Ekle
app.post('/api/cart/add', async (req, res) => {
    const { userId, productId, size } = req.body; 
    const selectedSize = size || 'M'; 

    try {
        const check = await sql.query(`
            SELECT * FROM Cart 
            WHERE UserID = ${userId} AND ProductID = ${productId} AND Size = '${selectedSize}'
        `);
        
        if (check.recordset.length > 0) {
            await sql.query(`
                UPDATE Cart SET Quantity = Quantity + 1 
                WHERE UserID = ${userId} AND ProductID = ${productId} AND Size = '${selectedSize}'
            `);
            res.json({ message: 'Ürün adedi artırıldı' });
        } else {
            await sql.query(`
                INSERT INTO Cart (UserID, ProductID, Quantity, Size) 
                VALUES (${userId}, ${productId}, 1, '${selectedSize}')
            `);
            res.json({ message: 'Ürün sepete eklendi' });
        }
    } catch (err) {
        res.status(500).send(err.message);
    }
});

// 10. Sepet Adet Güncelleme
app.post('/api/cart/update', async (req, res) => {
    const { cartId, action } = req.body;
    try {
        if (action === 'increase') {
            await sql.query(`UPDATE Cart SET Quantity = Quantity + 1 WHERE CartID = ${cartId}`);
        } else if (action === 'decrease') {
            const current = await sql.query(`SELECT Quantity FROM Cart WHERE CartID = ${cartId}`);
            if (current.recordset[0].Quantity > 1) {
                await sql.query(`UPDATE Cart SET Quantity = Quantity - 1 WHERE CartID = ${cartId}`);
            }
        }
        res.json({ success: true });
    } catch (err) {
        res.status(500).send(err.message);
    }
});

// 11. Sepetten Sil
app.post('/api/cart/remove', async (req, res) => {
    const { cartId } = req.body;
    try {
        await sql.query(`DELETE FROM Cart WHERE CartID = ${cartId}`);
        res.json({ success: true, message: 'Ürün sepetten silindi' });
    } catch (err) {
        res.status(500).send(err.message);
    }
});

// --- SİPARİŞ İŞLEMLERİ ---

// 12. Sipariş Oluştur
app.post('/api/orders/create', async (req, res) => {
    const { userId, address, cardName, cardNumber } = req.body;

    try {
        const cartItems = await sql.query(`
            SELECT C.*, P.Price, P.Stock 
            FROM Cart C 
            INNER JOIN Products P ON C.ProductID = P.ProductID 
            WHERE C.UserID = ${userId}
        `);

        if (cartItems.recordset.length === 0) {
            return res.status(400).json({ message: "Sepetiniz boş!" });
        }

        let totalAmount = 0;
        cartItems.recordset.forEach(item => {
            totalAmount += item.Price * item.Quantity;
        });
        
        if (totalAmount < 500) totalAmount += 29.99;

        // 1. Ana siparişi oluştur
        const orderResult = await sql.query(`
            INSERT INTO Orders (UserID, TotalAmount, Status, OrderDate) 
            VALUES (${userId}, ${totalAmount}, 'Hazırlanıyor', GETDATE());
            SELECT SCOPE_IDENTITY() AS OrderID; 
        `);
        
        const newOrderId = orderResult.recordset[0].OrderID;

        // 2. Sepetteki her ürünü tek tek OrderDetails tablosuna işle
        for (const item of cartItems.recordset) {
            await sql.query(`
                INSERT INTO OrderDetails (OrderID, ProductID, Quantity, UnitPrice, Size, ItemStatus)
                VALUES (${newOrderId}, ${item.ProductID}, ${item.Quantity}, ${item.Price}, '${item.Size || 'M'}', 'Hazırlanıyor')
            `);
            await sql.query(`
                UPDATE Products SET Stock = Stock - ${item.Quantity} 
                WHERE ProductID = ${item.ProductID}
            `);
        }

        // 3. Kullanıcının sepetini temizle
        await sql.query(`DELETE FROM Cart WHERE UserID = ${userId}`);
        
        res.json({ success: true, message: "Sipariş başarıyla oluşturuldu!", orderId: newOrderId });

    } catch (err) {
        console.error("Sipariş Hatası:", err);
        res.status(500).send(err.message);
    }
});

// 13. Kullanıcının Siparişlerini Getir
app.get('/api/orders/:userId', async (req, res) => {
    const userId = req.params.userId;
    try {
        const pool = await sql.connect(dbAyarlari);
        const query = `
            SELECT 
                O.OrderID, O.OrderDate, O.TotalAmount,
                D.ItemStatus AS Status, -- 🚀 KRİTİK: O.Status yerine D.ItemStatus'u 'Status' adıyla çekiyoruz
                P.ProductID, P.ProductName, P.ImageURL, P.Price, 
                D.Quantity, D.Size, D.ItemStatus,
                ISNULL(S.StoreName, 'Genel Satıcı') AS SellerName
            FROM Orders O
            INNER JOIN OrderDetails D ON O.OrderID = D.OrderID
            INNER JOIN Products P ON D.ProductID = P.ProductID
            LEFT JOIN Sellers S ON P.SellerID = S.SellerID
            WHERE O.UserID = ${userId}
            ORDER BY O.OrderDate DESC
        `;
        const result = await pool.request().query(query);
        res.json(result.recordset);
    } catch (err) {
        res.status(500).send(err.message);
    }
});

// 13-B. Kullanıcı Ürün Bazlı İptal
app.put('/api/orders/cancel-item', async (req, res) => {
    const { userId, orderId, productId } = req.body;
    try {
        const uid = clampInt(userId, 1, 1000000000);
        const oid = clampInt(orderId, 1, 1000000000);
        const pid = clampInt(productId, 1, 1000000000);
        if (!uid || !oid || !pid) return res.status(400).json({ success: false, message: "Eksik/Geçersiz alan." });

        const pool = await sql.connect(dbAyarlari);
        const rq = pool.request();
        rq.input('uid', sql.Int, uid);
        rq.input('oid', sql.Int, oid);
        rq.input('pid', sql.Int, pid);

        const rowRes = await rq.query(`
            SELECT TOP 1
                OD.ItemStatus, OD.Quantity,
                O.UserID
            FROM OrderDetails OD
            INNER JOIN Orders O ON OD.OrderID = O.OrderID
            WHERE OD.OrderID = @oid AND OD.ProductID = @pid
        `);
        const row = rowRes.recordset?.[0];
        if (!row) return res.status(404).json({ success: false, message: "Sipariş kalemi bulunamadı." });
        if (row.UserID !== uid) return res.status(403).json({ success: false, message: "Yetkisiz." });

        const current = String(row.ItemStatus || '');
        if (current === 'Teslim Edildi') return res.status(400).json({ success: false, message: "Teslim edilen ürün iptal edilemez." });
        if (current.toLowerCase().includes('iptal')) return res.status(400).json({ success: false, message: "Bu ürün zaten iptal edilmiş." });

        const qty = clampInt(row.Quantity, 1, 1000000) || 1;

        // Status update
        const upd = pool.request();
        upd.input('oid', sql.Int, oid);
        upd.input('pid', sql.Int, pid);
        await upd.query(`
            UPDATE OrderDetails
            SET ItemStatus = 'İptal Edildi (Kullanıcı)'
            WHERE OrderID = @oid AND ProductID = @pid
        `);

        let restocked = false;
        if (current !== 'Kargoya Verildi') {
            const st = pool.request();
            st.input('pid', sql.Int, pid);
            st.input('qty', sql.Int, qty);
            await st.query(`UPDATE Products SET Stock = Stock + @qty WHERE ProductID = @pid`);
            restocked = true;
        }

        return res.json({ success: true, message: "Ürün iptal edildi.", restocked });
    } catch (err) {
        console.error("Kullanıcı İptal Hatası:", err);
        return res.status(500).json({ success: false, message: err.message });
    }
});

// 14. Kullanıcı Bilgilerini Güncelle
app.post('/api/user/update', async (req, res) => {
    const { userId, fullName, address, phone } = req.body;
    try {
        await sql.query(`
            UPDATE Users 
            SET FullName = '${fullName}', Address = '${address}', PhoneNumber = '${phone}'
            WHERE UserID = ${userId}
        `);
        const updatedUser = await sql.query(`SELECT * FROM Users WHERE UserID = ${userId}`);
        res.json({ success: true, user: updatedUser.recordset[0] });
    } catch (err) {
        res.status(500).send(err.message);
    }
});

// --- YORUM SİSTEMİ ---

// 15. Yorumları Getir
app.get('/api/reviews/:productId', async (req, res) => {
    const productId = req.params.productId;
    try {
        const query = `
            SELECT R.*, U.Username, U.FullName 
            FROM Reviews R
            INNER JOIN Users U ON R.UserID = U.UserID
            WHERE R.ProductID = ${productId}
            ORDER BY R.CreatedAt DESC
        `;
        const result = await sql.query(query);
        res.json(result.recordset);
    } catch (err) {
        res.status(500).send(err.message);
    }
});

// 16. Yorum Ekle
app.post('/api/reviews/add', async (req, res) => {
    const { userId, productId, rating, comment } = req.body;
    try {
        const checkPurchase = await sql.query(`
            SELECT * FROM OrderDetails OD
            INNER JOIN Orders O ON OD.OrderID = O.OrderID
            WHERE O.UserID = ${userId} AND OD.ProductID = ${productId}
        `);

        if (checkPurchase.recordset.length === 0) {
            return res.status(403).json({ success: false, message: "Bu ürüne yorum yapmak için önce satın almalısınız." });
        }

        const checkExisting = await sql.query(`
            SELECT * FROM Reviews 
            WHERE UserID = ${userId} AND ProductID = ${productId}
        `);

        if (checkExisting.recordset.length > 0) {
            return res.status(400).json({ success: false, message: "Bu ürün için zaten bir değerlendirme yaptınız. Teşekkürler!" });
        }

        await sql.query(`
            INSERT INTO Reviews (ProductID, UserID, Rating, Comment, CreatedAt, IsApproved)
            VALUES (${productId}, ${userId}, ${rating}, '${comment}', GETDATE(), 1)
        `);

        res.json({ success: true, message: "Yorumunuz başarıyla eklendi!" });

    } catch (err) {
        console.error("Yorum Hatası:", err);
        res.status(500).send(err.message);
    }
});

// --- SORU & CEVAP SİSTEMİ ---

// 17. Bir Ürünün Sorularını Getir
app.get('/api/questions/:productId', async (req, res) => {
    const productId = req.params.productId;
    try {
        const query = `
            SELECT Q.*, U.Username 
            FROM Questions Q
            INNER JOIN Users U ON Q.UserID = U.UserID
            WHERE Q.ProductID = ${productId}
            ORDER BY Q.CreatedAt DESC
        `;
        const result = await sql.query(query);
        res.json(result.recordset);
    } catch (err) {
        res.status(500).send(err.message);
    }
});

// 18. Soru Sor
app.post('/api/questions/add', async (req, res) => {
    const { userId, productId, question } = req.body;
    try {
        await sql.query(`
            INSERT INTO Questions (ProductID, UserID, Question)
            VALUES (${productId}, ${userId}, '${question}')
        `);
        res.json({ success: true, message: "Sorunuz satıcıya iletildi!" });
    } catch (err) {
        res.status(500).send(err.message);
    }
});

// 19. Şifre Değiştirme
app.post('/api/user/change-password', async (req, res) => {
    const { userId, oldPassword, newPassword } = req.body;
    
    try {
        const userCheck = await sql.query(`
            SELECT * FROM Users WHERE UserID = ${userId} AND Password = '${oldPassword}'
        `);

        if (userCheck.recordset.length === 0) {
            return res.status(400).json({ success: false, message: "Mevcut şifreniz hatalı!" });
        }

        await sql.query(`
            UPDATE Users SET Password = '${newPassword}' WHERE UserID = ${userId}
        `);

        res.json({ success: true, message: "Şifreniz başarıyla güncellendi!" });

    } catch (err) {
        console.error("Şifre Hatası:", err);
        res.status(500).send(err.message);
    }
});

// --- server.js DOSYASINA EKLE ---

// !20. SATICI GİRİŞİ (Seller Login)
app.post('/api/seller-login', async (req, res) => {
    const { email, password } = req.body;
    try {
        // Hem E-Posta hem de Kullanıcı Adı ile girişe izin verelim
        const query = `
            SELECT * FROM Sellers 
            WHERE (Email = '${email}' OR Username = '${email}') 
            AND PasswordHash = '${password}'
        `;
        
        const result = await sql.query(query);

        if (result.recordset.length > 0) {
            const seller = result.recordset[0];

            // Eğer satıcı onaylı değilse (IsActive = 0) giriş yapamasın
            if (!seller.IsActive) {
                return res.status(401).json({ success: false, message: "Hesabınız henüz onaylanmamış veya askıya alınmış!" });
            }

            res.json({ success: true, seller: seller });
        } else {
            res.status(401).json({ success: false, message: "Hatalı Kullanıcı Adı/E-Posta veya Şifre!" });
        }
    } catch (err) {
        console.error("Satıcı Giriş Hatası:", err);
        res.status(500).json({ success: false, message: "Sunucu hatası!" });
    }
});

// --- server.js EN ALTINA EKLE ---

// --- server.js EN ALTINA EKLE (ESKİSİNİ SİL) ---

// --- server.js EN ALTINA EKLE ---

// 21. SATICI BİLGİLERİNİ TABLODAN OKU (HESAPLAMA YOK)
app.get('/api/seller/stats/:sellerId', async (req, res) => {
    const sellerId = req.params.sellerId;
    try {
        const pool = await sql.connect(dbAyarlari);

        // 1. Sellers tablosundaki HAZIR sütunları çekiyoruz
        const sellerQuery = await pool.request().query(`
            SELECT WalletBalance, TotalEarnings, Rating 
            FROM Sellers 
            WHERE SellerID = ${sellerId}
        `);

        // 2. Ürün sayısını ve Sipariş sayısını mecburen saydırıyoruz (Tabloda sütunu olmadığı için)
        // Ama istersen bunları da '0' dönerek geçebiliriz, şimdilik doğru çalışsın diye saydırıyorum.
        const urunSayisiQuery = await pool.request().query(`
            SELECT COUNT(*) AS TotalProducts FROM Products WHERE SellerID = ${sellerId} AND IsActive = 1
        `);

        // Sipariş sayısını da OrderDetails'den saydırıyoruz
        const siparisSayisiQuery = await pool.request().query(`
            SELECT COUNT(DISTINCT OD.OrderID) AS TotalOrders
            FROM OrderDetails OD
            INNER JOIN Products P ON OD.ProductID = P.ProductID
            WHERE P.SellerID = ${sellerId}
        `);

        const sellerData = sellerQuery.recordset[0];

        res.json({
            // Veritabanındaki "85.400" ve "250.000" ve "5.0" direkt buradan gelecek
            wallet: sellerData.WalletBalance,       
            earnings: sellerData.TotalEarnings,     
            rating: sellerData.Rating,              
            
            // Saydırma sonuçları
            products: urunSayisiQuery.recordset[0].TotalProducts,
            orders: siparisSayisiQuery.recordset[0].TotalOrders
        });

    } catch (err) {
        console.error("Veri Çekme Hatası:", err);
        res.status(500).send("Sunucu hatası");
    }
});


// --- server.js EN ALTINA EKLE ---



// --- server.js (22. ROTA - GÜNCELLENMİŞ VERSİYON) ---

// 22. SATICININ KENDİ ÜRÜNLERİNİ GETİR (Filtreleme Verileri Dahil)
app.get('/api/seller/products/:sellerId', async (req, res) => {
    const sellerId = req.params.sellerId;
    try {
        const pool = await sql.connect(dbAyarlari);
        
        const query = `
            SELECT 
                P.ProductID, 
                P.ProductName, 
                P.Price, 
                P.ImageURL, 
                P.Category, 
                P.Rating, 
                P.Stock,
                P.Brand,   
                P.Color, 
                P.Gender, 
                P.Season, 
                P.Usage,
                ISNULL(S.StoreName, 'Genel Satıcı') AS SellerName 
            FROM Products P
            LEFT JOIN Sellers S ON P.SellerID = S.SellerID
            WHERE P.SellerID = ${sellerId}
            ORDER BY P.ProductID DESC
        `;
        
        const result = await pool.request().query(query);
        res.json(result.recordset);

    } catch (err) {
        console.error("Satıcı Ürünleri Hatası:", err);
        res.status(500).send(err.message);
    }
});


// --- server.js ---

// !23. SATICININ MEVCUT FİLTRE SEÇENEKLERİNİ GETİR (Dinamik)
app.get('/api/seller/filter-options/:sellerId', async (req, res) => {
    const sellerId = req.params.sellerId;
    try {
        const pool = await sql.connect(dbAyarlari);
        
        // Tek seferde satıcının ürünlerinde geçen TÜM benzersiz (Distinct) değerleri çekiyoruz
        const query = `
            SELECT DISTINCT Brand FROM Products WHERE SellerID = ${sellerId} AND IsActive = 1 AND Brand IS NOT NULL;
            SELECT DISTINCT Color FROM Products WHERE SellerID = ${sellerId} AND IsActive = 1 AND Color IS NOT NULL;
            SELECT DISTINCT Gender FROM Products WHERE SellerID = ${sellerId} AND IsActive = 1 AND Gender IS NOT NULL;
            SELECT DISTINCT Season FROM Products WHERE SellerID = ${sellerId} AND IsActive = 1 AND Season IS NOT NULL;
            SELECT DISTINCT Usage FROM Products WHERE SellerID = ${sellerId} AND IsActive = 1 AND Usage IS NOT NULL;
            SELECT DISTINCT Category FROM Products WHERE SellerID = ${sellerId} AND IsActive = 1 AND Category IS NOT NULL;
        `;

        const result = await pool.request().query(query);

        // SQL bize birden fazla tablo (recordsets) döndürecek, onları düzenleyip gönderiyoruz
        res.json({
            brands: result.recordsets[0].map(item => item.Brand),
            colors: result.recordsets[1].map(item => item.Color),
            genders: result.recordsets[2].map(item => item.Gender),
            seasons: result.recordsets[3].map(item => item.Season),
            usages: result.recordsets[4].map(item => item.Usage),
            categories: result.recordsets[5].map(item => item.Category)
        });

    } catch (err) {
        console.error("Filtre Seçenekleri Hatası:", err);
        res.status(500).send(err.message);
    }
});

// --- server.js EN ALTA EKLE ---

// 24. RESİM YÜKLEME AYARLARI (Geliştirilmiş - Klasör Yoksa Oluşturur)
const storage = multer.diskStorage({
    destination: function (req, file, cb) {
        // Klasör yolunu tam belirtiyoruz
        const uploadDir = path.join(__dirname, 'uploads');
        
        // Eğer 'uploads' klasörü yoksa, kod bizim yerimize oluştursun!
        if (!fs.existsSync(uploadDir)){
            fs.mkdirSync(uploadDir, { recursive: true });
        }

        cb(null, uploadDir); // Resimler buraya gidecek
    },
    filename: function (req, file, cb) {
        const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
        cb(null, uniqueSuffix + path.extname(file.originalname)); 
    }
});

const upload = multer({ storage: storage });

// ===== Görsel benzerlik araması (cosine similarity) =====
// POST /api/ai/visual-search (multipart/form-data: image)
const { spawn } = require('child_process');

app.post('/api/ai/visual-search', upload.single('image'), async (req, res) => {
    try {
        if (!req.file) return res.status(400).json({ error: "image is required" });

        const imagePath = req.file.path; // full path
        const topK = parseInt(req.query.topk || req.body?.topk || 5);
        const topkSafe = Number.isFinite(topK) ? Math.max(1, Math.min(10, topK)) : 5;

        const scriptPath = path.join(__dirname, 'ai_scripts', 'visual_search.py');
        const py = spawn('python', [scriptPath, '--image', imagePath, '--topk', String(topkSafe)], { windowsHide: true });

        let stdout = '';
        let stderr = '';

        py.stdout.on('data', (d) => { stdout += d.toString('utf8'); });
        py.stderr.on('data', (d) => { stderr += d.toString('utf8'); });

        py.on('close', async (code) => {
            if (code !== 0) {
                return res.status(500).json({ error: "visual_search_failed", details: stdout || stderr });
            }

            let parsed;
            try {
                parsed = JSON.parse(stdout.trim());
            } catch (e) {
                return res.status(500).json({ error: "invalid_python_json", details: stdout.slice(0, 500) });
            }

            if (parsed.error) {
                return res.status(500).json({ error: "visual_search_error", details: parsed });
            }

            const results = Array.isArray(parsed.results) ? parsed.results : [];
            const ids = results.map(r => r.productId).filter(Boolean);
            if (ids.length === 0) return res.json({ results: [], meta: parsed });

            // Fetch product details for those IDs
            const pool = await sql.connect(dbAyarlari);
            const idList = ids.join(',');
            const q = `
                SELECT 
                    P.ProductID, P.ProductName, P.Price, P.ImageURL, P.Category, P.Brand, P.Color, P.Gender, P.Season,
                    P.Rating, P.Stock, P.FastDelivery,
                    ISNULL(S.StoreName, 'Genel Satıcı') AS SellerName
                FROM Products P
                LEFT JOIN Sellers S ON P.SellerID = S.SellerID
                WHERE P.ProductID IN (${idList})
            `;
            const dbRes = await pool.request().query(q);
            const products = dbRes.recordset || [];

            // Preserve similarity order
            const byId = new Map(products.map(p => [p.ProductID, p]));
            const ordered = results.map(r => ({
                score: r.score,
                product: byId.get(r.productId)
            })).filter(x => x.product);

            return res.json({ results: ordered, meta: { model: parsed.model, dim: parsed.dim } });
        });
    } catch (err) {
        console.error("❌ visual-search error:", err.message);
        return res.status(500).json({ error: err.message });
    }
});

// 25. YENİ ÜRÜN EKLE (RESİMLİ)
// --- server.js (25. ROTA - DÜZELTİLMİŞ) ---

// --- server.js (Tags, year Sütunları ve Dosya Silme Dahil) ---

// --- server.js GÜNCEL (SOFT DELETE & TAGS/YEAR DÜZELTMESİ) ---

// --- server.js GÜNCEL (YEAR, TAGS ve SOFT DELETE AYARLI) ---

// 25. YENİ ÜRÜN EKLE
app.post('/api/seller/add-product', upload.single('image'), async (req, res) => {
    try {
        const pool = await sql.connect(dbAyarlari);
        
        // Frontend'den gelen veriler (year ve tags olarak geliyor)
        const { sellerId, name, price, stock, category, brand, color, gender, season, usage, tags, year } = req.body;
        
        let imageUrl = null;
        if (req.file) {
            imageUrl = `http://localhost:3000/uploads/${req.file.filename}`;
        }

        // DİKKAT: Veritabanındaki sütun adları: [Year] ve Tags
        const query = `
            INSERT INTO Products (
                SellerID, ProductName, Price, Stock, Category, Brand, 
                Color, Gender, Season, Usage, Tags, [Year],
                ImageURL, IsActive, CreatedAt
            )
            VALUES (
                ${sellerId}, '${name}', ${price}, ${stock}, '${category}', '${brand}', 
                '${color}', '${gender}', '${season}', '${usage}', '${tags}', ${year || 2024},
                '${imageUrl}', 1, GETDATE()
            )
        `;

        await pool.request().query(query);
        res.json({ message: 'Ürün başarıyla eklendi!' });

    } catch (err) {
        console.error("Ekleme Hatası:", err);
        res.status(500).json({ message: err.message });
    }
});

// 26. TEK ÜRÜN DETAYI (GÜNCELLEME İÇİN)
app.get('/api/seller/product-details/:productId', async (req, res) => {
    const productId = req.params.productId;
    try {
        const pool = await sql.connect(dbAyarlari);
        // Veritabanından [Year] ve Tags sütunlarını çekiyoruz
        const query = `
            SELECT ProductName, Price, Stock, Category, Brand, Color, Gender, Season, Usage, ImageURL, Tags, [Year] 
            FROM Products WHERE ProductID = ${productId}
        `;
        const result = await pool.request().query(query);
        
        if (result.recordset.length === 0) return res.status(404).json({ message: 'Ürün bulunamadı.' });
        res.json(result.recordset[0]);
    } catch (err) { res.status(500).send(err.message); }
});

// 27. ÜRÜN GÜNCELLE
app.put('/api/seller/update-product/:productId', upload.single('image'), async (req, res) => {
    const productId = req.params.productId;
    try {
        const pool = await sql.connect(dbAyarlari);
        const { name, price, stock, category, brand, color, gender, season, usage, tags, year } = req.body;

        let imageUpdateQuery = "";
        
        // Eğer RESİM DEĞİŞTİRİLİYORSA:
        if (req.file) {
            // 1. Eski resmi bul ve sil (Çünkü yerine yenisi geliyor, eskiye gerek yok)
            const oldImageQuery = await pool.request().query(`SELECT ImageURL FROM Products WHERE ProductID = ${productId}`);
            const oldUrl = oldImageQuery.recordset[0]?.ImageURL;

            if (oldUrl) {
                const oldFilename = oldUrl.split('/').pop();
                const oldFilePath = path.join(__dirname, 'uploads', oldFilename);
                if (fs.existsSync(oldFilePath)) fs.unlinkSync(oldFilePath); // Eski resmi sil
            }

            // 2. Yeni resmi kaydet
            const imageUrl = `http://localhost:3000/uploads/${req.file.filename}`;
            imageUpdateQuery = `, ImageURL = '${imageUrl}'`;
        }

        // [Year] ve Tags burada güncelleniyor
        const query = `
            UPDATE Products SET 
                ProductName = '${name}', Price = ${price}, Stock = ${stock}, 
                Category = '${category}', Brand = '${brand}',
                Color = '${color}', Gender = '${gender}', Season = '${season}', Usage = '${usage}',
                Tags = '${tags}', [Year] = ${year}
                ${imageUpdateQuery}
            WHERE ProductID = ${productId}
        `;
        
        await pool.request().query(query);
        res.json({ message: 'Ürün güncellendi!' });
    } catch (err) { 
        console.error("Güncelleme Hatası:", err);
        res.status(500).json({ message: err.message });
    }
});

// 28. ÜRÜN SİL (SOFT DELETE - PASİFE ÇEKME)
app.delete('/api/seller/delete-product/:productId', async (req, res) => {
    const productId = req.params.productId;
    try {
        const pool = await sql.connect(dbAyarlari);
        
        // 1. Veritabanından SİLMİYORUZ, IsActive = 0 yapıyoruz.
        await pool.request().query(`UPDATE Products SET IsActive = 0 WHERE ProductID = ${productId}`);
        
        // 2. Sepet ve Favorilerden tamamen silebiliriz (İsteğe bağlı, temizlik için iyi olur)
        await pool.request().query(`DELETE FROM Cart WHERE ProductID = ${productId}`);
        await pool.request().query(`DELETE FROM Favorites WHERE ProductID = ${productId}`);

        // NOT: Resim dosyasını SİLMİYORUZ. Çünkü ürün sadece pasife alındı, geri açılırsa resmi lazım olacak.

        res.json({ message: 'Ürün pasife alındı (Arşivlendi).' });
    } catch (err) {
        console.error("Silme Hatası:", err);
        res.status(500).json({ message: "İşlem başarısız: " + err.message });
    }
});

// ! Siparişler Sayfası

// --- server.js (SİPARİŞ YÖNETİMİ) ---


// --- server.js (GÜNCEL STOK VE STOK DÜŞME MANTIĞI) ---

// 29. SATICININ SİPARİŞLERİNİ GETİR (STOK BİLGİSİ EKLENDİ)
// 29. SATICININ SİPARİŞLERİNİ GETİR (DÜZELTİLDİ)
app.get('/api/seller/orders/:sellerId', async (req, res) => {
    const sellerId = req.params.sellerId;
    try {
        const pool = await sql.connect(dbAyarlari);
        
        const query = `
            SELECT 
                O.OrderID, O.OrderDate, O.TotalAmount,
                OD.ItemStatus AS Status,
                OD.DetailID, OD.Quantity, OD.Size, OD.UnitPrice,
                P.ProductID, P.ProductName, P.ImageURL, P.Stock, 
                U.FullName, U.Address, U.PhoneNumber
            FROM OrderDetails OD
            INNER JOIN Orders O ON OD.OrderID = O.OrderID
            INNER JOIN Products P ON OD.ProductID = P.ProductID
            INNER JOIN Users U ON O.UserID = U.UserID
            WHERE P.SellerID = ${sellerId}
            ORDER BY O.OrderDate DESC
        `;
        
        const result = await pool.request().query(query);
        res.json(result.recordset);
    } catch (err) {
        console.error("Sipariş Çekme Hatası:", err);
        res.status(500).send(err.message);
    }
});

// 30. SİPARİŞ DURUMUNU GÜNCELLE (Ürün Bazlı Bağımsız Yönetim)
// 30. SİPARİŞ DURUMUNU VE KAZANCI GÜNCELLE (PARA ARTIŞI EKLENDİ)
app.put('/api/seller/orders/update-status', async (req, res) => {
    const { orderId, newStatus, productId, quantity } = req.body; 
    try {
        const pool = await sql.connect(dbAyarlari);
        
        // 1. Ürünün durumunu güncelle (Detay Tablosu)
        await pool.request().query(`
            UPDATE OrderDetails 
            SET ItemStatus = '${newStatus}' 
            WHERE OrderID = ${orderId} AND ProductID = ${productId}
        `);

        // 3. EĞER "TESLİM EDİLDİ" İSE: Satıcının Parasını Artır
        if (newStatus === 'Teslim Edildi') {
            // Önce bu ürünün fiyatını buluyoruz
            const priceQuery = await pool.request().query(`SELECT Price FROM Products WHERE ProductID = ${productId}`);
            const unitPrice = priceQuery.recordset[0].Price;
            const totalGains = unitPrice * quantity;

            // Satıcının WalletBalance ve TotalEarnings sütunlarını güncelle
            // numaralı görseldeki Sellers tablosu sütun isimlerine göre:
            await pool.request().query(`
                UPDATE Sellers 
                SET WalletBalance = WalletBalance + ${totalGains},
                    TotalEarnings = TotalEarnings + ${totalGains}
                WHERE SellerID = (SELECT SellerID FROM Products WHERE ProductID = ${productId})
            `);
        }
        
        res.json({ success: true, message: 'Durum ve kazanç başarıyla güncellendi.' });
    } catch (err) {
        console.error("Güncelleme Hatası:", err);
        res.status(500).send(err.message);
    }
});

// 30-B) SATICI ÜRÜN BAZLI İPTAL (Teslim edilene kadar; kargoya verildiyse stok geri eklenmez)
app.put('/api/seller/orders/cancel-item', async (req, res) => {
    const { sellerId, orderId, productId } = req.body;
    try {
        const sid = clampInt(sellerId, 1, 1000000000);
        const oid = clampInt(orderId, 1, 1000000000);
        const pid = clampInt(productId, 1, 1000000000);
        if (!sid || !oid || !pid) return res.status(400).json({ success: false, message: "Eksik/Geçersiz alan." });

        const pool = await sql.connect(dbAyarlari);
        const rq = pool.request();
        rq.input('sid', sql.Int, sid);
        rq.input('oid', sql.Int, oid);
        rq.input('pid', sql.Int, pid);

        const rowRes = await rq.query(`
            SELECT TOP 1
                OD.ItemStatus, OD.Quantity,
                P.SellerID
            FROM OrderDetails OD
            INNER JOIN Products P ON OD.ProductID = P.ProductID
            WHERE OD.OrderID = @oid AND OD.ProductID = @pid
        `);
        const row = rowRes.recordset?.[0];
        if (!row) return res.status(404).json({ success: false, message: "Sipariş kalemi bulunamadı." });
        if (row.SellerID !== sid) return res.status(403).json({ success: false, message: "Yetkisiz." });

        const current = String(row.ItemStatus || '');
        if (current === 'Teslim Edildi') return res.status(400).json({ success: false, message: "Teslim edilen ürün iptal edilemez." });
        if (current.toLowerCase().includes('iptal')) return res.status(400).json({ success: false, message: "Bu ürün zaten iptal edilmiş." });

        const qty = clampInt(row.Quantity, 1, 1000000) || 1;

        // Status update
        const upd = pool.request();
        upd.input('oid', sql.Int, oid);
        upd.input('pid', sql.Int, pid);
        await upd.query(`
            UPDATE OrderDetails
            SET ItemStatus = 'İptal Edildi (Satıcı)'
            WHERE OrderID = @oid AND ProductID = @pid
        `);

        let restocked = false;
        if (current !== 'Kargoya Verildi') {
            const st = pool.request();
            st.input('pid', sql.Int, pid);
            st.input('qty', sql.Int, qty);
            await st.query(`UPDATE Products SET Stock = Stock + @qty WHERE ProductID = @pid`);
            restocked = true;
        }

        return res.json({ success: true, message: "Ürün iptal edildi.", restocked });
    } catch (err) {
        console.error("Satıcı İptal Hatası:", err);
        return res.status(500).json({ success: false, message: err.message });
    }
});


// --- server.js (SORU - CEVAP SİSTEMİ) ---

// 32. SATICININ ÜRÜNLERİNE GELEN SORULARI GETİR
app.get('/api/seller/questions/:sellerId', async (req, res) => {
    const sellerId = req.params.sellerId;
    try {
        const pool = await sql.connect(dbAyarlari);
        
        // Questions tablosunu Products ve Users ile birleştiriyoruz
        const query = `
            SELECT 
                Q.QuestionID, Q.Question, Q.Answer, Q.CreatedAt,
                P.ProductName, P.ImageURL,
                U.FullName
            FROM Questions Q
            INNER JOIN Products P ON Q.ProductID = P.ProductID
            INNER JOIN Users U ON Q.UserID = U.UserID
            WHERE P.SellerID = ${sellerId}
            ORDER BY Q.CreatedAt DESC
        `;
        
        const result = await pool.request().query(query);
        res.json(result.recordset);
    } catch (err) {
        console.error("Soru Çekme Hatası:", err);
        res.status(500).send(err.message);
    }
});

// 33. SORUYA CEVAP VER
app.put('/api/seller/questions/answer', async (req, res) => {
    const { questionId, answer } = req.body;
    try {
        const pool = await sql.connect(dbAyarlari);
        
        // Cevabı veritabanına kaydet
        // Not: Questions tablosunda Answer sütunu zaten var.
        await pool.request().query(`
            UPDATE Questions 
            SET Answer = '${answer}'
            WHERE QuestionID = ${questionId}
        `);
        
        res.json({ success: true, message: 'Cevap kaydedildi.' });
    } catch (err) {
        console.error("Cevaplama Hatası:", err);
        res.status(500).send(err.message);
    }
});

// ! Ürün Değerlendirmeleri

// --- server.js (ÜRÜN DEĞERLENDİRMELERİ / YILDIZLAR) ---

// 34. SATICININ ÜRÜNLERİNE GELEN YILDIZLI YORUMLARI GETİR
// 34. SATICININ ÜRÜNLERİNE GELEN YILDIZLI YORUMLARI GETİR
app.get('/api/seller/product-reviews/:sellerId', async (req, res) => {
    const sellerId = req.params.sellerId;
    try {
        const pool = await sql.connect(dbAyarlari);
        
        // Reviews tablosunu Products ve Users ile birleştiriyoruz
        const query = `
            SELECT 
                R.ReviewID, R.Rating, R.Comment, 
                R.CreatedAt, -- 🚀 DÜZELTME: ReviewDate -> CreatedAt yapıldı
                P.ProductName, P.ImageURL,
                U.FullName
            FROM Reviews R
            INNER JOIN Products P ON R.ProductID = P.ProductID
            INNER JOIN Users U ON R.UserID = U.UserID
            WHERE P.SellerID = ${sellerId}
            ORDER BY R.CreatedAt DESC -- 🚀 DÜZELTME: ReviewDate -> CreatedAt yapıldı
        `;
        
        const result = await pool.request().query(query);
        res.json(result.recordset);
    } catch (err) {
        console.error("Değerlendirme Çekme Hatası:", err);
        res.status(500).send(err.message);
    }
});

// ===== Satıcı Analiz (DB) =====
async function getSellerAnalyticsData({ sellerId, days = 30 }) {
    const pool = await sql.connect(dbAyarlari);
    const d = clampInt(days, 1, 365) || 30;
    const sid = clampInt(sellerId, 1, 1000000000);
    if (!sid) throw new Error("sellerId invalid");

    // KPI: OrderDetails bazlı metrikler
    const kpiReq = pool.request();
    kpiReq.input('sellerId', sql.Int, sid);
    kpiReq.input('days', sql.Int, d);
    const kpiQuery = `
        SELECT
            COUNT(DISTINCT OD.OrderID) AS OrdersCount,
            SUM(OD.Quantity) AS ItemsQty,
            SUM(CASE WHEN OD.ItemStatus = 'Teslim Edildi' THEN OD.Quantity ELSE 0 END) AS DeliveredQty,
            SUM(CASE WHEN OD.ItemStatus = 'Teslim Edildi' THEN OD.UnitPrice * OD.Quantity ELSE 0 END) AS DeliveredRevenue,
            SUM(CASE WHEN LOWER(OD.ItemStatus) LIKE '%iptal%' THEN OD.Quantity ELSE 0 END) AS CancelQty,
            SUM(CASE WHEN LOWER(OD.ItemStatus) LIKE '%iade%' THEN OD.Quantity ELSE 0 END) AS ReturnQty
        FROM OrderDetails OD
        INNER JOIN Orders O ON OD.OrderID = O.OrderID
        INNER JOIN Products P ON OD.ProductID = P.ProductID
        WHERE P.SellerID = @sellerId
          AND O.OrderDate >= DATEADD(day, -@days, GETDATE())
    `;
    const kpiRes = await kpiReq.query(kpiQuery);
    const kpis = kpiRes.recordset?.[0] || {};

    // Top products (by delivered revenue, fallback qty)
    const topReq = pool.request();
    topReq.input('sellerId', sql.Int, sid);
    topReq.input('days', sql.Int, d);
    const topQuery = `
        SELECT TOP 5
            P.ProductID, P.ProductName, P.ImageURL, P.Price, P.Stock, P.Category, P.Brand, P.Color, P.Gender, P.Season,
            SUM(CASE WHEN OD.ItemStatus = 'Teslim Edildi' THEN OD.Quantity ELSE 0 END) AS DeliveredQty,
            SUM(CASE WHEN OD.ItemStatus = 'Teslim Edildi' THEN OD.UnitPrice * OD.Quantity ELSE 0 END) AS DeliveredRevenue,
            SUM(CASE WHEN LOWER(OD.ItemStatus) LIKE '%iptal%' THEN OD.Quantity ELSE 0 END) AS CancelQty,
            SUM(CASE WHEN LOWER(OD.ItemStatus) LIKE '%iade%' THEN OD.Quantity ELSE 0 END) AS ReturnQty,
            COUNT(DISTINCT OD.OrderID) AS OrdersCount
        FROM OrderDetails OD
        INNER JOIN Orders O ON OD.OrderID = O.OrderID
        INNER JOIN Products P ON OD.ProductID = P.ProductID
        WHERE P.SellerID = @sellerId
          AND O.OrderDate >= DATEADD(day, -@days, GETDATE())
        GROUP BY P.ProductID, P.ProductName, P.ImageURL, P.Price, P.Stock, P.Category, P.Brand, P.Color, P.Gender, P.Season
        ORDER BY DeliveredRevenue DESC, DeliveredQty DESC, OrdersCount DESC
    `;
    const topProductsRes = await topReq.query(topQuery);
    const topProducts = topProductsRes.recordset || [];

    // Low stock
    const lowReq = pool.request();
    lowReq.input('sellerId', sql.Int, sid);
    lowReq.input('threshold', sql.Int, 10);
    const lowQuery = `
        SELECT TOP 10
            ProductID, ProductName, ImageURL, Stock, Price, Category, Brand, Color, Gender, Season
        FROM Products
        WHERE SellerID = @sellerId AND ISNULL(IsActive, 1) = 1 AND Stock <= @threshold
        ORDER BY Stock ASC, ProductID DESC
    `;
    const lowStockRes = await lowReq.query(lowQuery);
    const lowStock = lowStockRes.recordset || [];

    // Reviews summary + recent reviews
    const revReq = pool.request();
    revReq.input('sellerId', sql.Int, sid);
    revReq.input('days', sql.Int, d);
    const reviewsSummaryQuery = `
        SELECT
            COUNT(*) AS ReviewCount,
            AVG(CAST(R.Rating AS float)) AS AvgRating
        FROM Reviews R
        INNER JOIN Products P ON R.ProductID = P.ProductID
        WHERE P.SellerID = @sellerId
          AND R.CreatedAt >= DATEADD(day, -@days, GETDATE())
    `;
    const reviewsSummaryRes = await revReq.query(reviewsSummaryQuery);
    const reviewSummary = reviewsSummaryRes.recordset?.[0] || {};

    const recentReq = pool.request();
    recentReq.input('sellerId', sql.Int, sid);
    recentReq.input('days', sql.Int, d);
    const recentReviewsQuery = `
        SELECT TOP 10
            R.ReviewID, R.Rating, R.Comment, R.CreatedAt,
            P.ProductID, P.ProductName, P.ImageURL,
            U.FullName
        FROM Reviews R
        INNER JOIN Products P ON R.ProductID = P.ProductID
        INNER JOIN Users U ON R.UserID = U.UserID
        WHERE P.SellerID = @sellerId
          AND R.CreatedAt >= DATEADD(day, -@days, GETDATE())
        ORDER BY R.CreatedAt DESC
    `;
    const recentReviewsRes = await recentReq.query(recentReviewsQuery);
    const recentReviews = recentReviewsRes.recordset || [];

    // Active products count
    const prodReq = pool.request();
    prodReq.input('sellerId', sql.Int, sid);
    const productsCountQuery = `
        SELECT COUNT(*) AS ActiveProducts
        FROM Products
        WHERE SellerID = @sellerId AND ISNULL(IsActive, 1) = 1
    `;
    const productsCountRes = await prodReq.query(productsCountQuery);
    const activeProducts = productsCountRes.recordset?.[0]?.ActiveProducts ?? 0;

    return {
        sellerId: sid,
        days: d,
        kpis: {
            orders: kpis.OrdersCount || 0,
            items: kpis.ItemsQty || 0,
            deliveredQty: kpis.DeliveredQty || 0,
            deliveredRevenue: kpis.DeliveredRevenue || 0,
            cancelQty: kpis.CancelQty || 0,
            returnQty: kpis.ReturnQty || 0,
            activeProducts: activeProducts,
            reviewCount: reviewSummary.ReviewCount || 0,
            avgRating: reviewSummary.AvgRating || 0
        },
        topProducts,
        lowStock,
        recentReviews
    };
}

app.get('/api/seller/analytics/:sellerId', async (req, res) => {
    const sellerId = req.params.sellerId;
    const days = req.query.days;
    try {
        const data = await getSellerAnalyticsData({ sellerId, days });
        res.json(data);
    } catch (err) {
        console.error("Satıcı Analiz Hatası:", err);
        res.status(500).json({ error: err.message });
    }
});

app.post('/api/seller/analytics/:sellerId/insights', async (req, res) => {
    const sellerId = req.params.sellerId;
    const days = req.query.days || req.body?.days || 30;
    try {
        const raw = await getSellerAnalyticsData({ sellerId, days });

        // LLM'e minimal, güvenli özet payload verelim (token + uydurma riskini azaltır)
        const payload = {
            sellerId: raw.sellerId,
            days: raw.days,
            kpis: raw.kpis,
            topProducts: (raw.topProducts || []).slice(0, 5).map(p => ({
                ProductID: p.ProductID,
                ProductName: p.ProductName,
                Category: p.Category,
                Color: p.Color,
                Gender: p.Gender,
                Season: p.Season,
                Stock: p.Stock,
                DeliveredQty: p.DeliveredQty,
                DeliveredRevenue: p.DeliveredRevenue,
                CancelQty: p.CancelQty,
                ReturnQty: p.ReturnQty,
                OrdersCount: p.OrdersCount
            })),
            lowStock: (raw.lowStock || []).slice(0, 8).map(p => ({
                ProductID: p.ProductID,
                ProductName: p.ProductName,
                Category: p.Category,
                Color: p.Color,
                Gender: p.Gender,
                Season: p.Season,
                Stock: p.Stock
            })),
            recentReviews: (raw.recentReviews || []).slice(0, 6).map(r => ({
                Rating: r.Rating,
                Comment: (r.Comment || "").slice(0, 140),
                ProductName: r.ProductName
            }))
        };

        const systemPrompt = `
Sen bir e-ticaret satıcı analisti ve satış danışmanısın.
Türkçe yaz; gerekiyorsa Category/Color/Gender/Season alanları İngilizce kalabilir (DB'deki gibi).

KURALLAR (çok önemli):
- SADECE verilen veriye dayan. Veride olmayan ürün/marka/rakam uydurma.
- "14. satıcı" gibi numaralı ifadeler yazma; "Mağazan" de.
- Ne satabilirsin? bölümünde ÜRÜN ADI yazma. Sadece kategori/renk/cinsiyet/sezon gibi desen öner.
- Yorumlardan çıkarım yapacaksan, "muhtemelen" dili kullan.
- Aşağıdaki 4 başlıkla düz metin yaz (kısa, toplam 12-18 satır):
  1) Özet:
  2) Neden satıldı? (2-4 madde)
  3) Ne satabilirsin? (2-3 madde, ürün adı yok)
  4) Hızlı aksiyonlar (3-5 madde)
`.trim();

        const userPrompt = `
Analiz verisi (JSON):
${JSON.stringify(payload)}
`.trim();

        function sanitizeSellerInsightsText(t) {
            const s = String(t || "");
            // Remove common markdown markers that llama sometimes emits
            return s
                .replace(/\*\*/g, '')
                .replace(/#+\s*/g, '')
                .trim();
        }

        function isSellerInsightsAcceptable(text) {
            const t = String(text || '');
            if (!t || t.length < 40) return false;
            const lower = t.toLowerCase();

            // Hard blocks (common hallucination patterns we saw)
            if (/\b\d+\.\s*sat/i.test(t) || lower.includes('14. sat') || lower.includes('seller')) return false;
            if (lower.includes('products') || lower.includes('product information') || lower.includes('being that')) return false;

            // Must contain the expected sections (plain text headings)
            const hasSummary = /özet/i.test(t);
            const hasWhy = /neden\s+sat/i.test(t);
            const hasWhat = /ne\s+satabil/i.test(t);
            const hasActions = /hizli\s+aksiyon|hızlı\s+aksiyon/i.test(t);
            if (!(hasSummary && hasWhy && hasWhat && hasActions)) return false;

            // Do not allow "Ne satabilirsin" to list exact product names
            const productNames = new Set((payload.topProducts || []).map(p => (p.ProductName || '').toLowerCase()).filter(Boolean));
            for (const pn of productNames) {
                if (pn && pn.length > 6 && lower.includes(pn)) return false;
            }

            return true;
        }

        function fallbackText(reason) {
            const k = payload.kpis || {};
            const top = (payload.topProducts || [])[0];
            const low = (payload.lowStock || []).slice(0, 3);
            const reviewCount = Number(k.reviewCount || 0);
            const avgRating = Number(k.avgRating || 0);
            const deliveredRevenue = Number(k.deliveredRevenue || 0);
            const deliveredQty = Number(k.deliveredQty || 0);
            const cancelQty = Number(k.cancelQty || 0);
            const returnQty = Number(k.returnQty || 0);
            const lines = [];
            lines.push(`Özet: Son ${payload.days} günde teslim cirosu ${deliveredRevenue} TL, teslim adet ${deliveredQty}. Yorum ortalaması ${avgRating.toFixed(1)} / 5.`);
            lines.push('');
            lines.push('Neden satıldı?');
            if (top) lines.push(`- En çok satan sinyali: ${top.ProductName} (teslim adet ${top.DeliveredQty || 0}, ciro ${top.DeliveredRevenue || 0} TL).`);
            if (reviewCount > 0) lines.push(`- Memnuniyet: ${reviewCount} yorum, ortalama ${avgRating.toFixed(1)} / 5.`);
            if (cancelQty + returnQty > 0) lines.push(`- İade/iptal: iptal ${cancelQty}, iade ${returnQty} (beden/kalıp, açıklama, kargo süreci etkiliyor olabilir).`);
            lines.push('');
            lines.push('Ne satabilirsin? (ürün adı değil, desen önerisi)');
            if (top?.Category || top?.Color || top?.Gender || top?.Season) {
                const parts = [
                    top?.Category && `kategori ${top.Category}`,
                    top?.Color && `renk ${top.Color}`,
                    top?.Gender && `cinsiyet ${top.Gender}`,
                    top?.Season && `sezon ${top.Season}`
                ].filter(Boolean);
                lines.push(`- Top üründeki deseni çoğalt: ${parts.join(', ')}. Benzer varyasyonlar ekle.`);
            } else {
                lines.push('- Top ürünlerinin desenine (kategori/renk/cinsiyet) yakın yeni varyasyonlar ekle.');
            }
            lines.push('');
            lines.push('Hızlı aksiyonlar:');
            if (low.length) lines.push(`- Düşük stokları tamamla: ${low.map(x => `${x.ProductName} (stok ${x.Stock})`).join(', ')}.`);
            lines.push('- En çok satan 1-2 üründe görsel/başlık/açıklamayı iyileştir.');
            lines.push('- Yorumlarda geçen tekrar eden cümleleri (uydurmadan) açıklamaya ekle.');
            lines.push('- Beden/kalıp bilgisini netleştir (iade riskini düşürür).');
            lines.push('');
            lines.push(`Not: Hızlı analiz (sebep: ${reason}).`);
            return lines.join('\n');
        }

        function buildDeterministicComment() {
            const k = payload.kpis || {};
            const top = (payload.topProducts || [])[0];
            const low = (payload.lowStock || []).slice(0, 3);

            const bullets = [];
            if (top) {
                bullets.push(`✅ ${top.ProductName}: ${top.DeliveredQty || 0} teslim, ${top.DeliveredRevenue || 0} TL ciro — bu ürün doğru çalışıyor.`);
            }
            bullets.push(`📈 Teslim performansı: ${Number(k.deliveredQty || 0)} adet teslim, toplam teslim cirosu ${Number(k.deliveredRevenue || 0)} TL.`);
            if (Number(k.reviewCount || 0) > 0) {
                bullets.push(`⭐ Yorumlar: ${Number(k.reviewCount)} yorum, ortalama ${Number(k.avgRating || 0).toFixed(1)} / 5 — memnuniyet iyi görünüyor.`);
            }
            if (low.length) {
                bullets.push(`⚠️ Düşük stok: ${low.map(x => `${x.ProductName} (stok ${x.Stock})`).join(', ')} — satış kaçırmamak için tamamla.`);
            }
            const cancel = Number(k.cancelQty || 0);
            const ret = Number(k.returnQty || 0);
            if (cancel + ret > 0) {
                bullets.push(`🔎 İade/iptal: iptal ${cancel}, iade ${ret} — beden/kalıp ve açıklamaları kontrol et.`);
            }
            return bullets.slice(0, 6);
        }

        async function tryGenerateLlmComment() {
            // Very small, safe comment (4-6 bullets). If it fails, fallback deterministic.
            const allowedNames = Array.from(new Set(
                []
                    .concat((payload.topProducts || []).map(p => p.ProductName))
                    .concat((payload.lowStock || []).map(p => p.ProductName))
                    .filter(Boolean)
            )).slice(0, 12);

            const commentSystem = `
Sen e-ticaret satıcı asistanısın.
Sadece kısa yorum yaz.

KURALLAR:
- 4-6 madde yaz. Her madde "- " ile başlasın.
- Sadece verilen veriye dayan. Uydurma yapma.
- Ürün adı kullanacaksan SADECE şu listeden kullan: ${allowedNames.map(n => `"${n}"`).join(', ')}
- Bu liste dışında ürün/marka/satıcı numarası yazma.
- Her madde 140 karakteri geçmesin.
`.trim();

            const k = payload.kpis || {};
            const top = (payload.topProducts || []).slice(0, 3).map(p => ({
                name: p.ProductName,
                deliveredQty: p.DeliveredQty,
                deliveredRevenue: p.DeliveredRevenue,
                stock: p.Stock
            }));
            const low = (payload.lowStock || []).slice(0, 5).map(p => ({ name: p.ProductName, stock: p.Stock }));

            const commentUser = `
KPI: teslimAdet=${k.deliveredQty}, teslimCiro=${k.deliveredRevenue}, yorumOrtalama=${k.avgRating}, yorumSayisi=${k.reviewCount}, iptal=${k.cancelQty}, iade=${k.returnQty}
TopUrunler: ${JSON.stringify(top)}
DusukStok: ${JSON.stringify(low)}
            `.trim();

            let rawText;
            try {
                rawText = await ollamaGenerateJson({
                    model: "llama3.2",
                    systemPrompt: commentSystem,
                    userPrompt: commentUser,
                    keepAlive: "10m",
                    timeoutMs: 6000,
                    options: { temperature: 0.2, num_predict: 160, top_p: 0.9, repeat_penalty: 1.12 }
                });
            } catch {
                return null;
            }

            const cleaned = String(rawText || '').replace(/\*\*/g, '').trim();
            const lines = cleaned.split('\n').map(l => l.trim()).filter(Boolean);
            const bullets = lines.filter(l => l.startsWith('- ')).map(l => l.slice(2).trim()).filter(Boolean);
            if (bullets.length < 2) return null;

            // Validate bullets: no forbidden tokens, no unknown product names (basic check), short length
            const forbidden = ['14. sat', 'seller', 'products', 'product information', 'being that'];
            const allowedLower = allowedNames.map(n => n.toLowerCase());
            const out = [];
            for (const b of bullets.slice(0, 6)) {
                const bl = b.toLowerCase();
                if (forbidden.some(x => bl.includes(x))) continue;
                if (b.length > 170) continue;

                // If it contains any quoted text, ensure it matches allowed names
                const mentions = allowedLower.filter(n => bl.includes(n));
                // If it mentions a product name, it must be from allowed list (we only detect these)
                // If it doesn't mention any product, allow (KPI comment).
                if (mentions.length > 0 || /teslim|ciro|yorum|stok|iade|iptal/i.test(b)) {
                    out.push(b);
                }
            }
            return out.length >= 2 ? out : null;
        }

        // Satıcı analizi için hızlı model: llama3.2 (kullanıcı chatbot'u qwen2.5:7b olarak kalır)
        const modelsToTry = [
            process.env.SELLER_INSIGHTS_MODEL,
            "llama3.2"
        ].filter(Boolean);

        let outText = null;
        let lastErr = null;
        for (const model of modelsToTry) {
            try {
                outText = await ollamaGenerateJson({
                    model,
                    systemPrompt,
                    userPrompt,
                    keepAlive: "10m",
                    // Satıcı paneli beklemesin: 25sn içinde yanıt gelmezse fallback
                    timeoutMs: 12000,
                    options: { temperature: 0.15, num_predict: 170, top_p: 0.9, repeat_penalty: 1.12 }
                });
                if (outText && outText.trim().length > 0) break;
            } catch (e) {
                lastErr = e;
                const msg = (e?.message || "").toString();
                // model not found -> try next quickly
                if (msg.toLowerCase().includes('model') && msg.toLowerCase().includes('not') && msg.toLowerCase().includes('found')) {
                    continue;
                }
                // timeout -> try next
                if (msg.toLowerCase().includes('timeout') || msg.toLowerCase().includes('ecnnaborted') || msg.toLowerCase().includes('aborted')) {
                    continue;
                }
                // other errors -> still try next
            }
        }

        if (!outText || !outText.trim()) {
            const reason = (lastErr?.message || "timeout_or_error").toString().slice(0, 120);
            const llmComment = buildDeterministicComment();
            return res.json({ text: fallbackText(reason), llmComment, meta: { days: payload.days, fallback: true, reason } });
        }

        const cleaned = sanitizeSellerInsightsText(outText);
        if (!isSellerInsightsAcceptable(cleaned)) {
            const llmComment = buildDeterministicComment();
            return res.json({ text: fallbackText("llm_invalid_or_hallucination"), llmComment, meta: { days: payload.days, fallback: true, reason: "llm_invalid_or_hallucination" } });
        }

        const llmComment = (await tryGenerateLlmComment()) || buildDeterministicComment();
        return res.json({ text: cleaned, llmComment, meta: { days: payload.days, fallback: false, model: "llama3.2" } });
    } catch (err) {
        console.error("Satıcı Analiz Insights Hatası:", err);
        res.status(500).json({ error: err.message });
    }
});



// 35. SATICI PROFİLİNİ GETİR
app.get('/api/seller/profile/:sellerId', async (req, res) => {
    try {
        const pool = await sql.connect(dbAyarlari);
        const result = await pool.request().query(`SELECT * FROM Sellers WHERE SellerID = ${req.params.sellerId}`);
        res.json(result.recordset[0]);
    } catch (err) { res.status(500).send(err.message); }
});

// 36. PROFİL BİLGİLERİNİ GÜNCELLE
app.put('/api/seller/profile/update', async (req, res) => {
    const { sellerId, storeName, phone, address, city, taxNumber } = req.body;
    try {
        const pool = await sql.connect(dbAyarlari);
        await pool.request().query(`
            UPDATE Sellers SET 
                StoreName = '${storeName}', PhoneNumber = '${phone}', 
                Address = '${address}', City = '${city}', TaxNumber = '${taxNumber}'
            WHERE SellerID = ${sellerId}
        `);
        res.json({ success: true });
    } catch (err) { res.status(500).send(err.message); }
});

// 37. ŞİFRE DEĞİŞTİR
app.put('/api/seller/profile/change-password', async (req, res) => {
    const { sellerId, currentPassword, newPassword } = req.body;
    try {
        const pool = await sql.connect(dbAyarlari);
        const check = await pool.request().query(`SELECT PasswordHash FROM Sellers WHERE SellerID = ${sellerId}`);
        
        if (check.recordset[0].PasswordHash !== currentPassword) {
            return res.status(400).json({ message: "Mevcut şifreniz hatalı!" });
        }
        
        await pool.request().query(`UPDATE Sellers SET PasswordHash = '${newPassword}' WHERE SellerID = ${sellerId}`);
        res.json({ success: true });
    } catch (err) { res.status(500).send(err.message); }
});

// ! AI CHATBOT (DB-ROUTER + RAG) - Türkçe sorgu → deterministik SQL → kısa Türkçe cevap
// Not: DB değerleri İngilizce; biz Türkçe kelimeleri map edip SQL'de kullanıyoruz.

function clampInt(n, min, max) {
    const x = parseInt(n);
    if (!Number.isFinite(x)) return null;
    return Math.max(min, Math.min(max, x));
}

function normalizeTr(s) {
    return (s || '')
        .toLowerCase()
        .replaceAll('ı', 'i')
        .replaceAll('ğ', 'g')
        .replaceAll('ü', 'u')
        .replaceAll('ş', 's')
        .replaceAll('ö', 'o')
        .replaceAll('ç', 'c');
}

function extractTopN(msg) {
    // "5 tane", "5 adet", "ilk 5", "top 5"
    const m = msg.match(/(?:ilk|top)?\s*(\d{1,2})\s*(tane|adet)?/i);
    return m ? clampInt(m[1], 1, 20) : null;
}

function extractPriceConstraint(msgNorm) {
    // Range: "500 ile 1000 arası", "500-1000", "500 1000 arası"
    const range = msgNorm.match(/(\d{2,6})\s*(?:tl|lira|₺)?\s*(?:ile|-|–|—|ve)\s*(\d{2,6})\s*(?:tl|lira|₺)?\s*(?:arasi|araligi|arasinda)?/i);
    if (range) {
        const min = clampInt(range[1], 0, 1000000);
        const max = clampInt(range[2], 0, 1000000);
        if (min != null && max != null) return { type: 'between', min: Math.min(min, max), max: Math.max(min, max) };
    }

    // Under/over: "500 tl altinda/altı", "500 tl ustunde"
    const single = msgNorm.match(/(?:₺\s*)?(\d{2,6})\s*(tl|lira|₺)\s*(alti|altinda|ustu|ustunde)/i);
    if (single) {
        const value = clampInt(single[1], 0, 1000000);
        const dir = single[3];
        if (value != null) return { type: dir.startsWith('alt') ? 'lte' : 'gte', value };
    }

    return null;
}

const MAP = {
    gender: {
        erkek: 'Men',
        kadin: 'Women',
        kiz: 'Girls',
        erkekcocuk: 'Boys',
        unisex: 'Unisex'
    },
    season: {
        yaz: 'Summer',
        yazlik: 'Summer',
        kis: 'Winter',
        kislik: 'Winter',
        sonbahar: 'Fall',
        ilkbahar: 'Spring'
    },
    color: {
        kirmizi: 'Red',
        siyah: 'Black',
        beyaz: 'White',
        mavi: 'Blue',
        lacivert: 'Navy Blue',
        yesil: 'Green',
        gri: 'Grey',
        sari: 'Yellow',
        pembe: 'Pink',
        mor: 'Purple',
        kahverengi: 'Brown',
        bej: 'Beige',
        turuncu: 'Orange',
        bordo: 'Maroon'
    },
    // Myntra veri seti articleType/kategori değerleri
    category: {
        elbise: 'Dresses',
        dress: 'Dresses',
        gomlek: 'Shirts',
        tisort: 'Tshirts',
        tshirt: 'Tshirts',
        pantalon: 'Trousers',
        kot: 'Jeans',
        jean: 'Jeans',
        sort: 'Shorts',
        ceket: 'Jackets',
        mont: 'Jackets',
        sweatshirt: 'Sweatshirts',
        kazak: 'Sweatshirts',
        bluz: 'Tops',
        etek: 'Skirts',
        geceelbisesi: 'Dresses',
        blazer: 'Blazers'
    }
};

function findFirstMapped(msgNorm, dict) {
    for (const [k, v] of Object.entries(dict)) {
        if (msgNorm.includes(k)) return v;
    }
    return null;
}

function detectIntent(msgNorm) {
    // Selamlaşma
    // Not: "nasıl" -> "nasil" (normalizeTr) olduğu için burada "nasi" gibi kısmi eşleşme kullanmıyoruz.
    // Aksi halde "fiyatlar nasıl" gibi sorular selam sanılabiliyor.
    if (/\b(merhaba|selam|nasilsin|nasilsiniz|hey|iyi aksamlar|iyi gunler)\b/i.test(msgNorm)) return 'greeting';

    // Satıcı / mağaza
    if (msgNorm.includes('satici') || msgNorm.includes('magaza') || msgNorm.includes('guvenilir')) return 'sellers';

    // Sipariş
    if (msgNorm.includes('siparis')) return 'orders';

    // Fiyat istatistikleri (ortalama/min/max)
    if (msgNorm.includes('ortalama') || msgNorm.includes('ortalamasi') || (msgNorm.includes('fiyat') && msgNorm.includes('ort'))) return 'price_stats';

    // Katalog / var-yok
    if (msgNorm.includes('hangi kategori') || msgNorm.includes('kategoriler') || msgNorm.includes('magazada ne var') || (msgNorm.includes('kac') && msgNorm.includes('kategori'))) return 'catalog_categories';
    if (msgNorm.includes('hangi renk') || msgNorm.includes('renkler')) return 'catalog_colors';
    if (msgNorm.includes('hangi marka') || msgNorm.includes('markalar')) return 'catalog_brands';

    // Ürün arama işareti: fiyat, limit, kategori/renk/sezon/cinsiyet gibi filtrelerden biri
    const hasPrice = !!extractPriceConstraint(msgNorm) || msgNorm.includes('en ucuz') || msgNorm.includes('ucuz') || msgNorm.includes('pahali') || msgNorm.includes('fiyat');
    const hasMapped =
        !!findFirstMapped(msgNorm, MAP.category) ||
        !!findFirstMapped(msgNorm, MAP.color) ||
        !!findFirstMapped(msgNorm, MAP.season) ||
        !!findFirstMapped(msgNorm, MAP.gender);
    const productWords = ['urun', 'bul', 'listele', 'goster', 'var mi', 'oner', 'reyon'].some(k => msgNorm.includes(k));

    if (hasPrice || hasMapped || productWords) return 'products';

    // Genel moda danışmanlığı (DB'siz)
    return 'general';
}

function formatMoneyTRY(value) {
    return new Intl.NumberFormat('tr-TR', { style: 'currency', currency: 'TRY' }).format(value || 0);
}

// ====== Basit sohbet hafızası (RAM) ======
// Not: Server restart olunca sıfırlanır. Follow-up'ları iyileştirir.
const CHAT_MEMORY = new Map(); // key -> [{role:'user'|'assistant', text}]
// Kullanıcı 4 turn istedi -> daha hızlı ve daha tutarlı.
const CHAT_MEMORY_LIMIT = 4;

function getChatKey(req, userId) {
    return userId ? `user:${userId}` : `ip:${req.ip}`;
}

function pushChatTurn(key, role, text) {
    if (!text) return;
    const arr = CHAT_MEMORY.get(key) || [];
    arr.push({ role, text: String(text).slice(0, 800) });
    while (arr.length > CHAT_MEMORY_LIMIT) arr.shift();
    CHAT_MEMORY.set(key, arr);
}

function buildChatContext(key) {
    const arr = CHAT_MEMORY.get(key) || [];
    if (arr.length === 0) return "";
    return arr
        .map(m => (m.role === 'user' ? `Kullanıcı: ${m.text}` : `Asistan: ${m.text}`))
        .join("\n");
}

function safeJsonParse(text) {
    if (!text) return null;
    // Try direct
    try { return JSON.parse(text); } catch {}
    // Try to extract the first JSON object
    const start = text.indexOf('{');
    const end = text.lastIndexOf('}');
    if (start >= 0 && end > start) {
        const sliced = text.slice(start, end + 1);
        try { return JSON.parse(sliced); } catch {}
    }
    return null;
}

async function ollamaGenerateJson({ systemPrompt, userPrompt, model = "qwen2.5:7b", options, format, timeoutMs, keepAlive }) {
    const body = {
        model,
        prompt: `<|im_start|>system\n${systemPrompt}<|im_end|>\n<|im_start|>user\n${userPrompt}<|im_end|>\n<|im_start|>assistant\n`,
        stream: false,
        options: options || { temperature: 0.25, num_predict: 280, top_p: 0.9, repeat_penalty: 1.1 }
    };
    if (format) body.format = format;
    if (keepAlive) body.keep_alive = keepAlive;
    const response = await axios.post(OLLAMA_URL, body, {
        timeout: Number.isFinite(timeoutMs) ? timeoutMs : 60000
    });
    return (response.data.response || "").trim();
}

async function getAllowedCategories(pool) {
    const r = await pool.request().query(`
        SELECT DISTINCT Category
        FROM Products
        WHERE IsActive = 1 AND Category IS NOT NULL
    `);
    return (r.recordset || []).map(x => x.Category);
}

function normalizeCategory(input, allowedCategories) {
    if (!input) return null;
    const s = String(input);
    // Exact match
    if (allowedCategories.includes(s)) return s;
    // Case-insensitive match
    const lc = s.toLowerCase();
    const found = allowedCategories.find(c => c.toLowerCase() === lc);
    if (found) return found;
    // Turkish mapping fallback
    const mapped = findFirstMapped(normalizeTr(s), MAP.category);
    if (mapped && allowedCategories.includes(mapped)) return mapped;
    return null;
}

function clampTopN(n) {
    const x = parseInt(n);
    if (!Number.isFinite(x)) return 5;
    return Math.max(1, Math.min(10, x));
}

function toUserTextFromClarify(clarify) {
    const qs = Array.isArray(clarify) ? clarify.slice(0, 2) : [];
    if (qs.length === 0) return "Seni daha iyi yönlendirebilmem için 2 bilgi yazar mısın? (cinsiyet + bütçe/amaç)";
    return qs.map((q, idx) => `${idx + 1}) ${q.q}`).join("\n");
}

function isGreetingMessage(msgNorm) {
    return /\b(merhaba|selam|nasilsin|nasilsiniz|hey|iyi gunler|iyi aksamlar)\b/i.test(msgNorm);
}

function extractOrderIdFromText(msgNorm) {
    const m = msgNorm.match(/siparis\s*#?\s*(\d{1,10})/i);
    if (!m) return null;
    return clampInt(m[1], 1, 1000000000);
}

// ===== 3-LAYER AI SYSTEM: Rule-Based Intent + DB + LLM Writer + Validator =====
function detectIntentRuleBased(msgNorm) {
    // Selamlaşma
    if (isGreetingMessage(msgNorm)) return { intent: 'greeting' };
    
    // Sistem tanıtımı
    if (msgNorm.includes('tanitir misin') || msgNorm.includes('ne is yapar') || msgNorm.includes('nasil kullanilir')) {
        return { intent: 'system_info' };
    }
    
    // Kişisel veri (Login gerekli)
    if (msgNorm.includes('siparis') && (msgNorm.includes('im') || msgNorm.includes('lerim'))) return { intent: 'orders_mine' };
    if (msgNorm.includes('sepet')) return { intent: 'cart_mine' };
    if (msgNorm.includes('favori')) return { intent: 'favorites_mine' };
    
    // Satıcı bilgisi
    if (msgNorm.includes('satici') || msgNorm.includes('guvenilir') || msgNorm.includes('rating')) return { intent: 'sellers_info' };
    
    // Stil danışmanlığı (DB'siz)
    const styleKeywords = ['ne gider', 'yakisir', 'kombin', 'ustune', 'altina', 'icine', 'renk uyum'];
    if (styleKeywords.some(k => msgNorm.includes(k))) return { intent: 'style_advice' };
    
    // Ürün arama (DB'li)
    const productKeywords = ['bul', 'ara', 'var mi', 'oner', 'listele', 'goster'];
    if (productKeywords.some(k => msgNorm.includes(k))) return { intent: 'products_search' };
    
    // Default: ürün arama
    return { intent: 'products_search' };
}

function extractFiltersFromMessage(msgNorm) {
    const filters = {};
    
    // Cinsiyet
    if (msgNorm.includes('kadin')) filters.gender = 'Women';
    else if (msgNorm.includes('erkek')) filters.gender = 'Men';
    else if (msgNorm.includes('kiz')) filters.gender = 'Girls';
    else if (msgNorm.includes('cocuk')) filters.gender = 'Boys';
    
    // Sezon
    if (msgNorm.includes('yaz') || msgNorm.includes('yazlik')) filters.season = 'Summer';
    else if (msgNorm.includes('kis') || msgNorm.includes('kislik')) filters.season = 'Winter';
    else if (msgNorm.includes('ilkbahar') || msgNorm.includes('bahar')) filters.season = 'Spring';
    else if (msgNorm.includes('sonbahar')) filters.season = 'Fall';
    
    // Kategori
    const catMap = MAP.category;
    for (const [tr, en] of Object.entries(catMap)) {
        if (msgNorm.includes(tr)) {
            filters.category = en;
            break;
        }
    }
    
    // Renk
    const colorMap = MAP.color;
    for (const [tr, en] of Object.entries(colorMap)) {
        if (msgNorm.includes(tr)) {
            filters.color = en;
            break;
        }
    }
    
    // Fiyat
    const priceConstraint = extractPriceConstraint(msgNorm);
    if (priceConstraint) filters.price = priceConstraint;
    
    // Uygun fiyatlı
    if (msgNorm.includes('uygun') || msgNorm.includes('ucuz')) {
        filters.sortBy = 'price_asc';
    }
    
    return filters;
}

app.post('/api/ai/chat', async (req, res) => {
    const { message, userId } = req.body;
    const msgNorm = normalizeTr(message);
    const chatKey = getChatKey(req, userId);

    try {
        // 🔴 GREETING ÖNCE KONTROL ET (En başta, hiçbir şey çalışmadan)
        if (isGreetingMessage(msgNorm)) {
            const variants = [
                "Merhaba! 😊 Ürün bulma, kombin önerisi, sipariş takibi konularında yardımcı olabilirim. Ne arıyorsun?",
                "Selam! 👋 Bugün sana nasıl yardımcı olabilirim?",
                "Merhaba! ✨ Kombin mi, uygun fiyatlı ürün mü, yoksa sipariş takibi mi?"
            ];
            const reply = variants[Math.floor(Math.random() * variants.length)];
            pushChatTurn(chatKey, 'user', message);
            pushChatTurn(chatKey, 'assistant', reply);
            return res.json({ reply });
        }

        const pool = await sql.connect(dbAyarlari);
        const ctx = buildChatContext(chatKey);

        // 1) KATMAN 1: Intent Router (Rule-Based)
        const { intent } = detectIntentRuleBased(msgNorm);

        // 2) KATMAN 2: DB Query (Intent-Based)
        const filters = extractFiltersFromMessage(msgNorm);
        let dbData = null;
        let needsLLM = false;
        if (intent === 'system_info') {
            const reply = "Bu site bir moda e-ticaret platformudur. Ürün arama, kombin önerisi, fiyat analizi, sepet/sipariş takibi yapabilirsin. Ayrıca AI asistanım stil danışmanlığı da yapar!";
            pushChatTurn(chatKey, 'user', message);
            pushChatTurn(chatKey, 'assistant', reply);
            return res.json({ reply });
        }
        
        if (intent === 'style_advice') {
            // Stil danışmanlığı - DB gerekmez
            needsLLM = true;
        } else if (intent === 'products_search') {
            // Ürün arama
            const where = ["IsActive = 1", "Stock > 0"];
            const rq = pool.request();
            if (filters.gender) { where.push("Gender = @gender"); rq.input('gender', filters.gender); }
            if (filters.season) { where.push("Season = @season"); rq.input('season', filters.season); }
            if (filters.category) { where.push("Category = @category"); rq.input('category', filters.category); }
            if (filters.color) { where.push("Color = @color"); rq.input('color', filters.color); }
            if (filters.price?.type === 'lte') { where.push("Price <= @pmax"); rq.input('pmax', filters.price.value); }
            if (filters.price?.type === 'gte') { where.push("Price >= @pmin"); rq.input('pmin', filters.price.value); }
            if (filters.price?.type === 'between') { where.push("Price BETWEEN @pmin AND @pmax"); rq.input('pmin', filters.price.min); rq.input('pmax', filters.price.max); }
            
            const orderBy = filters.sortBy === 'price_asc' ? 'Price ASC' : 'Rating DESC, ReviewCount DESC, Price ASC';
            const r = await rq.query(`
                SELECT TOP 5
                    ProductID, ProductName, Price, Brand, Color, Category, Gender, Season, Stock, Rating
                FROM Products
                WHERE ${where.join(' AND ')}
                ORDER BY ${orderBy}
            `);
            dbData = r.recordset || [];
            needsLLM = true;
        } else if (intent === 'orders_mine') {
            if (!userId) return res.json({ reply: "Siparişlerine bakabilmem için giriş yapman gerekiyor." });
            const rq = pool.request();
            rq.input('uid', userId);
            const r = await rq.query(`
                SELECT TOP 5 
                    O.OrderID, O.OrderDate, O.TotalAmount,
                    P.ProductName, P.Price, OD.Quantity, OD.ItemStatus
                FROM Orders O
                INNER JOIN OrderDetails OD ON O.OrderID = OD.OrderID
                INNER JOIN Products P ON OD.ProductID = P.ProductID
                WHERE O.UserID = @uid
                ORDER BY O.OrderDate DESC
            `);
            dbData = r.recordset || [];
            needsLLM = true;
        } else if (intent === 'cart_mine') {
            if (!userId) return res.json({ reply: "Sepetine bakabilmem için giriş yapman gerekiyor." });
            const rq = pool.request();
            rq.input('uid', userId);
            const r = await rq.query(`SELECT TOP 10 C.Quantity, P.ProductName, P.Price FROM Cart C INNER JOIN Products P ON C.ProductID = P.ProductID WHERE C.UserID = @uid`);
            dbData = r.recordset || [];
            needsLLM = true;
        } else if (intent === 'favorites_mine') {
            if (!userId) return res.json({ reply: "Favorilerine bakabilmem için giriş yapman gerekiyor." });
            const rq = pool.request();
            rq.input('uid', userId);
            const r = await rq.query(`SELECT TOP 5 P.ProductName, P.Price, P.Brand FROM Favorites F INNER JOIN Products P ON F.ProductID = P.ProductID WHERE F.UserID = @uid ORDER BY P.Rating DESC`);
            dbData = r.recordset || [];
            needsLLM = true;
        } else if (intent === 'sellers_info') {
            const r = await pool.request().query(`SELECT TOP 10 StoreName, Rating FROM Sellers WHERE IsActive = 1 ORDER BY Rating DESC`);
            dbData = r.recordset || [];
            needsLLM = true;
        }

        // 3) KATMAN 3: LLM Writer (Minimal)
        let reply = "";
        
        if (needsLLM) {
            const isDBMode = dbData !== null && Array.isArray(dbData);
            
            if (isDBMode && dbData.length === 0) {
                reply = "Aradığın kriterlerde ürün bulamadım. Filtreleri genişletir misin? (örn: farklı renk veya bütçe)";
            } else if (isDBMode) {
                // DB MODU: Kısa, özet
                const writerSystem = `Sen StyleAI'sın. DB'den gelen veriyi kısa ve özlü sun.
KURALLAR:
- SADECE DB_VERI'deki ürünleri kullan. ASLA uydurma.
- 1 cümle özet + 3-5 madde (ürün adı, marka, fiyat).
- Maksimum 7 satır.`;

                const writerUser = `Kullanıcı: ${message}\nDB_VERI:\n${JSON.stringify(dbData.slice(0, 5))}`;
                
                reply = await ollamaGenerateJson({ 
                    systemPrompt: writerSystem, 
                    userPrompt: writerUser, 
                    options: { temperature: 0.25, num_predict: 150, top_p: 0.9, repeat_penalty: 1.1 } 
                });
            } else {
                // STİL MODU: Moda danışmanlığı
                const writerSystem = `Sen StyleAI moda danışmanısın. Renk uyumu, kombin, sezon bilginle gerçekçi öneri yap.
KURALLAR:
- Türkçe yaz, gereksiz kelime uydurma.
- Erkek için: mont/kazak/pantolon/gömlek. Kadın için: elbise/bluz/etek/pantolon.
- Topuklu bot, tencere giysisi gibi saçma şeyler yazma.
- 4-6 satır, kısa ve net.`;

                const writerUser = `Kullanıcı: ${message}`;
                
                reply = await ollamaGenerateJson({ 
                    systemPrompt: writerSystem, 
                    userPrompt: writerUser, 
                    options: { temperature: 0.3, num_predict: 180, top_p: 0.9, repeat_penalty: 1.15 } 
                });
            }
            
            // 4) KATMAN 4: Validator (Sadece çok kötü hallerde)
            if (isDBMode && dbData.length > 0 && reply.length < 10) {
                // Sadece cevap çok kısaysa fallback yap
                reply = `Bulduklarım:\n${dbData.slice(0, 5).map((p, i) => `${i + 1}) ${p.ProductName || 'Ürün'} - ${p.Brand || ''} - ${formatMoneyTRY(p.Price)}`).join('\n')}\n\nHangisini incelemek istersin?`;
            }
        }

        if (!reply || reply.length < 3) {
            reply = "Üzgünüm, şu an cevap üretirkenbir sorun yaşadım. Tekrar dener misin?";
        }

        pushChatTurn(chatKey, 'user', message);
        pushChatTurn(chatKey, 'assistant', reply);
        return res.json({ reply });

    } catch (err) {
        console.error("❌ AI Chatbot Hatası:", err.message);
        res.status(500).json({ reply: "Üzgünüm, şu an teknik bir sorun yaşıyorum. Lütfen tekrar dener misin?" });
    }
});
app.listen(3000, () => {
    console.log("🚀 Sunucu Çalışıyor: http://localhost:3000");
});