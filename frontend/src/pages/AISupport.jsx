import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { API_URL } from '../config';
import { getSession } from '../session';
import StoreHeader from '../components/store/StoreHeader';
import { CameraIcon, SparkIcon } from '../components/store/Icons';
import { LeafMark } from '../components/Logo';
import useMagaza from '../utils/useMagaza';
import { BOS_RESIM, fiyat, kategoriAdi, renkAdi, kucukResim, resimHatasi } from '../utils/katalog';
import '../components/store/store.css';
import './AISupport.css';

const ONERILER = [
  '500 TL altı erkek tişört öner',
  'Yazlık kadın elbise arıyorum',
  'Erkek ofis kombini önerir misin?',
  'Lacivert pantolonun üstüne ne giyilir?',
  'Keten gömlek nasıl yıkanır?',
  'Siparişlerim ne durumda?',
];

// Modelin **kalın** yazısını gösterir, diğer markdown işaretlerini temizler
const zenginMetin = (t) => String(t || '').replace(/^#+\s*/gm, '').split(/(\*\*[^*]+\*\*)/g)
  .map((p, i) => (p.startsWith('**') && p.endsWith('**') && p.length > 4 ? <strong key={i}>{p.slice(2, -2)}</strong> : p.replace(/\*\*/g, '')));

const buyukHarf = (s) => (s ? s.charAt(0).toLocaleUpperCase('tr-TR') + s.slice(1) : '');

// RAG cevabıyla gelen ürünler: sohbet balonunun altında küçük kartlar
function UrunKartlari({ urunler }) {
  if (!urunler?.length) return null;
  return (
    <ul className="ai-picks">
      {urunler.map((u) => (
        <li key={`${u.parca || ''}-${u.id}`}>
          <Link to={`/product/${u.id}`} className="ai-pick">
            {u.parca && <span className="ai-pick__tag">{buyukHarf(u.parca)}</span>}
            <span className="ai-pick__img">
              <img src={kucukResim(u.resim)} alt="" loading="lazy" onError={(e) => resimHatasi(e, u.resim)} />
            </span>
            <strong>{u.ad}</strong>
            <small>{[kategoriAdi(u.kategori), renkAdi(u.renk)].filter(Boolean).join(' · ')}</small>
            <em>{fiyat(u.fiyat)}</em>
          </Link>
        </li>
      ))}
    </ul>
  );
}

export default function AISupport() {
  const user = getSession('user');
  const { favs, cartCount } = useMagaza();
  const ilkAd = (user?.FullName || '').split(' ')[0];

  // ---------- Sohbet ----------
  const [messages, setMessages] = useState([
    { id: 1, role: 'assistant', text: `Merhaba${ilkAd ? ` ${ilkAd}` : ''}! Ben E-GİYİM stil asistanıyım. Bütçene ve tarzına göre ürün bulabilir, kombin önerebilir, siparişlerini ve sepetini kontrol edebilirim. Ne arıyorsun?` },
  ]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const listRef = useRef(null);

  useEffect(() => { document.title = 'Stil Asistanı · E-GİYİM'; }, []);
  useEffect(() => {
    if (window.location.hash === '#gorsel') {
      setTimeout(() => document.getElementById('gorsel')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 300);
    }
  }, []);
  useEffect(() => { listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: 'smooth' }); }, [messages, loading]);

  const gonder = async (metin) => {
    const text = (metin ?? input).trim();
    if (!text || loading) return;
    setMessages((m) => [...m, { id: Date.now(), role: 'user', text }]);
    setInput('');
    setLoading(true);
    try {
      const res = await fetch(`${API_URL}/api/ai/chat`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ message: text }),
      });
      if (!res.ok) throw new Error();
      const ct = res.headers.get('content-type') || '';
      if (ct.includes('application/json')) {
        const d = await res.json();
        setMessages((m) => [...m, { id: Date.now() + 1, role: 'assistant', text: d.reply || 'Bir cevap oluşturamadım, tekrar dener misin?' }]);
        return;
      }
      // Akış (SSE): cevap parça parça gelir
      const id = Date.now() + 1;
      setMessages((m) => [...m, { id, role: 'assistant', text: '' }]);
      const reader = res.body.getReader();
      const dec = new TextDecoder('utf-8');
      let buf = '';
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        buf += dec.decode(value, { stream: true });
        const parts = buf.split('\n\n');
        buf = parts.pop() || '';
        parts.forEach((part) => {
          const data = part.split('\n').filter((l) => l.trim().startsWith('data:')).map((l) => l.trim().replace(/^data:\s*/, '')).join('');
          try {
            const p = JSON.parse(data);
            if (p.tur === 'baglam') {
              setMessages((m) => m.map((x) => (x.id === id ? { ...x, urunler: p.urunler || [], kaynaklar: p.kaynaklar || [], niyet: p.niyet } : x)));
            } else if (p.chunk) {
              setMessages((m) => m.map((x) => (x.id === id ? { ...x, text: x.text + p.chunk } : x)));
            }
          } catch { /* yoksay */ }
        });
      }
    } catch {
      setMessages((m) => [...m, { id: Date.now() + 2, role: 'assistant', error: true, text: 'Şu an cevap veremiyorum. Sunucunun ve Ollama\'nın çalıştığından emin olup tekrar dener misin?' }]);
    } finally {
      setLoading(false);
    }
  };

  // ---------- Görsel arama ----------
  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState(null);
  const [drag, setDrag] = useState(false);
  const [vs, setVs] = useState({ state: 'idle', results: [], error: null, step: '' });

  const dosyaSec = (f) => {
    if (!f || !f.type.startsWith('image/')) return;
    if (preview) URL.revokeObjectURL(preview);
    setFile(f);
    setPreview(URL.createObjectURL(f));
    setVs({ state: 'idle', results: [], error: null, step: '' });
  };

  const ara = async () => {
    if (!file) return;
    setVs({ state: 'loading', results: [], error: null, step: 'Fotoğraf vektöre çevriliyor…' });
    const t1 = setTimeout(() => setVs((v) => ({ ...v, step: 'Ürün vektörleriyle karşılaştırılıyor…' })), 1200);
    const t2 = setTimeout(() => setVs((v) => ({ ...v, step: 'En benzer ürünler seçiliyor…' })), 3000);
    try {
      const fd = new FormData();
      fd.append('image', file);
      const res = await fetch(`${API_URL}/api/ai/visual-search?topk=8`, { method: 'POST', body: fd });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(d.error === 'visual_search_failed' || !d.error
          ? 'Görsel arama şu an çalışmıyor. Yapay zeka servisinin açık olduğundan emin olup tekrar dene.'
          : d.error);
      }
      setVs({ state: 'ready', results: Array.isArray(d.results) ? d.results : [], meta: d.meta || {}, error: null, step: '' });
    } catch (e) {
      setVs({ state: 'error', results: [], error: e.message, step: '' });
    } finally {
      clearTimeout(t1); clearTimeout(t2);
    }
  };

  // Görsel aramadaki bir ürün için Stil Asistanı'na kombin sorusu gönderir
  const kombinSor = (p) => {
    const cins = { Men: 'erkek', Women: 'kadın', Boys: 'erkek çocuk', Girls: 'kız çocuk' }[p.Gender] || '';
    const parca = [renkAdi(p.Color), kategoriAdi(p.Category)].filter(Boolean).join(' ').toLocaleLowerCase('tr-TR');
    gonder(`${cins ? cins + ' için ' : ''}${parca} ile ne giyilir? (${p.ProductName})`);
    listRef.current?.closest('.ai-chat')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const yuzde = (s) => Math.max(0, Math.min(100, Math.round(Number(s) * 100)));

  return (
    <div className="gm-page ai">
      <StoreHeader favCount={favs.length} cartCount={cartCount} />

      <main className="gm-main ai-main">
        <div className="ai-intro">
          <span className="gm-kicker">Yapay zeka</span>
          <h1>Stil asistanın <em>burada.</em></h1>
          <p>Ne aradığını yaz ya da beğendiğin bir kıyafetin fotoğrafını yükle; sana uygun ürünleri birlikte bulalım.</p>
        </div>

        <div className="ai-grid">
          {/* ---------- Sohbet ---------- */}
          <section className="ai-card ai-chat" aria-label="Stil asistanı sohbeti">
            <header className="ai-card__head">
              <span className="ai-avatar"><LeafMark size={22} color="#efe6d6" bg="#2f3b2c" /></span>
              <div><strong>Stil Asistanı</strong><small><i className="ai-dot" /> Çevrimiçi · ürün, kombin, sipariş</small></div>
            </header>

            <div className="ai-messages" ref={listRef} aria-live="polite">
              {messages.map((m) => (
                <div key={m.id} className={`ai-msg ai-msg--${m.role} ${m.error ? 'is-error' : ''}`}>
                  {m.role === 'assistant' && <span className="ai-msg__icon"><SparkIcon size={14} /></span>}
                  <div className="ai-msg__body">
                    {m.text ? <p>{m.role === 'assistant' ? zenginMetin(m.text) : m.text}</p> : <p className="ai-typing"><i /><i /><i /></p>}
                    <UrunKartlari urunler={m.urunler} />
                    {m.kaynaklar?.length > 0 && m.text && (
                      <small className="ai-sources">Stil rehberinden: {m.kaynaklar.slice(0, 2).join(' · ')}</small>
                    )}
                  </div>
                </div>
              ))}
              {loading && messages[messages.length - 1]?.role === 'user' && <div className="ai-msg ai-msg--assistant"><span className="ai-msg__icon"><SparkIcon size={14} /></span><p className="ai-typing"><i /><i /><i /></p></div>}
            </div>

            {messages.length <= 2 && (
              <div className="ai-suggest">
                {ONERILER.map((o) => <button key={o} type="button" onClick={() => gonder(o)} disabled={loading}>{o}</button>)}
              </div>
            )}

            <form className="ai-input" onSubmit={(e) => { e.preventDefault(); gonder(); }}>
              <input value={input} onChange={(e) => setInput(e.target.value)} placeholder="Ör. 1000 TL altı kadın kot pantolon" disabled={loading} aria-label="Mesajın" maxLength={500} />
              <button type="submit" disabled={loading || !input.trim()} aria-label="Gönder">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12h14M13 6l6 6-6 6" /></svg>
              </button>
            </form>
          </section>

          {/* ---------- Görselle ara ---------- */}
          <section className="ai-card ai-visual" id="gorsel" aria-label="Görselle arama">
            <header className="ai-card__head">
              <span className="ai-avatar ai-avatar--clay"><CameraIcon size={20} /></span>
              <div><strong>Görselle ara</strong><small>Fotoğraftaki kıyafete en çok benzeyen ürünler</small></div>
            </header>

            <label
              className={`ai-drop ${drag ? 'is-drag' : ''} ${preview ? 'has-image' : ''}`}
              onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
              onDragLeave={() => setDrag(false)}
              onDrop={(e) => { e.preventDefault(); setDrag(false); dosyaSec(e.dataTransfer.files?.[0]); }}
            >
              <input type="file" accept="image/*" onChange={(e) => dosyaSec(e.target.files?.[0])} />
              {preview ? <img src={preview} alt="Yüklenen fotoğraf" /> : (
                <span className="ai-drop__empty">
                  <CameraIcon size={30} />
                  <strong>Fotoğrafı sürükle ya da seç</strong>
                  <small>Kıyafet ortada ve net olursa sonuçlar daha iyi olur.</small>
                </span>
              )}
            </label>

            <div className="ai-visual__acts">
              {file && <span className="ai-file">{file.name}</span>}
              <button type="button" className="gm-btn" disabled={!file || vs.state === 'loading'} onClick={ara}>
                {vs.state === 'loading' ? 'Aranıyor…' : 'Benzerlerini bul'}
              </button>
            </div>

            {vs.state === 'loading' && <p className="ai-step"><i className="ai-spin" />{vs.step}</p>}
            {vs.state === 'error' && <p className="ai-err">{vs.error}</p>}
            {vs.state === 'ready' && vs.results.length === 0 && <p className="ai-step">Benzer ürün bulunamadı. Farklı bir fotoğraf dene.</p>}

            {vs.results.length > 0 && (
              <>
                {vs.meta?.kategori_tr && (
                  <p className="ai-guess">Fotoğraftaki kıyafet: <strong>{buyukHarf(vs.meta.kategori_tr)}</strong></p>
                )}
                <p className="ai-note">Benzerlik oranı, fotoğrafın ile ürün resimlerinin yapay zeka "parmak izleri" arasındaki benzerliktir.</p>
                <ul className="ai-results">
                  {vs.results.map((r, i) => {
                    const p = r.product || {};
                    return (
                      <li key={p.ProductID || i}>
                        <Link to={`/product/${p.ProductID}`} state={{ product: p }} className="ai-res">
                          <span className="ai-res__img"><img src={kucukResim(p.ImageURL)} alt="" onError={(e) => resimHatasi(e, p.ImageURL)} /></span>
                          <span className="ai-res__body">
                            <strong>{p.ProductName}</strong>
                            <small>{[kategoriAdi(p.Category), p.Color && renkAdi(p.Color), p.Brand].filter(Boolean).join(' · ')}</small>
                            <span className="ai-res__bar"><b style={{ width: `${yuzde(r.score)}%` }} /></span>
                            <span className="ai-res__foot"><em>%{yuzde(r.score)} benzer</em><b>{p.Price != null ? fiyat(p.Price) : ''}</b></span>
                          </span>
                        </Link>
                        <button type="button" className="ai-res__kombin" disabled={loading} onClick={() => kombinSor(p)}>
                          Bununla ne giyilir?
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </>
            )}
          </section>
        </div>
      </main>
    </div>
  );
}
