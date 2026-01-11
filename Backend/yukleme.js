const sql = require('mssql/msnodesqlv8'); // Dikkat: Kütüphane çağrısını garantiye aldık
const cloudinary = require('cloudinary').v2;
const fs = require('fs');
const csv = require('csv-parser');
const path = require('path');

// 1. CLOUDINARY AYARLARI
cloudinary.config({ 
  cloud_name: 'dyr7pedsq', 
  api_key:    '467913614625985', 
  api_secret: 'h77eIHQUzR9dL_OQ74Tt3kKdzaU' 
});

// 2. VERİTABANI AYARLARI (GARANTİ YÖNTEM)
// Bu ayar senin bilgisayarındaki SQLEXPRESS'i otomatik bulur.
const dbAyarlari = {
    connectionString: 'Driver={SQL Server};Server=.\\SQLEXPRESS;Database=fotograf_db;Trusted_Connection=yes;'
};

// 3. DOSYA YOLLARI
const VERI_KLASORU = './FINAL_TEMIZ_PROJE';
const CSV_DOSYASI = path.join(VERI_KLASORU, 'temiz_data.csv');
const RESIM_KLASORU = path.join(VERI_KLASORU, 'resimler');

// Fiyat Hesaplama
function fiyatHesapla(kategori) {
    const kat = kategori.toLowerCase();
    const randomFiyat = (min, max) => Math.floor(Math.random() * (max - min + 1) + min);

    if (kat.includes('jacket') || kat.includes('coat') || kat.includes('blazer')) return randomFiyat(1200, 2500);
    if (kat.includes('jeans') || kat.includes('trousers') || kat.includes('pants')) return randomFiyat(700, 1200);
    if (kat.includes('shirt') && !kat.includes('tshirt')) return randomFiyat(500, 900);
    if (kat.includes('sweatshirt') || kat.includes('sweater')) return randomFiyat(600, 1000);
    if (kat.includes('dress') || kat.includes('kurta')) return randomFiyat(600, 1500);
    if (kat.includes('tshirt') || kat.includes('top')) return randomFiyat(300, 450);
    if (kat.includes('shorts') || kat.includes('skirt')) return randomFiyat(250, 500);

    return randomFiyat(350, 600);
}

async function sistemiBaslat() {
    console.log("🚀 HD Kalite Yükleme Sistemi Başlatılıyor...");

    try {
        // Bağlantıyı açarken connectionString kullanıyoruz
        await sql.connect(dbAyarlari);
        console.log("✅ Veritabanı Bağlantısı Hazır (SQLEXPRESS).");

        const urunler = [];
        
        if (!fs.existsSync(CSV_DOSYASI)) {
            console.log("❌ HATA: CSV dosyası bulunamadı!");
            return;
        }

        fs.createReadStream(CSV_DOSYASI)
            .pipe(csv())
            .on('data', (row) => urunler.push(row))
            .on('end', async () => {
                console.log(`📋 Toplam ${urunler.length} ürün bulundu. Güzelleştirilip yükleniyor...`);

                for (const urun of urunler) {
                    const resimYolu = path.join(RESIM_KLASORU, urun.image_file);

                    if (fs.existsSync(resimYolu)) {
                        console.log(`➡️ İşleniyor: ${urun.productDisplayName}`);

                        try {
                            // Cloudinary Yükleme (HD Ayarlı)
                            const cloudSonuc = await cloudinary.uploader.upload(resimYolu, {
                                folder: "eticaret_final",
                                public_id: `urun_${urun.id}`,
                                transformation: [
                                    { width: 600, height: 800, crop: "fill", gravity: "auto" },
                                    { quality: "auto" },
                                    { fetch_format: "auto" },
                                    { effect: "sharpen:100" }
                                ]
                            });

                            const saticiID = Math.floor(Math.random() * 5) + 1; 
                            const fiyat = fiyatHesapla(urun.articleType);
                            const temizAd = urun.productDisplayName.replace(/'/g, "");
                            const etiketler = `${urun.gender}, ${urun.baseColour}, ${urun.articleType}`;

                            const sorgu = `
                                INSERT INTO Products (SellerID, ProductName, Price, Stock, ImageURL, Category, Etiketler, IsActive)
                                VALUES (${saticiID}, '${temizAd}', ${fiyat}, 50, '${cloudSonuc.secure_url}', '${urun.articleType}', '${etiketler}', 1)
                            `;
                            
                            await sql.query(sorgu);
                            console.log(`   ✅ Kaydedildi (HD Mod). Fiyat: ${fiyat} TL`);

                        } catch (err) {
                            console.log("   ❌ Yükleme Hatası:", err.message);
                        }
                    } else {
                        console.log("   ⚠️ Resim yok, atlandı: " + urun.image_file);
                    }
                }
                console.log("\n🏁 TÜM İŞLEMLER BİTTİ!");
            });

    } catch (err) {
        console.log("❌ Ana Bağlantı Hatası:", err);
    }
}

sistemiBaslat();