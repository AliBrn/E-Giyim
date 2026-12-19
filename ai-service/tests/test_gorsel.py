"""Görsel arama testleri: CLIP indirmeden, sahte modelle (renk ortalamasından vektör üretir)."""
import io
import os
import tempfile
import time

os.environ["EMBED_BACKEND"] = "hash"
os.environ["DATA_DIR"] = tempfile.mkdtemp()

import numpy as np  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402
from PIL import Image  # noqa: E402

from app import gorsel as G  # noqa: E402
from app import main  # noqa: E402


class SahteModel:
    """Resmin ortalama rengini 512 boyutlu vektöre gömer: aynı renk -> yüksek benzerlik."""
    def encode(self, x, normalize_embeddings=True, convert_to_numpy=True):
        def vek(img):
            r, g, b = np.asarray(img.convert("RGB"), np.float32).reshape(-1, 3).mean(0) / 255
            v = np.zeros(512, np.float32)
            v[:3] = [r - .5, g - .5, b - .5]
            v[3] = .05
            return v / np.linalg.norm(v)
        return np.stack([vek(i) for i in x]) if isinstance(x, list) else vek(x)


def _hazir_gorsel(g):
    g.model = SahteModel()
    g.kat_ad = list(G.KATEGORI_EN)
    g.kat_M = np.eye(len(g.kat_ad), 512, dtype=np.float32)
    g.hazir = True


def _png(renk, boyut=(300, 400)):
    b = io.BytesIO()
    Image.new("RGB", boyut, renk).save(b, "PNG")
    return b.getvalue()


def test_gorsel_arama():
    G.GorselArama._model_yukle = lambda self: None  # gerçek modeli indirme
    with TestClient(main.app) as c:
        _hazir_gorsel(main.S["gorsel"])
        urunler = [
            {"ProductID": 1, "ProductName": "Mavi Elbise", "Category": "Dresses", "Stock": 3, "IsActive": 1},
            {"ProductID": 2, "ProductName": "Kırmızı Elbise", "Category": "Dresses", "Stock": 3, "IsActive": 1},
            {"ProductID": 3, "ProductName": "Mavi Gömlek (stok yok)", "Category": "Shirts", "Stock": 0, "IsActive": 1},
        ]
        c.post("/index/urunler", json={"urunler": urunler})
        m = SahteModel()
        vekt = [{"id": 1, "v": m.encode(Image.new("RGB", (10, 10), (30, 60, 200))).tolist()},
                {"id": 2, "v": str(m.encode(Image.new("RGB", (10, 10), (200, 30, 30))).tolist())},  # JSON metni de kabul
                {"id": 3, "v": m.encode(Image.new("RGB", (10, 10), (30, 60, 205))).tolist()},
                {"id": 99, "v": m.encode(Image.new("RGB", (10, 10), (30, 60, 200))).tolist()}]  # dizinde olmayan ürün
        c.post("/gorsel/vektorler", json={"vektorler": vekt})
        for _ in range(100):
            h = c.get("/health").json()
            if h["gorsel"]["vektor"] == 4 and h["bekleyen"] == 0 and h["urun"] == 3:
                break
            time.sleep(0.05)
        assert h["gorsel"]["hazir"] and h["gorsel"]["vektor"] == 4

        r = c.post("/gorsel/ara?k=5", files={"resim": ("foto.png", _png((35, 65, 195)), "image/png")}).json()
        ids = [x["id"] for x in r["sonuclar"]]
        assert ids[0] == 1, r              # en benzer: mavi elbise
        assert 3 not in ids and 99 not in ids  # stokta yok / satışta değil
        assert "kategori" in r

        r = c.post("/gorsel/hesapla?id=2", files={"resim": ("u.png", _png((200, 30, 30)), "image/png")}).json()
        assert r["id"] == 2 and len(r["v"]) == 512

        bozuk = c.post("/gorsel/ara", files={"resim": ("x.png", b"bu resim degil", "image/png")})
        assert bozuk.status_code == 400


def test_arka_plan_kirpma():
    """Arka planı silinen kıyafet kırpılıp 3:4 beyaz zemine ortalanmalı."""
    g = G.GorselArama.__new__(G.GorselArama)
    g.arka_plan_sil = True
    g._oturum = None

    def sahte_sil(img, session=None):
        rgba = Image.new("RGBA", img.size, (0, 0, 0, 0))
        rgba.paste(Image.new("RGBA", (100, 300), (20, 40, 160, 255)), (400, 50))  # ortada olmayan kıyafet
        return rgba
    g._sil = sahte_sil
    out = g.hazirla(_png((120, 160, 90), (900, 600)))
    a = np.asarray(out)
    assert abs(out.width / out.height - 0.75) < 0.02
    assert (a[0, 0] == 255).all() and (a[-1, -1] == 255).all()          # köşeler beyaz (siyah değil)
    orta = a[a.shape[0] // 2, a.shape[1] // 2]
    assert orta[2] > 120 and orta[0] < 60                                  # kıyafet ortada
