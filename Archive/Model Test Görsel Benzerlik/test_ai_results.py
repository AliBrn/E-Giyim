import pyodbc
import json
import numpy as np
from sklearn.metrics.pairwise import cosine_similarity
import matplotlib.pyplot as plt
import matplotlib.image as mpimg
import os

# --- AYARLAR ---
IMAGE_BASE_DIR = r"C:\Users\msi\Desktop\ETicaret-Projem\frontend\public"

def visual_test_kurtis():
    print("--- 👗 KADIN GİYİM TESTİ (Kurtis/Dresses) ---")
    
    conn = pyodbc.connect(
        r'DRIVER={SQL Server};'
        r'SERVER=.\SQLEXPRESS;'
        r'DATABASE=fotograf_db;'
        r'Trusted_Connection=yes;'
    )
    cursor = conn.cursor()

    # 1. HEDEF SEÇİMİ (Önce 'Kurtis' dene, yoksa 'Dresses')
    target_category = 'Kurtis'
    
    # Veritabanında Kurti var mı kontrol et
    cursor.execute("SELECT COUNT(*) FROM Products WHERE Category = 'Kurtis'")
    count = cursor.fetchone()[0]
    
    if count == 0:
        print("⚠️ Veri setinde 'Kurtis' bulunamadı, 'Dresses' (Elbise) deneniyor...")
        target_category = 'Dresses'

    # Rastgele bir hedef seç
    cursor.execute("""
        SELECT TOP 1 ProductID, ProductName, Category, Gender, ImageVector, ImageURL, Usage, Color
        FROM Products 
        WHERE Category = ? 
          AND Gender = 'Women' 
          AND ImageVector IS NOT NULL
        ORDER BY NEWID()
    """, (target_category,))
    
    target = cursor.fetchone()

    if not target:
        print("❌ Hiç Kadın ürünü bulunamadı.")
        return

    target_vec = json.loads(target.ImageVector)
    
    print(f"🎯 HEDEF SEÇİLDİ: {target.ProductName}")
    print(f"   Kategori: {target.Category}")
    print(f"   Renk: {target.Color}")
    print(f"   Tarz: {target.Usage}")

    # 2. ADAYLARI ARA (Strict Filtering)
    # Sadece aynı kategorideki kadın ürünlerini getir.
    
    sql = """
        SELECT TOP 10 ProductID, ProductName, Category, ImageVector, ImageURL, Color
        FROM Products 
        WHERE Category = ? 
          AND Gender = 'Women' 
          AND ProductID != ? 
          AND ImageVector IS NOT NULL
    """
    cursor.execute(sql, (target_category, target.ProductID))
    candidates = cursor.fetchall()
    
    print(f"🔎 Havuzda {len(candidates)} aday bulundu...")

    # 3. BENZERLİK HESAPLA
    results = []
    target_np = np.array(target_vec).reshape(1, -1)

    for cand in candidates:
        cand_vec = json.loads(cand.ImageVector)
        cand_np = np.array(cand_vec).reshape(1, -1)
        score = cosine_similarity(target_np, cand_np)[0][0]
        results.append((cand, score))

    results.sort(key=lambda x: x[1], reverse=True)

    # 4. GÖRSELLEŞTİRME
    plt.figure(figsize=(16, 6))

    # --- Hedef ---
    ax = plt.subplot(1, 6, 1)
    img_path = os.path.join(IMAGE_BASE_DIR, target.ImageURL.lstrip('/\\')).replace("/", "\\")
    try:
        img = mpimg.imread(img_path)
        plt.imshow(img)
        plt.title(f"HEDEF\n{target.Category}\n{target.Color}", color="red", fontweight="bold")
    except: plt.text(0.5, 0.5, "Resim Yok")
    plt.axis('off')

    # --- Sonuçlar ---
    for i, (item, score) in enumerate(results[:5]):
        ax = plt.subplot(1, 6, i + 2)
        img_path = os.path.join(IMAGE_BASE_DIR, item.ImageURL.lstrip('/\\')).replace("/", "\\")
        
        try:
            img = mpimg.imread(img_path)
            plt.imshow(img)
            
            # Puanı ve Rengi yazalım
            plt.title(f"#{i+1} (%{int(score*100)})\n{item.Color}", fontsize=10)
        except: 
            plt.text(0.5, 0.5, "Resim Yok", ha='center')
        
        plt.axis('off')

    plt.suptitle(f"Benzerlik Testi: {target_category} (Arka Plan Temizlenmiş Veri)", fontsize=16)
    plt.tight_layout()
    plt.show()

if __name__ == "__main__":
    visual_test_kurtis()
    
#Ne İşe Yarar? Bu kod, sadece Kadın Giyim ürünlerinin (öncelikli olarak 'Kurtis' veya bulunamazsa 'Dresses') görsel benzerliğini test etmek için tasarlanmıştır.

#Hedef Seçimi: Veritabanından rastgele bir Kadın Giyim ürünü (Kurtis veya Dresses) seçer.

#Sıkı Filtreleme: Sadece seçilen ürünle aynı kategori ve aynı cinsiyetteki (Women) diğer ürünleri arama havuzuna alır.

#Benzerlik Hesaplama: Seçilen hedef ürünün ImageVector'ünü, havuzdaki tüm adayların vektörleriyle karşılaştırır (Kosinüs Benzerliği).

#Görsel Raporlama: matplotlib kütüphanesini kullanarak, bir pencere açar. Bu pencerede solda hedef ürün, sağda ise en çok benzeyen ilk 5 ürünü benzerlik puanlarıyla birlikte gösterir.

#Bu sayede, Kadın Giyim segmentinde yaptığımız görsel benzerlik motorunun doğru çalışıp çalışmadığını gözle kontrol edebiliriz (Örneğin, kırmızı bir Kurtis'in yanında kırmızı Kurtisler mi çıkıyor?).