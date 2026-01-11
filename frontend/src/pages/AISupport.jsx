import React, { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import './AISupport.css';

function AISupport() {
    const navigate = useNavigate();
    const userString = sessionStorage.getItem("user");
    const user = userString ? JSON.parse(userString) : null;

    // 1. State Tanımlamaları
    const [messages, setMessages] = useState([
        { id: 1, role: 'assistant', text: 'Merhaba! Ben StyleAI. Moda danışmanın, veri analizcin ve performans odaklı alışveriş asistanınım. Sana nasıl yardımcı olayım?' }
    ]);
    const [inputValue, setInputValue] = useState("");
    const [isLoading, setIsLoading] = useState(false);
    const [imageFile, setImageFile] = useState(null);
    const [imagePreview, setImagePreview] = useState(null);
    const [imageName, setImageName] = useState("");
    const [simLoading, setSimLoading] = useState(false);
    const [simResults, setSimResults] = useState([]);
    const [simError, setSimError] = useState(null);
    const [simStatus, setSimStatus] = useState("");
    
    const chatEndRef = useRef(null);

    // 2. Mesajlar değiştikçe aşağı kaydırma
    const scrollToBottom = () => {
        chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
    };

    useEffect(() => {
        scrollToBottom();
    }, [messages, isLoading]);

    // 3. Mesaj Gönderme Fonksiyonu
    const handleSendMessage = async (e) => {
        e.preventDefault();
        if (!inputValue.trim() || isLoading) return;

        const userMsg = { id: Date.now(), role: 'user', text: inputValue };
        setMessages(prev => [...prev, userMsg]);
        
        const messageToSend = inputValue;
        setInputValue("");
        setIsLoading(true);

        try {
            const response = await fetch('http://localhost:3000/api/ai/chat', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ message: messageToSend, userId: user?.UserID ?? null })
            });

            if (!response.ok) throw new Error("Sunucu hatası");

            // Streaming (SSE over fetch)
            const contentType = response.headers.get('content-type') || '';

            // Eğer JSON dönerse (fallback)
            if (contentType.includes('application/json')) {
                const data = await response.json();
                const assistantMsg = { id: Date.now() + 1, role: 'assistant', text: data.reply };
                setMessages(prev => [...prev, assistantMsg]);
                return;
            }

            const assistantId = Date.now() + 1;
            setMessages(prev => [...prev, { id: assistantId, role: 'assistant', text: '' }]);

            const reader = response.body?.getReader();
            if (!reader) throw new Error("Streaming desteklenmiyor");

            const decoder = new TextDecoder('utf-8');
            let buffer = '';

            while (true) {
                const { value, done } = await reader.read();
                if (done) break;
                buffer += decoder.decode(value, { stream: true });

                // SSE events are separated by double newline
                const parts = buffer.split('\n\n');
                buffer = parts.pop() || '';

                for (const part of parts) {
                    const lines = part.split('\n').map(l => l.trim());
                    const dataLines = lines.filter(l => l.startsWith('data:'));
                    if (dataLines.length === 0) continue;

                    const dataStr = dataLines.map(l => l.replace(/^data:\s*/, '')).join('');
                    try {
                        const payload = JSON.parse(dataStr);
                        if (payload.chunk) {
                            setMessages(prev => prev.map(m => m.id === assistantId ? { ...m, text: (m.text || '') + payload.chunk } : m));
                        }
                    } catch {
                        // ignore parse errors
                    }
                }
            }

        } catch (error) {
            console.error("Bağlantı Hatası:", error);
            setMessages(prev => [...prev, { 
                id: Date.now() + 1, 
                role: 'assistant', 
                text: 'Şu an bir bağlantı sorunu yaşıyorum. Lütfen backend sunucunun (server.js) çalıştığından emin ol abi.' 
            }]);
        } finally {
            setIsLoading(false);
        }
    };

    const getImageSrc = (imgUrl) => {
        if (!imgUrl) return "https://via.placeholder.com/300x400?text=Resim+Yok";
        if (imgUrl.startsWith('http')) return imgUrl;
        if (imgUrl.includes('clean_dataset')) return imgUrl.startsWith('/') ? imgUrl : `/${imgUrl}`;
        if (imgUrl.includes('uploads')) {
            const cleanPath = imgUrl.replace(/^\/+/, '');
            return `http://localhost:3000/${cleanPath}`;
        }
        return imgUrl.startsWith('/') ? imgUrl : `/${imgUrl}`;
    };

    const handleImageChange = (e) => {
        const f = e.target.files?.[0];
        setSimError(null);
        setSimResults([]);
        setSimStatus("");
        if (!f) {
            setImageFile(null);
            setImagePreview(null);
            setImageName("");
            return;
        }
        setImageFile(f);
        setImageName(f.name || "");
        setImagePreview(URL.createObjectURL(f));
    };

    const runVisualSearch = async () => {
        if (!imageFile) return;
        setSimLoading(true);
        setSimError(null);
        setSimResults([]);
        setSimStatus("Görsel hazırlanıyor (vektör çıkarılıyor)...");
        const t1 = setTimeout(() => setSimStatus("Ürünlerle karşılaştırıyorum (cosine similarity)..."), 700);
        const t2 = setTimeout(() => setSimStatus("En iyi 5 ürünü seçip detayları getiriyorum..."), 1500);
        try {
            const fd = new FormData();
            fd.append('image', imageFile);
            const resp = await fetch('http://localhost:3000/api/ai/visual-search?topk=5', {
                method: 'POST',
                body: fd
            });
            const data = await resp.json();
            if (!resp.ok) {
                throw new Error(data?.error || 'Görsel arama hatası');
            }
            setSimResults(Array.isArray(data.results) ? data.results : []);
            setSimStatus("");
        } catch (err) {
            setSimError(err.message || 'Hata oluştu');
            setSimStatus("");
        } finally {
            clearTimeout(t1);
            clearTimeout(t2);
            setSimLoading(false);
        }
    };

    // 4. Arayüz (JSX)
    return (
        <div className="ai-support-page">
            <div className="ai-header-nav">
                <button onClick={() => navigate('/home')} className="back-home-btn">
                    &larr; Mağazaya Dön
                </button>
                <div className="header-title-box">
                    <h1>🤖 Trendyol LLM Danışman</h1>
                    <span className="online-status">Çevrimiçi</span>
                </div>
                <div style={{ width: '100px' }}></div>
            </div>

            <div className="ai-split-layout">
                {/* Sol: Sohbet */}
                <div className="ai-panel">
                    <div className="ai-panel-header">
                        <h3>StyleAI Sohbet</h3>
                        <small style={{ color: '#666' }}>{user ? `UserID: ${user.UserID}` : 'Giriş yok'}</small>
                    </div>
                    <div className="chat-main-container">
                        <div className="messages-list">
                            {messages.map((msg) => (
                                <div key={msg.id} className={`message-wrapper ${msg.role}`}>
                                    <div className="message-bubble">
                                        {msg.text}
                                    </div>
                                </div>
                            ))}
                            
                            {isLoading && (
                                <div className="message-wrapper assistant">
                                    <div className="message-bubble typing">
                                        <span className="dot"></span>
                                        <span className="dot"></span>
                                        <span className="dot"></span>
                                    </div>
                                </div>
                            )}
                            <div ref={chatEndRef} />
                        </div>
                    </div>
                    <div className="chat-input-sticky">
                        <form className="chat-form" onSubmit={handleSendMessage}>
                            <input 
                                type="text" 
                                placeholder="Kombin önerisi iste veya ürün sor..." 
                                value={inputValue}
                                onChange={(e) => setInputValue(e.target.value)}
                                disabled={isLoading}
                            />
                            <button type="submit" disabled={isLoading || !inputValue.trim()}>
                                {isLoading ? "..." : "Gönder"}
                            </button>
                        </form>
                    </div>
                </div>

                {/* Sağ: Görsel benzerlik */}
                <div className="ai-panel">
                    <div className="ai-panel-header">
                        <h3>Görsel ile benzer ürün bul (Cosine Similarity)</h3>
                        <small style={{ color: '#666' }}>Top 5</small>
                    </div>
                    <div className="vs-body">
                        <div className="vs-upload">
                            <div className="vs-card">
                                <div style={{ fontWeight: 700, marginBottom: 8 }}>Kıyafet görseli yükle</div>
                                <div className="vs-dropzone">
                                    {imagePreview ? (
                                        <img src={imagePreview} alt="preview" />
                                    ) : (
                                        <div className="vs-dropzone-placeholder">
                                            Fotoğraf burada görünecek.
                                            <br />
                                            Mümkünse ürünü ortadan ve net çek.
                                        </div>
                                    )}
                                </div>
                                <div className="vs-file-row">
                                    <label className="vs-file-btn" htmlFor="vsFile">
                                        Fotoğraf Seç
                                    </label>
                                    <input id="vsFile" className="vs-file-input" type="file" accept="image/*" onChange={handleImageChange} />
                                    <div className="vs-file-name">
                                        {imageName ? imageName : "Dosya seçilmedi"}
                                    </div>
                                </div>
                                <div className="vs-actions">
                                    <button onClick={runVisualSearch} disabled={!imageFile || simLoading}>
                                        {simLoading ? "Aranıyor..." : "Benzerlerini Bul"}
                                    </button>
                                </div>
                                {simError && <div style={{ marginTop: 10, color: '#e74c3c', fontWeight: 700 }}>{simError}</div>}
                                {simLoading && simStatus && (
                                    <div className="vs-info">{simStatus}</div>
                                )}
                                {!simLoading && simResults.length > 0 && (
                                    <div className="vs-info">
                                        Seçim mantığı: Yüklediğin fotoğrafı bir “görsel vektör”e çeviriyorum ve DB’deki ürün vektörleriyle
                                        cosine similarity karşılaştırıyorum. Kartlardaki renk/kategori/marka bilgileri DB’den gelir; asıl sıralama
                                        “Benzerlik Skoru”na göredir.
                                    </div>
                                )}
                            </div>
                        </div>

                        <div className="vs-results">
                            {simResults.map((r, idx) => (
                                <div key={idx} className="vs-item">
                                    <img src={getImageSrc(r.product?.ImageURL)} alt={r.product?.ProductName} />
                                    <div className="vs-item-body">
                                        <div className="vs-item-title">{r.product?.ProductName}</div>
                                        <div className="vs-item-meta">
                                            <span>{(r.product?.Price ?? '').toString()} TL</span>
                                            <span>Skor: {Number(r.score).toFixed(3)}</span>
                                        </div>
                                        <div className="vs-item-meta2">
                                            {r.product?.Color && <span className="vs-pill">Renk: {r.product.Color}</span>}
                                            {r.product?.Category && <span className="vs-pill">Kategori: {r.product.Category}</span>}
                                            {r.product?.Brand && <span className="vs-pill">Marka: {r.product.Brand}</span>}
                                            {r.product?.Gender && <span className="vs-pill">Cinsiyet: {r.product.Gender}</span>}
                                            {r.product?.Season && <span className="vs-pill">Sezon: {r.product.Season}</span>}
                                        </div>
                                        <button
                                            type="button"
                                            className="vs-item-btn"
                                            onClick={() => {
                                                const pid = r.product?.ProductID;
                                                if (!pid) return;
                                                navigate(`/product/${pid}`);
                                            }}
                                        >
                                            Ürüne Git
                                        </button>
                                    </div>
                                </div>
                            ))}
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
}

export default AISupport;