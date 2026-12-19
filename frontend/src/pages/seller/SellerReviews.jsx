import { useEffect, useMemo, useState } from 'react';
import SellerSidebar from './components/SellerSidebar';
import { API_URL } from '../../config';
import { getSession } from '../../session';
import { BOS_RESIM, sayi, tarih, kucukResim, resimHatasi } from '../../utils/katalog';
import './SellerDashboard.css';
import './SellerHome.css';
import './SellerPages.css';

const Yildiz = ({ n, size = 15 }) => (
  <span className="spx-stars" aria-label={`${n} yıldız`}>
    {[1, 2, 3, 4, 5].map((i) => (
      <svg key={i} width={size} height={size} viewBox="0 0 20 20" aria-hidden="true" className={i <= n ? 'is-on' : ''}>
        <path d="M10 1.8l2.5 5.3 5.8.7-4.3 4 1.1 5.7L10 14.7l-5.1 2.8 1.1-5.7-4.3-4 5.8-.7L10 1.8Z" />
      </svg>
    ))}
  </span>
);

export default function SellerReviews() {
  const seller = getSession('seller');
  const [list, setList] = useState([]);
  const [state, setState] = useState('loading');
  const [filtre, setFiltre] = useState(0);

  useEffect(() => {
    document.title = 'Değerlendirmeler · Satıcı Paneli';
    fetch(`${API_URL}/api/seller/product-reviews/${seller.SellerID}`)
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((d) => { setList(Array.isArray(d) ? d : []); setState('ready'); })
      .catch(() => setState('error'));
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const ozet = useMemo(() => {
    const dag = [5, 4, 3, 2, 1].map((s) => list.filter((r) => Number(r.Rating) === s).length);
    const ort = list.length ? list.reduce((t, r) => t + Number(r.Rating), 0) / list.length : 0;
    return { dag, ort };
  }, [list]);
  const gorunen = filtre ? list.filter((r) => Number(r.Rating) === filtre) : list;

  return (
    <div className="dashboard-container">
      <SellerSidebar activePage="reviews" />
      <main className="main-content sd spx">
        <div className="sd-head">
          <div><p className="sd-date">Müşteriler</p><h1>Değerlendirmeler</h1></div>
        </div>

        {state === 'loading' && <div className="sd-card sd-skel" />}
        {state === 'error' && <div className="sd-card sd-empty"><h3>Değerlendirmeler yüklenemedi</h3><p>Sunucuya ulaşılamadı.</p></div>}

        {state === 'ready' && (
          <>
            <section className="sd-card spx-rsum">
              <div className="spx-rsum__score">
                <strong>{list.length ? ozet.ort.toFixed(1) : '—'}</strong>
                <Yildiz n={Math.round(ozet.ort)} size={18} />
                <span>{sayi(list.length)} değerlendirme</span>
              </div>
              <div className="spx-rsum__bars">
                {ozet.dag.map((n, i) => {
                  const s = 5 - i;
                  return (
                    <button key={s} type="button" className={filtre === s ? 'is-on' : ''} onClick={() => setFiltre(filtre === s ? 0 : s)} aria-pressed={filtre === s}>
                      <span>{s} yıldız</span><i><b style={{ width: `${list.length ? (n / list.length) * 100 : 0}%` }} /></i><em>{n}</em>
                    </button>
                  );
                })}
              </div>
            </section>

            {filtre > 0 && <p className="sd-muted spx-filterinfo">{filtre} yıldızlı değerlendirmeler gösteriliyor · <button type="button" onClick={() => setFiltre(0)}>Filtreyi kaldır</button></p>}

            {gorunen.length === 0 ? (
              <div className="sd-card sd-empty"><h3>Henüz değerlendirme yok</h3><p>Müşteriler teslim aldıkları ürünleri değerlendirdiğinde burada göreceksin.</p></div>
            ) : (
              <div className="spx-reviews">
                {gorunen.map((r) => (
                  <article key={r.ReviewID} className="sd-card spx-review">
                    <div className="spx-q__prod">
                      <img src={kucukResim(r.ImageURL)} alt="" onError={(e) => resimHatasi(e, r.ImageURL)} />
                      <div><strong>{r.ProductName}</strong><small>{r.FullName} · {tarih(r.CreatedAt)}</small></div>
                      <Yildiz n={Number(r.Rating)} />
                    </div>
                    <p className="spx-q__text">{r.Comment}</p>
                  </article>
                ))}
              </div>
            )}
          </>
        )}
      </main>
    </div>
  );
}
