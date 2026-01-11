# Temiz veri oldugun doğrulamak
import os
import pandas as pd

def verify_clean_dataset():
    print("--- 🔍 TEMİZ VERİ SETİ (CLEAN DATASET) DOĞRULAMA ---")
    
    # --- 1. AYARLAR (Yeni Klasör Yolu) ---
    PROJECT_ROOT = r"C:\Users\msi\Desktop\ETicaret-Projem"
    CLEAN_DIR = os.path.join(PROJECT_ROOT, r"frontend\public\clean_dataset")
    
    CSV_PATH = os.path.join(CLEAN_DIR, "clean_styles.csv")
    IMAGES_DIR = os.path.join(CLEAN_DIR, "images")

    # --- 2. DOSYA VARLIK KONTROLÜ ---
    if not os.path.exists(CSV_PATH):
        print(f"❌ HATA: CSV bulunamadı: {CSV_PATH}")
        return
    if not os.path.exists(IMAGES_DIR):
        print(f"❌ HATA: Resim klasörü bulunamadı: {IMAGES_DIR}")
        return

    print(f"📂 Hedef Klasör: {CLEAN_DIR}")
    
    # --- 3. CSV OKUMA ---
    try:
        df = pd.read_csv(CSV_PATH)
        print(f"✅ CSV Okundu. Toplam Satır: {len(df)}")
    except Exception as e:
        print(f"❌ CSV Hatası: {e}")
        return

    # --- 4. RESİM EŞLEŞTİRME TESTİ (Fire Var mı?) ---
    print("\n--- 🖼️ Resim ve Veri Eşleşmesi ---")
    files_in_dir = set(os.listdir(IMAGES_DIR))
    print(f"📂 Klasördeki Fiziksel Dosya Sayısı: {len(files_in_dir)}")
    
    # id -> id.jpg dönüşümü
    df['filename'] = df['id'].astype(str) + ".jpg"
    df['exists'] = df['filename'].apply(lambda x: x in files_in_dir)
    
    missing_count = len(df) - df['exists'].sum()
    
    if missing_count == 0:
        print("✅ MÜKEMMEL! Tüm CSV satırlarının resmi klasörde mevcut.")
    else:
        print(f"⚠️ UYARI: {missing_count} adet ürünün resmi eksik!")

    # --- 5. KATEGORİ DAĞILIMI (Neler Kaldı?) ---
    print("\n--- 👕 Kategori Analizi (İçerik Kontrolü) ---")
    
    # En detaylı sütun 'articleType' olduğu için ona bakıyoruz
    print("En çok bulunan 20 Ürün Tipi:")
    print(df['articleType'].value_counts().head(20))

    # --- 6. YASAKLI KELİME TESTİ (Kaçak Var mı?) ---
    print("\n--- 🕵️ Yasaklı Ürün Kontrolü ---")
    # İç çamaşırı vb. kaçmış mı diye bakıyoruz
    forbidden_terms = ['Innerwear', 'Bra', 'Briefs', 'Panties', 'Socks', 'Trunk', 'Boxers']
    
    # subCategory veya articleType içinde yasaklı kelime geçen var mı?
    leakage = df[df['subCategory'].isin(forbidden_terms) | df['articleType'].isin(forbidden_terms)]
    
    if len(leakage) > 0:
        print(f"⚠️ DİKKAT: {len(leakage)} adet yasaklı ürün filtreden kaçmış!")
        print(leakage[['productDisplayName', 'articleType']].head())
    else:
        print("✅ TEMİZ! Hiçbir yasaklı kategori (İç çamaşırı, Çorap vb.) bulunamadı.")

    # --- 7. CİNSİYET DAĞILIMI ---
    print("\n--- 🚻 Cinsiyet Dağılımı ---")
    print(df['gender'].value_counts())

    print("-" * 40)
    print("Doğrulama Tamamlandı.")

if __name__ == "__main__":
    verify_clean_dataset()
    
    
#Ne İşe Yarar? Daha önce temizlediğimiz veri setinin (clean_dataset klasörü) gerçekten temiz ve eksiksiz olduğunu garantilemek için yazılmıştır.

#Eksik Kontrolü: clean_styles.csv dosyasındaki her ürünün resminin images klasöründe fiziksel olarak mevcut olup olmadığını kontrol eder.

#İçerik Kontrolü: articleType sütununa bakarak, istenmeyen (yasaklı) ürünlerin (iç çamaşırı, çorap vb.) yanlışlıkla filtrelemeyi atlayıp gelip gelmediğini kontrol eder.

#İstatistik: En çok hangi ürün tiplerinin kaldığını ve cinsiyet dağılımını gösterir.

#Kısa İşlevi: Veri Kalite Kontrolü: clean_dataset klasöründeki CSV verisi ile resimlerin birebir eşleşip eşleşmediğini ve filtreden kaçan yasaklı kategori olup olmadığını kontrol eden bir test aracıdır