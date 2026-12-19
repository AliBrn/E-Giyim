// =====================================================================
//  Katalog modülü: ana sayfadaki ürün listesi
//  GET /api/catalog         → filtreli, sıralı, sayfalı ürünler + toplam sayı
//  GET /api/catalog/facets  → filtre paneli için kategori/renk sayıları ve fiyat aralığı
//  Tüm sorgular parametrelidir (SQL injection'a kapalı).
//  Products tablosundaki isteğe bağlı sütunlar (Gender, Color, Brand, Tags, Etiketler)
//  açılışta tespit edilir; olmayan sütun sorguya eklenmez.
// =====================================================================

let columnCache = null;
async function productColumns(pool) {
    if (columnCache) return columnCache;
    const r = await pool.request().query(
        "SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME = 'Products'"
    );
    columnCache = new Set(r.recordset.map((c) => c.COLUMN_NAME));
    return columnCache;
}

const GENDERS = {
    kadin: ['Women', 'Girls'],
    erkek: ['Men', 'Boys'],
    cocuk: ['Boys', 'Girls'],
    unisex: ['Unisex'],
};

const SORTS = {
    onerilen: 'P.Rating DESC, P.ReviewCount DESC, P.ProductID DESC',
    yeni: 'P.ProductID DESC',
    artan: 'P.Price ASC, P.ProductID DESC',
    azalan: 'P.Price DESC, P.ProductID DESC',
    puan: 'P.Rating DESC, P.ProductID DESC',
    yorum: 'P.ReviewCount DESC, P.ProductID DESC',
};

const list = (v, max = 12) =>
    String(v || '')
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
        .slice(0, max);

// Aramada Türkçe kelimeleri İngilizce veriye eşler (anahtarlar Türkçe karaktersiz, küçük harf)
const trNorm = (w) => String(w).toLocaleLowerCase('tr-TR')
    .replace(/ç/g, 'c').replace(/ğ/g, 'g').replace(/ı/g, 'i').replace(/ö/g, 'o').replace(/ş/g, 's').replace(/ü/g, 'u');
const S = (tur, ...degerler) => ({ tur, degerler });
const ARAMA_SOZLUK = {
    mavi: S('renk', 'Blue', 'Navy Blue', 'Turquoise Blue', 'Teal'), lacivert: S('renk', 'Navy Blue'),
    siyah: S('renk', 'Black'), beyaz: S('renk', 'White', 'Off White'), kirmizi: S('renk', 'Red', 'Maroon'),
    bordo: S('renk', 'Maroon', 'Burgundy'), yesil: S('renk', 'Green', 'Olive', 'Sea Green', 'Lime Green', 'Fluorescent Green'),
    haki: S('renk', 'Olive', 'Khaki'), sari: S('renk', 'Yellow', 'Mustard'), hardal: S('renk', 'Mustard'),
    gri: S('renk', 'Grey', 'Grey Melange', 'Charcoal', 'Steel'), kahverengi: S('renk', 'Brown', 'Coffee Brown', 'Tan'),
    kahve: S('renk', 'Brown', 'Coffee Brown'), pembe: S('renk', 'Pink', 'Rose', 'Peach'), mor: S('renk', 'Purple', 'Lavender', 'Magenta'),
    lila: S('renk', 'Lavender'), turuncu: S('renk', 'Orange', 'Rust'), bej: S('renk', 'Beige', 'Khaki', 'Skin', 'Nude'),
    krem: S('renk', 'Cream', 'Off White'), altin: S('renk', 'Gold'), gumus: S('renk', 'Silver'),
    gomlek: S('kategori', 'Shirts'), gomlekler: S('kategori', 'Shirts'),
    tisort: S('kategori', 'Tshirts'), tshirt: S('kategori', 'Tshirts'), tisortler: S('kategori', 'Tshirts'),
    kot: S('kategori', 'Jeans'), jean: S('kategori', 'Jeans'), pantolon: S('kategori', 'Trousers', 'Jeans', 'Track Pants'),
    elbise: S('kategori', 'Dresses'), elbiseler: S('kategori', 'Dresses'), etek: S('kategori', 'Skirts'),
    sort: S('kategori', 'Shorts'), ceket: S('kategori', 'Jackets', 'Blazers'), mont: S('kategori', 'Jackets'),
    blazer: S('kategori', 'Blazers'), kazak: S('kategori', 'Sweaters'), hirka: S('kategori', 'Sweaters'),
    sweatshirt: S('kategori', 'Sweatshirts'), sweat: S('kategori', 'Sweatshirts'), tayt: S('kategori', 'Leggings'),
    esofman: S('kategori', 'Track Pants', 'Tracksuits'), bluz: S('kategori', 'Tops'), ust: S('kategori', 'Tops'),
    tunik: S('kategori', 'Tunics', 'Kurtas'), yelek: S('kategori', 'Waistcoat'),
    erkek: S('cinsiyet', 'Men', 'Boys'), kadin: S('cinsiyet', 'Women', 'Girls'), cocuk: S('cinsiyet', 'Boys', 'Girls'),
};

const SATICI_AKTIF = '(P.SellerID IS NULL OR NOT EXISTS (SELECT 1 FROM Sellers SX WHERE SX.SellerID = P.SellerID AND ISNULL(SX.IsActive, 1) = 0))';

// Filtreleri WHERE cümlesine çevirir; parametreleri request'e ekler.
function buildWhere(req, sql, cols, q, { skip = [] } = {}) {
    // Askıya alınan / onaylanmamış mağazaların ürünleri listelenmez
    const where = ['ISNULL(P.IsActive, 1) = 1', SATICI_AKTIF];
    let n = 0;
    const param = (type, value) => {
        // "p1, p2..." KULLANMA: Windows ODBC sürücüsü kendi parametrelerine @P1, @P2 adını veriyor
        // ve SQL Server büyük/küçük harf ayırmadığı için "@p1 zaten tanımlı" hatası çıkıyor.
        const name = `fv${n++}`;
        req.input(name, type, value);
        return `@${name}`;
    };

    // Cinsiyet
    const genders = GENDERS[q.cinsiyet];
    if (genders && !skip.includes('cinsiyet')) {
        if (cols.has('Gender')) {
            where.push(`P.Gender IN (${genders.map((g) => param(sql.NVarChar(20), g)).join(', ')})`);
        } else if (cols.has('Tags')) {
            where.push(`(${genders.map((g) => `P.Tags LIKE ${param(sql.NVarChar(40), `%${g}%`)}`).join(' OR ')})`);
        }
    }

    // Kategori (veritabanındaki İngilizce değer: Shirts, Jeans ...)
    const cats = list(q.kategori);
    if (cats.length && !skip.includes('kategori')) {
        where.push(`P.Category IN (${cats.map((c) => param(sql.NVarChar(60), c)).join(', ')})`);
    }

    // Renk
    const colors = list(q.renk);
    if (colors.length && cols.has('Color') && !skip.includes('renk')) {
        where.push(`P.Color IN (${colors.map((c) => param(sql.NVarChar(40), c)).join(', ')})`);
    }

    // Fiyat
    const min = parseFloat(q.min);
    const max = parseFloat(q.max);
    if (Number.isFinite(min) && min > 0) where.push(`P.Price >= ${param(sql.Decimal(18, 2), min)}`);
    if (Number.isFinite(max) && max > 0) where.push(`P.Price <= ${param(sql.Decimal(18, 2), max)}`);

    // Hızlı teslimat
    if (q.hizli === '1') where.push('P.FastDelivery = 1');

    // Arama: kelimelerin hepsi ad / kategori / marka / etiketlerde geçmeli
    const words = String(q.q || '').trim().split(/\s+/).filter(Boolean).slice(0, 6);
    const searchCols = ['P.ProductName', 'P.Category']
        .concat(cols.has('Brand') ? ['P.Brand'] : [])
        .concat(cols.has('Color') ? ['P.Color'] : [])
        .concat(cols.has('Tags') ? ['P.Tags'] : [])
        .concat(cols.has('Etiketler') ? ['P.Etiketler'] : []);
    words.forEach((w) => {
        const p = param(sql.NVarChar(80), `%${w.slice(0, 40)}%`);
        const kosul = searchCols.map((c) => `${c} LIKE ${p}`);
        // Türkçe kelime → veritabanındaki İngilizce değer ("mavi gömlek" → Blue + Shirts)
        const es = ARAMA_SOZLUK[trNorm(w)];
        if (es) {
            const kolon = { renk: 'Color', kategori: 'Category', cinsiyet: 'Gender' }[es.tur];
            if (cols.has(kolon) || kolon === 'Category') {
                kosul.push(`P.${kolon} IN (${es.degerler.map((v) => param(sql.NVarChar(60), v)).join(', ')})`);
            }
        }
        where.push(`(${kosul.join(' OR ')})`);
    });

    return where.join(' AND ');
}

function registerCatalogRoutes(app, sql, getPool) {
    // ---------- Ürün listesi ----------
    app.get('/api/catalog', async (req, res) => {
        try {
            const pool = await getPool();
            const cols = await productColumns(pool);
            const page = Math.max(1, parseInt(req.query.sayfa, 10) || 1);
            const limit = Math.min(60, Math.max(1, parseInt(req.query.limit, 10) || 24));
            const order = SORTS[req.query.sirala] || SORTS.onerilen;

            const extra = ['Gender', 'Color', 'Brand', 'Season', 'Usage', 'Tags']
                .filter((c) => cols.has(c))
                .map((c) => `P.${c}`);

            const countReq = pool.request();
            const countWhere = buildWhere(countReq, sql, cols, req.query);
            const total = (await countReq.query(`SELECT COUNT(*) AS c FROM Products P WHERE ${countWhere}`)).recordset[0].c;

            const listReq = pool.request();
            const where = buildWhere(listReq, sql, cols, req.query);
            listReq.input('offset', sql.Int, (page - 1) * limit);
            listReq.input('limit', sql.Int, limit);
            const rows = await listReq.query(`
                SELECT P.ProductID, P.ProductName, P.Price, P.ImageURL, P.Category,
                       P.Rating, P.ReviewCount, P.Stock, P.FastDelivery
                       ${extra.length ? ', ' + extra.join(', ') : ''},
                       ISNULL(S.StoreName, 'E-GİYİM') AS SellerName
                FROM Products P
                LEFT JOIN Sellers S ON P.SellerID = S.SellerID
                WHERE ${where}
                ORDER BY ${order}
                OFFSET @offset ROWS FETCH NEXT @limit ROWS ONLY
            `);

            res.json({ items: rows.recordset, total, page, pages: Math.ceil(total / limit) });
        } catch (err) {
            console.error('❌ Katalog hatası:', err.message);
            res.status(500).json({ error: 'Ürünler alınamadı.' });
        }
    });

    // ---------- Ürün detayı + benzer ürünler ----------
    // ImageVector (yapay zeka vektörü) ve LLM_Context gibi büyük alanlar gönderilmez → sayfa hızlı açılır.
    app.get('/api/catalog/product/:id', async (req, res) => {
        const id = parseInt(req.params.id, 10);
        if (!Number.isInteger(id)) return res.status(400).json({ error: 'Geçersiz ürün.' });
        try {
            const pool = await getPool();
            const cols = await productColumns(pool);
            const skip = new Set(['ImageVector', 'LLM_Context']);
            const select = [...cols].filter((c) => !skip.has(c)).map((c) => `P.[${c}]`).join(', ');

            const r = await pool.request().input('id', sql.Int, id).query(`
                SELECT ${select}, ISNULL(S.StoreName, 'E-GİYİM') AS SellerName, S.City AS SellerCity
                FROM Products P LEFT JOIN Sellers S ON P.SellerID = S.SellerID
                WHERE P.ProductID = @id AND ${SATICI_AKTIF}
            `);
            const product = r.recordset[0];
            if (!product) return res.status(404).json({ error: 'Ürün bulunamadı.' });

            // Benzer ürünler: aynı kategori (+ varsa aynı cinsiyet), puana göre
            const simReq = pool.request()
                .input('id', sql.Int, id)
                .input('cat', sql.NVarChar(60), product.Category || '');
            let genderSql = '';
            if (cols.has('Gender') && product.Gender) {
                simReq.input('g', sql.NVarChar(20), product.Gender);
                genderSql = 'AND P.Gender = @g';
            }
            const extra = ['Brand', 'Color', 'Gender'].filter((c) => cols.has(c)).map((c) => `, P.${c}`).join('');
            const similar = (await simReq.query(`
                SELECT TOP 8 P.ProductID, P.ProductName, P.Price, P.ImageURL, P.Category, P.Rating, P.ReviewCount,
                       P.Stock, P.FastDelivery ${extra}, ISNULL(S.StoreName, 'E-GİYİM') AS SellerName
                FROM Products P LEFT JOIN Sellers S ON P.SellerID = S.SellerID
                WHERE P.ProductID <> @id AND P.Category = @cat ${genderSql} AND ISNULL(P.IsActive, 1) = 1 AND ${SATICI_AKTIF}
                ORDER BY P.Rating DESC, P.ReviewCount DESC
            `)).recordset;

            res.json({ product, similar });
        } catch (err) {
            console.error('❌ Ürün detay hatası:', err.message);
            res.status(500).json({ error: 'Ürün bilgisi alınamadı.' });
        }
    });

    // ---------- Filtre paneli verileri ----------
    app.get('/api/catalog/facets', async (req, res) => {
        try {
            const pool = await getPool();
            const cols = await productColumns(pool);

            // Kategori sayıları: kategori filtresi hariç diğer filtrelere göre
            const catReq = pool.request();
            const catWhere = buildWhere(catReq, sql, cols, req.query, { skip: ['kategori'] });
            const categories = (await catReq.query(`
                SELECT TOP 40 P.Category AS value, COUNT(*) AS count, MAX(P.ImageURL) AS image
                FROM Products P WHERE ${catWhere} AND P.Category IS NOT NULL
                GROUP BY P.Category ORDER BY COUNT(*) DESC
            `)).recordset;

            // Renk sayıları
            let colors = [];
            if (cols.has('Color')) {
                const colReq = pool.request();
                const colWhere = buildWhere(colReq, sql, cols, req.query, { skip: ['renk'] });
                colors = (await colReq.query(`
                    SELECT TOP 24 P.Color AS value, COUNT(*) AS count
                    FROM Products P WHERE ${colWhere} AND P.Color IS NOT NULL AND P.Color <> ''
                    GROUP BY P.Color ORDER BY COUNT(*) DESC
                `)).recordset;
            }

            // Fiyat aralığı (tüm aktif ürünler)
            const price = (await pool.request().query(
                'SELECT MIN(Price) AS min, MAX(Price) AS max FROM Products WHERE ISNULL(IsActive, 1) = 1'
            )).recordset[0];

            res.json({ categories, colors, price });
        } catch (err) {
            console.error('❌ Filtre verisi hatası:', err.message);
            res.status(500).json({ error: 'Filtreler alınamadı.' });
        }
    });
}

module.exports = { registerCatalogRoutes };
