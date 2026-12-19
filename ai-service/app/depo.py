"""Embedding modeli + ürün vektör deposu + stil rehberi deposu.

- Embedding: Hugging Face 'intfloat/multilingual-e5-small' (Türkçe sorgu <-> İngilizce ürün adı eşleşir).
- Depo: numpy matrisi (kosinüs benzerliği = normalize vektörlerin iç çarpımı). 50 bin ürüne kadar
  kaba kuvvet arama milisaniyeler sürer; ayrı bir vektör veritabanına gerek yoktur.
- Kalıcılık: vektörler data/ klasörüne kaydedilir; ürün metni değişmediyse yeniden hesaplanmaz.
"""
import hashlib
import json
import os
import re
import threading
import zlib
from pathlib import Path

import numpy as np

from .turkce import CINSIYET_TR, KATEGORI_TR, KULLANIM_TR, RENK_TR, SEZON_TR, norm


class Embedder:
    def __init__(self, model_adi: str, arka_uc: str = "hf"):
        self.model_adi = model_adi
        self.e5 = "e5" in model_adi.lower()
        if arka_uc == "hash":  # testler için: model indirmeden çalışan basit vektörleyici
            self._m, self.boyut = None, 512
            self.model_adi = "hash-test"
        else:
            from sentence_transformers import SentenceTransformer
            self._m = SentenceTransformer(model_adi, device=os.getenv("EMBED_DEVICE") or None)
            boyut = getattr(self._m, "get_embedding_dimension", None) or self._m.get_sentence_embedding_dimension
            self.boyut = boyut()

    def vektorle(self, metinler, tur: str) -> np.ndarray:
        if self.e5:
            metinler = [f"{tur}: {m}" for m in metinler]
        if self._m is None:
            return np.stack([self._hash(m) for m in metinler]) if metinler else np.zeros((0, self.boyut), np.float32)
        v = self._m.encode(metinler, batch_size=64, normalize_embeddings=True, convert_to_numpy=True,
                           show_progress_bar=False)
        return v.astype(np.float32)

    def _hash(self, metin):
        v = np.zeros(self.boyut, np.float32)
        t = norm(re.sub(r"^(query|passage): ", "", metin))
        for k in re.findall(r"\w+", t):
            for p in [k] + [k[i:i + 4] for i in range(max(1, len(k) - 3))]:
                v[zlib.crc32(p.encode()) % self.boyut] += 1.0
        n = np.linalg.norm(v)
        return v / n if n else v


def urun_metni(u: dict) -> str:
    """Bir ürünü embedding için tek bir Türkçe+İngilizce metne çevirir."""
    p = [str(u.get("ProductName") or "").strip()]
    if u.get("Category"):
        p.append(f"Kategori: {KATEGORI_TR.get(u['Category'], u['Category'])} ({u['Category']})")
    if u.get("Color"):
        p.append(f"Renk: {RENK_TR.get(u['Color'], u['Color'])}")
    if u.get("Gender"):
        p.append(f"Cinsiyet: {CINSIYET_TR.get(u['Gender'], u['Gender'])}")
    if u.get("Season"):
        p.append(f"Sezon: {SEZON_TR.get(u['Season'], u['Season'])}")
    if u.get("Usage"):
        p.append(f"Kullanım: {KULLANIM_TR.get(u['Usage'], u['Usage'])}")
    if u.get("Brand"):
        p.append(f"Marka: {u['Brand']}")
    ek = str(u.get("LLM_Context") or u.get("Description") or "").strip()
    if ek:
        p.append(ek[:300])
    return ". ".join(x for x in p if x)


SAKLANAN = ["ProductID", "ProductName", "Brand", "Category", "Color", "Gender", "Season", "Usage", "Price",
            "Rating", "ReviewCount", "Stock", "IsActive", "ImageURL", "SellerName"]


class UrunDeposu:
    def __init__(self, embedder: Embedder, klasor: str):
        self.e = embedder
        self.klasor = Path(klasor)
        self.klasor.mkdir(parents=True, exist_ok=True)
        self.meta, self.vek, self.ozet = {}, {}, {}
        self._kilit = threading.RLock()
        self._anlik = None
        self._yukle()

    # ---------- kalıcılık ----------
    def _dosyalar(self):
        ad = re.sub(r"[^a-zA-Z0-9]+", "_", self.e.model_adi)
        return self.klasor / f"urunler_{ad}.npz", self.klasor / f"urunler_{ad}.json"

    def _yukle(self):
        npz, js = self._dosyalar()
        if not (npz.exists() and js.exists()):
            return
        try:
            d = np.load(npz)
            m = json.loads(js.read_text(encoding="utf-8"))
            for i, v in zip(d["ids"].tolist(), d["vek"]):
                k = str(i)
                if k in m["meta"]:
                    self.meta[int(i)], self.vek[int(i)], self.ozet[int(i)] = m["meta"][k], v, m["ozet"][k]
        except Exception as h:  # bozuk dosya: baştan oluşturulur
            print("Depo yüklenemedi, sıfırdan başlanacak:", h)

    def kaydet(self):
        with self._kilit:
            npz, js = self._dosyalar()
            ids = list(self.vek.keys())
            vek = np.stack([self.vek[i] for i in ids]) if ids else np.zeros((0, self.e.boyut), np.float32)
            np.savez(npz, ids=np.array(ids, dtype=np.int64), vek=vek)
            js.write_text(json.dumps({"meta": {str(i): self.meta[i] for i in ids},
                                      "ozet": {str(i): self.ozet[i] for i in ids}}, ensure_ascii=False),
                          encoding="utf-8")

    # ---------- güncelleme ----------
    def ekle(self, urunler) -> int:
        """Ürünleri ekler/günceller. Metni değişmeyen ürün yeniden vektörlenmez. Hesaplanan vektör sayısını döndürür."""
        yeni = []
        for u in urunler:
            try:
                pid = int(u["ProductID"])
            except (KeyError, TypeError, ValueError):
                continue
            metin = urun_metni(u)
            oz = hashlib.md5(metin.encode("utf-8")).hexdigest()
            meta = {k: u.get(k) for k in SAKLANAN}
            with self._kilit:
                self.meta[pid] = meta
                if self.ozet.get(pid) != oz or pid not in self.vek:
                    yeni.append((pid, metin, oz))
                self._anlik = None
        for i in range(0, len(yeni), 256):
            parca = yeni[i:i + 256]
            v = self.e.vektorle([m for _, m, _ in parca], "passage")
            with self._kilit:
                for (pid, _, oz), vv in zip(parca, v):
                    self.vek[pid], self.ozet[pid] = vv, oz
                self._anlik = None
        return len(yeni)

    def sil(self, ids):
        with self._kilit:
            for i in ids:
                self.meta.pop(int(i), None), self.vek.pop(int(i), None), self.ozet.pop(int(i), None)
            self._anlik = None

    def sadece_bunlar(self, tut):
        tut = {int(i) for i in tut}
        self.sil([i for i in list(self.meta) if i not in tut])

    def __len__(self):
        return len(self.vek)

    # ---------- arama için anlık görüntü ----------
    def anlik(self):
        with self._kilit:
            if self._anlik is None:
                ids = [i for i in self.vek if i in self.meta]
                M = np.stack([self.vek[i] for i in ids]) if ids else np.zeros((0, self.e.boyut), np.float32)
                ms = [self.meta[i] for i in ids]
                kol = lambda k: np.array([str(m.get(k) or "") for m in ms], dtype=object)
                sayi = lambda k, d=0.0: np.array([float(m.get(k) or d) for m in ms], dtype=np.float32)
                aktif = np.array([(m.get("IsActive") is None or bool(m.get("IsActive"))) and
                                  (m.get("Stock") is None or float(m.get("Stock") or 0) > 0) for m in ms], dtype=bool)
                self._anlik = {
                    "ids": np.array(ids, dtype=np.int64), "M": M, "meta": ms, "aktif": aktif,
                    "Category": kol("Category"), "Color": kol("Color"), "Gender": kol("Gender"),
                    "Season": kol("Season"), "Usage": kol("Usage"), "Price": sayi("Price"), "Rating": sayi("Rating"),
                }
            return self._anlik


class BilgiDeposu:
    """knowledge/*.md dosyalarını '## ' başlıklarına göre parçalara ayırıp vektörler."""

    def __init__(self, embedder: Embedder, klasor: str):
        self.parcalar = []
        for dosya in sorted(Path(klasor).glob("*.md")):
            bolumler = re.split(r"^## ", dosya.read_text(encoding="utf-8"), flags=re.M)[1:]
            for b in bolumler:
                baslik, _, govde = b.partition("\n")
                if govde.strip():
                    self.parcalar.append({"baslik": baslik.strip(), "metin": govde.strip(), "dosya": dosya.name})
        self.M = embedder.vektorle([f"{p['baslik']}. {p['metin']}" for p in self.parcalar], "passage")

    def ara(self, qv: np.ndarray, k: int = 3, esik: float = 0.0):
        if not self.parcalar:
            return []
        s = self.M @ qv
        sira = np.argsort(-s)[:k]
        return [dict(self.parcalar[i], skor=float(s[i])) for i in sira if s[i] >= esik]
