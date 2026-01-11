import os
import pyodbc
import numpy as np
import json
from tensorflow.keras.applications.resnet50 import ResNet50, preprocess_input
from tensorflow.keras.preprocessing import image
from tensorflow.keras.models import Model
from rembg import remove 
from PIL import Image
import io

# --- AYARLAR ---
PROJECT_ROOT = r"C:\Users\msi\Desktop\ETicaret-Projem"
PUBLIC_DIR = os.path.join(PROJECT_ROOT, r"frontend\public")

# 🛑 LİMİT AYARI: Sadece 2000 yeni ürün işle ve dur.
LIMIT = 2000 

# Veritabanı Bağlantısı
conn_str = (
    r'DRIVER={SQL Server};'
    r'SERVER=.\SQLEXPRESS;'
    r'DATABASE=fotograf_db;'
    r'Trusted_Connection=yes;'
)

def get_db_connection():
    return pyodbc.connect(conn_str)

def load_ai_model():
    print("🧠 Yapay Zeka Modeli (ResNet50) yükleniyor...")
    base_model = ResNet50(weights='imagenet', include_top=False, pooling='avg')
    print("✅ Model hazır!")
    return base_model

def process_images_pro_limit():
    print(f"--- 🧬 PRO VEKTÖR OLUŞTURMA (LİMİT: {LIMIT} ADET) ---")
    print("ℹ️ Sadece ImageVector'ü BOŞ olan ilk 2000 ürün işlenecek.")
    
    model = load_ai_model()
    
    conn = get_db_connection()
    cursor = conn.cursor()
    
    # --- KRİTİK DEĞİŞİKLİK: TOP {LIMIT} ---
    # Sadece vektörü olmayan (NULL) ilk 2000 ürünü getirir.
    sql = f"SELECT TOP {LIMIT} ProductID, ImageURL FROM Products WHERE ImageVector IS NULL"
    cursor.execute(sql)
    products = cursor.fetchall()
    
    total_count = len(products)
    print(f"📊 Bu turda işlenecek Resim Sayısı: {total_count}")
    
    if total_count == 0:
        print("🎉 Hedeflenen grupta işlenecek eksik veri kalmadı! (Hepsi tamamlanmış)")
        return

    processed_count = 0
    
    for row in products:
        p_id = row.ProductID
        img_url = row.ImageURL
        
        # Resim yolunu düzelt
        full_path = os.path.join(PUBLIC_DIR, img_url.lstrip('/\\'))
        
        try:
            if not os.path.exists(full_path):
                # print(f"⚠️ Resim bulunamadı atlanıyor: {full_path}")
                continue

            # --- 1. SİHİRLİ KISIM: ARKA PLANI SİL (rembg) ---
            with open(full_path, 'rb') as input_file:
                input_data = input_file.read()
                
            # Arka planı temizle
            output_data = remove(input_data)
            
            # Byte verisini Resim formatına çevir
            img_pil = Image.open(io.BytesIO(output_data)).convert("RGB") 
            
            # --- 2. AI İÇİN HAZIRLA ---
            img_pil = img_pil.resize((224, 224))
            img_array = image.img_to_array(img_pil)
            img_array = np.expand_dims(img_array, axis=0)
            img_array = preprocess_input(img_array)

            # --- 3. VEKTÖRÜ ÇIKAR ---
            features = model.predict(img_array, verbose=0)
            vector_list = features[0].tolist()
            vector_json = json.dumps(vector_list)

            # --- 4. VERİTABANINA KAYDET ---
            update_sql = "UPDATE Products SET ImageVector = ? WHERE ProductID = ?"
            cursor.execute(update_sql, (vector_json, p_id))
            
            processed_count += 1
            
            # İlerleme Çubuğu Gibi Bilgi Ver
            if processed_count % 10 == 0:
                conn.commit() # Veriyi kaydet
                print(f"   ⏳ {processed_count}/{total_count} tamamlandı... (Son işlenen ID: {p_id})")

        except Exception as e:
            print(f"❌ Hata (ID: {p_id}): {e}")

    conn.commit()
    conn.close()
    
    print("-" * 50)
    print(f"✅ GÖREV TAMAMLANDI! {processed_count} adet yeni ürün vektörlendi.")
    print(f"💡 Not: Kalan ürünleri işlemek için kodu tekrar çalıştırabilirsin.")

if __name__ == "__main__":
    process_images_pro_limit()