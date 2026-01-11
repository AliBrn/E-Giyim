import pyodbc
import os
import json
from PIL import Image
from sentence_transformers import SentenceTransformer
from rembg import remove # Arka plan temizleme (Manken/Duvar sorununu çözer)

# --- 1. AYARLAR ---
# BURAYI KENDİ BİLGİSAYARINA GÖRE DÜZENLE!
# Örnek: r"C:\Users\SeninAdin\Proje\frontend\public\images"
IMAGE_FOLDER_PATH = r"C:\Users\msi\Desktop\ETicaret-Projem\frontend\myntradataset\images"

# Veritabanı Bağlantısı
conn_str = (
    r'DRIVER={SQL Server};'
    r'SERVER=.\SQLEXPRESS;'
    r'DATABASE=fotograf_db;'
    r'Trusted_Connection=yes;'
)

# --- 2. MODELLERİ YÜKLE ---
print("⏳ Yapay Zeka Modelleri Yükleniyor... (Bu işlem bir kez yapılır)")
# CLIP Modeli: Resmi sayılara çevirir
model = SentenceTransformer('clip-ViT-B-32')
print("✅ Modeller Hazır! İşlem başlıyor...")

def process_images():
    conn = None
    try:
        conn = pyodbc.connect(conn_str)
        cursor = conn.cursor()

        # 3. İŞLENECEK ÜRÜNLERİ ÇEK
        # Sadece resmi olan (ImageURL dolu) ama vektörü henüz olmayan (NULL) ürünleri getir.
        # Böylece kodu durdurup devam ettirirsen kaldığı yerden sürer.
        cursor.execute("SELECT ProductID, ImageURL FROM Products WHERE ImageVector IS NULL AND ImageURL IS NOT NULL")
        products = cursor.fetchall()
        
        print(f"🚀 Toplam taranacak ürün sayısı: {len(products)}")
        
        success_count = 0
        skip_count = 0

        for row in products:
            product_id = row.ProductID
            image_url = row.ImageURL 
            
            # DB'de url '/images/kazak.jpg' gibi olabilir, biz sadece dosya adını alalım
            filename = os.path.basename(image_url)
            
            # Resmin bilgisayardaki tam yolu
            local_image_path = os.path.join(IMAGE_FOLDER_PATH, filename)

            # --- 4. KONTROL: RESİM GERÇEKTEN VAR MI? ---
            if os.path.exists(local_image_path):
                try:
                    # A. Resmi Aç
                    original_image = Image.open(local_image_path).convert("RGBA")
                    
                    # B. Arka Planı Temizle (Yapay Zeka sadece kıyafete odaklansın)
                    clean_image = remove(original_image)
                    
                    # C. Vektör Çıkar (CLIP Modeli)
                    rgb_image = clean_image.convert("RGB") # CLIP RGB sever
                    vector = model.encode(rgb_image)
                    
                    # D. SQL'e Kaydet
                    vector_json = json.dumps(vector.tolist())
                    cursor.execute("UPDATE Products SET ImageVector = ? WHERE ProductID = ?", (vector_json, product_id))
                    conn.commit()

                    print(f"✅ Ürün {product_id} işlendi: {filename}")
                    success_count += 1

                except Exception as e:
                    print(f"❌ Hata (Ürün {product_id}): {e}")
                    skip_count += 1
            else:
                # Resim klasörde yoksa panik yapma, sadece atla.
                print(f"⚠️ Resim dosyası bulunamadı, atlanıyor: {filename}")
                skip_count += 1

        print("-" * 30)
        print(f"🏁 İŞLEM BİTTİ!")
        print(f"✅ Başarılı (Vektörlenen): {success_count}")
        print(f"⏩ Atlanan (Resmi Olmayan): {skip_count}")

    except Exception as e:
        print("Genel Bağlantı Hatası:", e)
    finally:
        if conn: conn.close()

if __name__ == "__main__":
    process_images()