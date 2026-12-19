"""Türkçe metin yardımcıları: normalleştirme ve mesajdan filtre çıkarma.

Veritabanındaki değerler (Myntra veri seti) İngilizcedir: Category='Tshirts', Color='Navy Blue'...
Bu modül kullanıcının Türkçe mesajını bu değerlere eşler.
"""
import re

_TR = str.maketrans("çğıöşüâîû", "cgiosuaiu")


def norm(s: str) -> str:
    s = (s or "").replace("İ", "i").replace("I", "ı").lower().translate(_TR)
    s = s.replace("'", "").replace("’", "")
    s = re.sub(r"(?<=\d)\.(?=\d{3})", "", s)  # 1.000 -> 1000
    return re.sub(r"\s+", " ", s).strip()


# (desen, Türkçe ad, veritabanı değerleri) — özel olanlar genel olanlardan önce gelir
KATEGORILER = [
    (r"\bspor ayakkabi", "spor ayakkabı", ["Sports Shoes"]),
    (r"\b(sneaker|gunluk ayakkabi|spor ayakkabi)", "sneaker", ["Casual Shoes"]),
    (r"\b(klasik|resmi|deri) ayakkabi|\bloafer|\boxford", "klasik ayakkabı", ["Formal Shoes"]),
    (r"\btopuklu", "topuklu ayakkabı", ["Heels"]),
    (r"\b(sandalet|babet)", "sandalet / babet", ["Sandals", "Flats"]),
    (r"\bterlik", "terlik", ["Flip Flops"]),
    (r"\b(ayakkabi|bot\b|botlar)", "ayakkabı", ["Casual Shoes", "Formal Shoes", "Sports Shoes", "Heels", "Flats"]),
    (r"\b(t-?shirt|t shirt|tisort|polo)", "tişört", ["Tshirts"]),
    (r"\bgomle", "gömlek", ["Shirts"]),
    (r"\b(bluz|ust giyim|crop)", "bluz", ["Tops"]),
    (r"\b(tunik|kurta)", "tunik", ["Kurtas", "Tunics"]),
    (r"\belbise", "elbise", ["Dresses"]),
    (r"\betek", "etek", ["Skirts"]),
    (r"\b(kot|kotlar|kotu|jean|jeans|denim)\b", "kot pantolon", ["Jeans"]),
    (r"\b(esofman|jogger)", "eşofman", ["Track Pants", "Tracksuits"]),
    (r"\btayt", "tayt", ["Leggings"]),
    (r"\b(pantolon|chino|kumas pantolon)", "pantolon", ["Trousers"]),
    (r"\b(sort|bermuda)", "şort", ["Shorts"]),
    (r"\bblazer", "blazer ceket", ["Blazers"]),
    (r"\b(ceket|mont|kaban|parka|yagmurluk)", "ceket / mont", ["Jackets"]),
    (r"\bsweat", "sweatshirt", ["Sweatshirts"]),
    (r"\b(kazak|hirka|triko|suveter)", "kazak / hırka", ["Sweaters", "Sweatshirts"]),
    (r"\b(sirt cantasi)", "sırt çantası", ["Backpacks"]),
    (r"\bcanta", "çanta", ["Handbags", "Backpacks"]),
    (r"\bsaat", "saat", ["Watches"]),
    (r"\bkemer", "kemer", ["Belts"]),
    (r"\b(gunes gozlu|gozluk)", "güneş gözlüğü", ["Sunglasses"]),
    (r"\bcuzdan", "cüzdan", ["Wallets"]),
    (r"\bcorap", "çorap", ["Socks"]),
    (r"\b(sapka|bere)\b", "şapka", ["Caps"]),
]

KATEGORI_TR = {
    "Tshirts": "tişört", "Shirts": "gömlek", "Tops": "bluz / üst", "Dresses": "elbise", "Skirts": "etek",
    "Jeans": "kot pantolon", "Trousers": "pantolon", "Shorts": "şort", "Track Pants": "eşofman altı",
    "Tracksuits": "eşofman takımı", "Leggings": "tayt", "Jackets": "ceket / mont", "Blazers": "blazer ceket",
    "Sweatshirts": "sweatshirt", "Sweaters": "kazak", "Kurtas": "kurta tunik", "Tunics": "tunik",
    "Casual Shoes": "günlük ayakkabı / sneaker", "Sports Shoes": "spor ayakkabı", "Formal Shoes": "klasik ayakkabı",
    "Heels": "topuklu ayakkabı", "Flats": "babet", "Sandals": "sandalet", "Flip Flops": "terlik",
    "Handbags": "el çantası", "Backpacks": "sırt çantası", "Watches": "kol saati", "Belts": "kemer",
    "Sunglasses": "güneş gözlüğü", "Wallets": "cüzdan", "Socks": "çorap", "Caps": "şapka",
}

RENKLER = [
    (r"\bsiyah", "siyah", ["Black"]),
    (r"\bbeyaz", "beyaz", ["White", "Off White"]),
    (r"\b(krem|ekru)", "krem", ["Cream", "Off White"]),
    (r"\bkirmizi", "kırmızı", ["Red"]),
    (r"\bbordo", "bordo", ["Maroon", "Burgundy"]),
    (r"\bpembe", "pembe", ["Pink", "Peach"]),
    (r"\b(mor|lila)\b", "mor", ["Purple", "Lavender"]),
    (r"\blacivert", "lacivert", ["Navy Blue"]),
    (r"\bturkuaz", "turkuaz", ["Turquoise Blue", "Teal"]),
    (r"\bmavi", "mavi", ["Blue"]),
    (r"\bhaki", "haki", ["Olive", "Khaki"]),
    (r"\byesil", "yeşil", ["Green", "Olive", "Sea Green", "Lime Green"]),
    (r"\bantrasit", "antrasit", ["Charcoal"]),
    (r"\bgri\b", "gri", ["Grey", "Grey Melange", "Charcoal"]),
    (r"\b(kahve|taba)", "kahverengi", ["Brown", "Coffee Brown", "Tan"]),
    (r"\bbej\b", "bej", ["Beige", "Khaki", "Nude"]),
    (r"\bhardal", "hardal", ["Mustard"]),
    (r"\bsari\b", "sarı", ["Yellow", "Mustard"]),
    (r"\bturuncu", "turuncu", ["Orange", "Rust"]),
    (r"\baltin", "altın", ["Gold"]),
    (r"\bgumus", "gümüş", ["Silver"]),
]

RENK_TR = {
    "Black": "siyah", "White": "beyaz", "Off White": "kırık beyaz", "Cream": "krem", "Red": "kırmızı",
    "Maroon": "bordo", "Burgundy": "bordo", "Pink": "pembe", "Peach": "şeftali", "Purple": "mor",
    "Lavender": "lila", "Navy Blue": "lacivert", "Blue": "mavi", "Turquoise Blue": "turkuaz", "Teal": "petrol",
    "Olive": "haki", "Khaki": "haki", "Green": "yeşil", "Sea Green": "deniz yeşili", "Lime Green": "fıstık yeşili",
    "Charcoal": "antrasit", "Grey": "gri", "Grey Melange": "gri melanj", "Brown": "kahverengi",
    "Coffee Brown": "kahverengi", "Tan": "taba", "Beige": "bej", "Nude": "ten rengi", "Mustard": "hardal",
    "Yellow": "sarı", "Orange": "turuncu", "Rust": "kiremit", "Gold": "altın", "Silver": "gümüş",
    "Multi": "çok renkli",
}

CINSIYET_TR = {"Men": "erkek", "Women": "kadın", "Boys": "erkek çocuk", "Girls": "kız çocuk", "Unisex": "unisex"}
SEZON_TR = {"Summer": "yaz", "Winter": "kış", "Spring": "ilkbahar", "Fall": "sonbahar"}
KULLANIM_TR = {"Casual": "günlük", "Formal": "resmi / ofis", "Sports": "spor", "Party": "parti / davet",
               "Ethnic": "geleneksel", "Smart Casual": "smart casual", "Travel": "seyahat"}

_CINSIYET = [
    (r"\berkek cocu", ["Boys"]),
    (r"\bkiz cocu", ["Girls"]),
    (r"\b(cocuk|bebek)", ["Boys", "Girls"]),
    (r"\b(kadin|bayan|kiz|esim icin|annem)", ["Women"]),
    (r"\b(erkek|bay\b|adam|babam)", ["Men"]),
]
_SEZON = [
    (r"\bsonbahar", "Fall"),
    (r"\b(ilkbahar|bahar|baharlik)\b", "Spring"),
    (r"\b(yaz|yazlik|yazin|yaza)\b", "Summer"),
    (r"\b(kis|kislik|kisin|kisa uygun)\b", "Winter"),
]
_KULLANIM = [
    (r"\b(ofis|is icin|ise|toplanti|mulakat|is gorusme|resmi|takim elbise)", "Formal"),
    (r"\bsmart casual", "Smart Casual"),
    (r"\b(spor|kosu|antrenman|gym|fitness|salon|yuruyus)", "Sports"),
    (r"\b(parti|gece|davet|kokteyl|dugun|nisan|mezuniyet|balo)", "Party"),
    (r"\b(gunluk|rahat|hafta sonu|okul|kampus)", "Casual"),
    (r"\b(seyahat|tatil|gezi)", "Travel"),
]


def _eslesmeler(t, tablo):
    """Örtüşmeyen tüm eşleşmeleri sırasıyla döndürür."""
    alinan, sonuc = [], []
    for desen, ad, degerler in tablo:
        for m in re.finditer(desen, t):
            if any(m.start() < b and a < m.end() for a, b in alinan):
                continue
            alinan.append((m.start(), m.end()))
            sonuc.append((m.start(), ad, degerler))
            break
    sonuc.sort(key=lambda x: x[0])
    return [(ad, d) for _, ad, d in sonuc]


def kategoriler(t):
    return _eslesmeler(t, KATEGORILER)


def renkler(t):
    return _eslesmeler(t, RENKLER)


def fiyat_araligi(t):
    m = re.search(r"(\d{2,6})\s*(?:tl|lira)?\s*(?:-|ile|ila|ve)\s*(\d{2,6})\s*(?:tl|lira)?\s*(?:arasi|arasinda)", t) \
        or re.search(r"(\d{2,6})\s*-\s*(\d{2,6})\s*(?:tl|lira)", t)
    if m:
        a, b = sorted((int(m.group(1)), int(m.group(2))))
        return a, b
    m = re.search(r"(\d{2,6})\s*(?:tl|lira)?\s*(?:den|dan|ten|tan|ye|ya|e|a)?\s*(?:alti|altinda|asagi|ucuz|kadar|az)\b", t) \
        or re.search(r"(?:en fazla|en cok|maksimum|maks|max|butcem|butce|butcesi)\s*(?:de|da)?\s*(\d{2,6})", t)
    if m:
        return None, int(m.group(1))
    m = re.search(r"(\d{2,6})\s*(?:tl|lira)?\s*(?:den|dan|ten|tan)?\s*(?:ustu|ustunde|uzeri|uzerinde|fazla|pahali)\b", t) \
        or re.search(r"en az\s*(\d{2,6})", t)
    if m:
        return int(m.group(1)), None
    return None, None


def filtreler(mesaj: str) -> dict:
    t = norm(mesaj)
    f = {}
    for desen, degerler in _CINSIYET:
        if re.search(desen, t):
            f["cinsiyet"] = degerler
            break
    for desen, deger in _SEZON:
        if re.search(desen, t):
            f["sezon"] = deger
            break
    for desen, deger in _KULLANIM:
        if re.search(desen, t):
            f["kullanim"] = deger
            break
    k = kategoriler(t)
    if k:
        f["kategori_ad"], f["kategori"] = k[0]
        f["tum_kategoriler"] = k
    r = renkler(t)
    if r:
        f["renk_ad"], f["renk"] = r[0]
    fmin, fmax = fiyat_araligi(t)
    if fmin is not None:
        f["fmin"] = fmin
    if fmax is not None:
        f["fmax"] = fmax
    if re.search(r"\ben (pahali|yuksek fiyat|luks)", t):
        f["siralama"] = "pahali"
    elif re.search(r"\ben (ucuz|uygun|dusuk fiyat)", t):
        f["siralama"] = "ucuz"
    elif re.search(r"\b(ucuz|uygun fiyat|ekonomik|hesapli)", t):
        f["ucuz"] = True
    return f


_KOMBIN = ["kombin", "ne giy", "ne gider", "neyle giy", "ne ile giy", "nasil giy", "yakisir", "yakisi", "uyar mi",
           "uyumlu", "ustune", "altina", "eslestir", "takim olustur", "stil oner", "giyinmeli", "giyeyim", "giysem",
           "ne giymeliyim", "outfit", "tamamla"]
_URUN = ["oner", "bul", "ara", "var mi", "goster", "istiyorum", "lazim", "almak", "alayim", "listele", "urun", "model",
         "en ucuz", "fiyat", "indirim", "bakiyorum"]


_BILGI = ["yikan", "utule", "bakim", "kurut", "ceker mi", "beden", "nasil secil", "nedir", "neden", "farki ne",
          "kargo", "iade", "kupon", "iptal", "nasil anlasilir", "hangi renk", "hangi renkler"]
_GUCLU_URUN = ["oner", "bul", "goster", "istiyorum", "almak", "alayim", "listele", "var mi"]


def niyet(mesaj: str, f: dict = None) -> str:
    """kombin | urun | bilgi"""
    t = norm(mesaj)
    f = f if f is not None else filtreler(mesaj)
    if any(k in t for k in _KOMBIN):
        return "kombin"
    if any(k in t for k in _BILGI) and not any(k in t for k in _GUCLU_URUN):
        return "bilgi"
    if f.get("kategori") or f.get("renk") or f.get("siralama") or "fmax" in f or "fmin" in f or any(k in t for k in _URUN):
        return "urun"
    return "bilgi"
