import pyodbc
import os
import random
from PIL import Image
import time

# --- AYARLAR ---
IMAGE_FOLDER_PATH = r"C:\Users\msi\Desktop\ETicaret-Projem\frontend\myntradataset\images"

conn_str = (
    r'DRIVER={SQL Server};'
    r'SERVER=.\SQLEXPRESS;'
    r'DATABASE=fotograf_db;'
    r'Trusted_Connection=yes;'
)

def verify_images():
    print("🔍 Rastgele Doğrulama Testi Başlıyor...")
    
    conn = pyodbc.connect(conn_str)
    cursor = conn.cursor()

    # Rastgele 5 tane resimli ürün çek (SQL Server için NEWID() kullanılır)
    cursor.execute("SELECT TOP 5 ProductName, ImageURL FROM Products WHERE ImageURL IS NOT NULL ORDER BY NEWID()")
    products = cursor.fetchall()

    if not products:
        print("❌ Hiç ürün bulunamadı!")
        return

    for row in products:
        name = row.ProductName
        url = row.ImageURL # Örn: /images/1530.jpg
        
        # URL'den dosya adını ayıkla (1530.jpg)
        filename = os.path.basename(url)
        full_path = os.path.join(IMAGE_FOLDER_PATH, filename)
        
        print("-" * 40)
        print(f"📦 Ürün Adı:  {name}")
        print(f"🖼️ Dosya Adı: {filename}")
        
        if os.path.exists(full_path):
            print("✅ Resim Bulundu -> Açılıyor...")
            try:
                img = Image.open(full_path)
                img.show() # Resmi ekranda açar
                # Karışmaması için 1 saniye bekle
                time.sleep(1) 
            except:
                print("❌ Resim dosyası bozuk veya açılamadı.")
        else:
            print("❌ HATA: Resim klasörde yok!")

    print("-" * 40)
    print("Test Bitti. Resimler ürün ismine uyuyor mu?")

if __name__ == "__main__":
    verify_images()
    
    

#Bu dosya, projenin en başında yaptığımız bir Doğrulama ve Gözlem kodudur.

#Ne İşe Yarar? Bu kodun temel amacı, veritabanındaki kayıtların gerçekten doğru resimlerle eşleşip eşleşmediğini kontrol etmektir.

#Veritabanından rastgele 5 adet ürün seçer.

#Bu ürünlerin ImageURL sütunundaki dosya adını alır.

#Bu dosyanın senin bilgisayarındaki myntradataset\images klasöründe olup olmadığını kontrol eder.

#Eğer resim dosyasını bulursa, onu açar (img.show() komutu resmi bir pencerede gösterir).

#Böylece sen de ekranda açılan resme bakarak, "Bu gerçekten de o ürün müymüş?" diye manuel kontrol yaparsın.    