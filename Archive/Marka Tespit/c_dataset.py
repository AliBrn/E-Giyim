import pandas as pd
import os
from collections import Counter

def analyze_brands_from_csv():
    print("--- 🕵️ MARKA İSİMLERİ ANALİZ EDİLİYOR ---")

    # 1. Dosya Yolu
    PROJECT_ROOT = r"C:\Users\msi\Desktop\ETicaret-Projem"
    CSV_PATH = os.path.join(PROJECT_ROOT, r"frontend\public\clean_dataset\clean_styles.csv")

    if not os.path.exists(CSV_PATH):
        print("❌ CSV dosyası bulunamadı!")
        return

    # 2. CSV Okuma
    try:
        df = pd.read_csv(CSV_PATH, usecols=['productDisplayName'])
        print(f"📄 Toplam {len(df)} ürün ismi taraniyor...")
    except Exception as e:
        print(f"❌ Okuma hatası: {e}")
        return

    # 3. İsim Analizi
    single_words = []
    double_words = []
    triple_words = []

    for name in df['productDisplayName'].dropna():
        # Gereksiz boşlukları temizle ve kelimelere ayır
        parts = name.strip().split()
        
        if len(parts) >= 1:
            single_words.append(parts[0]) # Örn: Nike
        
        if len(parts) >= 2:
            double_words.append(f"{parts[0]} {parts[1]}") # Örn: Free Authority
            
        if len(parts) >= 3:
            triple_words.append(f"{parts[0]} {parts[1]} {parts[2]}") # Örn: U.S. Polo Assn

    # 4. Sayım İşlemi (En sık geçenleri bul)
    top_single = Counter(single_words).most_common(40)
    top_double = Counter(double_words).most_common(30)
    top_triple = Counter(triple_words).most_common(20)

    # --- 5. RAPORLAMA ---
    
    print("\n--- 1️⃣ EN ÇOK GEÇEN TEK KELİMELER (Marka Adayları) ---")
    for word, count in top_single:
        print(f"{word}: {count}")

    print("\n--- 2️⃣ EN ÇOK GEÇEN İKİLİ İSİMLER (Dikkat Edilmesi Gerekenler) ---")
    # Sadece belli bir sayının üzerinde olanları gösterelim (Gürültüyü azaltmak için)
    filtered_double = [item for item in top_double if item[1] > 20]
    for word, count in filtered_double:
        print(f"{word}: {count}")

    print("\n--- 3️⃣ EN ÇOK GEÇEN ÜÇLÜ İSİMLER (Uzun Markalar) ---")
    filtered_triple = [item for item in top_triple if item[1] > 10]
    for word, count in filtered_triple:
        print(f"{word}: {count}")

    print("\n------------------------------------------------")
    print("💡 İPUCU: 2. ve 3. listedeki isimlere bak.")
    print("Örneğin 'United' tek başına anlamsızsa ve 2. listede 'United Colors' varsa,")
    print("3. listede de 'United Colors of' varsa, markamız 'United Colors of Benetton' demektir.")

if __name__ == "__main__":
    analyze_brands_from_csv()


# Ne İşe Yarar? Bu kodun amacı, ürün isimlerinin (productDisplayName) başlangıcını analiz ederek, veri setinde gizlenmiş gerçek marka isimlerini tespit etmektir.

# Ayırma: Ürün ismini kelimelere ayırır.

# Sayım: İsimlerin en çok geçen ilk kelimesini (Tekli Adaylar), ilk iki kelimesini (İkili Adaylar) ve ilk üç kelimesini (Üçlü Adaylar) sayar.

# Raporlama: Bu sayımlar sayesinde, örneğin "United" tek başına çok geçiyor, ama "United Colors of" üçlüsü daha az geçiyorsa, markanın adının uzun olduğunu (United Colors of Benetton gibi) anlarız.

# Bu analiz, daha önceki import_final_products.py kodunda kullandığımız Marka Ayıklama Mantığını geliştirmek için bir ön çalışma aracıdır.