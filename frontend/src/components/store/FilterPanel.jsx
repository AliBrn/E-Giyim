import { useEffect, useState } from 'react';
import { CINSIYET, kategoriAdi, renkAdi, renkKodu, sayi } from '../../utils/katalog';

function Group({ title, children, defaultOpen = true }) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <section className={`gm-fgroup ${open ? 'is-open' : ''}`}>
      <button type="button" className="gm-fgroup__head" onClick={() => setOpen((o) => !o)} aria-expanded={open}>
        {title}<span aria-hidden="true">{open ? '−' : '+'}</span>
      </button>
      {open && <div className="gm-fgroup__body">{children}</div>}
    </section>
  );
}

export default function FilterPanel({ filters, facets, onChange }) {
  const [min, setMin] = useState(filters.min || '');
  const [max, setMax] = useState(filters.max || '');
  const [showAllCats, setShowAllCats] = useState(false);
  useEffect(() => { setMin(filters.min || ''); setMax(filters.max || ''); }, [filters.min, filters.max]);

  const toggleList = (key, value) => {
    const cur = (filters[key] || '').split(',').filter(Boolean);
    const next = cur.includes(value) ? cur.filter((v) => v !== value) : [...cur, value];
    onChange({ [key]: next.join(',') });
  };
  const has = (key, value) => (filters[key] || '').split(',').includes(value);

  const cats = facets.categories || [];
  const visibleCats = showAllCats ? cats : cats.slice(0, 8);

  return (
    <div className="gm-filters">
      <Group title="Cinsiyet">
        <div className="gm-pills">
          {CINSIYET.map((g) => (
            <button key={g.key} type="button" className={`gm-pill ${filters.cinsiyet === g.key ? 'is-on' : ''}`}
              onClick={() => onChange({ cinsiyet: filters.cinsiyet === g.key ? '' : g.key })}>
              {g.label}
            </button>
          ))}
        </div>
      </Group>

      <Group title="Kategori">
        {cats.length === 0 && <p className="gm-muted">Kategori bulunamadı.</p>}
        <ul className="gm-checklist">
          {visibleCats.map((c) => (
            <li key={c.value}>
              <label>
                <input type="checkbox" checked={has('kategori', c.value)} onChange={() => toggleList('kategori', c.value)} />
                <span>{kategoriAdi(c.value)}</span>
                <em>{sayi(c.count)}</em>
              </label>
            </li>
          ))}
        </ul>
        {cats.length > 8 && (
          <button type="button" className="gm-textbtn" onClick={() => setShowAllCats((s) => !s)}>
            {showAllCats ? 'Daha az göster' : `Tümünü göster (${cats.length})`}
          </button>
        )}
      </Group>

      <Group title="Fiyat">
        <form className="gm-price" onSubmit={(e) => { e.preventDefault(); onChange({ min, max }); }}>
          <input type="number" min="0" inputMode="numeric" placeholder="En az" value={min} onChange={(e) => setMin(e.target.value)} aria-label="En düşük fiyat" />
          <span>–</span>
          <input type="number" min="0" inputMode="numeric" placeholder="En çok" value={max} onChange={(e) => setMax(e.target.value)} aria-label="En yüksek fiyat" />
          <button type="submit" aria-label="Fiyat filtresini uygula">›</button>
        </form>
        <div className="gm-pills gm-pills--small">
          {[[0, 500], [500, 1000], [1000, 2000], [2000, '']].map(([a, b]) => (
            <button key={`${a}-${b}`} type="button" className={`gm-pill ${String(filters.min || '') === String(a || '') && String(filters.max || '') === String(b) ? 'is-on' : ''}`}
              onClick={() => onChange({ min: a ? String(a) : '', max: String(b) })}>
              {b ? `${a} – ${b} TL` : `${a} TL üzeri`}
            </button>
          ))}
        </div>
      </Group>

      {facets.colors?.length > 0 && (
        <Group title="Renk">
          <div className="gm-swatches">
            {facets.colors.map((c) => (
              <button key={c.value} type="button" className={`gm-swatch ${has('renk', c.value) ? 'is-on' : ''}`}
                onClick={() => toggleList('renk', c.value)} title={`${renkAdi(c.value)} (${c.count})`}>
                <span style={{ background: renkKodu(c.value) }} />
                <em>{renkAdi(c.value)}</em>
              </button>
            ))}
          </div>
        </Group>
      )}

      <Group title="Teslimat">
        <label className="gm-switch">
          <input type="checkbox" checked={filters.hizli === '1'} onChange={(e) => onChange({ hizli: e.target.checked ? '1' : '' })} />
          <span className="gm-switch__track" />
          Sadece hızlı teslimat
        </label>
      </Group>
    </div>
  );
}
