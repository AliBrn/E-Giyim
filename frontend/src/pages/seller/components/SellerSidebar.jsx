import { useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import Logo from '../../../components/Logo';
import { clearSession, getSession } from '../../../session';
import '../SellerDashboard.css';

const ic = (d) => (
  <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{d}</svg>
);
const IKON = {
  dashboard: ic(<><rect x="3.5" y="3.5" width="7" height="8" rx="1.5" /><rect x="13.5" y="3.5" width="7" height="5" rx="1.5" /><rect x="13.5" y="11.5" width="7" height="9" rx="1.5" /><rect x="3.5" y="14.5" width="7" height="6" rx="1.5" /></>),
  products: ic(<><path d="m12 3 8 4v10l-8 4-8-4V7l8-4Z" /><path d="m4 7 8 4 8-4M12 11v10" /></>),
  'add-product': ic(<><circle cx="12" cy="12" r="8.5" /><path d="M12 8v8M8 12h8" /></>),
  orders: ic(<><path d="M3 7h11v9H3zM14 10h4l3 3v3h-7" /><circle cx="7" cy="17.5" r="1.6" /><circle cx="17" cy="17.5" r="1.6" /></>),
  messages: ic(<path d="M5 5h14v10H9l-4 4V5Z" />),
  reviews: ic(<path d="m12 4 2.4 5 5.4.6-4 3.8 1.1 5.4L12 16.2 7.1 18.8l1.1-5.4-4-3.8 5.4-.6L12 4Z" />),
  analytics: ic(<><path d="M4 20V10M10 20V4M16 20v-7M22 20H2" /></>),
  settings: ic(<><circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-2.9 1.2V21a2 2 0 1 1-4 0v-.1A1.7 1.7 0 0 0 7 19.4a1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1A1.7 1.7 0 0 0 1.6 14H1.5a2 2 0 1 1 0-4h.1A1.7 1.7 0 0 0 3.2 7a1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1A1.7 1.7 0 0 0 9 1.6V1.5a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 2.9 1.2l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V7c.3.6.9 1 1.6 1h.1a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.6 1Z" /></>),
  back: ic(<path d="M15 6l-6 6 6 6" />),
  out: ic(<path d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3M10 16l-4-4 4-4M6 12h10" />),
  menu: ic(<path d="M4 7h16M4 12h16M4 17h16" />),
};

const MENU = [
  ['Mağaza', [
    ['dashboard', 'Özet', '/seller/dashboard'],
    ['orders', 'Siparişler', '/seller/orders'],
    ['analytics', 'Satış analizi', '/seller/analytics'],
  ]],
  ['Ürünler', [
    ['products', 'Ürünlerim', '/seller/products'],
    ['add-product', 'Yeni ürün ekle', '/seller/add-product'],
  ]],
  ['Müşteriler', [
    ['messages', 'Sorular', '/seller/messages'],
    ['reviews', 'Değerlendirmeler', '/seller/reviews'],
  ]],
];

// Satıcı panelindeki tüm sayfaların sol menüsü. activePage: aktif menü anahtarı.
export default function SellerSidebar({ activePage }) {
  const navigate = useNavigate();
  const seller = getSession('seller');
  const [open, setOpen] = useState(false);

  const cikis = () => { clearSession('seller'); navigate('/seller/login'); };
  const bas = (seller?.StoreName || 'M').split(' ').map((x) => x[0]).slice(0, 2).join('').toUpperCase();

  return (
    <>
      <button type="button" className="sp-burger" onClick={() => setOpen(true)} aria-label="Menüyü aç">{IKON.menu}</button>
      {open && <div className="sp-scrim" onClick={() => setOpen(false)} />}
      <aside className={`sidebar sp-sidebar ${open ? 'is-open' : ''}`}>
        <Link to="/seller/dashboard" className="sp-sidebar__logo" onClick={() => setOpen(false)}><Logo tagline="Satıcı Paneli" inverse /></Link>

        <div className="sp-store">
          <span className="sp-store__avatar">{bas}</span>
          <div>
            <strong>{seller?.StoreName || 'Mağazam'}</strong>
            <small>{seller?.Email}</small>
          </div>
        </div>

        <nav className="sp-nav" aria-label="Satıcı menüsü">
          {MENU.map(([grup, items]) => (
            <div key={grup} className="sp-nav__group">
              <p>{grup}</p>
              {items.map(([key, label, to]) => (
                <NavLink key={key} to={to} onClick={() => setOpen(false)} className={`menu-item ${activePage === key ? 'active' : ''}`}>
                  {IKON[key]}<span>{label}</span>
                </NavLink>
              ))}
            </div>
          ))}
        </nav>

        <div className="sp-sidebar__foot">
          <NavLink to="/seller/settings" onClick={() => setOpen(false)} className={`menu-item ${activePage === 'settings' ? 'active' : ''}`}>{IKON.settings}<span>Mağaza ayarları</span></NavLink>
          <Link to="/" className="menu-item">{IKON.back}<span>Giriş seçimine dön</span></Link>
          <button type="button" className="menu-item sp-out" onClick={cikis}>{IKON.out}<span>Çıkış yap</span></button>
        </div>
      </aside>
    </>
  );
}
