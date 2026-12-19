"""Görselle arama: kullanıcının fotoğrafına en çok benzeyen ürünleri bulur.

- Model: CLIP (clip-ViT-B-32). Servis açılırken arka planda BİR KEZ yüklenir (eskiden her aramada yükleniyordu).
- Ürün vektörleri: veritabanındaki Products.ImageVector (net 600x800 resimlerden çıkarıldı). Node açılışta
  bunları servise gönderir; bellekte numpy matrisi olarak tutulur, data/ klasörüne kaydedilir.
- Kullanıcı fotoğrafı: arka plan silinir (rembg varsa), kıyafet kırpılıp beyaz zemine ortalanır;
  böylece katalog resimlerine (beyaz zemin, ortada ürün) benzer hale gelir.
- Kategori tahmini: CLIP fotoğrafı "a photo of a shirt / a dress ..." metinleriyle karşılaştırır.
  Tahmin güvenliyse aynı kategorideki ürünler öne alınır.
"""
import io
import json
import threading
from pathlib import Path

import numpy as np
from PIL import Image, ImageOps

KATEGORI_EN = {
    "Tshirts": "a t-shirt", "Shirts": "a button-up shirt", "Tops": "a women's top or blouse", "Dresses": "a dress",
    "Skirts": "a skirt", "Jeans": "a pair of jeans", "Trousers": "a pair of trousers", "Shorts": "a pair of shorts",
    "Track Pants": "a pair of track pants", "Leggings": "leggings", "Jackets": "a jacket", "Blazers": "a blazer",
    "Sweatshirts": "a sweatshirt or hoodie", "Sweaters": "a knitted sweater", "Kurtas": "a long kurta tunic",
    "Casual Shoes": "a pair of sneakers", "Sports Shoes": "a pair of running shoes", "Formal Shoes": "a pair of formal leather shoes",
    "Heels": "a pair of high heels", "Flats": "a pair of flat shoes", "Sandals": "a pair of sandals",
    "Flip Flops": "a pair of flip flops", "Handbags": "a handbag", "Backpacks": "a backpack", "Watches": "a wrist watch",
    "Belts": "a belt", "Sunglasses": "a pair of sunglasses", "Wallets": "a wallet", "Socks": "a pair of socks", "Caps": "a cap",
}


class GorselArama:
    def __init__(self, klasor, model_adi="clip-ViT-B-32"):
        self.model_adi = model_adi
        self.dosya = Path(klasor) / "gorsel_vektorler.npz"
        self.vek = {}
        self._kilit = threading.RLock()
        self._mat = None
        self.model = None
        self._sil = None
        self._oturum = None
        self.hazir = False
        self.hata = None
        self.arka_plan_sil = False
        self._yukle()
        threading.Thread(target=self._model_yukle, daemon=True).start()

    # ---------- model ----------
    def _model_yukle(self):
        try:
            from sentence_transformers import SentenceTransformer
            print("Görsel arama modeli yükleniyor:", self.model_adi)
            self.model = SentenceTransformer(self.model_adi)
            self.kat_ad = list(KATEGORI_EN)
            self.kat_M = self.model.encode([f"a product photo of {v}" for v in KATEGORI_EN.values()],
                                           normalize_embeddings=True, convert_to_numpy=True)
            try:
                from rembg import new_session, remove
                self._oturum = new_session("u2net")
                self._sil = remove
                self.arka_plan_sil = True
            except Exception as h:
                print("Arka plan silme (rembg) kullanılamıyor, fotoğraf olduğu gibi aranacak:", h)
            self.hazir = True
            print(f"Görsel arama hazır: {len(self.vek)} ürün vektörü, arka plan silme: {self.arka_plan_sil}")
        except Exception as h:
            self.hata = f"{type(h).__name__}: {h}"
            print("Görsel arama modeli yüklenemedi:", self.hata)

    # ---------- vektör deposu ----------
    def _yukle(self):
        if self.dosya.exists():
            try:
                d = np.load(self.dosya)
                self.vek = {int(i): v for i, v in zip(d["ids"], d["vek"])}
            except Exception as h:
                print("Görsel vektör dosyası okunamadı:", h)

    def kaydet(self):
        with self._kilit:
            ids = list(self.vek)
            vek = np.stack([self.vek[i] for i in ids]) if ids else np.zeros((0, 512), np.float32)
            np.savez(self.dosya, ids=np.array(ids, dtype=np.int64), vek=vek)

    def ekle(self, kayitlar):
        """kayitlar: [{"id": 123, "v": [..512..] veya JSON metni}]"""
        n = 0
        with self._kilit:
            for k in kayitlar:
                try:
                    v = k["v"]
                    v = np.asarray(json.loads(v) if isinstance(v, str) else v, dtype=np.float32)
                    if v.ndim != 1 or v.size < 64:
                        continue
                    nn = np.linalg.norm(v)
                    if nn:
                        self.vek[int(k["id"])] = v / nn
                        n += 1
                except Exception:
                    continue
            self._mat = None
        return n

    def __len__(self):
        return len(self.vek)

    def _matris(self):
        with self._kilit:
            if self._mat is None:
                ids = list(self.vek)
                M = np.stack([self.vek[i] for i in ids]) if ids else np.zeros((0, 512), np.float32)
                self._mat = (np.array(ids, dtype=np.int64), M)
            return self._mat

    # ---------- fotoğraf ----------
    def hazirla(self, bayt, sil=True):
        img = Image.open(io.BytesIO(bayt))
        img = ImageOps.exif_transpose(img).convert("RGB")
        img.thumbnail((900, 900))
        if sil and self.arka_plan_sil:
            try:
                rgba = self._sil(img, session=self._oturum).convert("RGBA")
                kutu = rgba.split()[3].point(lambda a: 255 if a > 20 else 0).getbbox()
                if kutu and (kutu[2] - kutu[0]) * (kutu[3] - kutu[1]) > 0.02 * img.width * img.height:
                    rgba = rgba.crop(kutu)
                    # katalog resimleri gibi: 3:4 beyaz zemin, kıyafet ortada ve kenarda biraz boşluk
                    w, h = rgba.size
                    W = int(max(w, h * 0.75) * 1.12)
                    H = int(W / 0.75)
                    zemin = Image.new("RGB", (W, H), (255, 255, 255))
                    zemin.paste(rgba, ((W - w) // 2, (H - h) // 2), rgba)
                    img = zemin
            except Exception as h:
                print("Arka plan silinemedi, fotoğraf olduğu gibi kullanılıyor:", h)
        return img

    def vektorle(self, bayt, arka_plan_sil=True):
        img = self.hazirla(bayt, arka_plan_sil)
        return self.model.encode(img, normalize_embeddings=True, convert_to_numpy=True).astype(np.float32)

    def kategori(self, v):
        s = self.kat_M @ v * 100.0
        p = np.exp(s - s.max())
        p /= p.sum()
        i = int(p.argmax())
        return self.kat_ad[i], float(p[i])

    # ---------- arama ----------
    def ara(self, v, depo, k=8, kategori=None):
        ids, M = self._matris()
        if len(ids) == 0:
            return []
        s = M @ v
        meta = depo.meta  # aktif ve stoktaki ürünler (Node yalnızca aktif ürünleri gönderir)
        sira = np.argsort(-s)
        aday = []
        for j in sira[: max(400, k * 40)]:
            m = meta.get(int(ids[j]))
            if not m:
                continue
            if m.get("Stock") is not None and float(m.get("Stock") or 0) <= 0:
                continue
            skor = float(s[j])
            if kategori and m.get("Category") == kategori:
                skor += 0.04  # tahmin edilen türle aynıysa öne al
            aday.append((skor, float(s[j]), int(ids[j])))
        aday.sort(reverse=True)
        return [{"id": pid, "skor": round(ham, 4)} for _, ham, pid in aday[:k]]
