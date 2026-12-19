"""Dil modeli istemcisi.

İki mod:
  - Ollama (varsayılan): bilgisayardaki ya da Ollama Cloud'daki model.
  - OpenAI uyumlu bulut API (Groq vb.): LLM_BASE_URL ve LLM_API_KEY tanımlıysa kullanılır.
    Örnek .env:  LLM_BASE_URL=https://api.groq.com/openai/v1
                 LLM_API_KEY=gsk_...
                 LLM_MODEL=openai/gpt-oss-120b
"""
import json
import os
import re

import httpx

OLLAMA_URL = os.getenv("OLLAMA_URL", "http://127.0.0.1:11434").rstrip("/")
LLM_MODEL = os.getenv("LLM_MODEL", "qwen2.5:7b")
API_URL = os.getenv("LLM_BASE_URL", "").rstrip("/")
API_KEY = os.getenv("LLM_API_KEY", "")
OPENAI_MODU = bool(API_URL and API_KEY)
if not OPENAI_MODU and "/" in LLM_MODEL:  # bulut model adı ama anahtar yok: yerel modele dön
    print(f"UYARI: LLM_API_KEY boş, '{LLM_MODEL}' kullanılamıyor. Yerel qwen2.5:7b modeline geçildi.")
    LLM_MODEL = "qwen2.5:7b"
_DUSUNEN = ("qwen3", "deepseek", "magistral", "glm", "kimi", "minimax", "gemma4", "mistral-large")
# Ollama Cloud modelleri (ör. deepseek-v4.1-flash:cloud) bilgisayarda değil Ollama sunucularında çalışır
BULUT = ":cloud" in LLM_MODEL or LLM_MODEL.endswith("-cloud")


def _govde(mesajlar, akis, secenekler=None, bicim=None, dusunme_kapat=True):
    g = {"model": LLM_MODEL, "messages": mesajlar, "stream": akis, "keep_alive": "15m",
         "options": {"temperature": 0.35, "top_p": 0.9, "repeat_penalty": 1.1, "num_ctx": 4096, **(secenekler or {})}}
    if bicim and not BULUT:  # bulut modelleri JSON biçim zorlamasını desteklemiyor
        g["format"] = bicim
    if dusunme_kapat and LLM_MODEL.startswith(_DUSUNEN):
        g["think"] = False  # "düşünme" çıktısını kapat, doğrudan cevap ver
    return g


def _api_govde(mesajlar, akis_, secenekler=None, json_modu=False):
    se = secenekler or {}
    g = {"model": LLM_MODEL, "messages": mesajlar, "stream": akis_, "temperature": se.get("temperature", 0.35),
         "top_p": 0.9, "max_tokens": int(se.get("num_predict", 700)) + 800}  # akıl yürütme tokenları için pay
    if json_modu:
        g["response_format"] = {"type": "json_object"}
    if "gpt-oss" in LLM_MODEL:
        g["reasoning_effort"] = "low"  # kısa düşün, hızlı cevap ver, kotayı az harca
    return g


KOTA = {}  # Groq'un son cevabındaki kota bilgisi (/health'te gösterilir)


def _kota_kaydet(h):
    alanlar = {"x-ratelimit-limit-requests": "gunluk_istek_limiti", "x-ratelimit-remaining-requests": "kalan_istek_bugun",
               "x-ratelimit-reset-requests": "istek_sifirlanma", "x-ratelimit-limit-tokens": "dakikalik_token_limiti",
               "x-ratelimit-remaining-tokens": "kalan_token_bu_dakika"}
    for k, ad in alanlar.items():
        if h.get(k) is not None:
            KOTA[ad] = h.get(k)


def _api_basliklar():
    return {"Authorization": f"Bearer {API_KEY}", "Content-Type": "application/json"}


async def _api_akis(mesajlar, secenekler):
    async with httpx.AsyncClient(timeout=httpx.Timeout(120.0, connect=8.0)) as c:
        async with c.stream("POST", f"{API_URL}/chat/completions", headers=_api_basliklar(),
                            json=_api_govde(mesajlar, True, secenekler)) as r:
            _kota_kaydet(r.headers)
            if r.status_code >= 400:
                hata = (await r.aread()).decode("utf-8", "ignore")
                raise RuntimeError(f"Bulut API {r.status_code}: {hata[:200]}")
            async for satir in r.aiter_lines():
                if not satir.startswith("data:"):
                    continue
                veri = satir[5:].strip()
                if veri == "[DONE]":
                    break
                d = json.loads(veri)
                parca = ((d.get("choices") or [{}])[0].get("delta") or {}).get("content") or ""
                if parca:
                    yield parca


async def akis(mesajlar, secenekler=None):
    """Cevabı parça parça üretir; <think>...</think> blokları ayıklanır."""
    if OPENAI_MODU:
        async for p in _api_akis(mesajlar, secenekler):
            yield p
        return
    try:
        async for p in _akis(mesajlar, secenekler, True):
            yield p
    except _DusunmeDesteklenmiyor:
        async for p in _akis(mesajlar, secenekler, False):
            yield p


class _DusunmeDesteklenmiyor(Exception):
    pass


async def _akis(mesajlar, secenekler, dusunme_kapat):
    tampon, dusunuyor = "", False
    zaman = httpx.Timeout(180.0, connect=5.0)
    async with httpx.AsyncClient(timeout=zaman) as c:
        async with c.stream("POST", f"{OLLAMA_URL}/api/chat", json=_govde(mesajlar, True, secenekler, None, dusunme_kapat)) as r:
            if r.status_code >= 400:
                hata = (await r.aread()).decode("utf-8", "ignore")
                if dusunme_kapat and "think" in hata.lower():
                    raise _DusunmeDesteklenmiyor()
                raise RuntimeError(f"Ollama {r.status_code}: {hata[:200]}")
            async for satir in r.aiter_lines():
                if not satir.strip():
                    continue
                d = json.loads(satir)
                if d.get("error"):
                    raise RuntimeError(d["error"])
                parca = (d.get("message") or {}).get("content") or ""
                if parca:
                    tampon += parca
                    if not dusunuyor and tampon.lstrip().startswith("<think>"):
                        dusunuyor = True
                    if dusunuyor:
                        if "</think>" in tampon:
                            dusunuyor = False
                            tampon = tampon.split("</think>", 1)[1].lstrip()
                            if tampon:
                                yield tampon
                            tampon = ""
                        continue
                    if len(tampon) < 7 and "<think>".startswith(tampon.lstrip()):
                        continue  # "<thi" gibi yarım etiket olabilir, bekle
                    yield tampon
                    tampon = ""
                if d.get("done"):
                    break
    if tampon and not dusunuyor:
        yield tampon


async def json_uret(sistem, kullanici, zaman_asimi=40.0):
    try:
        if OPENAI_MODU:
            async with httpx.AsyncClient(timeout=httpx.Timeout(zaman_asimi, connect=8.0)) as c:
                r = await c.post(f"{API_URL}/chat/completions", headers=_api_basliklar(), json=_api_govde(
                    [{"role": "system", "content": sistem}, {"role": "user", "content": kullanici}], False,
                    {"temperature": 0.2, "num_predict": 600}, json_modu=True))
                _kota_kaydet(r.headers)
                r.raise_for_status()
                icerik = r.json()["choices"][0]["message"]["content"]
                m = re.search(r"\{.*\}", icerik, re.S)
                return json.loads(m.group(0) if m else icerik)
        async with httpx.AsyncClient(timeout=httpx.Timeout(zaman_asimi, connect=5.0)) as c:
            r = await c.post(f"{OLLAMA_URL}/api/chat", json=_govde(
                [{"role": "system", "content": sistem}, {"role": "user", "content": kullanici}], False,
                {"temperature": 0.2, "num_predict": 600}, "json"))
            r.raise_for_status()
            icerik = r.json()["message"]["content"]
            m = re.search(r"\{.*\}", icerik, re.S)  # bulut modeli JSON'u metin içinde döndürebilir
            return json.loads(m.group(0) if m else icerik)
    except Exception as h:
        print("Kombin planı LLM ile çıkarılamadı, kural tabanlı plana geçiliyor:", h)
        return None


async def saglik():
    if OPENAI_MODU:
        try:
            async with httpx.AsyncClient(timeout=4) as c:
                r = await c.get(f"{API_URL}/models", headers=_api_basliklar())
                ids = [m.get("id") for m in r.json().get("data", [])] if r.status_code == 200 else []
                return {"ollama": False, "bulut_api": r.status_code == 200, "model_yuklu": LLM_MODEL in ids,
                        "kota": KOTA or "henüz istek yapılmadı"}
        except Exception:
            return {"ollama": False, "bulut_api": False, "model_yuklu": False}
    try:
        async with httpx.AsyncClient(timeout=1.5) as c:
            r = await c.get(f"{OLLAMA_URL}/api/tags")
            modeller = [m.get("name") for m in r.json().get("models", [])]
            var = any(m == LLM_MODEL or m.split(":")[0] == LLM_MODEL and ":" not in LLM_MODEL for m in modeller)
            return {"ollama": True, "model_yuklu": var or f"{LLM_MODEL}:latest" in modeller}
    except Exception:
        return {"ollama": False, "model_yuklu": False}
