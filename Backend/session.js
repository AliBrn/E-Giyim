// =====================================================================
//  Oturum yönetimi (çerez tabanlı)
//  - Girişte sunucu imzalı bir oturum çerezi verir (HttpOnly: JavaScript okuyamaz).
//  - Her rolün kendi çerezi vardır: eg_user, eg_seller, eg_admin.
//  - "Beni hatırla" işaretliyse çerez 30 gün, değilse tarayıcı kapanana kadar (en çok 12 saat) geçerlidir.
//  - Erişim kontrolü: korumalı endpoint'ler doğru rolde oturum ister; isteğin userId / sellerId
//    değeri oturumdaki kişiyle aynı olmalıdır (başkasının sepetine/siparişine erişilemez).
// =====================================================================
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

// ---------- Gizli anahtar ----------
// SESSION_SECRET ortam değişkeni yoksa bir kez üretilip .session-secret dosyasına yazılır
// (böylece sunucu yeniden başlasa da oturumlar geçerli kalır). Bu dosya git'e eklenmez.
function loadSecret() {
    if (process.env.SESSION_SECRET) return process.env.SESSION_SECRET;
    const file = path.join(__dirname, '.session-secret');
    try {
        const s = fs.readFileSync(file, 'utf8').trim();
        if (s.length >= 32) return s;
    } catch { /* yok */ }
    const s = crypto.randomBytes(48).toString('hex');
    try { fs.writeFileSync(file, s, { mode: 0o600 }); } catch (e) { console.warn('⚠️ Oturum anahtarı dosyaya yazılamadı:', e.message); }
    return s;
}
const SECRET = loadSecret();

const ROLES = ['user', 'seller', 'admin'];
const COOKIE = (role) => `eg_${role}`;
const SHORT = 12 * 60 * 60;        // 12 saat
const LONG = 30 * 24 * 60 * 60;    // 30 gün
const SECURE = process.env.COOKIE_SECURE === '1';

const b64 = (s) => Buffer.from(s).toString('base64url');
const sign = (data) => crypto.createHmac('sha256', SECRET).update(data).digest('base64url');

function createToken(role, id, ttl) {
    const payload = b64(JSON.stringify({ r: role, i: Number(id), e: Math.floor(Date.now() / 1000) + ttl }));
    return `${payload}.${sign(payload)}`;
}

function readToken(token, role) {
    if (typeof token !== 'string' || !token.includes('.')) return null;
    const [payload, sig] = token.split('.');
    const expected = sign(payload);
    const a = Buffer.from(sig || '');
    const b = Buffer.from(expected);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
    try {
        const data = JSON.parse(Buffer.from(payload, 'base64url').toString());
        if (data.r !== role || !Number.isInteger(data.i) || data.e < Date.now() / 1000) return null;
        return { id: data.i, exp: data.e };
    } catch {
        return null;
    }
}

function parseCookies(header) {
    const out = {};
    String(header || '').split(';').forEach((part) => {
        const i = part.indexOf('=');
        if (i > 0) out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim());
    });
    return out;
}

function cookieString(name, value, maxAge) {
    const parts = [`${name}=${encodeURIComponent(value)}`, 'Path=/', 'HttpOnly', 'SameSite=Lax'];
    if (maxAge !== undefined) parts.push(`Max-Age=${maxAge}`);
    if (SECURE) parts.push('Secure');
    return parts.join('; ');
}

function appendCookie(res, value) {
    const prev = res.getHeader('Set-Cookie');
    res.setHeader('Set-Cookie', prev ? [].concat(prev, value) : value);
}

// Girişte çağrılır
function startSession(res, role, id, remember) {
    const ttl = remember ? LONG : SHORT;
    appendCookie(res, cookieString(COOKIE(role), createToken(role, id, ttl), remember ? LONG : undefined));
}

function endSession(res, role) {
    appendCookie(res, cookieString(COOKIE(role), '', 0));
}

// ---------- Her istekte oturumları oku ----------
function sessionMiddleware(req, res, next) {
    const cookies = parseCookies(req.headers.cookie);
    req.auth = {};
    ROLES.forEach((role) => {
        const s = readToken(cookies[COOKIE(role)], role);
        if (s) req.auth[role] = s;
    });
    next();
}

// ---------- Erişim kuralları ----------
// Herkese açık endpoint'ler
const PUBLIC = [
    /^\/api\/(login|register|seller-login|seller-register|admin-login|logout)$/,
    /^\/api\/password-reset(\/verify)?$/,
    /^\/api\/auth\/me$/,
    /^\/api\/catalog(\/.*)?$/,
    /^\/api\/ai\//,
];
const PUBLIC_GET = [
    /^\/api\/products(\/\d+)?$/,
    /^\/api\/search$/,
    /^\/api\/(reviews|questions)\/\d+$/,
];

// Hangi yol hangi rolü ister + yoldaki kimlik numarası
const RULES = [
    { re: /^\/api\/admin\//, role: 'admin' },
    { re: /^\/api\/seller\/(stats|overview|products|filter-options|orders|questions|product-reviews|analytics|profile)\/(\d+)(\/insights)?$/, role: 'seller', idGroup: 2 },
    { re: /^\/api\/seller\//, role: 'seller' },
    { re: /^\/api\/(favorites|cart|orders)\/(\d+)$/, role: 'user', idGroup: 2 },
    { re: /^\/api\/(favorites|cart|orders|user)\//, role: 'user' },
    { re: /^\/api\/(reviews|questions)\/add$/, role: 'user' },
    { re: /^\/api\/coupons/, role: 'user' },
];

function accessControl(req, res, next) {
    const p = req.path;
    if (!p.startsWith('/api/') || req.method === 'OPTIONS') return next();
    if (PUBLIC.some((re) => re.test(p))) return next();
    if (req.method === 'GET' && PUBLIC_GET.some((re) => re.test(p))) return next();

    const rule = RULES.find((r) => r.re.test(p));
    if (!rule) return next(); // tanımsız yollar eskisi gibi davranır

    const session = req.auth[rule.role];
    if (!session) {
        return res.status(401).json({ success: false, code: 'NO_SESSION', message: 'Oturumunuzun süresi doldu. Lütfen tekrar giriş yapın.' });
    }

    // İstekteki kimlik oturumdaki kişiyle aynı olmalı
    const ids = [];
    if (rule.idGroup) ids.push(p.match(rule.re)[rule.idGroup]);
    const field = rule.role === 'seller' ? 'sellerId' : rule.role === 'user' ? 'userId' : null;
    if (field) {
        if (req.body && req.body[field] !== undefined) ids.push(req.body[field]);
        if (req.query && req.query[field] !== undefined) ids.push(req.query[field]);
    }
    if (ids.some((v) => Number(v) !== session.id)) {
        return res.status(403).json({ success: false, code: 'FORBIDDEN', message: 'Bu işlem için yetkiniz yok.' });
    }
    next();
}

// ---------- Oturum endpoint'leri ----------
function registerSessionRoutes(app, sql, getPool, stripSecrets) {
    const TABLE = { user: ['Users', 'UserID'], seller: ['Sellers', 'SellerID'], admin: ['Admins', 'AdminID'] };

    // Oturum hâlâ geçerli mi? Geçerliyse güncel kullanıcı bilgisini döner.
    app.get('/api/auth/me', async (req, res) => {
        const role = req.query.role;
        if (!TABLE[role]) return res.status(400).json({ success: false, message: 'Geçersiz rol.' });
        const s = req.auth[role];
        if (!s) return res.status(401).json({ success: false, code: 'NO_SESSION' });
        try {
            const [table, idCol] = TABLE[role];
            const pool = await getPool();
            const r = await pool.request().input('id', sql.Int, s.id)
                .query(`SELECT * FROM dbo.${table} WHERE ${idCol} = @id`);
            const row = r.recordset[0];
            if (!row || row.IsActive === false) {
                endSession(res, role);
                return res.status(401).json({ success: false, code: 'NO_SESSION' });
            }
            res.json({ success: true, [role]: stripSecrets(row) });
        } catch (err) {
            console.error('❌ Oturum kontrol hatası:', err.message);
            res.status(500).json({ success: false });
        }
    });

    app.post('/api/logout', (req, res) => {
        const role = req.body && req.body.role;
        (ROLES.includes(role) ? [role] : ROLES).forEach((r) => endSession(res, r));
        res.json({ success: true });
    });
}

module.exports = { sessionMiddleware, accessControl, startSession, endSession, registerSessionRoutes };
