"""RAG akışı: soru -> filtre + niyet -> (ürün ve stil bilgisi) getirme -> istem -> dil modeli.

Niyetler:
  urun   : "500 TL altı erkek tişört"      -> ürün vektör araması + 2 stil bilgisi
  kombin : "ofis için kombin önerir misin" -> parça planı (LLM veya kural) + her parça için ürün araması
  bilgi  : "keten nasıl yıkanır"           -> yalnızca stil rehberi
"""
import re

import numpy as np

from . import llm
from .turkce import (CINSIYET_TR, KATEGORI_TR, KATEGORILER, KULLANIM_TR, RENK_TR, RENKLER, filtreler,
                     kategoriler, niyet, norm, renkler)

SISTEM = """Sen E-GİYİM online giyim mağazasının stil danışmanısın. Türkçe, samimi ve kısa yazarsın.
Temel kurallar:
1. Uydurma yok: Sadece <URUNLER> ve <STIL_BILGISI> içindeki bilgileri kullan. Listede olmayan ürün, marka, fiyat, stok, indirim, kampanya, kargo süresi veya kumaş bilgisi yazma. Emin olmadığın şeyi söyleme.
2. Kısa ol: En fazla 3-4 cümle. Uzun açıklama, madde madde liste ve tekrar yok. Ürünler zaten kart olarak gösteriliyor; en uygun 1-3 ürünü adıyla an, neden uygun olduğunu tek cümleyle söyle.
3. Olağan ve tutarlı öneri: Herkesin bildiği temel moda kurallarına uy (renk uyumu, mevsim, ortam). Ofise şort, terlik, eşofman; düğüne spor kıyafet gibi uyumsuz şeyler önerme.
4. Ürün istenmişken <URUNLER> boşsa bunu tek cümleyle söyle ve başka renk ya da bütçe öner. Bilgi sorularında ürün yokluğundan bahsetme.
5. Markdown kullanma (** veya # gibi işaretler yazma), düz metin yaz. "Hesabım" sayfasından yalnızca sipariş, iade, ödeme veya kupon sorulursa bahset. Emoji ve ürün numarası ([1] gibi) kullanma."""

GOREV = {
    "urun": "En uygun 1-3 ürünü adı ve fiyatıyla an, neden uygun olduğunu kısaca söyle. En fazla 3 cümle.",
    "kombin": "Her parça için listeden bir ürün seç (adı ve fiyatı) ve renk/stil uyumunu tek cümleyle açıkla. En fazla 4 cümle. Cinsiyet belli değilse sonda kısaca sor.",
    "bilgi": "Soruyu STIL_BILGISI'ne dayanarak 2-3 cümleyle genel olarak cevapla. Orada olmayan ayrıntı ekleme.",
}

_TAKIP = re.compile(r"\b(daha|baska|bunun|bunlarin|onun|ayni|benzer|diger|alternatif)\b")
_SAHIP = re.compile(r"\b(altina|ustune|yanina|icine|neyle|ne ile|ile ne|ne gider|uyar|eslestir|gidecek)")


def _p(ad, kat, renk=None):
    return {"ad": ad, "kategori": kat, "renk": renk}


KURAL_PLAN = {
    ("Formal", "M"): [_p("üst", ["Shirts"], ["White", "Blue"]), _p("alt", ["Trousers"], ["Navy Blue", "Grey", "Black"]),
                      _p("ayakkabı", ["Formal Shoes"], ["Brown", "Black", "Tan"]), _p("aksesuar", ["Belts"], ["Brown", "Black"])],
    ("Formal", "W"): [_p("üst", ["Shirts", "Tops"], ["White", "Cream", "Pink", "Blue"]),
                      _p("alt", ["Trousers", "Skirts"], ["Black", "Navy Blue", "Beige", "Grey"]),
                      _p("ayakkabı", ["Flats", "Heels"], ["Black", "Beige", "Nude"]), _p("çanta", ["Handbags"], ["Black", "Brown", "Tan"])],
    ("Party", "M"): [_p("üst", ["Shirts"], ["Black", "White", "Navy Blue", "Maroon"]), _p("alt", ["Trousers", "Jeans"], ["Black", "Navy Blue"]),
                     _p("ayakkabı", ["Formal Shoes"], ["Black", "Brown"])],
    ("Party", "W"): [_p("elbise", ["Dresses"], ["Black", "Red", "Maroon", "Navy Blue"]), _p("ayakkabı", ["Heels"], ["Black", "Gold", "Nude"]),
                     _p("çanta", ["Handbags"], ["Black", "Gold", "Silver"])],
    ("Sports", "M"): [_p("üst", ["Tshirts"], None), _p("alt", ["Track Pants", "Shorts"], ["Black", "Navy Blue", "Grey"]),
                      _p("ayakkabı", ["Sports Shoes"], None)],
    ("Sports", "W"): [_p("üst", ["Tshirts", "Tops"], None), _p("alt", ["Track Pants", "Leggings", "Shorts"], ["Black", "Grey", "Navy Blue"]),
                      _p("ayakkabı", ["Sports Shoes"], None)],
    ("Casual", "M"): [_p("üst", ["Tshirts", "Shirts"], ["White", "Navy Blue", "Grey", "Olive"]), _p("alt", ["Jeans"], ["Blue", "Navy Blue", "Black"]),
                      _p("ayakkabı", ["Casual Shoes"], ["White", "Brown", "Navy Blue"])],
    ("Casual", "W"): [_p("üst", ["Tops", "Tshirts"], ["White", "Pink", "Blue", "Black"]), _p("alt", ["Jeans", "Skirts"], ["Blue", "Black"]),
                      _p("ayakkabı", ["Casual Shoes", "Flats", "Sandals"], ["White", "Beige", "Black"])],
}
# Bir kategorinin kombindeki yeri: elindeki parçayla aynı yeri tutan parça önerilmez
YER = {**{k: "üst" for k in ["Tshirts", "Shirts", "Tops", "Sweatshirts", "Sweaters", "Kurtas", "Tunics"]},
       **{k: "alt" for k in ["Jeans", "Trousers", "Shorts", "Skirts", "Track Pants", "Leggings"]},
       **{k: "ayakkabı" for k in ["Casual Shoes", "Formal Shoes", "Sports Shoes", "Heels", "Flats", "Sandals", "Flip Flops"]},
       **{k: "dış giyim" for k in ["Jackets", "Blazers"]}, "Dresses": "elbise", "Tracksuits": "takım"}
# Stil rehberindeki renk uyumu kurallarının kural tabanlı plan için özeti
UYUM = {"Navy Blue": ["White", "Blue", "Grey", "Beige", "Brown"], "Black": ["White", "Grey", "Red", "Beige"],
        "White": ["Navy Blue", "Black", "Blue", "Beige", "Grey"], "Grey": ["White", "Navy Blue", "Black", "Pink"],
        "Blue": ["White", "Grey", "Beige", "Navy Blue"], "Beige": ["White", "Navy Blue", "Brown", "Olive"],
        "Brown": ["Beige", "White", "Blue", "Olive"], "Olive": ["White", "Beige", "Black"],
        "Red": ["Black", "White", "Navy Blue"], "Maroon": ["Beige", "Grey", "Navy Blue", "White"]}
# Ortama uymayan kategoriler: model bunları planlasa bile kombinden çıkarılır
UYGUNSUZ = {"Formal": {"Shorts", "Flip Flops", "Track Pants", "Tracksuits", "Leggings", "Sports Shoes", "Tshirts", "Sweatshirts", "Caps"},
            "Party": {"Track Pants", "Tracksuits", "Flip Flops", "Sports Shoes", "Shorts", "Caps"},
            "Sports": {"Formal Shoes", "Heels", "Blazers", "Belts", "Handbags"}}
_COCUK = re.compile(r"\b(girl|girls|boy|boys|kid|kids|kidswear|infant|baby)\b", re.I)
_KAT_ADLARI = sorted({ad for _, ad, _ in KATEGORILER})
_RENK_ADLARI = sorted({ad for _, ad, _ in RENKLER})


def kart(u):
    return {"id": u.get("ProductID"), "ad": u.get("ProductName"), "marka": u.get("Brand"),
            "fiyat": u.get("Price"), "resim": u.get("ImageURL"), "kategori": u.get("Category"),
            "renk": u.get("Color"), "puan": u.get("Rating"), "parca": u.get("parca"),
            "benzerlik": u.get("benzerlik")}


def _tl(x):
    try:
        return f"{float(x):,.2f}".replace(",", "X").replace(".", ",").replace("X", ".") + " TL"
    except (TypeError, ValueError):
        return "-"


class RAG:
    def __init__(self, embedder, depo, bilgi, plan_llm=True):
        self.e, self.depo, self.bilgi, self.plan_llm = embedder, depo, bilgi, plan_llm

    # ------------------------------------------------------------ getirme
    def urun_ara(self, qv, f, k=6, haric=()):
        a = self.depo.anlik()
        if len(a["ids"]) == 0:
            return [], []
        notlar = []
        temel = a["aktif"].copy()
        if haric:
            temel &= ~np.isin(a["ids"], list(haric))
        if f.get("cinsiyet"):
            temel &= np.isin(a["Gender"], list(f["cinsiyet"]) + ["Unisex", ""])
        if f.get("fmin") is not None:
            temel &= a["Price"] >= f["fmin"]
        if f.get("fmax") is not None:
            temel &= a["Price"] <= f["fmax"]
        if f.get("kategori"):
            temel &= np.isin(a["Category"], f["kategori"])
        maske = temel & np.isin(a["Color"], f["renk"]) if f.get("renk") else temel
        if f.get("renk") and not maske.any() and temel.any():
            maske = temel
            notlar.append(f"İstenen renkte ({f.get('renk_ad', '')}) uygun ürün bulunamadı; başka renkler listelendi.")
        idx = np.nonzero(maske)[0]
        if len(idx) == 0:
            return [], notlar
        s = a["M"][idx] @ qv
        s = s + 0.04 * np.clip(a["Rating"][idx], 0, 5) / 5
        if f.get("sezon"):
            s = s + 0.03 * (a["Season"][idx] == f["sezon"])
        if f.get("kullanim"):
            s = s + 0.04 * (a["Usage"][idx] == f["kullanim"])
        if set(f.get("cinsiyet") or []) & {"Men", "Women"}:
            s = s - 0.1 * np.array([bool(_COCUK.search(a["meta"][i].get("ProductName") or "")) for i in idx])
        if f.get("ucuz"):
            p = a["Price"][idx]
            s = s - 0.08 * (p - p.min()) / (np.ptp(p) + 1e-6)
        if f.get("siralama"):  # "en pahalı / en ucuz": benzerlik yerine doğrudan fiyata göre sırala
            p = a["Price"][idx]
            s = p if f["siralama"] == "pahali" else -p
        sira = np.argsort(-s)
        sonuc, adlar = [], set()
        for j in sira[: k * 5]:
            m = a["meta"][idx[j]]
            ad = norm(m.get("ProductName"))
            if ad in adlar:
                continue
            adlar.add(ad)
            sonuc.append(dict(m, benzerlik=round(float(s[j]), 4)))
            if len(sonuc) >= k:
                break
        return sonuc, notlar

    # ------------------------------------------------------------ kombin planı
    def kural_plani(self, f):
        g = "W" if set(f.get("cinsiyet") or []) & {"Women", "Girls"} else "M"
        u = {"Smart Casual": "Formal", "Travel": "Casual", "Ethnic": "Party"}.get(f.get("kullanim"), f.get("kullanim") or "Casual")
        return [dict(p) for p in KURAL_PLAN.get((u, g), KURAL_PLAN[("Casual", g)])]

    async def llm_plani(self, mesaj, f, bilgiler):
        sistem = ("Bir moda stilistisin. Kullanıcının isteğine göre 3 veya 4 parçalı bir kombin planı çıkar. "
                  "Sadece JSON döndür: {\"parcalar\":[{\"parca\":\"üst|alt|ayakkabı|dış giyim|aksesuar|elbise\","
                  "\"kategori\":\"...\",\"renk\":\"...\"}]}. "
                  f"kategori şu listeden biri olmalı: {', '.join(_KAT_ADLARI)}. "
                  f"renk şu listeden biri olmalı: {', '.join(_RENK_ADLARI)}.")
        ipucu = "\n".join(f"- {b['baslik']}: {b['metin'][:400]}" for b in bilgiler)
        cins = CINSIYET_TR.get((f.get("cinsiyet") or [""])[0], "belirtilmemiş")
        d = await llm.json_uret(sistem, f"Stil bilgisi:\n{ipucu}\n\nCinsiyet: {cins}\nİstek: {mesaj}")
        plan = []
        for p in (d or {}).get("parcalar", [])[:4] if isinstance(d, dict) else []:
            if not isinstance(p, dict):
                continue
            k = kategoriler(norm(str(p.get("kategori", ""))))
            if not k:
                continue
            r = renkler(norm(str(p.get("renk", ""))))
            plan.append({"ad": str(p.get("parca") or k[0][0])[:20], "kategori": k[0][1], "renk": r[0][1] if r else None})
        return plan if len(plan) >= 2 else None

    # ------------------------------------------------------------ bağlam
    def _gecmisten(self, mesaj, f, gecmis):
        onceki = [g.get("text", "") for g in gecmis if g.get("role") == "user"][-2:]
        for eski in reversed(onceki):
            ef = filtreler(eski)
            if not f.get("cinsiyet") and ef.get("cinsiyet"):
                f["cinsiyet"] = ef["cinsiyet"]
            takip = len(norm(mesaj).split()) <= 6 or _TAKIP.search(norm(mesaj))
            if takip and not f.get("kategori") and ef.get("kategori"):
                for k in ("kategori", "kategori_ad", "kullanim", "sezon"):
                    if k in ef and k not in f:
                        f[k] = ef[k]
                if "renk" in ef and "renk" not in f and "renk" not in norm(mesaj):
                    f["renk"], f["renk_ad"] = ef["renk"], ef["renk_ad"]
        return f

    async def baglam(self, mesaj, gecmis=()):
        f = filtreler(mesaj)
        n = niyet(mesaj, f)
        f = self._gecmisten(mesaj, f, list(gecmis))
        qv = self.e.vektorle([mesaj], "query")[0]
        bilgiler = self.bilgi.ara(qv, k=3 if n != "urun" else 2)
        ctx = {"niyet": n, "filtre": {k: v for k, v in f.items() if k != "tum_kategoriler"}, "bilgiler": bilgiler,
               "urunler": [], "notlar": [], "plan": None}

        if n == "urun":
            ctx["urunler"], ctx["notlar"] = self.urun_ara(qv, f, k=6)
        elif n == "kombin":
            t = norm(mesaj)
            sahip = [kat for _, kat in f.get("tum_kategoriler", [])] if _SAHIP.search(t) else []
            istenen = [] if sahip else f.get("tum_kategoriler", [])
            plan = None
            if len(istenen) >= 2:
                plan = [{"ad": ad, "kategori": kat, "renk": None} for ad, kat in istenen]
            elif self.plan_llm:
                plan = await self.llm_plani(mesaj, f, bilgiler)
            yasak = UYGUNSUZ.get({"Smart Casual": "Formal"}.get(f.get("kullanim"), f.get("kullanim")), set())
            if plan and yasak:
                plan = [p for p in plan if not set(p["kategori"]) <= yasak] or None
                if plan and len(plan) < 2:
                    plan = None
            kural = plan is None
            plan = plan or self.kural_plani(f)
            sahip_yer = {YER.get(c) for kat in sahip for c in kat} - {None}
            if "elbise" in sahip_yer:  # elbise tek başına kombindir: üst/alt değil ayakkabı, çanta, dış giyim
                plan = [{"ad": "ayakkabı", "kategori": ["Heels", "Flats", "Sandals"], "renk": None},
                        {"ad": "çanta", "kategori": ["Handbags"], "renk": None},
                        {"ad": "dış giyim", "kategori": ["Jackets", "Blazers"], "renk": None}]
                kural = False
                if not f.get("cinsiyet"):
                    f["cinsiyet"] = ["Women"]
                sahip_yer |= {"üst", "alt"}
            plan = [p for p in plan if not ({YER.get(c) for c in p["kategori"]} & sahip_yer)] or plan
            if sahip and f.get("renk") and f["renk"][0] in UYUM:
                for p in plan:  # elindeki parçanın rengine uyan renkler (kural planında ya da renksiz parçada)
                    if (kural or not p["renk"]) and YER.get(p["kategori"][0]) in ("üst", "alt", "dış giyim", "elbise"):
                        p["renk"] = list(UYUM[f["renk"][0]])
            if sahip:
                ctx["notlar"].append(f"Kullanıcının elinde zaten şu parça var: {f.get('renk_ad', '')} {f.get('kategori_ad', '')}".strip())
            if not f.get("cinsiyet"):
                ctx["notlar"].append("Kullanıcının cinsiyeti belli değil.")
            parca_butce = f["fmax"] / max(1, len(plan)) * 1.4 if f.get("fmax") else None
            cins = CINSIYET_TR.get((f.get("cinsiyet") or [""])[0], "")
            sorgular = [f"{' '.join(RENK_TR.get(r, r) for r in (p['renk'] or [])[:2])} "
                        f"{KATEGORI_TR.get(p['kategori'][0], p['kategori'][0])} {KULLANIM_TR.get(f.get('kullanim'), '')} {cins}"
                        for p in plan]
            pv = self.e.vektorle(sorgular, "query")
            goruldu = set()
            for p, v in zip(plan, pv):
                pf = {"cinsiyet": f.get("cinsiyet"), "kategori": p["kategori"], "renk": p["renk"],
                      "kullanim": f.get("kullanim"), "sezon": f.get("sezon"), "fmax": parca_butce}
                bulunan, _ = self.urun_ara(0.5 * v + 0.5 * qv, pf, k=2, haric=goruldu)
                for u in bulunan:
                    goruldu.add(u["ProductID"])
                    ctx["urunler"].append(dict(u, parca=p["ad"]))
            ctx["plan"] = [{"ad": p["ad"], "kategori": p["kategori"], "renk": p["renk"]} for p in plan]
        return ctx

    # ------------------------------------------------------------ istem
    def istem(self, mesaj, ctx, gecmis=()):
        bilgi = "\n".join(f"### {b['baslik']}\n{b['metin'][:600]}" for b in ctx["bilgiler"][:2]) or "(yok)"
        satirlar = []
        for i, u in enumerate(ctx["urunler"], 1):
            on = f"{u['parca']} — " if u.get("parca") else ""
            satirlar.append(
                f"[{i}] {on}{u.get('ProductName')} | marka: {u.get('Brand') or '-'} | "
                f"{KATEGORI_TR.get(u.get('Category'), u.get('Category') or '-')} | renk: {RENK_TR.get(u.get('Color'), u.get('Color') or '-')} | "
                f"fiyat: {_tl(u.get('Price'))} | puan: {u.get('Rating') or '-'}")
        urun = "\n".join(satirlar) or "(uygun ürün bulunamadı)"
        notlar = "\n".join(f"- {n}" for n in ctx["notlar"]) or "(yok)"
        urun_blok = "" if ctx["niyet"] == "bilgi" else f"<URUNLER>\n{urun}\n</URUNLER>\n\n"
        sirala = {"pahali": "Ürünler fiyata göre pahalıdan ucuza sıralı.", "ucuz": "Ürünler fiyata göre ucuzdan pahalıya sıralı."}.get(ctx["filtre"].get("siralama"))
        if sirala:
            notlar = (notlar if notlar != "(yok)" else "") + f"\n- {sirala}"
        icerik = (f"<STIL_BILGISI>\n{bilgi}\n</STIL_BILGISI>\n\n{urun_blok}<NOTLAR>\n{notlar.strip()}\n</NOTLAR>\n\n"
                  f"Görev: {GOREV[ctx['niyet']]}\n\nKullanıcının mesajı: {mesaj}")
        msj = [{"role": "system", "content": SISTEM}]
        for g in list(gecmis)[-4:]:
            if g.get("text"):
                msj.append({"role": "assistant" if g.get("role") == "assistant" else "user", "content": g["text"][:300]})
        msj.append({"role": "user", "content": icerik})
        return msj

    def yedek_metin(self, ctx):
        """Dil modeline ulaşılamazsa getirilen veriden düz bir cevap üretir."""
        if ctx["niyet"] == "bilgi":
            if ctx["bilgiler"]:
                b = ctx["bilgiler"][0]
                return f"{b['baslik']}: " + " ".join(b["metin"].split("\n")[:3])
            return "Bu konuda şu an yardımcı olamıyorum."
        if not ctx["urunler"]:
            return "Bu kriterlerde ürün bulamadım. Bütçeyi, rengi ya da kategoriyi değiştirerek tekrar dener misin?"
        bas = "Senin için hazırladığım kombin:" if ctx["niyet"] == "kombin" else "Senin için bulduklarım:"
        satir = [f"• {(u['parca'] + ': ') if u.get('parca') else ''}{u.get('ProductName')} — {_tl(u.get('Price'))}"
                 for u in ctx["urunler"][:6]]
        return "\n".join([bas] + satir)

    # ------------------------------------------------------------ cevap
    async def cevapla(self, mesaj, gecmis=()):
        ctx = await self.baglam(mesaj, gecmis)
        yield {"tur": "baglam", "niyet": ctx["niyet"], "urunler": [kart(u) for u in ctx["urunler"]],
               "kaynaklar": [b["baslik"] for b in ctx["bilgiler"]], "filtre": ctx["filtre"]}
        tam = ""
        try:
            async for parca in llm.akis(self.istem(mesaj, ctx, gecmis), {"num_predict": 260}):
                tam += parca
                yield {"chunk": parca}
        except Exception as h:
            print("LLM hatası, yedek cevap kullanılıyor:", h)
            ek = self.yedek_metin(ctx)
            if tam:
                ek = "\n\n" + ek
            tam += ek
            yield {"chunk": ek}
        if not tam.strip():
            tam = self.yedek_metin(ctx)
            yield {"chunk": tam}
        yield {"done": True, "metin": tam.strip()}
