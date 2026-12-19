// =====================================================================
//  Veritabanını GitHub'a konabilecek şekilde dışa aktarır (bir kez, kendi bilgisayarında)
//    npm run db:disa-aktar        (ya da: cd Backend && node scripts/db-disa-aktar.js)
//
//  Yazılanlar (database/ klasörü):
//    sema.sql                     → tüm tabloların yapısı: sütunlar, anahtarlar, indeksler
//    veri/<Tablo>.jsonl.gz        → katalog verisi: 14 katalog mağazası (şifresiz), ürünleri, kuponlar
//    veri/gorsel_vektorler.bin.gz → ürünlerin CLIP görsel vektörleri (float16, sıkıştırılmış)
//
//  Kişisel veri DIŞA AKTARILMAZ: kullanıcılar, gerçek/test satıcı hesapları, yöneticiler, siparişler, sepet, favori,
//  yorum ve sorular boş tablo olarak kurulur; örnek hesaplar Docker'da demo_veri.js ile oluşturulur.
// =====================================================================
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const { sql, ayarlar } = require('../db');

const HEDEF = path.join(__dirname, '..', '..', 'database');
const VERI = path.join(HEDEF, 'veri');

// İçinde kişisel/işlem verisi olan tablolar: sadece yapısı aktarılır
const KISISEL = /^(Users|Admins|Orders|OrderDetails|Cart|Favorites|Reviews|Questions|CouponUsage\w*|Sessions?|Wallet\w*|Notifications?|PasswordReset\w*)$/i;
// Test sırasında oluşan kuponlar
const TEST_KUPON = `(Code LIKE 'TEST%' OR Code LIKE 'MIN[0-9]%' OR Code LIKE 'T[0-9][0-9][0-9][0-9][0-9][0-9][0-9]')`;

const q = (ad) => `[${String(ad).replace(/]/g, ']]')}]`;

function tipYaz(c) {
    const t = c.tip.toLowerCase();
    if (['nvarchar', 'nchar'].includes(t)) return `${t}(${c.max_length === -1 ? 'MAX' : c.max_length / 2})`;
    if (['varchar', 'char', 'varbinary', 'binary'].includes(t)) return `${t}(${c.max_length === -1 ? 'MAX' : c.max_length})`;
    if (['decimal', 'numeric'].includes(t)) return `${t}(${c.precision}, ${c.scale})`;
    if (['datetime2', 'time', 'datetimeoffset'].includes(t)) return `${t}(${c.scale})`;
    return t;
}

async function semaOlustur(pool) {
    const tablolar = (await pool.request().query(`
        SELECT t.object_id AS id, t.name AS ad FROM sys.tables t
        WHERE t.is_ms_shipped = 0 AND SCHEMA_NAME(t.schema_id) = 'dbo' ORDER BY t.name`)).recordset;
    const kolon = (await pool.request().query(`
        SELECT c.object_id AS tablo, c.column_id, c.name AS ad, ty.name AS tip, c.max_length, c.precision, c.scale,
               c.is_nullable, c.is_identity, CAST(ic.seed_value AS BIGINT) AS seed, CAST(ic.increment_value AS BIGINT) AS artis,
               dc.definition AS varsayilan, dc.name AS varsayilan_ad, cc.definition AS hesap
        FROM sys.columns c
        JOIN sys.types ty ON ty.user_type_id = c.user_type_id
        LEFT JOIN sys.identity_columns ic ON ic.object_id = c.object_id AND ic.column_id = c.column_id
        LEFT JOIN sys.default_constraints dc ON dc.object_id = c.default_object_id
        LEFT JOIN sys.computed_columns cc ON cc.object_id = c.object_id AND cc.column_id = c.column_id
        ORDER BY c.object_id, c.column_id`)).recordset;
    const indeks = (await pool.request().query(`
        SELECT i.object_id AS tablo, i.name AS ad, i.type_desc AS tur, i.is_primary_key AS pk, i.is_unique AS tekil,
               i.is_unique_constraint AS tekil_kisit, i.filter_definition AS filtre,
               ic.key_ordinal AS sira, ic.is_included_column AS dahil, ic.is_descending_key AS azalan, c.name AS kolon
        FROM sys.indexes i
        JOIN sys.index_columns ic ON ic.object_id = i.object_id AND ic.index_id = i.index_id
        JOIN sys.columns c ON c.object_id = ic.object_id AND c.column_id = ic.column_id
        JOIN sys.tables t ON t.object_id = i.object_id
        WHERE i.type > 0 AND t.is_ms_shipped = 0
        ORDER BY i.object_id, i.index_id, ic.is_included_column, ic.key_ordinal, ic.index_column_id`)).recordset;
    const yabanci = (await pool.request().query(`
        SELECT fk.name AS ad, OBJECT_NAME(fk.parent_object_id) AS tablo, OBJECT_NAME(fk.referenced_object_id) AS hedef,
               pc.name AS kolon, rc.name AS hedef_kolon, fk.delete_referential_action_desc AS silme, fkc.constraint_column_id AS sira
        FROM sys.foreign_keys fk
        JOIN sys.foreign_key_columns fkc ON fkc.constraint_object_id = fk.object_id
        JOIN sys.columns pc ON pc.object_id = fkc.parent_object_id AND pc.column_id = fkc.parent_column_id
        JOIN sys.columns rc ON rc.object_id = fkc.referenced_object_id AND rc.column_id = fkc.referenced_column_id
        ORDER BY fk.name, fkc.constraint_column_id`)).recordset;
    const kontrol = (await pool.request().query(`
        SELECT cc.name AS ad, OBJECT_NAME(cc.parent_object_id) AS tablo, cc.definition AS tanim FROM sys.check_constraints cc`)).recordset;

    const parcalar = ['-- E-GİYİM veritabanı yapısı (Backend/scripts/db-disa-aktar.js ile üretildi)', 'SET QUOTED_IDENTIFIER ON;', 'GO'];
    const kolonlar = {};
    for (const t of tablolar) {
        const kl = kolon.filter((c) => c.tablo === t.id);
        kolonlar[t.ad] = kl.map((c) => ({ ad: c.ad, tip: c.tip.toLowerCase(), kimlik: c.is_identity, hesap: Boolean(c.hesap) }));
        const satirlar = kl.map((c) => {
            if (c.hesap) return `    ${q(c.ad)} AS ${c.hesap}`;
            let s = `    ${q(c.ad)} ${tipYaz(c)}`;
            if (c.is_identity) s += ` IDENTITY(${c.seed}, ${c.artis})`;
            s += c.is_nullable ? ' NULL' : ' NOT NULL';
            if (c.varsayilan) s += ` CONSTRAINT ${q(c.varsayilan_ad)} DEFAULT ${c.varsayilan}`;
            return s;
        });
        // Birincil anahtar ve tekil kısıtlar tablo tanımında
        const grup = new Map();
        for (const i of indeks.filter((x) => x.tablo === t.id)) {
            if (!grup.has(i.ad)) grup.set(i.ad, { ...i, kolonlar: [], dahiller: [] });
            const g = grup.get(i.ad);
            if (i.dahil) g.dahiller.push(q(i.kolon)); else g.kolonlar.push(q(i.kolon) + (i.azalan ? ' DESC' : ''));
        }
        for (const g of grup.values()) {
            if (g.pk) satirlar.push(`    CONSTRAINT ${q(g.ad)} PRIMARY KEY ${g.tur === 'CLUSTERED' ? 'CLUSTERED' : 'NONCLUSTERED'} (${g.kolonlar.join(', ')})`);
            else if (g.tekil_kisit) satirlar.push(`    CONSTRAINT ${q(g.ad)} UNIQUE (${g.kolonlar.join(', ')})`);
        }
        parcalar.push(`CREATE TABLE dbo.${q(t.ad)} (\n${satirlar.join(',\n')}\n);`, 'GO');
        for (const g of grup.values()) {
            if (g.pk || g.tekil_kisit) continue;
            const tur = g.tur === 'CLUSTERED' ? 'CLUSTERED' : 'NONCLUSTERED';
            let s = `CREATE ${g.tekil ? 'UNIQUE ' : ''}${tur} INDEX ${q(g.ad)} ON dbo.${q(t.ad)} (${g.kolonlar.join(', ')})`;
            if (g.dahiller.length) s += ` INCLUDE (${g.dahiller.join(', ')})`;
            if (g.filtre) s += ` WHERE ${g.filtre}`;
            parcalar.push(s + ';', 'GO');
        }
    }
    const fkGrup = new Map();
    for (const f of yabanci) {
        if (!fkGrup.has(f.ad)) fkGrup.set(f.ad, { ...f, k: [], h: [] });
        fkGrup.get(f.ad).k.push(q(f.kolon)); fkGrup.get(f.ad).h.push(q(f.hedef_kolon));
    }
    for (const f of fkGrup.values()) {
        const silme = f.silme && f.silme !== 'NO_ACTION' ? ` ON DELETE ${f.silme.replace('_', ' ')}` : '';
        parcalar.push(`ALTER TABLE dbo.${q(f.tablo)} ADD CONSTRAINT ${q(f.ad)} FOREIGN KEY (${f.k.join(', ')}) REFERENCES dbo.${q(f.hedef)} (${f.h.join(', ')})${silme};`, 'GO');
    }
    for (const c of kontrol) parcalar.push(`ALTER TABLE dbo.${q(c.tablo)} ADD CONSTRAINT ${q(c.ad)} CHECK ${c.tanim};`, 'GO');
    fs.writeFileSync(path.join(HEDEF, 'sema.sql'), parcalar.join('\n') + '\n', 'utf8');
    return { tablolar: tablolar.map((t) => t.ad), kolonlar };
}

async function tabloAktar(pool, tablo, kolonlar, where, degistir = {}) {
    const kl = kolonlar.filter((c) => !c.hesap && c.ad !== 'ImageVector');
    const dosya = path.join(VERI, `${tablo}.jsonl.gz`);
    const gz = zlib.createGzip({ level: 9 });
    const cikis = fs.createWriteStream(dosya);
    gz.pipe(cikis);
    gz.write(JSON.stringify({ kolonlar: kl.map((c) => ({ ad: c.ad, tip: c.tip, kimlik: c.kimlik })) }) + '\n');
    let n = 0;
    await new Promise((tamam, hata) => {
        const r = pool.request();
        r.stream = true;
        r.query(`SELECT ${kl.map((c) => q(c.ad)).join(', ')} FROM dbo.${q(tablo)}${where ? ` WHERE ${where}` : ''}`);
        r.on('row', (row) => {
            const dizi = kl.map((c) => {
                const v = c.ad in degistir ? degistir[c.ad] : row[c.ad];
                if (v instanceof Date) return v.toISOString();
                if (Buffer.isBuffer(v)) return { $b: v.toString('base64') };
                return v === undefined ? null : v;
            });
            gz.write(JSON.stringify(dizi) + '\n');
            n++;
        });
        r.on('error', hata);
        r.on('done', tamam);
    });
    gz.end();
    await new Promise((t) => cikis.on('finish', t));
    return n;
}

// float32 → float16 (IEEE 754 yarım duyarlık)
function f16(x) {
    const f = new Float32Array(1); const i = new Uint32Array(f.buffer);
    f[0] = x; const b = i[0];
    const isaret = (b >>> 16) & 0x8000; let us = ((b >>> 23) & 0xff) - 127 + 15; let m = b & 0x7fffff;
    if (us <= 0) { if (us < -10) return isaret; m = (m | 0x800000) >> (1 - us); return isaret | ((m + 0x1000) >> 13); }
    if (us >= 31) return isaret | 0x7c00;
    return isaret | ((us << 10) + ((m + 0x1000) >> 13)); // yuvarlama taşarsa üs bir artar
}

async function vektorAktar(pool, where) {
    const dosya = path.join(VERI, 'gorsel_vektorler.bin.gz');
    const gz = zlib.createGzip({ level: 9 });
    const cikis = fs.createWriteStream(dosya);
    gz.pipe(cikis);
    let n = 0, boyut = 0, son = 0;
    for (;;) {
        const r = await pool.request().input('son', sql.Int, son).query(`
            SELECT TOP 1000 ProductID AS id, ImageVector AS v FROM Products
            WHERE ImageVector IS NOT NULL AND ProductID > @son AND ${where} ORDER BY ProductID`);
        if (!r.recordset.length) break;
        for (const { id, v } of r.recordset) {
            son = id;
            let dizi; try { dizi = JSON.parse(v); } catch { continue; }
            if (!Array.isArray(dizi) || !dizi.length) continue;
            if (!boyut) { boyut = dizi.length; const bas = Buffer.alloc(8); bas.write('EGV1'); bas.writeUInt32LE(boyut, 4); gz.write(bas); }
            if (dizi.length !== boyut) continue;
            const b = Buffer.alloc(4 + boyut * 2);
            b.writeInt32LE(id, 0);
            dizi.forEach((x, k) => b.writeUInt16LE(f16(Number(x)), 4 + k * 2));
            gz.write(b);
            n++;
        }
    }
    gz.end();
    await new Promise((t) => cikis.on('finish', t));
    return { n, boyut };
}

(async () => {
    fs.mkdirSync(VERI, { recursive: true });
    const pool = await sql.connect(ayarlar(undefined, { requestTimeout: 600000 }));
    console.log('📐 Tablo yapısı okunuyor...');
    const { tablolar, kolonlar } = await semaOlustur(pool);
    console.log(`   ${tablolar.length} tablo → database/sema.sql`);
    const ozet = [];
    // Katalog mağazaları: veri setiyle gelen, her biri yüzlerce ürünü olan hayali mağazalar.
    // Test / demo / gerçek satıcı hesapları (birkaç ürünlü ya da ürünsüz) dışarıda kalır.
    const MAGAZA = `SellerID IN (SELECT SellerID FROM dbo.Products WHERE SellerID IS NOT NULL GROUP BY SellerID HAVING COUNT(*) >= 100)`;
    const KATALOG = `(SellerID IS NULL OR ${MAGAZA}) AND ProductName NOT LIKE 'TST%' AND ProductName NOT LIKE 'TEST%'`;
    for (const t of tablolar) {
        if (KISISEL.test(t)) { ozet.push([t, 'yalnızca yapı (kişisel veri)']); continue; }
        let where = null, degistir = {};
        if (t === 'Products') where = KATALOG;
        if (t === 'Sellers') {
            where = MAGAZA;
            // giriş yapılamasın, bakiye sıfırdan başlasın
            degistir = { PasswordHash: null, WalletBalance: 0, TotalEarnings: 0 };
        }
        if (t === 'Coupons') where = TEST_KUPON.replace(/^\(/, 'NOT (');
        const n = await tabloAktar(pool, t, kolonlar[t], where, degistir);
        ozet.push([t, `${n} satır`]);
    }
    console.log('🖼️  Görsel vektörler aktarılıyor...');
    const v = await vektorAktar(pool, KATALOG);
    ozet.push(['(görsel vektör)', `${v.n} ürün × ${v.boyut}`]);
    console.table(ozet.map(([tablo, durum]) => ({ tablo, durum })));
    console.log('✅ Bitti: database/ klasörü GitHub\'a gönderilebilir (kişisel veri içermez).');
    await pool.close();
})().catch((e) => { console.error('❌ Dışa aktarma hatası:', e.message); process.exit(1); });
