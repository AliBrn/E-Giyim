import pyodbc
import csv
import os
import random

# --- BAĞLANTI AYARLARI ---
conn_str = (
    r'DRIVER={SQL Server};'
    r'SERVER=.\SQLEXPRESS;'
    r'DATABASE=fotograf_db;'
    r'Trusted_Connection=yes;'
)

# --- DOSYA YOLLARI ---
PROJECT_ROOT = r"C:\Users\msi\Desktop\ETicaret-Projem" 
# 'frontend' klasörünü yolun içine dahil etmiyoruz çünkü public onun altında değilmiş gibi görünebilir,
# ama senin yapında frontend/public içindeyse aşağıdaki yol doğrudur:
CLEAN_DIR = os.path.join(PROJECT_ROOT, r"frontend\public\clean_dataset")
CSV_PATH = os.path.join(CLEAN_DIR, "clean_styles.csv")

def import_smart_sequential():
    print("--- 🧠 AKILLI VE SIRALI YÜKLEME (ID 2001'DEN DEVAM) ---")
    
    # Her seferinde kaç ürün yüklensin?
    MIN_IMPORT_COUNT = 500 

    if not os.path.exists(CSV_PATH):
        print(f"❌ Dosya bulunamadı: {CSV_PATH}")
        return

    conn = pyodbc.connect(conn_str)
    cursor = conn.cursor()

    # --- 1. ADIM: HANGİ ÜRÜNLER ZATEN VAR? (RESİM URL'SİNDEN ANLAYACAĞIZ) ---
    print("🔍 Veritabanındaki mevcut ürünler 'ImageURL' üzerinden taranıyor...")
    
    # ID'ler 1,2,3 olduğu için kontrolü ProductID ile yapamayız.
    # ImageURL şuna benziyor: "/clean_dataset/images/4089.jpg"
    # Buradan "4089"u çekip "bu ürün var" dememiz lazım.
    
    cursor.execute("SELECT ImageURL FROM Products WHERE ImageURL IS NOT NULL")
    
    existing_csv_ids = set()
    for row in cursor.fetchall():
        url = row[0]
        # URL'den sadece rakamı (ID'yi) sıyırıp alıyoruz
        # Örnek: "/.../4089.jpg" -> "4089"
        try:
            filename = url.split('/')[-1]  # "4089.jpg"
            csv_id = filename.split('.')[0] # "4089"
            existing_csv_ids.add(csv_id)
        except:
            continue

    print(f"🗄️ Veritabanında tespit edilen Orijinal CSV ID sayısı: {len(existing_csv_ids)}")


    # --- 2. ADIM: CSV OKU VE EKSİKLERİ BUL ---
    print("📄 CSV okunuyor ve eksikler belirleniyor...")
    products_to_import = []
    
    MULTI_WORD_BRANDS = ["United Colors of Benetton", "U.S. Polo Assn.", "Gini and Jony", "Jealous 21", "French Connection", "Flying Machine", "Indigo Nation", "Mother Earth", "John Miller", "John Players", "Mark Taylor", "Peter England", "Classic Polo", "Red Rose", "Red Tape", "Wildcraft", "American Swan", "Global Desi", "Indian Terrain"]

    try:
        with open(CSV_PATH, mode='r', encoding='utf-8') as f:
            reader = csv.DictReader(f)
            reader.fieldnames = [name.strip() for name in reader.fieldnames]

            for row in reader:
                p_id = row.get('id')
                if not p_id: continue
                
                # Eğer bu CSV ID'si zaten veritabanındaki resimlerde varsa ATLA
                if str(p_id) in existing_csv_ids:
                    continue 

                # --- BURASI YENİ ÜRÜN! HAZIRLAYALIM ---
                p_name = row.get('productDisplayName') or "Moda Ürünü"
                
                # Marka Temizliği
                p_brand = "Generic"
                brand_found = False
                for special_brand in MULTI_WORD_BRANDS:
                    if p_name.lower().startswith(special_brand.lower().split()[0].lower()): 
                         p_brand = special_brand 
                         brand_found = True
                         break
                if not brand_found and len(p_name.split()) > 0:
                    p_brand = p_name.split()[0].title() 

                p_article = row.get('articleType')
                p_gender = row.get('gender')
                p_color = row.get('baseColour')
                p_season = row.get('season')
                p_usage = row.get('usage')
                p_year = row.get('year')
                price = random.randint(300, 1500)
                llm_text = f"Bu ürün {p_season} sezonuna ait, {p_color} renkte, {p_usage} kullanımına uygun, {p_brand} marka bir {p_gender} {p_article} ürünüdür."

                products_to_import.append({
                    # DİKKAT: 'ID'yi buraya ProductID olarak eklemiyoruz!
                    # Sadece resim yolunu oluşturmak için kullanacağız.
                    'CsvID': p_id, 
                    'Name': p_name, 'Price': float(price), 'Stock': random.randint(5, 50),
                    'ImageURL': f"/clean_dataset/images/{p_id}.jpg", 
                    'Category': p_article, 'Gender': p_gender, 'Color': p_color, 
                    'Brand': p_brand, 'Season': p_season, 'Usage': p_usage, 
                    'Year': int(float(p_year)) if p_year else 2024,
                    'LLM_Context': llm_text, 'Etiketler': f"{p_gender}, {p_color}, {p_article}, {p_season}, {p_brand}",
                    'SellerID': 1 
                })

    except Exception as e:
        print(f"❌ Okuma Hatası: {e}")
        return

    total_missing = len(products_to_import)
    print(f"✅ Tespit Edilen Eksik Ürün: {total_missing} adet.")
    
    target_count = min(total_missing, MIN_IMPORT_COUNT)
    
    if target_count == 0:
        print("🎉 Tüm ürünler zaten veritabanında!")
        return
        
    print(f"🎯 Hedeflenen Yükleme Sayısı: {target_count} adet.")
    selected_products = random.sample(products_to_import, target_count)

    # --- 3. ADIM: YÜKLEME (SQL ID ÜRETECEK) ---
    print("💾 SQL'e yazılıyor (ID'ler otomatik 2001'den devam edecek)...")
    
    # SQL Sorgusu: ProductID YOK! SQL kendisi verecek.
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
            if count % 100 == 0: print(f"   ... {count} ürün eklendi.")
        
        except Exception as e:
            print(f"❌ Hata (CSV ID: {p['CsvID']}): {e}")

    conn.commit()
    conn.close()
    
    print("-" * 40)
    print(f"✅ İŞLEM BİTTİ! Toplam {count} ürün eklendi.")
    print("Ürünlerin ID'leri 2001, 2002... şeklinde devam etti.")
    print("Ama resim yolları (/images/15970.jpg) doğru şekilde korundu.")

if __name__ == "__main__":
    import_smart_sequential()
    
    
# tÜM EKSİK ÜRÜNLERİ YÜKLEDİK SORUN KALMADI