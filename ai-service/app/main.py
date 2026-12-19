"""E-GİYİM RAG servisi (FastAPI).

Uç noktalar
  GET    /health                 durum: ürün sayısı, kuyruk, modeller
  POST   /index/urunler          ürün ekle/güncelle (arka planda vektörlenir)
  POST   /index/tut              listede olmayan ürünleri dizinden çıkar (tam senkron sonrası)
  DELETE /index/urunler/{id}     ürünü dizinden çıkar
  POST   /ara                    sadece getirme sonucu (dil modeli yok) — test/inceleme için
  POST   /sohbet                 RAG cevabı, Server-Sent Events akışı
"""
import json
import os
import queue
import threading
import uuid
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import Depends, FastAPI, File, Header, HTTPException, UploadFile
from fastapi.concurrency import run_in_threadpool
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field

from . import llm
from .depo import BilgiDeposu, Embedder, UrunDeposu
from .gorsel import GorselArama
from .turkce import KATEGORI_TR
from .rag import RAG, kart

KOK = Path(__file__).resolve().parent.parent
AYAR = {
    "EMBED_MODEL": os.getenv("EMBED_MODEL", "intfloat/multilingual-e5-small"),
    "EMBED_BACKEND": os.getenv("EMBED_BACKEND", "hf"),
    "DATA_DIR": os.getenv("DATA_DIR", str(KOK / "data")),
    "KNOWLEDGE_DIR": os.getenv("KNOWLEDGE_DIR", str(KOK / "knowledge")),
    "RAG_TOKEN": os.getenv("RAG_TOKEN", ""),
    "KOMBIN_PLAN": os.getenv("KOMBIN_PLAN", "llm"),
    "GORSEL": os.getenv("GORSEL_ARAMA", "1") != "0",
}

durum = {"instance": uuid.uuid4().hex, "hazir": False, "bekleyen": 0, "vektorlenen": 0, "son_hata": None}
isler: "queue.Queue[tuple]" = queue.Queue()
S = {}  # servis nesneleri


def isci():
    """Ürün ekleme/silme işlerini sırayla yapar; kuyruk boşalınca diske kaydeder."""
    while True:
        tur, veri = isler.get()
        try:
            if tur == "ekle":
                durum["vektorlenen"] += S["depo"].ekle(veri)
            elif tur == "sil":
                S["depo"].sil(veri)
            elif tur == "tut":
                S["depo"].sadece_bunlar(veri)
            elif tur == "gorsel":
                S["gorsel"].ekle(veri)
            durum["son_hata"] = None
        except Exception as h:
            durum["son_hata"] = f"{type(h).__name__}: {h}"
            print("İndeks işi başarısız:", durum["son_hata"])
        finally:
            if tur == "ekle":
                durum["bekleyen"] = max(0, durum["bekleyen"] - len(veri))
            if isler.empty():
                try:
                    S["depo"].kaydet()
                    if S.get("gorsel") is not None:
                        S["gorsel"].kaydet()
                except Exception as h:
                    print("Depo kaydedilemedi:", h)


@asynccontextmanager
async def omur(app):
    print(f"Embedding modeli yükleniyor: {AYAR['EMBED_MODEL']} ...")
    e = Embedder(AYAR["EMBED_MODEL"], AYAR["EMBED_BACKEND"])
    S["e"] = e
    S["depo"] = UrunDeposu(e, AYAR["DATA_DIR"])
    S["bilgi"] = BilgiDeposu(e, AYAR["KNOWLEDGE_DIR"])
    S["gorsel"] = GorselArama(AYAR["DATA_DIR"]) if AYAR["GORSEL"] else None
    S["rag"] = RAG(e, S["depo"], S["bilgi"], plan_llm=AYAR["KOMBIN_PLAN"] == "llm")
    threading.Thread(target=isci, daemon=True).start()
    durum["hazir"] = True
    print(f"Hazır: {len(S['depo'])} ürün vektörü, {len(S['bilgi'].parcalar)} stil bilgisi parçası. LLM: {llm.LLM_MODEL} @ {llm.API_URL if llm.OPENAI_MODU else llm.OLLAMA_URL}")
    yield


app = FastAPI(title="E-GİYİM RAG Servisi", version="1.0", lifespan=omur)


def yetki(x_rag_token: str = Header(default="")):
    if AYAR["RAG_TOKEN"] and x_rag_token != AYAR["RAG_TOKEN"]:
        raise HTTPException(401, "Geçersiz servis anahtarı")


class Tur(BaseModel):
    role: str = "user"
    text: str = ""


class SohbetIstegi(BaseModel):
    mesaj: str = Field(min_length=1, max_length=1000)
    gecmis: list[Tur] = Field(default_factory=list, max_length=12)


class UrunListesi(BaseModel):
    urunler: list[dict] = Field(max_length=2000)


class TutListesi(BaseModel):
    tut: list[int]


@app.get("/health")
async def saglik():
    return {"ok": durum["hazir"], "instance": durum["instance"], "urun": len(S["depo"]) if "depo" in S else 0,
            "bekleyen": durum["bekleyen"], "vektorlenen": durum["vektorlenen"], "son_hata": durum["son_hata"],
            "embed_model": S["e"].model_adi if "e" in S else AYAR["EMBED_MODEL"], "llm_model": llm.LLM_MODEL, "stil_bilgisi": len(S["bilgi"].parcalar) if "bilgi" in S else 0,
            "gorsel": _gorsel_durum(), **(await llm.saglik())}


def _gorsel_durum():
    g = S.get("gorsel")
    if g is None:
        return {"acik": False}
    return {"acik": True, "hazir": g.hazir, "vektor": len(g), "arka_plan_sil": g.arka_plan_sil, "hata": g.hata}


@app.post("/index/urunler", dependencies=[Depends(yetki)])
def urun_ekle(g: UrunListesi):
    durum["bekleyen"] += len(g.urunler)
    isler.put(("ekle", g.urunler))
    return {"kuyrukta": durum["bekleyen"]}


@app.post("/index/tut", dependencies=[Depends(yetki)])
def urun_tut(g: TutListesi):
    isler.put(("tut", g.tut))
    return {"ok": True}


@app.delete("/index/urunler/{pid}", dependencies=[Depends(yetki)])
def urun_sil(pid: int):
    isler.put(("sil", [pid]))
    return {"ok": True}


@app.post("/ara", dependencies=[Depends(yetki)])
async def ara(g: SohbetIstegi):
    ctx = await S["rag"].baglam(g.mesaj, [t.model_dump() for t in g.gecmis])
    return {"niyet": ctx["niyet"], "filtre": ctx["filtre"], "plan": ctx["plan"], "notlar": ctx["notlar"],
            "kaynaklar": [{"baslik": b["baslik"], "skor": round(b["skor"], 3)} for b in ctx["bilgiler"]],
            "urunler": [kart(u) for u in ctx["urunler"]]}


@app.post("/sohbet", dependencies=[Depends(yetki)])
async def sohbet(g: SohbetIstegi):
    gecmis = [t.model_dump() for t in g.gecmis]

    async def akis():
        try:
            async for olay in S["rag"].cevapla(g.mesaj, gecmis):
                yield f"data: {json.dumps(olay, ensure_ascii=False, default=str)}\n\n"
        except Exception as h:
            print("Sohbet hatası:", h)
            yield f"data: {json.dumps({'chunk': 'Şu an cevap üretirken bir sorun oluştu, tekrar dener misin?'}, ensure_ascii=False)}\n\n"
            yield f"data: {json.dumps({'done': True, 'metin': ''})}\n\n"

    return StreamingResponse(akis(), media_type="text/event-stream",
                             headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"})


# ===================== Görselle arama =====================
class GorselListe(BaseModel):
    vektorler: list[dict] = Field(max_length=2000)


def _gorsel_hazir():
    g = S.get("gorsel")
    if g is None:
        raise HTTPException(503, "Görsel arama kapalı (GORSEL_ARAMA=0).")
    if not g.hazir:
        raise HTTPException(503, g.hata or "Görsel arama modeli yükleniyor, birkaç saniye sonra tekrar dene.")
    return g


@app.post("/gorsel/vektorler", dependencies=[Depends(yetki)])
def gorsel_vektor_ekle(g: GorselListe):
    if S.get("gorsel") is None:
        raise HTTPException(503, "Görsel arama kapalı.")
    isler.put(("gorsel", g.vektorler))
    return {"kuyrukta": len(g.vektorler)}


@app.post("/gorsel/ara", dependencies=[Depends(yetki)])
async def gorsel_ara(resim: UploadFile = File(...), k: int = 8):
    g = _gorsel_hazir()
    bayt = await resim.read()
    if not bayt or len(bayt) > 10 * 1024 * 1024:
        raise HTTPException(400, "Resim boş ya da 10 MB'den büyük.")
    try:
        v = await run_in_threadpool(g.vektorle, bayt)
    except Exception as h:
        raise HTTPException(400, f"Resim okunamadı: {h}")
    kat, olas = g.kategori(v)
    guvenli = olas >= 0.35
    sonuc = g.ara(v, S["depo"], max(1, min(24, k)), kat if guvenli else None)
    return {"model": g.model_adi, "kategori": kat if guvenli else None, "kategori_tr": KATEGORI_TR.get(kat) if guvenli else None,
            "olasilik": round(olas, 3), "arka_plan_silindi": g.arka_plan_sil, "sonuclar": sonuc}


@app.post("/gorsel/hesapla", dependencies=[Depends(yetki)])
async def gorsel_hesapla(id: int, resim: UploadFile = File(...)):
    """Satıcının yüklediği ürün resminin vektörünü çıkarır (katalog resmi: arka plan silinmez)."""
    g = _gorsel_hazir()
    bayt = await resim.read()
    v = await run_in_threadpool(g.vektorle, bayt, False)
    g.ekle([{"id": id, "v": v.tolist()}])
    return {"id": id, "v": [round(float(x), 6) for x in v]}
