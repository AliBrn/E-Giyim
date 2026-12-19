import { useEffect, useMemo, useState } from 'react';
import SellerSidebar from './components/SellerSidebar';
import { API_URL } from '../../config';
import { getSession } from '../../session';
import { BOS_RESIM, sayi, tarih, kucukResim, resimHatasi } from '../../utils/katalog';
import './SellerDashboard.css';
import './SellerHome.css';
import './SellerPages.css';

const HAZIR_CEVAPLAR = [
  'Kalıbı normaldir, kendi bedeninizi rahatlıkla alabilirsiniz.',
  'Kalıbı dardır, bir beden büyük almanızı öneririz.',
  '30 derecede tersten yıkamanızı öneririz; çekme yapmaz.',
  'Siparişiniz 1-2 iş günü içinde kargoya verilir.',
];

export default function SellerQna() {
  const seller = getSession('seller');
  const [list, setList] = useState([]);
  const [state, setState] = useState('loading');
  const [sekme, setSekme] = useState('bekleyen');
  const [taslak, setTaslak] = useState({});
  const [busy, setBusy] = useState(null);
  const [toast, setToast] = useState(null);
  const notify = (text, type = 'ok') => { setToast({ text, type }); setTimeout(() => setToast(null), 2600); };

  useEffect(() => {
    document.title = 'Sorular · Satıcı Paneli';
    fetch(`${API_URL}/api/seller/questions/${seller.SellerID}`)
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((d) => { setList(Array.isArray(d) ? d : []); setState('ready'); })
      .catch(() => setState('error'));
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const bekleyen = useMemo(() => list.filter((q) => !q.Answer), [list]);
  const gorunen = sekme === 'bekleyen' ? bekleyen : sekme === 'cevaplanan' ? list.filter((q) => q.Answer) : list;

  const gonder = async (q) => {
    const answer = (taslak[q.QuestionID] || '').trim();
    if (answer.length < 2) return notify('Lütfen bir cevap yaz.', 'err');
    setBusy(q.QuestionID);
    try {
      const r = await fetch(`${API_URL}/api/seller/questions/answer`, {
        method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ questionId: q.QuestionID, answer }),
      });
      const d = await r.json().catch(() => ({}));
      if (r.ok && d.success) {
        setList((l) => l.map((x) => (x.QuestionID === q.QuestionID ? { ...x, Answer: answer } : x)));
        setTaslak((t) => ({ ...t, [q.QuestionID]: '' }));
        notify('Cevabın ürün sayfasında yayınlandı');
      } else notify(d.message || 'Cevap gönderilemedi.', 'err');
    } catch { notify('Cevap gönderilemedi.', 'err'); }
    setBusy(null);
  };

  return (
    <div className="dashboard-container">
      <SellerSidebar activePage="messages" />
      <main className="main-content sd spx">
        {toast && <div className={`spx-toast spx-toast--${toast.type}`} role="status">{toast.text}</div>}
        <div className="sd-head">
          <div><p className="sd-date">Müşteriler</p><h1>Sorular</h1></div>
          <p className="sd-muted spx-hint">Cevapların ürün sayfasında herkese açık görünür. Hızlı cevap satışları artırır.</p>
        </div>

        <div className="spx-tabs" role="tablist">
          {[['bekleyen', 'Cevap bekleyen', bekleyen.length], ['cevaplanan', 'Cevaplanan', list.length - bekleyen.length], ['hepsi', 'Tümü', list.length]].map(([k, l, n]) => (
            <button key={k} type="button" role="tab" aria-selected={sekme === k} className={sekme === k ? 'is-on' : ''} onClick={() => setSekme(k)}>{l}<em>{sayi(n)}</em></button>
          ))}
        </div>

        {state === 'loading' && <div className="sd-card sd-skel" />}
        {state === 'error' && <div className="sd-card sd-empty"><h3>Sorular yüklenemedi</h3><p>Sunucuya ulaşılamadı.</p></div>}
        {state === 'ready' && gorunen.length === 0 && (
          <div className="sd-card sd-empty"><h3>{sekme === 'bekleyen' ? 'Cevap bekleyen soru yok' : 'Soru yok'}</h3><p>Müşteriler ürünlerin hakkında soru sorduğunda burada göreceksin.</p></div>
        )}

        <div className="spx-qa">
          {gorunen.map((q) => (
            <article key={q.QuestionID} className={`sd-card spx-q ${q.Answer ? 'is-answered' : ''}`}>
              <div className="spx-q__prod">
                <img src={kucukResim(q.ImageURL)} alt="" onError={(e) => resimHatasi(e, q.ImageURL)} />
                <div><strong>{q.ProductName}</strong><small>{q.FullName} · {tarih(q.CreatedAt)}</small></div>
                {!q.Answer && <span className="sd-status is-prep">Cevap bekliyor</span>}
              </div>
              <p className="spx-q__text">“{q.Question}”</p>
              {q.Answer ? (
                <div className="spx-q__answer"><b>Cevabın</b><p>{q.Answer}</p></div>
              ) : (
                <div className="spx-q__form">
                  <div className="spx-chips">
                    {HAZIR_CEVAPLAR.map((h) => (
                      <button key={h} type="button" onClick={() => setTaslak((t) => ({ ...t, [q.QuestionID]: h }))}>{h}</button>
                    ))}
                  </div>
                  <textarea rows={2} maxLength={1000} placeholder="Cevabını yaz…" value={taslak[q.QuestionID] || ''}
                    onChange={(e) => setTaslak((t) => ({ ...t, [q.QuestionID]: e.target.value }))} />
                  <div className="spx-q__foot">
                    <small className="sd-muted">{(taslak[q.QuestionID] || '').length}/1000</small>
                    <button type="button" className="sd-btn" disabled={busy === q.QuestionID} onClick={() => gonder(q)}>{busy === q.QuestionID ? 'Gönderiliyor…' : 'Cevabı gönder'}</button>
                  </div>
                </div>
              )}
            </article>
          ))}
        </div>
      </main>
    </div>
  );
}
