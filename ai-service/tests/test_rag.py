"""Model indirmeden çalışan testler: EMBED_BACKEND=hash ve sahte dil modeli.
Çalıştırma:  cd ai-service && python -m pytest -q
"""
import json
import os
import tempfile
import time

os.environ["EMBED_BACKEND"] = "hash"
os.environ["DATA_DIR"] = tempfile.mkdtemp()

from fastapi.testclient import TestClient  # noqa: E402

from app import llm, main  # noqa: E402
from app.turkce import filtreler, niyet  # noqa: E402

URUNLER = [
    {"ProductID": 1, "ProductName": "Puma Men Grey T-shirt", "Brand": "Puma", "Category": "Tshirts", "Color": "Grey", "Gender": "Men", "Season": "Summer", "Usage": "Casual", "Price": 420, "Rating": 4.5, "Stock": 10, "IsActive": 1},
    {"ProductID": 2, "ProductName": "Nike Men Navy T-shirt", "Brand": "Nike", "Category": "Tshirts", "Color": "Navy Blue", "Gender": "Men", "Season": "Summer", "Usage": "Sports", "Price": 650, "Rating": 4.1, "Stock": 5, "IsActive": 1},
    {"ProductID": 3, "ProductName": "Roadster Women Blue Dress", "Brand": "Roadster", "Category": "Dresses", "Color": "Blue", "Gender": "Women", "Season": "Summer", "Usage": "Casual", "Price": 800, "Rating": 4.0, "Stock": 3, "IsActive": 1},
    {"ProductID": 4, "ProductName": "Arrow Men White Formal Shirt", "Brand": "Arrow", "Category": "Shirts", "Color": "White", "Gender": "Men", "Season": "Fall", "Usage": "Formal", "Price": 900, "Rating": 4.4, "Stock": 8, "IsActive": 1},
    {"ProductID": 5, "ProductName": "Park Avenue Men Navy Trousers", "Brand": "Park Avenue", "Category": "Trousers", "Color": "Navy Blue", "Gender": "Men", "Season": "Fall", "Usage": "Formal", "Price": 1100, "Rating": 4.2, "Stock": 4, "IsActive": 1},
    {"ProductID": 6, "ProductName": "Red Tape Men Brown Formal Shoes", "Brand": "Red Tape", "Category": "Formal Shoes", "Color": "Brown", "Gender": "Men", "Season": "Winter", "Usage": "Formal", "Price": 1500, "Rating": 4.6, "Stock": 2, "IsActive": 1},
    {"ProductID": 7, "ProductName": "Stoktan Kalkan Tişört", "Brand": "X", "Category": "Tshirts", "Color": "Grey", "Gender": "Men", "Price": 100, "Rating": 5, "Stock": 0, "IsActive": 1},
    {"ProductID": 8, "ProductName": "Pasif Tişört", "Brand": "X", "Category": "Tshirts", "Color": "Grey", "Gender": "Men", "Price": 100, "Rating": 5, "Stock": 5, "IsActive": 0},
]


async def sahte_akis(mesajlar, secenekler=None):
    sahte_akis.son = mesajlar
    for p in ["Sana ", "uygun ", "ürünler ", "buldum."]:
        yield p


async def sahte_json(sistem, kullanici, zaman_asimi=40.0):
    return None  # kural tabanlı plan


llm.akis = sahte_akis
llm.json_uret = sahte_json
import app.rag as rag_mod  # noqa: E402
rag_mod.llm.akis = sahte_akis


def _bekle(c, n):
    for _ in range(100):
        if c.get("/health").json()["urun"] >= n and c.get("/health").json()["bekleyen"] == 0:
            return
        time.sleep(0.05)
    raise AssertionError("indeks dolmadı")


def test_filtreler():
    f = filtreler("500 TL altı erkek tişört öner")
    assert f["cinsiyet"] == ["Men"] and f["kategori"] == ["Tshirts"] and f["fmax"] == 500
    assert niyet("Ofis için kombin önerir misin?") == "kombin"
    assert niyet("Keten gömlek nasıl yıkanır?") == "bilgi"
    assert filtreler("300-600 TL arası")["fmin"] == 300


def test_akis():
    with TestClient(main.app) as c:
        c.post("/index/urunler", json={"urunler": URUNLER})
        _bekle(c, len(URUNLER))

        r = c.post("/ara", json={"mesaj": "500 TL altı erkek tişört öner"}).json()
        assert r["niyet"] == "urun"
        ids = [u["id"] for u in r["urunler"]]
        assert ids == [1], ids  # bütçe, stok ve aktiflik filtresi

        r = c.post("/ara", json={"mesaj": "erkek ofis kombini önerir misin"}).json()
        assert r["niyet"] == "kombin"
        parcalar = {u["parca"] for u in r["urunler"]}
        assert {"üst", "alt", "ayakkabı"} <= parcalar, r

        r = c.post("/ara", json={"mesaj": "Lacivert pantolonun üstüne ne giyilir, erkek"}).json()
        assert all(u["kategori"] != "Trousers" for u in r["urunler"]), "elindeki parça önerilmemeli"

        r = c.post("/ara", json={"mesaj": "Kumaş bakımı: keten nasıl yıkanır?"}).json()
        assert r["niyet"] == "bilgi" and r["urunler"] == [] and r["kaynaklar"]

        # takip sorusu: kategori ve cinsiyet geçmişten gelir
        gecmis = [{"role": "user", "text": "erkek tişört öner"}, {"role": "assistant", "text": "..."}]
        r = c.post("/ara", json={"mesaj": "daha ucuzu var mı", "gecmis": gecmis}).json()
        assert r["urunler"] and all(u["kategori"] == "Tshirts" for u in r["urunler"])

        # akış: önce bağlam, sonra parçalar, en son done
        r = c.post("/sohbet", json={"mesaj": "500 TL altı erkek tişört"})
        olaylar = [json.loads(s[5:]) for s in r.text.split("\n\n") if s.startswith("data:")]
        assert olaylar[0]["tur"] == "baglam" and olaylar[0]["urunler"][0]["id"] == 1
        assert olaylar[-1]["done"] and olaylar[-1]["metin"] == "Sana uygun ürünler buldum."
        istem = sahte_akis.son[-1]["content"]
        assert "Puma Men Grey T-shirt" in istem and "<STIL_BILGISI>" in istem

        # silme
        c.delete("/index/urunler/1")
        _bekle(c, 0)
        time.sleep(0.2)
        r = c.post("/ara", json={"mesaj": "500 TL altı erkek tişört öner"}).json()
        assert r["urunler"] == []


def test_llm_kapali_yedek():
    async def bozuk(m, s=None):
        raise ConnectionError("ollama kapalı")
        yield  # noqa
    rag_mod.llm.akis = bozuk
    try:
        with TestClient(main.app) as c:
            c.post("/index/urunler", json={"urunler": URUNLER})
            _bekle(c, len(URUNLER))
            r = c.post("/sohbet", json={"mesaj": "erkek gömlek öner"})
            son = [json.loads(s[5:]) for s in r.text.split("\n\n") if s.startswith("data:")][-1]
            assert "Arrow Men White Formal Shirt" in son["metin"]
    finally:
        rag_mod.llm.akis = sahte_akis
