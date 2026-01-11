🛍️ E-Giyim: AI Destekli E-Ticaret Platformu
E-Giyim, geleneksel e-ticaret süreçlerini modern yapay zeka çözümleriyle harmanlayan uçtan uca bir Full-Stack teknoloji platformudur. Proje; alıcılar, satıcılar ve yöneticiler için özelleşmiş paneller sunarak alışveriş deneyimini akıllı araçlarla dijitalleştirir.

🚀 Öne Çıkan Özellikler
👤 Üç Katmanlı Kullanıcı Ekosistemi
Müşteri Paneli: Gelişmiş filtreleme, sepet yönetimi, sipariş takibi ve AI destekli alışveriş araçları.

Satıcı Paneli: Ürün yönetimi (CRUD), sipariş durumu güncelleme, cüzdan yönetimi ve AI tabanlı performans analitiği.

Yönetici (Admin) Paneli: Sistem genelindeki kullanıcı ve ürün trafiğinin denetimi.

🧠 Yapay Zeka Modülleri
Görsel Benzerlik Araması: Kullanıcının yüklediği fotoğrafları YOLOv8 ile analiz eder ve CLIP (ViT-B-32) modelleriyle 19.000+ ürün arasından benzerlerini bulur.

StyleAI Sohbet Botu: Qwen 2.5 ve RAG mimarisi sayesinde veritabanındaki ürün verilerine ve kullanıcı geçmişine göre kişiselleştirilmiş moda önerileri sunar.

Satıcı Analiz Motoru: Llama 3.2 dil modeli ile satış verilerini analiz ederek satıcılara stratejik büyüme ve stok önerileri sağlar.

🛠️ Teknoloji Yığını
Frontend: React 19, Vite, React Router DOM, Axios.

Backend: Node.js, Express.js, Python (AI Scriptleri).

Veritabanı: Microsoft SQL Server (MSSQL).

AI & Görüntü İşleme: YOLOv8, CLIP, ResNet50, Ollama, Rembg.

📁 Proje Yapısı
Plaintext

├── Backend/          # Node.js sunucu dosyaları ve API endpoint'leri
│   └── ai_scripts/   # Python tabanlı AI ve görüntü işleme betikleri
├── frontend/         # React 19 tabanlı kullanıcı arayüzü
└── Rapor/            # Proje analiz ve sonuç raporları
⚠️ Veri Seti Notu
Projede kullanılan 19.572 adetlik Myntra ürün veri seti, yüksek dosya boyutu nedeniyle bu depoya dahil edilmemiştir. Projenin tam fonksiyonel çalışması için ilgili görsellerin yerel dizine eklenmesi gerekmektedir.
