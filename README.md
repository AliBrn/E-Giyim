<div align="center">

<img src="frontend/public/favicon.svg" width="84" alt="E-GİYİM logosu" />

# E-GİYİM

**Yapay zeka destekli giyim e-ticaret sitesi**

Müşteri, satıcı ve yönetici panelleri · Türkçe stil asistanı (RAG) · Fotoğrafla benzer ürün arama

![React](https://img.shields.io/badge/React_19-20232A?logo=react&logoColor=61DAFB)
![Vite](https://img.shields.io/badge/Vite_7-646CFF?logo=vite&logoColor=white)
![Node](https://img.shields.io/badge/Express_5-339933?logo=nodedotjs&logoColor=white)
![SQL Server](https://img.shields.io/badge/SQL_Server-CC2927?logo=microsoftsqlserver&logoColor=white)
![FastAPI](https://img.shields.io/badge/FastAPI-009688?logo=fastapi&logoColor=white)
![Docker](https://img.shields.io/badge/Docker-2496ED?logo=docker&logoColor=white)

![Ana sayfa](docs/ekranlar/anasayfa.jpg)

</div>

---

## İçindekiler

1. [Proje hakkında](#proje-hakkında)
2. [Ekran görüntüleri](#ekran-görüntüleri)
3. [Özellikler](#özellikler)
4. [Mimari](#mimari)
5. [Yapay zeka nasıl çalışıyor?](#yapay-zeka-nasıl-çalışıyor)
6. [Kurulum](#kurulum)
   - [A) Docker ile (önerilen, tek komut)](#a-docker-ile-önerilen-tek-komut)
   - [B) Docker olmadan, terminalden](#b-docker-olmadan-terminalden)
7. [Ürün fotoğrafları (Kaggle)](#ürün-fotoğrafları-kaggle)
8. [Komutlar](#komutlar)
9. [Demo hesaplar](#demo-hesaplar)
10. [Testler ve sonuçları](#testler-ve-sonuçları)
11. [Güvenlik](#güvenlik)
12. [Proje yapısı](#proje-yapısı)
13. [Yayına almadan önce](#yayına-almadan-önce)

---

## Proje hakkında

E-GİYİM; müşterilerin kıyafet aradığı, satın aldığı ve değerlendirdiği, satıcıların ürün ve sipariş yönettiği,
yöneticinin tüm platformu denetlediği bir giyim mağazasıdır. Katalogda **19.572 giyim ürünü** vardır
(Kaggle *Fashion Product Images* veri setinden temizlenmiş; ayakkabı, çanta ve takı çıkarılmıştır).

Projeyi diğer e-ticaret örneklerinden ayıran iki yapay zeka özelliği vardır:

| Özellik | Ne yapar? | Teknoloji |
|---|---|---|
| **Stil Asistanı** | "500 TL altı erkek tişört öner", "lacivert pantolonun üstüne ne giyilir?" gibi Türkçe sorulara, **sadece mağazada gerçekten olan** ürünlerle cevap verir. | RAG: `multilingual-e5-small` + Groq `gpt-oss-120b` |
| **Görselle arama** | Kullanıcının yüklediği kıyafet fotoğrafına en çok benzeyen ürünleri ~1 saniyede bulur, türünü tahmin eder, "Bununla ne giyilir?" diye kombin önerir. | CLIP `ViT-B-32` + `rembg` |

---

## Ekran görüntüleri

| Giriş | Ürün detayı |
|---|---|
| ![Giriş sayfası](docs/ekranlar/giris.jpg) | ![Ürün detayı](docs/ekranlar/urun-detay.jpg) |

| Stil Asistanı (RAG sohbet) | Fotoğrafla benzer ürün arama |
|---|---|
| ![Stil asistanı](docs/ekranlar/stil-asistani.jpg) | ![Görsel arama](docs/ekranlar/gorsel-arama.jpg) |

| Sepet | Ödeme |
|---|---|
| ![Sepet](docs/ekranlar/sepet.jpg) | ![Ödeme](docs/ekranlar/odeme.jpg) |

| Satıcı paneli | Yönetici paneli |
|---|---|
| ![Satıcı paneli](docs/ekranlar/satici-paneli.jpg) | ![Yönetici paneli](docs/ekranlar/yonetici-paneli.jpg) |

| Yönetici: yorum denetimi | Telefon görünümü |
|---|---|
| ![Yorum denetimi](docs/ekranlar/yonetici-yorumlar.jpg) | <img src="docs/ekranlar/telefon.jpg" width="260" alt="Telefon görünümü" /> |

---

## Özellikler

### Müşteri
- Kayıt, giriş, **"Beni hatırla"** (30 gün) ve şifre sıfırlama; çıkıştan sonra geri tuşuyla kişisel sayfalar açılmaz
- Kadın / Erkek / Çocuk ve kategori menüsü, **Türkçe arama** ("mavi gömlek", "kadın siyah elbise"), renk–fiyat filtreleri, sıralama
- Ürün detayı: beden seçimi, stok durumu, satıcı, yorumlar, soru–cevap, benzer ürünler
- Favoriler, sepet (stok kontrollü), kupon (HOSGELDIN, KARGOBEDAVA…), 500 TL üstü ücretsiz kargo
- Sipariş takibi ve kargoya verilmeden **iptal**; teslim edilen ürüne **yorum ve puan**
- **Stil Asistanı** ve **fotoğrafla arama** (üst menü, sağ alttaki yüzen düğme ve ana sayfa bandından)

### Satıcı
- Mağaza başvurusu (yönetici onayı gerekir), ürün ekleme / düzenleme / arşivleme, resim yükleme
- Sipariş akışı **Hazırlanıyor → Kargoya Verildi → Teslim Edildi** (sıra atlanamaz, geri alınamaz)
- Teslimde cüzdana bir kez para yansır; soru–cevap, değerlendirmeler, 14 günlük satış grafiği ve analiz
- Yüklenen her yeni resim **3 saniye içinde** görselle aramada bulunur hale gelir

### Yönetici
- Genel bakış (kullanıcı, satıcı, ürün, sipariş, ciro), mağaza başvurularını onaylama / reddetme
- Satıcı ve müşteriyi **askıya alma** (askıdaki satıcının ürünleri mağazadan da kalkar)
- Ürünleri yayından kaldırma, sipariş arama, kupon oluşturma (yüzde / tutar / kargo, alt limit, kişi başı limit)
- **Denetim:** tüm yorumları ve soru–cevapları görme, uygunsuz yorumu / soruyu / cevabı kaldırma

---

## Mimari

```mermaid
flowchart LR
    U[Tarayıcı<br/>React 19 + Vite] -->|/api, çerezli oturum| B[Backend<br/>Node 22 + Express 5]
    B -->|mssql| D[(SQL Server<br/>fotograf_db)]
    B -->|ürün dizini, sohbet SSE,<br/>görsel arama| A[ai-service<br/>FastAPI]
    A -->|metin vektörü| E[multilingual-e5-small]
    A -->|görsel vektörü| C[CLIP ViT-B-32 + rembg]
    A -->|cevap üretimi| G[Groq API<br/>gpt-oss-120b]
    B -->|/clean_dataset| F[(Ürün fotoğrafları<br/>Kaggle)]
```

| Katman | Klasör | Teknoloji | Port |
|---|---|---|---|
| Site | `frontend/` | React 19, React Router 7, Vite 7 | 5173 (geliştirme) |
| API | `Backend/` | Node 22, Express 5, mssql | 3000 (derlenmiş site de buradan sunulur) |
| Veritabanı | `database/` | SQL Server 2022 / Express | 1433 (Docker: 14333) |
| Yapay zeka | `ai-service/` | Python 3.11, FastAPI, sentence-transformers | 8000 |

---

## Yapay zeka nasıl çalışıyor?

### 1. Stil Asistanı — RAG (Retrieval-Augmented Generation)

İş ikiye bölünmüştür: **küçük bir model kıyafetleri tarar, büyük bir model sadece bulunanlarla cevap yazar.**
Böylece bot olmayan ürün, fiyat ya da indirim uyduramaz.

```
"500 TL altı erkek tişört öner"
  1. Türkçe çözümleme  (turkce.py)  → cinsiyet: Men · kategori: Tshirts · fiyat ≤ 500 · niyet: ürün
  2. Getirme           (depo.py)    → e5 vektör araması + filtre + stok kontrolü → en uygun 5 ürün
                                     + stil_rehberi.md'den ilgili moda bilgisi
  3. Kombin ise        (rag.py)     → parça planı (gömlek + pantolon + kemer…), uygunsuz parçalar elenir
                                     (ofise şort / eşofman yok, elbiseye üst-alt önerilmez)
  4. Üretme            (llm.py)     → Groq gpt-oss-120b, kurallar: uydurma yok, 3-4 cümle, emoji yok
  5. Site                           → cevap akış halinde gelir, altında tıklanabilir ürün kartları
```

- **Embedding modeli:** `intfloat/multilingual-e5-small` (Hugging Face, ~470 MB, Türkçe dahil 100 dil)
- **Dil modeli:** Groq üzerinde `openai/gpt-oss-120b` (ücretsiz plan: günde 100 istek). Groq anahtarı yoksa yerel Ollama kullanılabilir.
- "Siparişlerim ne durumda?", "Sepetimde ne var?" gibi kişisel sorular dil modeline **gitmez**; doğrudan veritabanından, sadece oturumdaki kullanıcının verisiyle cevaplanır.
- Yapay zeka servisi kapalıysa site çökmez: sohbet basit arama botuna, görsel arama anlaşılır bir uyarıya düşer.

### 2. Görselle arama — CLIP

```
Kullanıcı fotoğrafı → arka plan silinir (rembg) → beyaz zemin, kırpma, 3:4
  → CLIP ViT-B-32 ile 512 boyutlu vektör → türü tahmin edilir (elbise, gömlek, sweatshirt…)
  → 19.572 ürün vektörüyle kosinüs benzerliği (+ aynı türe küçük öncelik, stokta olmayanlar elenir)
  → en benzer 8 ürün (~0,5–1 sn)
```

Satıcı yeni ürün yüklediğinde vektörü otomatik hesaplanır; ürün silinince dizinden çıkar.

---

## Kurulum

Gerekenler: **Git** ve aşağıdakilerden biri:
- **A)** [Docker Desktop](https://www.docker.com/products/docker-desktop/) — her şey tek komutla kurulur
- **B)** [Node.js 20+](https://nodejs.org), [Python 3.10+](https://www.python.org) ve SQL Server (Express yeterli)

Her iki yolda da önce:

```bash
git clone https://github.com/AliBrn/E-Giyim.git
cd E-Giyim
cp .env.example .env        # Windows: copy .env.example .env
```

`.env` dosyasını açıp **Groq anahtarını** yaz (https://console.groq.com/keys → `gsk_` ile başlayan değer):

```ini
LLM_API_KEY=gsk_...
```

Sonra [ürün fotoğraflarını hazırla](#ürün-fotoğrafları-kaggle) (fotoğraflar olmadan da site çalışır, ürünler resimsiz görünür).

### A) Docker ile (önerilen, tek komut)

```bash
docker compose up -d --build
```

| Servis | Görevi |
|---|---|
| `db` | SQL Server 2022 |
| `db-kurulum` | Bir kez çalışır: tabloları kurar, 19.572 ürünü ve görsel vektörlerini yükler (~1-2 dk) |
| `backend` | API + derlenmiş site → **http://localhost:3000** |
| `demo` | Bir kez çalışır: örnek müşteriler, siparişler ve mağaza başvuruları |
| `ai-servis` | Stil asistanı ve görsel arama (ilk açılışta modeller yüklenir) |

İlk kurulum internet hızına göre **10–20 dakika** sürer (SQL Server, PyTorch ve yapay zeka modelleri indirilir).
Sonraki açılışlar saniyeler içindedir.

```bash
docker compose ps                 # durum
docker compose logs -f backend    # log
docker compose down               # durdur (veriler kalır)
docker compose down -v            # durdur ve veritabanını sil
```

> SQL Server'a bilgisayardan bağlanmak için (SSMS / Azure Data Studio): `localhost,14333` · kullanıcı `sa` · şifre `.env` içindeki `DB_PASSWORD`.

### B) Docker olmadan, terminalden

**1. Veritabanı.** SQL Server Express kuruluysa backend varsayılan olarak `.\SQLEXPRESS` örneğine Windows oturumuyla bağlanır.
Boş bir veritabanına tabloları ve kataloğu yüklemek için:

```bash
# Windows oturumuyla (SQL Server Express)
npm run db:kur
# ya da SQL kullanıcı adı/şifresiyle: .env içine DB_SERVER, DB_USER, DB_PASSWORD yaz, sonra
npm run db:kur
```

**2. Paketler** (bir kez; Node paketleri + yapay zeka için Python sanal ortamı, 5-10 dk):

```bash
npm run kurulum
```

**3. Çalıştırma:**

```bash
npm start        # geliştirme modu: site http://localhost:5173 (kod değişince kendini yeniler)
npm run hizli    # hızlı mod: site derlenir, backend sunar → http://localhost:3000
```

Tek terminalde üç servis birlikte açılır, çıktıları renkli etiketlerle (`[ai]`, `[backend]`, `[site]`) görünür. Durdurmak için `Ctrl+C`.

İlk açılışta örnek verileri eklemek için (backend açıkken, ikinci bir terminalde):

```bash
npm run demo
```

---

## Ürün fotoğrafları (Kaggle)

Fotoğraflar 1,4 GB olduğu için GitHub'da değildir. Bir kez hazırlanır:

1. Kaggle'dan veri setini indir:
   - Net resimler (önerilen, ~25 GB): [Fashion Product Images Dataset](https://www.kaggle.com/datasets/paramaggarwal/fashion-product-images-dataset)
   - Hızlı deneme (~600 MB, düşük çözünürlük): [Fashion Product Images (Small)](https://www.kaggle.com/datasets/paramaggarwal/fashion-product-images-small)
2. Zip'i açmadan hazırla (sadece katalogdaki 19.572 resmi alır, 600×800 + 300×400 önizleme üretir):

```bash
pip install pillow
python tools/resimleri_hazirla.py --kaynak "C:\Users\ben\Downloads\fashion-product-images-dataset.zip"
```

Çıktı `frontend/public/clean_dataset/` klasörüne yazılır; Docker bu klasörü otomatik kullanır. Hazırlandıktan sonra zip silinebilir.

---

## Komutlar

| Komut | Ne yapar? |
|---|---|
| `npm run kurulum` | Backend + site paketleri, yapay zeka servisi için Python sanal ortamı |
| `npm start` | Yapay zeka + backend + site (geliştirme, :5173) |
| `npm run hizli` | Site derlenir, backend sunar (:3000) |
| `npm run ai` | Sadece yapay zeka servisi (:8000) |
| `npm run demo` | Örnek müşteri, sipariş ve mağaza başvuruları |
| `npm test` | Uçtan uca akış testi (56 adım, backend açıkken) |
| `npm run test:ai` | Yapay zeka servisinin birim testleri (pytest) |
| `npm run db:kur` | Boş SQL Server'a tabloları + kataloğu kurar |
| `npm run db:disa-aktar` | Mevcut veritabanının yapısını ve kataloğunu `database/` klasörüne yazar |
| `npm run db:hizlandir` | İndeksleri ekler (tekrar çalıştırmak zararsız) |
| `npm run docker:up` / `docker:down` / `docker:log` | Docker kısayolları |

---

## Demo hesaplar

| Rol | E-posta | Şifre | Not |
|---|---|---|---|
| Yönetici | `admin@egiyim.com` | `Admin123` | `.env` → `ADMIN_EMAIL` / `ADMIN_PASSWORD` ile değiştirilebilir |
| Müşteri | `zeynep@demo.egiyim.com` (mehmet, elif, can) | `Demo1234` | Siparişleri, kuponları ve soruları hazır |
| Satıcı | `lina@demo.egiyim.com` (info, nehir) | `Demo1234` | Başvuru durumunda gelir: önce yönetici panelinden **onayla** |

> Bu şifreler sadece yerel demo içindir. Chrome'un "şifre veri ihlalinde bulundu" uyarısı bu yüzden çıkar; siteyle ilgili değildir.

---

## Testler ve sonuçları

Proje yayına hazır mı sorusu için müşteri, satıcı, yönetici ve genel olmak üzere **87 senaryoluk** bir test planı hazırlandı
ve her senaryo tek tek denendi. Sonuç: **87 / 87 geçti.**

| Alan | Senaryo | Geçti | Örnekler |
|---|---:|---:|---|
| Müşteri (K) | 46 | 46 | Kayıt/giriş, oturum, katalog ve Türkçe arama, sepet, kupon, sipariş, iptal, yorum, soru, stil asistanı, görsel arama, 404, telefon görünümü |
| Satıcı (S) | 22 | 22 | Başvuru, ürün ekleme ve doğrulama, hatalı dosya, fiyat/stok, sipariş durumları, cüzdan, başka satıcının ürününe erişememe |
| Yönetici (A) | 13 | 13 | Başvuru onay/ret, satıcı ve müşteri askıya alma, ürün kaldırma, kupon, yorum ve soru denetimi, şifre |
| Genel (G) | 6 | 6 | Uçtan uca akış (56 adım), SQL enjeksiyonu, yetki, performans, eşzamanlı stok |

**Test sırasında bulunup düzeltilen hatalar:**

| Senaryo | Sorun | Düzeltme |
|---|---|---|
| K-12 | Arama 500 hatası veriyordu (ODBC parametre adı çakışması) | Parametre adları değiştirildi |
| K-12 | "mavi gömlek" 0 sonuç veriyordu (veriler İngilizce) | Türkçe renk / kategori / cinsiyet sözlüğü eklendi → 989 sonuç |
| K-39 | Dil modeli kapalıyken "Siparişlerim" sorusuna "teknik sorun" | Kişisel sorular doğrudan veritabanından cevaplanıyor |
| K-43, S-05 | PDF resim olarak kabul ediliyordu, büyük dosya 500 veriyordu | Dosya türü ve boyut kontrolü, anlaşılır mesajlar |
| K-44 | Yapay zeka kapalıyken görsel arama teknik hata metni gösteriyordu | Sade 503 mesajı |
| K-45 | Telefonda Hesabım sayfası taşıyordu, logo simgeyle çakışıyordu | Duyarlı CSS düzeltmeleri |
| A-05 | Askıya alınan satıcının ürünleri mağazada kalıyordu | Liste, arama, ürün sayfası ve sepette gizlendi |
| A-10, A-11 | Yönetici yorum ve soru denetimi yoktu | Yönetim paneline "Denetim" bölümü eklendi |
| G-02 | Bazı eski adreslerde numara doğrudan SQL'e ekleniyordu (enjeksiyon açığı) | Tüm adres parametreleri sayıya çevriliyor + parametreli sorgular |

**Ölçülen performans** (19.572 ürün, SQL Server Express, derlenmiş site):
katalog sayfası 9–43 ms · ürün detayı 15 ms · filtre listesi 0,6 sn · 20 eşzamanlı istek 91 ms ·
görsel arama 0,5–1 sn · yeni ürünün görsel aramaya girmesi ≤ 3 sn.

Kendin denemek için (backend açıkken):

```bash
npm test          # 56 adımlık uçtan uca akış: kayıt → başvuru → onay → ürün → sepet → kupon → sipariş
                  # → kargo → teslim → cüzdan → soru-cevap → yorum → güvenlik → yönetici → arşiv
npm run test:ai   # yapay zeka servisi birim testleri (model indirmeden çalışır)
```

---

## Güvenlik

- Şifreler **scrypt** ile tuzlanarak saklanır; yanıtlarda şifre alanı hiç dönmez
- Oturumlar **imzalı, HttpOnly çerezler**; her rol (müşteri / satıcı / yönetici) ayrı oturumdur, roller birbirinin sayfasına erişemez
- Tüm SQL sorguları **parametreli**; adres parametreleri sadece rakam kabul eder
- Giriş denemesi sınırı (15 dakikalık kilit), yüklenen dosyada tür ve boyut kontrolü
- Kişisel sorular dil modeline gönderilmez; müşterinin görselle arama fotoğrafı arama bitince silinir
- **Gizli bilgiler GitHub'a gitmez:** `.env` (Groq anahtarı, veritabanı şifresi), oturum anahtarı, yüklenen dosyalar
  `.gitignore` içindedir. Örnek ayarlar `.env.example` dosyasındadır; anahtar içermez.
- `database/` klasöründe sadece ürün kataloğu vardır; kullanıcı, sipariş, yorum gibi kişisel veriler dışa aktarılmaz.

---

## Proje yapısı

```
E-Giyim/
├── frontend/                 React sitesi
│   ├── src/pages/            müşteri, satıcı (seller/), yönetici (admin/), giriş (auth/) sayfaları
│   ├── src/components/       üst menü, alt bilgi, logo, ürün kartı...
│   └── public/clean_dataset/ ürün fotoğrafları (Kaggle'dan hazırlanır, GitHub'da yok)
├── Backend/                  Express API
│   ├── server.js             uygulama, eski uç noktalar, sohbet botu
│   ├── auth.js · session.js  kayıt, giriş, şifre, çerezli oturum ve yetki
│   ├── catalog.js · shop.js  katalog, arama, sepet, kupon, sipariş, yorum, soru
│   ├── seller.js · admin.js  satıcı ve yönetici panelleri
│   ├── rag.js                yapay zeka servisi köprüsü
│   ├── db.js                 veritabanı bağlantısı (Windows / Docker)
│   ├── scripts/              db-kur.js (kurulum), db-disa-aktar.js (dışa aktarma)
│   ├── demo_veri.js · test_akis.js
│   └── uploads/              satıcıların yüklediği resimler (GitHub'da yok)
├── ai-service/               Python yapay zeka servisi (ayrıntı: ai-service/README.md)
│   ├── app/                  turkce.py, depo.py, rag.py, llm.py, gorsel.py, main.py
│   ├── knowledge/            stil_rehberi.md (16 bölüm moda bilgisi)
│   └── tests/
├── database/                 sema.sql + ürün kataloğu + görsel vektörler (kişisel veri yok)
├── tools/resimleri_hazirla.py  Kaggle'dan ürün fotoğraflarını hazırlar
├── scripts/egiyim.js         npm start / kurulum / hizli komutları
├── docs/ekranlar/            README ekran görüntüleri
├── Dockerfile                site + backend imajı
├── docker-compose.yml        tüm sistem
└── .env.example              ayar şablonu (gerçek .env GitHub'a gitmez)
```

---

## Yayına almadan önce

Proje ders projesi ve demo olarak eksiksiz çalışır. Gerçek satış için şunlar gerekir:

- Lisanslı ödeme altyapısı (iyzico, PayTR…) ve 3D Secure — ödeme sayfası şu an demodur, kart bilgisi işlenmez
- Sunucu, alan adı ve HTTPS; `COOKIE_SECURE=1`
- KVKK aydınlatma metni, çerez onayı, mesafeli satış sözleşmesi, iade politikası
- E-posta bildirimleri (kayıt doğrulama, sipariş, kargo) ve e-postayla şifre sıfırlama
- Varsayılan yönetici şifresinin değiştirilmesi, Groq ücretli plan ya da sunucuda çalışan model

---

<div align="center">

Geliştiren: **Ali Baran** · [github.com/AliBrn](https://github.com/AliBrn)

Veri seti: [Fashion Product Images — Param Aggarwal, Kaggle](https://www.kaggle.com/datasets/paramaggarwal/fashion-product-images-dataset)

</div>
