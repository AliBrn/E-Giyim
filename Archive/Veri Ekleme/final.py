import pyodbc
import csv
import os
import random

def import_final_products():
    print("--- 🚀 AKILLI ÜRÜN YÜKLEME (GERÇEK MARKALARLA) ---")

    # --- 1. AYARLAR ---
    PROJECT_ROOT = r"C:\Users\msi\Desktop\ETicaret-Projem"
    CLEAN_DIR = os.path.join(PROJECT_ROOT, r"frontend\public\clean_dataset")
    CSV_PATH = os.path.join(CLEAN_DIR, "clean_styles.csv")
    
    # %10 Yükleme (Yaklaşık 2000 Ürün)
    IMPORT_RATIO = 0.1
    
    conn_str = (
        r'DRIVER={SQL Server};'
        r'SERVER=.\SQLEXPRESS;'
        r'DATABASE=fotograf_db;'
        r'Trusted_Connection=yes;'
    )

    if not os.path.exists(CSV_PATH):
        print(f"❌ HATA: CSV dosyası bulunamadı: {CSV_PATH}")
        return

    # --- 2. CSV OKUMA ---
    print("📄 CSV okunuyor ve Markalar ayıklanıyor...")
    products_to_import = []

    try:
        with open(CSV_PATH, mode='r', encoding='utf-8') as f:
            reader = csv.DictReader(f)
            reader.fieldnames = [name.strip() for name in reader.fieldnames]

            for row in reader:
                try:
                    p_id = row.get('id')
                    p_name = row.get('productDisplayName') or "Moda Ürünü"
                    
                    # --- MARKA BULMA MANTIĞI (DÜZELTİLDİ) ---
                    # Ürün adının ilk kelimesini Marka olarak alıyoruz.
                    # Örn: "Puma Men Tshirt" -> "Puma"
                    if p_name and len(p_name.split()) > 0:
                        p_brand = p_name.split()[0]
                    else:
                        p_brand = "Generic"
                        
                    # İsimde marka tekrar ediyorsa temizleyebiliriz ama şimdilik kalsın.
                    
                    # Diğer Veriler
                    p_article = row.get('articleType')
                    p_gender = row.get('gender')
                    p_color = row.get('baseColour')
                    p_season = row.get('season')
                    p_usage = row.get('usage')
                    p_year = row.get('year')

                    # --- FİYAT ALGORİTMASI ---
                    price = 0
                    if p_article in ['Tshirts', 'Tops', 'Shorts']: price = random.randint(250, 600)
                    elif p_article in ['Jeans', 'Trousers', 'Dresses']: price = random.randint(700, 1800)
                    elif p_article in ['Jackets', 'Sweaters']: price = random.randint(1200, 3500)
                    else: price = random.randint(300, 1000)

                    # --- LLM CONTEXT ---
                    llm_text = f"Bu ürün {p_season} sezonuna ait, {p_color} renkte, {p_usage} kullanımına uygun, {p_brand} marka bir {p_gender} {p_article} ürünüdür."

                    image_url = f"/clean_dataset/images/{p_id}.jpg"

                    product_data = {
                        'Name': p_name,
                        'Price': float(price),
                        'Stock': random.randint(5, 50),
                        'Category': p_article,
                        'Gender': p_gender,
                        'Color': p_color,
                        'Brand': p_brand, # Artık gerçek marka!
                        'Season': p_season,
                        'Usage': p_usage,
                        'Year': int(float(p_year)) if p_year else 2024,
                        'LLM_Context': llm_text,
                        'ImageURL': image_url,
                        'Etiketler': f"{p_gender}, {p_color}, {p_article}, {p_season}, {p_brand}",
                        'SellerID': 1 
                    }
                    products_to_import.append(product_data)

                except Exception:
                    continue

    except Exception as e:
        print(f"❌ Okuma Hatası: {e}")
        return

    # --- 3. SEÇİM VE KAYIT ---
    total_available = len(products_to_import)
    target_count = int(total_available * IMPORT_RATIO)
    print(f"📊 Toplam Veri: {total_available} | 🎯 Hedef: {target_count}")
    
    selected_products = random.sample(products_to_import, target_count)

    print("💾 Veritabanına yazılıyor...")
    
    conn = pyodbc.connect(conn_str)
    cursor = conn.cursor()

    sql = """
        INSERT INTO Products 
        (ProductName, Price, Stock, ImageURL, Category, Gender, Color, Brand, Season, Usage, Year, LLM_Context, Etiketler, IsActive, SellerID, FastDelivery, Rating, ReviewCount)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?, ?)
    """

    count = 0
    for p in selected_products:
        try:
            params = (
                p['Name'], p['Price'], p['Stock'], p['ImageURL'], p['Category'], 
                p['Gender'], p['Color'], p['Brand'], p['Season'], p['Usage'], 
                p['Year'], p['LLM_Context'], p['Etiketler'], p['SellerID'],
                random.choice([0, 1]),
                round(random.uniform(3.5, 5.0), 1),
                random.randint(10, 500)
            )
            cursor.execute(sql, params)
            count += 1
            if count % 500 == 0: print(f"   ... {count} eklendi.")
        except Exception as e:
            pass

    conn.commit()
    conn.close()
    print(f"✅ BİTTİ! Toplam {count} adet ürün GERÇEK MARKALARIYLA yüklendi.")

if __name__ == "__main__":
    import_final_products()
    
    
# Ne İşe Yarar? Bu kod, daha önce temizlediğimiz CSV dosyasını okur, ürün adlarından Markaları ayıklar, her ürüne rastgele fiyat/stok/puan atar ve bu verileri SQL Server veritabanındaki Products tablosuna yazar.

#Karar: ✅ ANA KADRO (Sakın Silme)

#Kısa İşlevi: Veri Doldurucu: CSV dosyasını okuyarak, gerçekçi fiyat, stok, marka ve puan bilgileriyle fotograf_db veritabanını doldurur.    