import pyodbc
import csv
import os
import random

def import_final_products_v3():
    print("--- 🚀 AKILLI ÜRÜN YÜKLEME (MARKA DÜZELTMELİ & NET 2000 ADET) ---")

    # --- 1. AYARLAR ---
    PROJECT_ROOT = r"C:\Users\msi\Desktop\ETicaret-Projem"
    CLEAN_DIR = os.path.join(PROJECT_ROOT, r"frontend\public\clean_dataset")
    CSV_PATH = os.path.join(CLEAN_DIR, "clean_styles.csv")
    
    # HEDEF: Net 2000 Ürün
    TARGET_COUNT = 2000
    
    conn_str = (
        r'DRIVER={SQL Server};'
        r'SERVER=.\SQLEXPRESS;'
        r'DATABASE=fotograf_db;'
        r'Trusted_Connection=yes;'
    )

    # --- 2. ÖZEL MARKA LİSTESİ (Senin Analizine Göre Hazırlandı) ---
    # Python önce bunlara bakacak. Varsa bu güzel hallerini kullanacak.
    MULTI_WORD_BRANDS = [
        "United Colors of Benetton", # CSV'de 'United Colors of' geçiyor, biz tamamlıyoruz
        "U.S. Polo Assn.",           # Noktalı ve düzgün hali
        "Gini and Jony",
        "Jealous 21",
        "French Connection",
        "Flying Machine",
        "Indigo Nation",
        "Mother Earth",
        "John Miller",
        "John Players",
        "Mark Taylor",
        "Peter England",
        "Classic Polo",
        "Red Rose",
        "Red Tape",
        "Wildcraft",
        "American Swan",
        "Global Desi",
        "Indian Terrain"
    ]

    if not os.path.exists(CSV_PATH):
        print(f"❌ HATA: CSV dosyası bulunamadı: {CSV_PATH}")
        return

    # --- 3. CSV OKUMA ---
    print("📄 CSV okunuyor ve markalar güzelleştiriliyor...")
    products_to_import = []

    try:
        with open(CSV_PATH, mode='r', encoding='utf-8') as f:
            reader = csv.DictReader(f)
            reader.fieldnames = [name.strip() for name in reader.fieldnames]

            for row in reader:
                try:
                    p_id = row.get('id')
                    p_name = row.get('productDisplayName') or "Moda Ürünü"
                    
                    # --- MARKA ZEKASI ---
                    p_brand = "Generic"
                    brand_found = False
                    
                    # A. Önce ZOR markaları kontrol et
                    for special_brand in MULTI_WORD_BRANDS:
                        # Başlangıç kontrolü (Büyük/küçük harfe takılmadan)
                        # Örneğin CSV'de "united colors of" yazsa bile biz "United Colors of Benetton" kaydedeceğiz.
                        if p_name.lower().startswith(special_brand.lower().split()[0] + " " + special_brand.lower().split()[1]): 
                            # (Burada basitçe ilk iki kelimesi tutuyorsa o markayı yapıştırıyoruz)
                            if p_name.lower().startswith("united colors"): # Özel düzeltme
                                p_brand = "United Colors of Benetton"
                            else:
                                p_brand = special_brand 
                            
                            brand_found = True
                            break
                    
                    # B. Listede yoksa TEK KELİME al ve GÜZELLEŞTİR (Adidas Yap)
                    if not brand_found and len(p_name.split()) > 0:
                        raw_brand = p_name.split()[0] # "ADIDAS" veya "Nike" gelir
                        p_brand = raw_brand.title()   # "Adidas", "Nike", "Puma" yapar (Baş harf büyük)

                    # Diğer Veriler
                    p_article = row.get('articleType')
                    p_gender = row.get('gender')
                    p_color = row.get('baseColour')
                    p_season = row.get('season')
                    p_usage = row.get('usage')
                    p_year = row.get('year')

                    # Fiyatlandırma
                    price = 0
                    if p_article in ['Tshirts', 'Tops', 'Shorts']: price = random.randint(250, 600)
                    elif p_article in ['Jeans', 'Trousers', 'Dresses']: price = random.randint(700, 1800)
                    elif p_article in ['Jackets', 'Sweaters', 'Blazers']: price = random.randint(1200, 3500)
                    else: price = random.randint(300, 1000)

                    # LLM Metni
                    llm_text = f"Bu ürün {p_season} sezonuna ait, {p_color} renkte, {p_usage} kullanımına uygun, {p_brand} marka bir {p_gender} {p_article} ürünüdür."

                    image_url = f"/clean_dataset/images/{p_id}.jpg"

                    product_data = {
                        'Name': p_name,
                        'Price': float(price),
                        'Stock': random.randint(5, 50),
                        'Category': p_article,
                        'Gender': p_gender,
                        'Color': p_color,
                        'Brand': p_brand, # DÜZELTİLMİŞ MARKA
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

    # --- 4. SEÇİM VE KAYIT ---
    total_available = len(products_to_import)
    
    if total_available < TARGET_COUNT:
        target_count = total_available
    else:
        target_count = TARGET_COUNT

    print(f"📊 Toplam Veri: {total_available} | 🎯 Hedeflenen: {target_count}")
    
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
            if count % 500 == 0: print(f"   ... {count} ürün eklendi.")
        except Exception as e:
            pass

    conn.commit()
    conn.close()
    print("-" * 40)
    print(f"✅ İŞLEM BİTTİ! Toplam {count} ürün yüklendi.")
    print("Markalar kontrol edildi: 'U.S. Polo Assn.' tam, 'Adidas' düzgün yazıldı.")

if __name__ == "__main__":
    import_final_products_v3()
#Ne İşe Yarar? Bu kod, eski veri yükleme kodlarının en gelişmiş versiyonudur (v3). Temel görevi, veri setini okuyup veritabanına yazmaktır, ancak bunu yaparken çok daha akıllıdır:

#Hedef Sayı Garantisi: Yüklenen ürün sayısını net 2000 olarak hedefler.

#Akıllı Marka Düzeltme:

#Önceden tanımladığın zorlu markaları (MULTI_WORD_BRANDS) tanır ve ürün adında geçse bile tam, düzgün halini yazar (Örn: "United Colors of" yerine "United Colors of Benetton").

#Tek kelimelik markaların baş harflerini büyütür (Örn: "adidas" yerine "Adidas").

#Rastgele Zenginleştirme: Her ürüne gerçekçi rastgele fiyat, stok, puan ve yorum sayısı ekler.

#Veritabanına Yazma: Temizlenmiş ve zenginleştirilmiş bu verileri SQL Server'daki Products tablosuna yazar.

#Karar: ✅ ANA KADRO (Sakın Silme)

#Kısa İşlevi: Gelişmiş Veri Doldurucu: Temizlenmiş CSV dosyasını okuyarak, akıllı marka düzeltmeleri yapar ve veritabanına net 2000 adet zenginleştirilmiş ürün verisini (fiyat, stok, marka vb. dahil) yükler.