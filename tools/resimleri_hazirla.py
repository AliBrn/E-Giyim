"""Ürün fotoğraflarını Kaggle veri setinden hazırlar (projeyi yeni kuran herkes bir kez çalıştırır).

Kaynak: Kaggle "Fashion Product Images Dataset" (paramaggarwal)
  - Tam sürüm (~25 GB, net resimler):   https://www.kaggle.com/datasets/paramaggarwal/fashion-product-images-dataset
  - Küçük sürüm (~600 MB, 60x80 resim): https://www.kaggle.com/datasets/paramaggarwal/fashion-product-images-small
Zip dosyası AÇILMADAN okunur; istersen açılmış klasörü de verebilirsin.

Yapılan:
  1. database/veri/Products.jsonl.gz içindeki ürünlerin resimleri seçilir (19.572 ürün, sadece giyim)
  2. frontend/public/clean_dataset/images/<id>.jpg  -> 600x800, beyaz zemine ortalanmış
  3. frontend/public/clean_dataset/thumbs/<id>.webp -> 300x400 önizleme (ürün kartları hızlı açılır)
Yarıda kalırsa tekrar çalıştır: hazır olanları atlar.

Kullanım:
  python tools/resimleri_hazirla.py --kaynak "C:\\Users\\ben\\Downloads\\fashion-product-images-dataset.zip"
  python tools/resimleri_hazirla.py --kaynak ./fashion-dataset          (açılmış klasör)
Gerekli paket: pip install pillow
"""
import argparse
import gzip
import io
import json
import os
import re
import sys
import time
import zipfile
from concurrent.futures import ThreadPoolExecutor

from PIL import Image

KOK = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
URUNLER = os.path.join(KOK, "database", "veri", "Products.jsonl.gz")
HEDEF = os.path.join(KOK, "frontend", "public", "clean_dataset")
BUYUK, KUCUK = (600, 800), (300, 400)


def gerekli_idler():
    if not os.path.isfile(URUNLER):
        sys.exit(f"{URUNLER} bulunamadı. Proje klasöründen çalıştırdığından emin ol.")
    idler = set()
    with gzip.open(URUNLER, "rt", encoding="utf-8") as f:
        bas = json.loads(f.readline())
        sira = [c["ad"] for c in bas["kolonlar"]].index("ImageURL")
        for satir in f:
            m = re.search(r"/(\d+)\.jpg$", json.loads(satir)[sira] or "")
            if m:
                idler.add(m.group(1))
    return idler


def kaynak_ac(yol):
    """id -> bayt okuyucu"""
    if os.path.isfile(yol) and zipfile.is_zipfile(yol):
        z = zipfile.ZipFile(yol)
        harita = {}
        for ad in z.namelist():
            m = re.search(r"(?:^|/)images/(\d+)\.jpg$", ad, re.I)
            if m:
                harita[m.group(1)] = ad
        return harita, lambda pid: z.read(harita[pid])
    if os.path.isdir(yol):
        harita = {}
        for kok, _, dosyalar in os.walk(yol):
            for d in dosyalar:
                m = re.fullmatch(r"(\d+)\.jpg", d, re.I)
                if m:
                    harita[m.group(1)] = os.path.join(kok, d)
        return harita, lambda pid: open(harita[pid], "rb").read()
    sys.exit(f"Kaynak bulunamadı ya da zip değil: {yol}")


def isle(pid, oku):
    buyuk = os.path.join(HEDEF, "images", pid + ".jpg")
    kucuk = os.path.join(HEDEF, "thumbs", pid + ".webp")
    if os.path.exists(buyuk) and os.path.exists(kucuk):
        return "atla"
    img = Image.open(io.BytesIO(oku(pid)))
    img.draft("RGB", BUYUK)  # JPEG'i küçülterek çöz: çok daha hızlı
    img = img.convert("RGB")
    img.thumbnail(BUYUK, Image.LANCZOS)
    if img.width < BUYUK[0] and img.height < BUYUK[1]:  # küçük sürüm: oranı koruyarak büyüt
        oran = min(BUYUK[0] / img.width, BUYUK[1] / img.height)
        img = img.resize((round(img.width * oran), round(img.height * oran)), Image.LANCZOS)
    tuval = Image.new("RGB", BUYUK, (255, 255, 255))
    tuval.paste(img, ((BUYUK[0] - img.width) // 2, (BUYUK[1] - img.height) // 2))
    tuval.save(buyuk + ".tmp", "JPEG", quality=85)
    os.replace(buyuk + ".tmp", buyuk)
    on = tuval.copy()
    on.thumbnail(KUCUK, Image.LANCZOS)
    on.save(kucuk + ".tmp", "WEBP", quality=78, method=4)
    os.replace(kucuk + ".tmp", kucuk)
    return "yeni"


def main():
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("--kaynak", required=True, help="Kaggle zip dosyası ya da açılmış klasör")
    a = p.parse_args()

    os.makedirs(os.path.join(HEDEF, "images"), exist_ok=True)
    os.makedirs(os.path.join(HEDEF, "thumbs"), exist_ok=True)
    idler = sorted(gerekli_idler())
    print(f"Katalogda {len(idler)} ürün resmi gerekiyor. Kaynak okunuyor...")
    harita, oku = kaynak_ac(a.kaynak)
    eksik = [i for i in idler if i not in harita]
    print(f"Kaynakta {len(harita)} resim var; {len(eksik)} ürünün resmi bulunamadı.")
    if len(eksik) > len(idler) / 2:
        sys.exit("Resimlerin yarısından fazlası yok: doğru Kaggle veri setini seçtiğinden emin ol.")

    sayac = {"yeni": 0, "atla": 0, "hata": 0}
    bas = time.time()
    hazir = [i for i in idler if i in harita]

    def guvenli(pid):
        try:
            return isle(pid, oku)
        except Exception as e:  # noqa: BLE001
            print(f"  Hata {pid}: {e}", file=sys.stderr)
            return "hata"

    # zip okuyucu iş parçacıkları arasında paylaşılamaz → zip için tek iş parçacığı
    zipten = os.path.isfile(a.kaynak) and zipfile.is_zipfile(a.kaynak)
    is_sayisi = 1 if zipten else max(2, (os.cpu_count() or 4) - 1)
    with ThreadPoolExecutor(max_workers=is_sayisi) as h:
        for i, s in enumerate(h.map(guvenli, hazir), 1):
            sayac[s] += 1
            if i % 1000 == 0:
                gecen = time.time() - bas
                print(f"  {i}/{len(hazir)}  ~{int(gecen / i * (len(hazir) - i) // 60)} dk kaldı")
    print(f"Bitti: {sayac['yeni']} yeni, {sayac['atla']} zaten hazırdı, {sayac['hata']} hata, "
          f"{len(eksik)} resim kaynakta yoktu. Süre: {int(time.time() - bas)} sn")


if __name__ == "__main__":
    main()
