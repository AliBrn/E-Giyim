// =====================================================================
//  Veritabanı hızlandırma (bir kez çalıştırılır, tekrar çalıştırmak zararsızdır)
//   1. Büyük sütunları (ImageVector, LLM_Context...) satır dışına taşır: ürün listesi okunurken
//      her satırla birlikte ~5-10 KB'lık parmak izi verisi artık taşınmaz.
//   2. Kategori, cinsiyet, puan, fiyat ve kullanıcı tablolarına indeks ekler.
//   Hiçbir veri silinmez ya da değiştirilmez. Başında ve sonunda örnek sorgu süresini ölçer.
//   Çalıştırma: npm run db:hizlandir  (ya da: cd Backend && node db_hizlandir.js)
// =====================================================================
const { sql, ayarlar } = require('./db');

const db = ayarlar(undefined, { requestTimeout: 600000 });

async function olc(pool, etiket) {
    // Ana sayfanın varsayılan sorgusu: toplam sayı + puana göre ilk 24 ürün
    const sureler = [];
    for (let i = 0; i < 3; i++) {
        const bas = process.hrtime.bigint();
        await pool.request().query('SELECT COUNT(*) AS c FROM Products P WHERE ISNULL(P.IsActive, 1) = 1');
        await pool.request().query(`SELECT P.ProductID, P.ProductName, P.Price, P.ImageURL, P.Category, P.Rating
            FROM Products P WHERE ISNULL(P.IsActive, 1) = 1
            ORDER BY P.Rating DESC, P.ReviewCount DESC, P.ProductID DESC OFFSET 0 ROWS FETCH NEXT 24 ROWS ONLY`);
        await pool.request().query(`SELECT COUNT(*) AS c FROM Products P WHERE ISNULL(P.IsActive, 1) = 1 AND P.Category = N'Dresses'`);
        sureler.push(Number(process.hrtime.bigint() - bas) / 1e6);
    }
    const sayfa = (await pool.request().query(`
        SELECT SUM(in_row_data_page_count) AS s FROM sys.dm_db_partition_stats
        WHERE object_id = OBJECT_ID('Products') AND index_id IN (0, 1)`)).recordset[0].s;
    console.log(`  ${etiket}: örnek sorgular ${Math.min(...sureler).toFixed(0)} ms | ürün tablosu ${((sayfa * 8) / 1024).toFixed(1)} MB`);
}

async function kolonlar(pool, tablo) {
    const r = await pool.request().input('t', sql.NVarChar(128), tablo).query(`
        SELECT COLUMN_NAME AS ad, DATA_TYPE AS tip, CHARACTER_MAXIMUM_LENGTH AS uz
        FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME = @t`);
    return new Map(r.recordset.map((c) => [c.ad, c]));
}

// Anahtar olabilir mi? (nvarchar(max), text gibi tipler indeks anahtarı olamaz)
const anahtarOlur = (c) => c && !['text', 'ntext', 'image', 'xml'].includes(c.tip) && !(c.uz === -1 || c.uz > 450);
const dahilOlur = (c) => c && !['text', 'ntext', 'image', 'xml'].includes(c.tip) && c.uz !== -1;

async function indeks(pool, tablo, ad, anahtar, dahil = []) {
    const k = await kolonlar(pool, tablo);
    if (!k.size) return;
    const anahtarAdlari = anahtar.map((a) => a.split(' ')[0]);
    if (!anahtarAdlari.every((a) => anahtarOlur(k.get(a)))) {
        console.log(`  - ${tablo}.${ad} atlandı (sütun yok ya da indekslenemiyor)`);
        return;
    }
    const var_ = await pool.request().input('a', sql.NVarChar(128), ad).input('t', sql.NVarChar(128), tablo)
        .query('SELECT 1 FROM sys.indexes WHERE name = @a AND object_id = OBJECT_ID(@t)');
    if (var_.recordset.length) { console.log(`  = ${tablo}.${ad} zaten var`); return; }
    const inc = dahil.filter((d) => dahilOlur(k.get(d)) && !anahtarAdlari.includes(d));
    await pool.request().query(`CREATE NONCLUSTERED INDEX [${ad}] ON [${tablo}] (${anahtar.map((a) => a.replace(/^(\w+)/, '[$1]')).join(', ')})
        ${inc.length ? `INCLUDE (${inc.map((d) => `[${d}]`).join(', ')})` : ''}`);
    console.log(`  + ${tablo}.${ad} eklendi`);
}

(async () => {
    const pool = await sql.connect(db);
    console.log('Veritabanına bağlanıldı.\n\nÖNCE');
    await olc(pool, 'Önce');

    // ---------- 1. Büyük sütunları satır dışına taşı ----------
    console.log('\n1) Büyük sütunlar satır dışına taşınıyor...');
    const pk = await kolonlar(pool, 'Products');
    const buyukler = [...pk.values()].filter((c) => c.uz === -1).map((c) => c.ad);
    const ayar = (await pool.request().query(
        "SELECT large_value_types_out_of_row AS d FROM sys.tables WHERE name = 'Products'")).recordset[0].d;
    if (!ayar) {
        await pool.request().query("EXEC sp_tableoption 'Products', 'large value types out of row', 1");
        const { recordset: [{ mn, mx }] } = await pool.request().query('SELECT MIN(ProductID) AS mn, MAX(ProductID) AS mx FROM Products');
        for (const kol of buyukler) {
            for (let a = mn - 1; a < mx; a += 2000) {
                await pool.request().input('a', sql.Int, a).input('b', sql.Int, a + 2000).query(
                    `UPDATE Products SET [${kol}] = [${kol}] WHERE ProductID > @a AND ProductID <= @b AND [${kol}] IS NOT NULL`);
            }
            console.log(`  ${kol} taşındı`);
        }
        await pool.request().query('ALTER TABLE Products REBUILD');
        console.log('  Tablo sıkıştırıldı.');
    } else {
        console.log('  Zaten yapılmış.');
    }

    // ---------- 2. İndeksler ----------
    console.log('\n2) İndeksler ekleniyor...');
    const liste = ['ProductName', 'Price', 'ImageURL', 'Rating', 'ReviewCount', 'Stock', 'IsActive', 'Gender', 'Color', 'Category', 'SellerID', 'FastDelivery'];
    await indeks(pool, 'Products', 'IX_Products_Kategori', ['Category', 'Gender'], liste);
    await indeks(pool, 'Products', 'IX_Products_Cinsiyet', ['Gender', 'Category'], liste);
    await indeks(pool, 'Products', 'IX_Products_Puan', ['Rating DESC', 'ReviewCount DESC', 'ProductID DESC'], liste);
    await indeks(pool, 'Products', 'IX_Products_Fiyat', ['Price'], ['Category', 'Gender', 'IsActive', 'Stock', 'Rating']);
    await indeks(pool, 'Products', 'IX_Products_Satici', ['SellerID'], ['IsActive', 'Stock', 'Price']);
    await indeks(pool, 'Cart', 'IX_Cart_Kullanici', ['UserID'], ['ProductID', 'Quantity']);
    await indeks(pool, 'Favorites', 'IX_Favorites_Kullanici', ['UserID'], ['ProductID']);
    await indeks(pool, 'Orders', 'IX_Orders_Kullanici', ['UserID'], ['OrderDate', 'TotalAmount']);
    await indeks(pool, 'OrderDetails', 'IX_OrderDetails_Siparis', ['OrderID'], ['ProductID', 'Quantity', 'ItemStatus']);
    await indeks(pool, 'OrderDetails', 'IX_OrderDetails_Urun', ['ProductID'], ['OrderID', 'Quantity', 'ItemStatus']);
    await indeks(pool, 'Reviews', 'IX_Reviews_Urun', ['ProductID']);
    await indeks(pool, 'Questions', 'IX_Questions_Urun', ['ProductID']);
    await pool.request().query('UPDATE STATISTICS Products');

    console.log('\nSONRA');
    await olc(pool, 'Sonra');
    console.log('\nTAMAM. Backend açıksa yeniden başlatmana gerek yok.');
    await pool.close();
})().catch((e) => {
    console.error('\nHATA:', e.message);
    console.error('Hiçbir veri kaybolmadı. Bu mesajın ekran görüntüsünü gönder.');
    process.exit(1);
});
