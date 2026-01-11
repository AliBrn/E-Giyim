#  yENİ TEMİZ VERİ SETİ OLUŞTURCAZ KLASÖR  sadece elbiseleri  alcaz
import os
import pandas as pd
import shutil

def create_clean_dataset():
    print("--- 🧹 TEMİZ VE BİRLEŞİK VERİ SETİ OLUŞTURULUYOR ---")

    # --- 1. AYARLAR ---
    PROJECT_ROOT = r"C:\Users\msi\Desktop\ETicaret-Projem"
    
    # KAYNAK (Eski Karışık Veriler - Dokunmuyoruz)
    SOURCE_CSV = os.path.join(PROJECT_ROOT, r"backend\ai_scripts\styles.csv")
    # Not: Senin resimlerin 'myntradataset' içindeydi, oradan alıyoruz
    SOURCE_IMAGES_DIR = os.path.join(PROJECT_ROOT, r"frontend\myntradataset\images")
    
    # HEDEF (Yeni Tek Klasör Yapısı)
    # Ana Klasör: frontend/public/clean_dataset
    MAIN_TARGET_DIR = os.path.join(PROJECT_ROOT, r"frontend\public\clean_dataset")
    
    # Resimler bunun içine gidecek: clean_dataset/images
    DEST_IMAGES_DIR = os.path.join(MAIN_TARGET_DIR, "images")
    
    # CSV bunun içine gidecek: clean_dataset/clean_styles.csv
    DEST_CSV = os.path.join(MAIN_TARGET_DIR, "clean_styles.csv")

    # --- 2. FİLTRE KURALLARI (Giyim Sektörü) ---
    TARGET_MASTER = ['Apparel'] 
    
    # Yasaklılar (İç çamaşırı, çorap, pijama vb.)
    EXCLUDE_SUB = ['Innerwear', 'Loungewear', 'Sleepwear', 'Socks', 'Bath and Body', 'Mufflers', 'Scarves']

    # --- 3. HAZIRLIK ---
    # Klasörleri oluştur (Yoksa yaratır)
    if not os.path.exists(DEST_IMAGES_DIR):
        os.makedirs(DEST_IMAGES_DIR)
        print(f"✅ Yeni klasör yapısı oluşturuldu: {MAIN_TARGET_DIR}")
    else:
        print(f"ℹ️ Klasör zaten mevcut, üstüne yazılıyor: {MAIN_TARGET_DIR}")

    # --- 4. İŞLEM BAŞLIYOR ---
    print("\n📦 Veriler analiz ediliyor, temizleniyor ve tek klasöre toplanıyor...")
    
    try:
        df = pd.read_csv(SOURCE_CSV, on_bad_lines='skip', encoding='latin-1')
    except Exception as e:
        print(f"❌ HATA: Kaynak CSV okunamadı: {e}")
        return

    cleaned_data = []
    copy_count = 0
    skipped_count = 0

    # Kaynak resimleri hafızaya al (Hız için)
    if not os.path.exists(SOURCE_IMAGES_DIR):
        print(f"❌ HATA: Kaynak resim klasörü bulunamadı: {SOURCE_IMAGES_DIR}")
        return
        
    source_files = set(os.listdir(SOURCE_IMAGES_DIR))

    for index, row in df.iterrows():
        try:
            # A. Kategori Filtresi
            master_cat = str(row.get('masterCategory'))
            sub_cat = str(row.get('subCategory'))
            
            # 1. Sadece 'Apparel' olsun
            if master_cat not in TARGET_MASTER:
                continue 
            
            # 2. Yasaklı alt kategoriler olmasın
            if sub_cat in EXCLUDE_SUB:
                continue

            # B. Resim Kontrolü
            p_id = str(row.get('id'))
            filename = f"{p_id}.jpg"

            # Dosya kaynakta var mı?
            if filename not in source_files:
                skipped_count += 1
                continue # Resmi yoksa listeye de alma

            # C. Kopyalama İşlemi
            src_path = os.path.join(SOURCE_IMAGES_DIR, filename)
            dst_path = os.path.join(DEST_IMAGES_DIR, filename)

            # Resmi kopyala (Eğer hedefte yoksa)
            if not os.path.exists(dst_path):
                shutil.copy2(src_path, dst_path)
            
            copy_count += 1
            
            # D. Yeni Listeye Ekle
            cleaned_data.append(row)

            if copy_count % 1000 == 0:
                print(f"   ... {copy_count} adet temiz ürün işlendi.")

        except Exception as e:
            continue

    # --- 5. YENİ CSV OLUŞTUR ---
    print(f"\n💾 Yeni CSV dosyası kaydediliyor: {DEST_CSV}")
    new_df = pd.DataFrame(cleaned_data)
    new_df.to_csv(DEST_CSV, index=False)

    print("-" * 40)
    print("✅ OPERASYON BAŞARILI!")
    print(f"📂 TÜM VERİLER BURADA TOPLANDI: {MAIN_TARGET_DIR}")
    print(f"   ├── 📄 clean_styles.csv")
    print(f"   └── 📂 images/ ({copy_count} adet resim)")
    print(f"\n🗑️ Atlanan/Temizlenen Veri Sayısı: {len(df) - copy_count}")

if __name__ == "__main__":
    create_clean_dataset()
    
#Ne İşe Yarar? Büyük ve karışık olan orijinal veri setinden (kravat, çorap, iç çamaşırı gibi gereksiz şeyler dahil)
# sadece bizim işimize yarayanları (Apparel/Giyim) ayıklayıp, yeni ve temiz bir klasöre (clean_dataset) kopyalar.
    