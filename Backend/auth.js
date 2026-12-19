// =====================================================================
//  Kimlik doğrulama modülü
//  - Müşteri, satıcı ve yönetici girişi
//  - Müşteri kaydı, satıcı başvurusu
//  - Şifremi unuttum (e-posta + kayıtlı telefon doğrulaması)
//  - Şifre değiştirme
//  Şifreler Node'un yerleşik scrypt algoritmasıyla hash'lenir (ek paket gerekmez).
//  Eski düz metin şifreler, kullanıcı ilk girişini yaptığında otomatik olarak hash'e çevrilir.
// =====================================================================
const crypto = require('crypto');
const { startSession } = require('./session');

// ---------- Şifre yardımcıları ----------
const HASH_PREFIX = 'scrypt$';

function hashPassword(plain) {
    const salt = crypto.randomBytes(16);
    const key = crypto.scryptSync(String(plain), salt, 32);
    return `${HASH_PREFIX}${salt.toString('hex')}$${key.toString('hex')}`;
}

function isHashed(stored) {
    return typeof stored === 'string' && stored.startsWith(HASH_PREFIX);
}

function verifyPassword(stored, plain) {
    if (stored == null || plain == null) return false;
    if (isHashed(stored)) {
        const [, saltHex, keyHex] = stored.split('$');
        const expected = Buffer.from(keyHex, 'hex');
        const actual = crypto.scryptSync(String(plain), Buffer.from(saltHex, 'hex'), expected.length);
        return crypto.timingSafeEqual(expected, actual);
    }
    // Eski kayıt: düz metin karşılaştırması (sabit süreli)
    const a = Buffer.from(String(stored));
    const b = Buffer.from(String(plain));
    return a.length === b.length && crypto.timingSafeEqual(a, b);
}

// ---------- Doğrulama yardımcıları ----------
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const clean = (v, max = 200) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const phoneDigits = (v) => String(v || '').replace(/\D/g, '').slice(-10); // 0 / +90 farkını yok sayar

function passwordProblem(pw) {
    if (typeof pw !== 'string' || pw.length < 6) return 'Şifre en az 6 karakter olmalıdır.';
    if (pw.length > 100) return 'Şifre en fazla 100 karakter olabilir.';
    if (!/[A-Za-zÇĞİÖŞÜçğıöşü]/.test(pw) || !/\d/.test(pw)) return 'Şifre en az bir harf ve bir rakam içermelidir.';
    return null;
}

function stripSecrets(row) {
    if (!row) return row;
    const { Password, PasswordHash, ...rest } = row;
    return rest;
}

// ---------- Basit deneme sınırlayıcı (kaba kuvvet saldırılarına karşı) ----------
const attempts = new Map();
function tooManyAttempts(key, limit = 8, windowMs = 15 * 60 * 1000) {
    const now = Date.now();
    const list = (attempts.get(key) || []).filter((t) => now - t < windowMs);
    list.push(now);
    attempts.set(key, list);
    return list.length > limit;
}
function resetAttempts(key) { attempts.delete(key); }

// ---------- Rol tanımları ----------
const ROLES = {
    user: { table: 'Users', id: 'UserID', pw: 'Password' },
    seller: { table: 'Sellers', id: 'SellerID', pw: 'PasswordHash' },
    admin: { table: 'Admins', id: 'AdminID', pw: 'PasswordHash' },
};

// ---------- Başlangıç migrasyonları ----------
async function runMigrations(pool, sql) {
    // 1) Yönetici tablosu yoksa oluştur
    await pool.request().query(`
        IF OBJECT_ID('dbo.Admins', 'U') IS NULL
        BEGIN
            CREATE TABLE dbo.Admins (
                AdminID INT IDENTITY(1,1) PRIMARY KEY,
                FullName NVARCHAR(100) NOT NULL,
                Email NVARCHAR(150) NOT NULL UNIQUE,
                PhoneNumber NVARCHAR(30) NULL,
                PasswordHash NVARCHAR(255) NOT NULL,
                IsActive BIT NOT NULL DEFAULT 1,
                CreatedAt DATETIME NOT NULL DEFAULT GETDATE()
            );
        END
    `);

    // 2) Hiç yönetici yoksa varsayılan bir yönetici ekle
    const adminCount = await pool.request().query('SELECT COUNT(*) AS c FROM dbo.Admins');
    if (adminCount.recordset[0].c === 0) {
        const email = process.env.ADMIN_EMAIL || 'admin@egiyim.com';
        const password = process.env.ADMIN_PASSWORD || 'Admin123';
        await pool.request()
            .input('name', sql.NVarChar(100), 'Site Yöneticisi')
            .input('email', sql.NVarChar(150), email)
            .input('phone', sql.NVarChar(30), process.env.ADMIN_PHONE || null)
            .input('pw', sql.NVarChar(255), hashPassword(password))
            .query('INSERT INTO dbo.Admins (FullName, Email, PhoneNumber, PasswordHash) VALUES (@name, @email, @phone, @pw)');
        console.log(`👤 Varsayılan yönetici oluşturuldu → ${email} / ${password}  (ilk girişten sonra değiştirin)`);
    }

    // 3) Şifre sütunları hash'i alacak kadar uzun değilse genişlet
    for (const { table, pw } of [ROLES.user, ROLES.seller]) {
        const col = await pool.request()
            .input('t', sql.NVarChar, table)
            .input('c', sql.NVarChar, pw)
            .query(`SELECT DATA_TYPE, CHARACTER_MAXIMUM_LENGTH AS len, IS_NULLABLE
                    FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME = @t AND COLUMN_NAME = @c`);
        const info = col.recordset[0];
        if (!info) { console.warn(`⚠️ ${table}.${pw} sütunu bulunamadı.`); continue; }
        if (info.len !== -1 && info.len < 255) {
            const type = /^n/i.test(info.DATA_TYPE) ? 'NVARCHAR' : 'VARCHAR';
            const nullable = info.IS_NULLABLE === 'YES' ? 'NULL' : 'NOT NULL';
            try {
                await pool.request().query(`ALTER TABLE dbo.${table} ALTER COLUMN ${pw} ${type}(255) ${nullable}`);
                console.log(`🔧 ${table}.${pw} sütunu ${type}(255) olarak genişletildi.`);
            } catch (e) {
                console.error(`❌ ${table}.${pw} genişletilemedi: ${e.message}`);
            }
        }
    }
}

// ---------- Rotalar ----------
function registerAuthRoutes(app, sql, getPool) {
    const fail = (res, status, message) => res.status(status).json({ success: false, message });

    // Kayıtlı hesabın şifresini doğrular; eski düz metin şifreyi hash'e çevirir.
    async function checkAndUpgrade(pool, role, row, plain) {
        const r = ROLES[role];
        const stored = row[r.pw];
        if (!verifyPassword(stored, plain)) return false;
        if (!isHashed(stored)) {
            await pool.request()
                .input('id', sql.Int, row[r.id])
                .input('pw', sql.NVarChar(255), hashPassword(plain))
                .query(`UPDATE dbo.${r.table} SET ${r.pw} = @pw WHERE ${r.id} = @id`);
        }
        return true;
    }

    // ===== MÜŞTERİ KAYDI =====
    app.post('/api/register', async (req, res) => {
        const fullName = clean(req.body.fullName, 100);
        const username = clean(req.body.username, 50);
        const email = clean(req.body.email, 150).toLowerCase();
        const phone = clean(req.body.phone, 30);
        const address = clean(req.body.address, 500);
        const password = req.body.password;

        if (!fullName || !username || !email || !phone || !address) return fail(res, 400, 'Lütfen tüm alanları doldurun.');
        if (!EMAIL_RE.test(email)) return fail(res, 400, 'Geçerli bir e-posta adresi girin.');
        if (!/^[a-zA-Z0-9._]{3,30}$/.test(username)) return fail(res, 400, 'Kullanıcı adı 3-30 karakter olmalı; harf, rakam, nokta ve alt çizgi içerebilir.');
        if (phoneDigits(phone).length !== 10) return fail(res, 400, 'Geçerli bir telefon numarası girin (ör. 0555 123 45 67).');
        const pwErr = passwordProblem(password);
        if (pwErr) return fail(res, 400, pwErr);

        try {
            const pool = await getPool();
            const exists = await pool.request()
                .input('email', sql.NVarChar(150), email)
                .input('username', sql.NVarChar(50), username)
                .query('SELECT Email, Username FROM Users WHERE LOWER(Email) = @email OR Username = @username');
            if (exists.recordset.length) {
                const emailTaken = exists.recordset.some((u) => String(u.Email).toLowerCase() === email);
                return fail(res, 409, emailTaken ? 'Bu e-posta adresiyle zaten bir hesap var.' : 'Bu kullanıcı adı alınmış.');
            }
            await pool.request()
                .input('fullName', sql.NVarChar(100), fullName)
                .input('username', sql.NVarChar(50), username)
                .input('email', sql.NVarChar(150), email)
                .input('phone', sql.NVarChar(30), phone)
                .input('pw', sql.NVarChar(255), hashPassword(password))
                .input('address', sql.NVarChar(500), address)
                .query(`INSERT INTO Users (FullName, Username, Email, PhoneNumber, Password, Address)
                        VALUES (@fullName, @username, @email, @phone, @pw, @address)`);
            res.json({ success: true, message: 'Üyeliğiniz oluşturuldu.' });
        } catch (err) {
            console.error('❌ Kayıt hatası:', err.message);
            fail(res, 500, 'Kayıt sırasında bir hata oluştu.');
        }
    });

    // ===== MÜŞTERİ GİRİŞİ (e-posta veya kullanıcı adı) =====
    app.post('/api/login', async (req, res) => {
        const id = clean(req.body.email, 150);
        const password = req.body.password;
        if (!id || !password) return fail(res, 400, 'E-posta ve şifre gerekli.');
        const key = `user:${req.ip}:${id.toLowerCase()}`;
        if (tooManyAttempts(key)) return fail(res, 429, 'Çok fazla deneme yapıldı. Lütfen 15 dakika sonra tekrar deneyin.');

        try {
            const pool = await getPool();
            const result = await pool.request()
                .input('id', sql.NVarChar(150), id.toLowerCase())
                .query('SELECT TOP 1 * FROM Users WHERE LOWER(Email) = @id OR LOWER(Username) = @id');
            const user = result.recordset[0];
            if (!user || !(await checkAndUpgrade(pool, 'user', user, password))) {
                return fail(res, 401, 'E-posta/kullanıcı adı veya şifre hatalı.');
            }
            if (user.IsActive === false) return fail(res, 403, 'Hesabın askıya alınmış. Destek için bizimle iletişime geç.');
            resetAttempts(key);
            startSession(res, 'user', user.UserID, req.body.remember === true);
            res.json({ success: true, user: stripSecrets(user) });
        } catch (err) {
            console.error('❌ Giriş hatası:', err.message);
            fail(res, 500, 'Giriş sırasında bir hata oluştu.');
        }
    });

    // ===== SATICI GİRİŞİ =====
    app.post('/api/seller-login', async (req, res) => {
        const id = clean(req.body.email, 150);
        const password = req.body.password;
        if (!id || !password) return fail(res, 400, 'E-posta ve şifre gerekli.');
        const key = `seller:${req.ip}:${id.toLowerCase()}`;
        if (tooManyAttempts(key)) return fail(res, 429, 'Çok fazla deneme yapıldı. Lütfen 15 dakika sonra tekrar deneyin.');

        try {
            const pool = await getPool();
            const result = await pool.request()
                .input('id', sql.NVarChar(150), id.toLowerCase())
                .query('SELECT TOP 1 * FROM Sellers WHERE LOWER(Email) = @id OR LOWER(Username) = @id');
            const seller = result.recordset[0];
            if (!seller || !(await checkAndUpgrade(pool, 'seller', seller, password))) {
                return fail(res, 401, 'E-posta/kullanıcı adı veya şifre hatalı.');
            }
            if (!seller.IsActive) {
                return fail(res, 403, 'Mağaza başvurunuz henüz onaylanmadı veya hesabınız askıya alındı.');
            }
            resetAttempts(key);
            startSession(res, 'seller', seller.SellerID, req.body.remember === true);
            res.json({ success: true, seller: stripSecrets(seller) });
        } catch (err) {
            console.error('❌ Satıcı giriş hatası:', err.message);
            fail(res, 500, 'Giriş sırasında bir hata oluştu.');
        }
    });

    // ===== SATICI BAŞVURUSU (yönetici onayına düşer) =====
    app.post('/api/seller-register', async (req, res) => {
        const storeName = clean(req.body.storeName, 100);
        const username = clean(req.body.username, 50);
        const email = clean(req.body.email, 150).toLowerCase();
        const phone = clean(req.body.phone, 30);
        const city = clean(req.body.city, 50);
        const taxNumber = clean(req.body.taxNumber, 20);
        const password = req.body.password;

        if (!storeName || !username || !email || !phone || !city || !taxNumber) return fail(res, 400, 'Lütfen tüm alanları doldurun.');
        if (!EMAIL_RE.test(email)) return fail(res, 400, 'Geçerli bir e-posta adresi girin.');
        if (!/^[a-zA-Z0-9._]{3,30}$/.test(username)) return fail(res, 400, 'Kullanıcı adı 3-30 karakter olmalı; harf, rakam, nokta ve alt çizgi içerebilir.');
        if (phoneDigits(phone).length !== 10) return fail(res, 400, 'Geçerli bir telefon numarası girin.');
        if (!/^\d{10,11}$/.test(taxNumber)) return fail(res, 400, 'Vergi numarası 10, T.C. kimlik numarası 11 haneli olmalıdır.');
        const pwErr = passwordProblem(password);
        if (pwErr) return fail(res, 400, pwErr);

        try {
            const pool = await getPool();
            const exists = await pool.request()
                .input('email', sql.NVarChar(150), email)
                .input('username', sql.NVarChar(50), username)
                .query('SELECT SellerID FROM Sellers WHERE LOWER(Email) = @email OR Username = @username');
            if (exists.recordset.length) return fail(res, 409, 'Bu e-posta veya kullanıcı adıyla kayıtlı bir mağaza var.');

            // Tabloda zorunlu olabilecek sayısal sütunlar varsa 0 ile başlat
            const cols = new Set((await pool.request().query(
                "SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME = 'Sellers'")).recordset.map((c) => c.COLUMN_NAME));
            const ek = ['WalletBalance', 'TotalEarnings', 'Rating'].filter((c) => cols.has(c));
            const ekSutun = ek.map((c) => `, ${c}`).join('') + (cols.has('CreatedAt') ? ', CreatedAt' : '');
            const ekDeger = ek.map(() => ', 0').join('') + (cols.has('CreatedAt') ? ', GETDATE()' : '');
            await pool.request()
                .input('storeName', sql.NVarChar(100), storeName)
                .input('username', sql.NVarChar(50), username)
                .input('email', sql.NVarChar(150), email)
                .input('phone', sql.NVarChar(30), phone)
                .input('city', sql.NVarChar(50), city)
                .input('tax', sql.NVarChar(20), taxNumber)
                .input('pw', sql.NVarChar(255), hashPassword(password))
                .query(`INSERT INTO Sellers (StoreName, Username, Email, PhoneNumber, City, TaxNumber, PasswordHash, IsActive${ekSutun})
                        VALUES (@storeName, @username, @email, @phone, @city, @tax, @pw, 0${ekDeger})`);
            res.json({ success: true, message: 'Başvurunuz alındı. Yönetici onayından sonra giriş yapabilirsiniz.' });
        } catch (err) {
            console.error('❌ Satıcı başvuru hatası:', err.message);
            fail(res, 500, 'Başvuru kaydedilemedi. Lütfen bilgilerinizi kontrol edip tekrar deneyin.');
        }
    });

    // ===== YÖNETİCİ GİRİŞİ =====
    app.post('/api/admin-login', async (req, res) => {
        const email = clean(req.body.email, 150).toLowerCase();
        const password = req.body.password;
        if (!email || !password) return fail(res, 400, 'E-posta ve şifre gerekli.');
        const key = `admin:${req.ip}:${email}`;
        if (tooManyAttempts(key, 5)) return fail(res, 429, 'Çok fazla deneme yapıldı. Lütfen 15 dakika sonra tekrar deneyin.');

        try {
            const pool = await getPool();
            const result = await pool.request()
                .input('email', sql.NVarChar(150), email)
                .query('SELECT TOP 1 * FROM Admins WHERE LOWER(Email) = @email');
            const admin = result.recordset[0];
            if (!admin || !(await checkAndUpgrade(pool, 'admin', admin, password))) {
                return fail(res, 401, 'E-posta veya şifre hatalı.');
            }
            if (!admin.IsActive) return fail(res, 403, 'Bu yönetici hesabı devre dışı.');
            resetAttempts(key);
            startSession(res, 'admin', admin.AdminID, req.body.remember === true);
            res.json({ success: true, admin: stripSecrets(admin) });
        } catch (err) {
            console.error('❌ Yönetici giriş hatası:', err.message);
            fail(res, 500, 'Giriş sırasında bir hata oluştu.');
        }
    });

    // ===== ŞİFREMİ UNUTTUM =====
    // 1. adım: e-posta + kayıtlı telefonun son 10 hanesi eşleşiyor mu?
    // 2. adım: aynı bilgilerle yeni şifre gönderilir.
    async function findForReset(pool, role, email, phone) {
        const r = ROLES[role];
        if (!r) return null;
        const result = await pool.request()
            .input('email', sql.NVarChar(150), email)
            .query(`SELECT TOP 1 ${r.id} AS id, PhoneNumber FROM dbo.${r.table} WHERE LOWER(Email) = @email`);
        const row = result.recordset[0];
        if (!row || !row.PhoneNumber) return null;
        return phoneDigits(row.PhoneNumber) === phoneDigits(phone) ? row : null;
    }

    app.post('/api/password-reset/verify', async (req, res) => {
        const role = req.body.role;
        const email = clean(req.body.email, 150).toLowerCase();
        const phone = clean(req.body.phone, 30);
        if (!ROLES[role] || !email || !phone) return fail(res, 400, 'E-posta ve telefon numarası gerekli.');
        if (tooManyAttempts(`reset:${req.ip}`, 6)) return fail(res, 429, 'Çok fazla deneme yapıldı. Lütfen 15 dakika sonra tekrar deneyin.');
        try {
            const pool = await getPool();
            const row = await findForReset(pool, role, email, phone);
            if (!row) return fail(res, 404, 'Bu e-posta ve telefon numarasıyla eşleşen bir hesap bulunamadı.');
            res.json({ success: true });
        } catch (err) {
            console.error('❌ Şifre sıfırlama (doğrulama) hatası:', err.message);
            fail(res, 500, 'Bir hata oluştu. Lütfen tekrar deneyin.');
        }
    });

    app.post('/api/password-reset', async (req, res) => {
        const role = req.body.role;
        const email = clean(req.body.email, 150).toLowerCase();
        const phone = clean(req.body.phone, 30);
        const newPassword = req.body.newPassword;
        if (!ROLES[role] || !email || !phone) return fail(res, 400, 'Eksik bilgi gönderildi.');
        const pwErr = passwordProblem(newPassword);
        if (pwErr) return fail(res, 400, pwErr);
        if (tooManyAttempts(`reset:${req.ip}`, 6)) return fail(res, 429, 'Çok fazla deneme yapıldı. Lütfen 15 dakika sonra tekrar deneyin.');
        try {
            const pool = await getPool();
            const row = await findForReset(pool, role, email, phone);
            if (!row) return fail(res, 404, 'Bu e-posta ve telefon numarasıyla eşleşen bir hesap bulunamadı.');
            const r = ROLES[role];
            await pool.request()
                .input('id', sql.Int, row.id)
                .input('pw', sql.NVarChar(255), hashPassword(newPassword))
                .query(`UPDATE dbo.${r.table} SET ${r.pw} = @pw WHERE ${r.id} = @id`);
            resetAttempts(`reset:${req.ip}`);
            res.json({ success: true, message: 'Şifreniz güncellendi. Yeni şifrenizle giriş yapabilirsiniz.' });
        } catch (err) {
            console.error('❌ Şifre sıfırlama hatası:', err.message);
            fail(res, 500, 'Şifre güncellenemedi. Lütfen tekrar deneyin.');
        }
    });

    // ===== ŞİFRE DEĞİŞTİRME (giriş yapmış kullanıcı / satıcı) =====
    async function changePassword(res, role, id, current, next) {
        const pwErr = passwordProblem(next);
        if (pwErr) return fail(res, 400, pwErr);
        const r = ROLES[role];
        const pool = await getPool();
        const result = await pool.request()
            .input('id', sql.Int, parseInt(id, 10) || 0)
            .query(`SELECT ${r.id}, ${r.pw} FROM dbo.${r.table} WHERE ${r.id} = @id`);
        const row = result.recordset[0];
        if (!row || !verifyPassword(row[r.pw], current)) return fail(res, 400, 'Mevcut şifreniz hatalı!');
        await pool.request()
            .input('id', sql.Int, row[r.id])
            .input('pw', sql.NVarChar(255), hashPassword(next))
            .query(`UPDATE dbo.${r.table} SET ${r.pw} = @pw WHERE ${r.id} = @id`);
        res.json({ success: true, message: 'Şifreniz başarıyla güncellendi!' });
    }

    app.post('/api/user/change-password', async (req, res) => {
        try { await changePassword(res, 'user', req.auth?.user?.id || req.body.userId, req.body.oldPassword, req.body.newPassword); }
        catch (err) { console.error('❌ Şifre değiştirme hatası:', err.message); fail(res, 500, 'Şifre güncellenemedi.'); }
    });

    app.put('/api/seller/profile/change-password', async (req, res) => {
        try { await changePassword(res, 'seller', req.auth?.seller?.id || req.body.sellerId, req.body.currentPassword, req.body.newPassword); }
        catch (err) { console.error('❌ Satıcı şifre değiştirme hatası:', err.message); fail(res, 500, 'Şifre güncellenemedi.'); }
    });

    // ===== YÖNETİCİ: bekleyen mağaza başvuruları =====
    app.get('/api/admin/seller-applications', async (req, res) => {
        try {
            const pool = await getPool();
            const result = await pool.request().query(
                'SELECT SellerID, StoreName, Username, Email, PhoneNumber, City, TaxNumber FROM Sellers WHERE ISNULL(IsActive, 0) = 0 ORDER BY SellerID DESC'
            );
            res.json({ success: true, applications: result.recordset });
        } catch (err) {
            console.error('❌ Başvuru listesi hatası:', err.message);
            fail(res, 500, 'Başvurular alınamadı.');
        }
    });

    app.put('/api/admin/seller-applications/:id/approve', async (req, res) => {
        try {
            const pool = await getPool();
            await pool.request()
                .input('id', sql.Int, parseInt(req.params.id, 10) || 0)
                .query('UPDATE Sellers SET IsActive = 1 WHERE SellerID = @id');
            res.json({ success: true });
        } catch (err) {
            console.error('❌ Başvuru onay hatası:', err.message);
            fail(res, 500, 'Başvuru onaylanamadı.');
        }
    });
}

module.exports = { registerAuthRoutes, runMigrations, hashPassword, verifyPassword, stripSecrets };
