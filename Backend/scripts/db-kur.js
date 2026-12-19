// =====================================================================
//  Boş bir SQL Server'a E-GİYİM veritabanını kurar (Docker'da otomatik çalışır)
//    npm run db:kur     (DB_SERVER, DB_USER, DB_PASSWORD ortam değişkenleriyle)
//  database/sema.sql + database/veri/*.jsonl.gz + görsel vektörler yüklenir.
//  Veritabanı zaten kuruluysa hiçbir şey yapmaz (tekrar çalıştırmak güvenli).
// =====================================================================
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const readline = require('readline');
const { sql, ayarlar, DB_NAME } = require('../db');

const KAYNAK = process.env.VERITABANI_KLASORU || path.join(__dirname, '..', '..', 'database');
const q = (ad) => `[${String(ad).replace(/]/g, ']]')}]`;
const bekle = (ms) => new Promise((r) => setTimeout(r, ms));

async function baglan(veritabani) {
    for (let i = 1; ; i++) {
        try { return await new sql.ConnectionPool(ayarlar(veritabani, { requestTimeout: 600000 })).connect(); }
        catch (e) {
            if (i >= 40) throw e;
            console.log(`⏳ SQL Server bekleniyor (${i})...`);
            await bekle(3000);
        }
    }
}

function tipSec(tip) {
    switch (tip) {
        case 'int': return sql.Int;
        case 'bigint': return sql.BigInt;
        case 'smallint': return sql.SmallInt;
        case 'tinyint': return sql.TinyInt;
        case 'bit': return sql.Bit;
        case 'decimal': case 'numeric': case 'money': case 'smallmoney': return sql.Decimal(19, 4);
        case 'float': case 'real': return sql.Float;
        // Tarihler metin olarak gönderilir (ISO 8601, SQL Server kendisi çevirir):
        // Windows'taki eski ODBC sürücüsü tarih parametresini kabul etmiyor.
        case 'date': case 'datetime': case 'smalldatetime': case 'datetime2': return sql.NVarChar(40);
        case 'varbinary': case 'binary': case 'image': return sql.VarBinary(sql.MAX);
        case 'uniqueidentifier': return sql.UniqueIdentifier;
        default: return sql.NVarChar(sql.MAX);
    }
}
const degerCevir = (v, tip) => {
    if (v === null || v === undefined) return null;
    if (v && typeof v === 'object' && v.$b) return Buffer.from(v.$b, 'base64');
    if (['date', 'datetime', 'smalldatetime', 'datetime2'].includes(tip)) return String(v).replace(/Z$/, '').slice(0, tip === 'date' ? 10 : 23);
    return v;
};

async function tabloYukle(pool, dosya) {
    const tablo = path.basename(dosya).replace('.jsonl.gz', '');
    const satirlar = readline.createInterface({ input: fs.createReadStream(dosya).pipe(zlib.createGunzip()), crlfDelay: Infinity });
    let kolonlar = null, parti = [], n = 0;
    const kimlikli = () => kolonlar.some((c) => c.kimlik);
    const boyut = () => Math.max(1, Math.floor(2000 / kolonlar.length));
    const yaz = async () => {
        if (!parti.length) return;
        const rq = pool.request();
        const degerler = parti.map((row, r) => `(${row.map((v, k) => {
            const ad = `p${r}_${k}`;
            rq.input(ad, tipSec(kolonlar[k].tip), degerCevir(v, kolonlar[k].tip));
            return `@${ad}`;
        }).join(', ')})`);
        const kol = kolonlar.map((c) => q(c.ad)).join(', ');
        const ekle = `INSERT INTO dbo.${q(tablo)} (${kol}) VALUES ${degerler.join(', ')};`;
        await rq.query(kimlikli() ? `SET IDENTITY_INSERT dbo.${q(tablo)} ON; ${ekle} SET IDENTITY_INSERT dbo.${q(tablo)} OFF;` : ekle);
        n += parti.length; parti = [];
    };
    for await (const satir of satirlar) {
        if (!satir.trim()) continue;
        const d = JSON.parse(satir);
        if (!kolonlar) { kolonlar = d.kolonlar; continue; }
        parti.push(d);
        if (parti.length >= boyut()) await yaz();
    }
    await yaz();
    return { tablo, n };
}

// float16 → sayı
function f16(h) {
    const s = h & 0x8000 ? -1 : 1, us = (h >> 10) & 0x1f, m = h & 0x3ff;
    if (us === 0) return s * 2 ** -14 * (m / 1024);
    if (us === 31) return m ? NaN : s * Infinity;
    return s * 2 ** (us - 15) * (1 + m / 1024);
}

async function vektorYukle(pool, dosya) {
    const b = zlib.gunzipSync(fs.readFileSync(dosya));
    if (b.toString('ascii', 0, 4) !== 'EGV1') throw new Error('Vektör dosyası tanınmadı.');
    const boyut = b.readUInt32LE(4), adim = 4 + boyut * 2;
    let parti = [], n = 0;
    const yaz = async () => {
        if (!parti.length) return;
        await pool.request().input('j', sql.NVarChar(sql.MAX), JSON.stringify(parti)).query(`
            UPDATE P SET ImageVector = J.v FROM dbo.Products P
            JOIN OPENJSON(@j) WITH (i INT '$.i', v NVARCHAR(MAX) '$.v') J ON P.ProductID = J.i`);
        n += parti.length; parti = [];
    };
    for (let o = 8; o + adim <= b.length; o += adim) {
        const v = [];
        for (let k = 0; k < boyut; k++) v.push(Number(f16(b.readUInt16LE(o + 4 + k * 2)).toFixed(5)));
        parti.push({ i: b.readInt32LE(o), v: JSON.stringify(v) });
        if (parti.length >= 300) await yaz();
    }
    await yaz();
    return n;
}

(async () => {
    const sema = path.join(KAYNAK, 'sema.sql');
    if (!fs.existsSync(sema)) throw new Error(`${sema} bulunamadı. Önce kendi bilgisayarında "npm run db:disa-aktar" çalıştır.`);

    const master = await baglan('master');
    const varMi = (await master.request().input('ad', sql.NVarChar(128), DB_NAME).query('SELECT DB_ID(@ad) AS id')).recordset[0].id;
    if (!varMi) {
        console.log(`🗄️  ${DB_NAME} veritabanı oluşturuluyor...`);
        await master.request().batch(`CREATE DATABASE ${q(DB_NAME)}`);
    }
    await master.close();

    const pool = await baglan(DB_NAME);
    const kurulu = (await pool.request().query(`SELECT OBJECT_ID('dbo.Products') AS id`)).recordset[0].id;
    let yarim = false;
    if (kurulu) {
        const { n } = (await pool.request().query('SELECT COUNT(*) AS n FROM dbo.Products')).recordset[0];
        if (n > 0) { console.log(`✅ Veritabanı zaten kurulu (${n} ürün). Atlanıyor.`); await pool.close(); return; }
        yarim = true; // önceki kurulum yarıda kalmış: yüklenecek tablolar temizlenip baştan yüklenir
    } else {
        console.log('📐 Tablolar oluşturuluyor...');
        const partiler = fs.readFileSync(sema, 'utf8').split(/^\s*GO\s*$/m).map((x) => x.trim()).filter(Boolean);
        for (const p of partiler) await pool.request().batch(p);
    }

    const klasor = path.join(KAYNAK, 'veri');
    const dosyalar = fs.existsSync(klasor) ? fs.readdirSync(klasor).filter((f) => f.endsWith('.jsonl.gz')) : [];
    // Önce mağazalar, sonra ürünler (yabancı anahtar sırası), sonra diğerleri
    const sira = (f) => (f.startsWith('Sellers.') ? 0 : f.startsWith('Products.') ? 1 : 2);
    dosyalar.sort((a, b) => sira(a) - sira(b) || a.localeCompare(b));
    if (yarim) {
        for (const f of [...dosyalar].reverse()) {
            await pool.request().batch(`DELETE FROM dbo.${q(f.replace('.jsonl.gz', ''))}`);
        }
    }
    for (const f of dosyalar) {
        const bas = Date.now();
        const { tablo, n } = await tabloYukle(pool, path.join(klasor, f));
        console.log(`   ${tablo}: ${n} satır (${Math.round((Date.now() - bas) / 1000)} sn)`);
    }
    const vektor = path.join(klasor, 'gorsel_vektorler.bin.gz');
    if (fs.existsSync(vektor)) {
        const bas = Date.now();
        const n = await vektorYukle(pool, vektor);
        console.log(`   Görsel vektörler: ${n} ürün (${Math.round((Date.now() - bas) / 1000)} sn)`);
    }
    await pool.close();
    console.log('✅ Veritabanı hazır. Yönetici hesabı ve örnek veriler backend açılınca oluşturulur.');
})().catch((e) => { console.error('❌ Veritabanı kurulamadı:', e.message); process.exit(1); });
