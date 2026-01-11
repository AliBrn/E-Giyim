import os
import pandas as pd

def analyze_dataset():
    print("--- 📊 DETAYLI VERİ SETİ ANALİZİ ---")
    
    # --- 1. DOSYA YOLLARI ---
    # Proje Ana Klasörü
    PROJECT_ROOT = r"C:\Users\msi\Desktop\ETicaret-Projem"
    
    # CSV Dosyası (Kodun çalıştığı yerde, backend/ai_scripts içinde)
    CSV_PATH = os.path.join(PROJECT_ROOT, r"Backend\ai_scripts\styles.csv")
    
    # Resim Klasörü (Frontend tarafında)
    IMAGES_DIR = os.path.join(PROJECT_ROOT, r"frontend\myntradataset\images")

    # --- 2. DOSYA KONTROLLERİ ---
    print(f"📁 CSV Yolu: {CSV_PATH}")
    print(f"📁 Resim Yolu: {IMAGES_DIR}")

    if not os.path.exists(CSV_PATH):
        print(f"❌ HATA: CSV dosyası bulunamadı! Lütfen 'styles.csv' dosyasını bu kodun yanına koy.")
        return

    if not os.path.exists(IMAGES_DIR):
        print(f"❌ HATA: Resim klasörü bulunamadı! Yolu kontrol et.")
        return

    # --- 3. CSV OKUMA ---
    print(f"\n📂 CSV Dosyası Okunuyor...")
    try:
        # DÜZELTME: errors parametresi kaldırıldı. 
        # encoding='latin-1' genelde bu tarz veri setlerinde daha hatasız çalışır.
        df = pd.read_csv(CSV_PATH, on_bad_lines='skip', encoding='latin-1') 
        print(f"✅ CSV Başarıyla Okundu. Toplam Veri Sayısı: {len(df)}")
    except Exception as e:
        print(f"❌ HATA: CSV okunamadı. Sebep: {e}")
        return

    # --- A. GENEL BAKIŞ ---
    print("\n--- 📋 A. Sütun İsimleri ---")
    print(list(df.columns))

    # --- B. RESİM EŞLEŞTİRME KONTROLÜ ---
    print("\n--- 🖼️ B. Resim Eşleştirme Kontrolü ---")
    print("   Klasör taranıyor (Biraz sürebilir)...")
    
    files_in_dir = set(os.listdir(IMAGES_DIR))
    print(f"   📂 Klasörde toplam {len(files_in_dir)} adet dosya var.")
    
    # ID sütununu bul
    id_col = 'id' if 'id' in df.columns else df.columns[0]
    
    # Resim isimlerini oluştur (Örn: 1510 -> 1510.jpg)
    df['image_filename'] = df[id_col].astype(str) + ".jpg"
    
    # Eşleşme kontrolü
    df['image_exists'] = df['image_filename'].apply(lambda x: x in files_in_dir)
    
    found_count = df['image_exists'].sum()
    missing_count = len(df) - found_count
    
    print(f"   ✅ Eşleşen (Kullanılabilir) Ürün Sayısı: {found_count}")
    print(f"   ⚠️ Resmi Olmayan (Çöp) Veri Sayısı: {missing_count}")

    # --- C. KATEGORİ ANALİZİ ---
    print("\n--- 👕 C. Kategori Analizi (Sadece Resmi Olanlar) ---")
    
    valid_df = df[df['image_exists'] == True]
    
    target_cols = ['masterCategory', 'subCategory', 'articleType', 'gender', 'baseColour']
    
    for col in target_cols:
        if col in valid_df.columns:
            print(f"\n🔹 {col.upper()} (En çok bulunan 10):")
            print(valid_df[col].value_counts().head(10))

    print("-" * 40)
    print("ANALİZ BİTTİ.")

if __name__ == "__main__":
    analyze_dataset()
    
    
    
# Ne İşe Yarar? Projenin en başında, "Elimizdeki styles.csv dosyası sağlam mı?",
# "Resimler klasörde var mı?", "Hangi kategoriden kaç ürün var?" diye kontrol etmek için
# yazmıştık. Yani bu kod siteni çalıştırmaz, sadece rapor verir.
   