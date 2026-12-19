# E-GİYİM Yapay Zeka Servisi (RAG)

Sohbet botunun ürün önerisi, kombin ve moda sorularını cevaplayan Python servisi.

```
Kullanıcı mesajı
  └─ Node backend (/api/ai/chat)
       ├─ sipariş / sepet / favori  → SQL (oturum kontrollü, Node'da kalır)
       └─ ürün, kombin, moda sorusu → ai-service /sohbet
             1. Türkçe filtre + niyet  (turkce.py)        "500 TL altı erkek tişört" → Men, Tshirts, ≤500
             2. Getirme (Retrieval)    (depo.py, rag.py)   e5 vektörü + filtre → ürünler
                                                           stil_rehberi.md     → ilgili bilgi parçaları
             3. Kombin ise parça planı (LLM JSON, olmazsa kural tablosu) → her parça için ürün
             4. Üretme (Generation)    (llm.py)            Groq (gpt-oss-120b) ya da Ollama, yalnızca getirilen veriyle cevap yazar
       └─ fotoğraf                  → ai-service /gorsel/ara   CLIP ViT-B-32 + rembg, kosinüs benzerliği
```

## Çalıştırma
- Docker ile: proje kökünde `docker compose up -d --build` (tüm sistemle birlikte)
- Docker olmadan: proje kökünde `npm run ai` (önce bir kez `npm run kurulum`)
- Durum: http://127.0.0.1:8000/health — Belgeler: http://127.0.0.1:8000/docs

Backend açıksa ürünler servise otomatik aktarılır. Satıcının eklediği/güncellediği ürün anında dizine girer.

## Ayarlar (ortam değişkenleri)
| Değişken | Varsayılan | Açıklama |
|---|---|---|
| `LLM_BASE_URL` | boş | OpenAI uyumlu bulut API (ör. `https://api.groq.com/openai/v1`); boşsa Ollama kullanılır |
| `LLM_API_KEY` | boş | Bulut API anahtarı (proje kökündeki `.env` içinde; GitHub'a gönderilmez) |
| `LLM_MODEL` | `qwen2.5:7b` | Model adı (Groq: `openai/gpt-oss-120b`) |
| `OLLAMA_URL` | `http://127.0.0.1:11434` | Ollama adresi (Groq yoksa) |
| `EMBED_MODEL` | `intfloat/multilingual-e5-small` | Hugging Face embedding modeli |
| `KOMBIN_PLAN` | `llm` | `kural` yapılırsa kombin planı için LLM çağrılmaz (kota tasarrufu) |
| `GORSEL_ARAMA` | `1` | `0` yapılırsa CLIP yüklenmez, görsel arama kapanır |
| `RAG_TOKEN` | boş | Doluysa Node ile aynı değer verilmeli (`X-Rag-Token`) |

## Moda bilgisini genişletmek
`knowledge/stil_rehberi.md` dosyasına yeni bir `## Başlık` ve altına bilgiyi yaz, servisi yeniden başlat.

## Test
```
pip install pytest
python -m pytest -q
```
Testler model indirmeden çalışır (`EMBED_BACKEND=hash` ve sahte dil modeli).
