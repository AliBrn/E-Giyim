import { useState } from 'react';
import { fiyat } from '../utils/katalog';

const kisaGun = (iso) => new Date(`${iso}T12:00:00`).toLocaleDateString('tr-TR', { day: 'numeric', month: 'short' });

/* 14 günlük satış grafiği: tek seri, sütun grafik, üzerine gelince günün değeri */
export default function SatisGrafigi({ gunler }) {
  const [hover, setHover] = useState(null);
  const W = 720, H = 220, P = { l: 52, r: 12, t: 16, b: 30 };
  const max = Math.max(...gunler.map((g) => g.ciro), 0);
  const tavan = max > 0 ? Math.ceil(max / 4 / 100) * 100 * 4 || 400 : 400;
  const iw = W - P.l - P.r, ih = H - P.t - P.b;
  const bw = iw / gunler.length;
  const y = (v) => P.t + ih - (v / tavan) * ih;
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((k) => Math.round(tavan * k));

  return (
    <div className="sd-chart">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Son 14 günlük satış tutarı">
        {ticks.map((t) => (
          <g key={t}>
            <line x1={P.l} x2={W - P.r} y1={y(t)} y2={y(t)} className="sd-chart__grid" />
            <text x={P.l - 8} y={y(t) + 4} textAnchor="end" className="sd-chart__axis">{t >= 1000 ? `${(t / 1000).toLocaleString('tr-TR')}B` : t}</text>
          </g>
        ))}
        {gunler.map((g, i) => {
          const x = P.l + i * bw + bw * 0.18;
          const w = bw * 0.64;
          const h = Math.max(0, P.t + ih - y(g.ciro));
          const r = Math.min(4, h / 2, w / 2);
          const top = P.t + ih - h;
          return (
            <g key={g.gun} onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)}>
              <rect x={P.l + i * bw} y={P.t} width={bw} height={ih} fill="transparent" />
              {h > 0 && (
                <path
                  className={`sd-chart__bar ${hover === i ? 'is-on' : ''}`}
                  d={`M${x},${P.t + ih} V${top + r} Q${x},${top} ${x + r},${top} H${x + w - r} Q${x + w},${top} ${x + w},${top + r} V${P.t + ih} Z`}
                />
              )}
              {(i % 2 === 1 || i === gunler.length - 1) && (
                <text x={P.l + i * bw + bw / 2} y={H - 8} textAnchor="middle" className="sd-chart__axis">{kisaGun(g.gun)}</text>
              )}
            </g>
          );
        })}
        <line x1={P.l} x2={W - P.r} y1={P.t + ih} y2={P.t + ih} className="sd-chart__base" />
      </svg>
      {hover !== null && (
        <div className="sd-chart__tip" style={{ left: `${((P.l + hover * bw + bw / 2) / W) * 100}%` }}>
          <strong>{fiyat(gunler[hover].ciro)}</strong>
          <span>{kisaGun(gunler[hover].gun)} · {gunler[hover].siparis} sipariş</span>
        </div>
      )}
      <table className="sd-sr">
        <caption>Son 14 günlük satış</caption>
        <thead><tr><th>Gün</th><th>Tutar</th><th>Sipariş</th></tr></thead>
        <tbody>{gunler.map((g) => <tr key={g.gun}><td>{g.gun}</td><td>{fiyat(g.ciro)}</td><td>{g.siparis}</td></tr>)}</tbody>
      </table>
    </div>
  );
}

