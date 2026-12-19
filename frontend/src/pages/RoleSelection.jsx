import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import Logo from '../components/Logo';
import { BRAND_NAME } from '../config';
import { getSession } from '../session';
import './RoleSelection.css';

const Icon = ({ d }) => (
  <svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d={d} />
  </svg>
);

const CARDS = [
  {
    role: 'user',
    panel: '/home',
    to: '/login',
    kicker: 'Alışveriş',
    title: 'Müşteri girişi',
    text: 'Ürünleri keşfet, favorilerini kaydet, siparişlerini takip et.',
    icon: 'M6 8h12l-1 12H7L6 8Zm3 0V6a3 3 0 0 1 6 0v2',
  },
  {
    role: 'seller',
    panel: '/seller/dashboard',
    to: '/seller/login',
    kicker: 'Mağaza',
    title: 'Satıcı girişi',
    text: 'Ürünlerini listele, siparişlerini ve müşteri sorularını yönet.',
    icon: 'M4 9l1.5-4h13L20 9M4 9h16M4 9v10h16V9M9 19v-5h6v5',
  },
  {
    role: 'admin',
    panel: '/admin/dashboard',
    to: '/admin/login',
    kicker: 'Yönetim',
    title: 'Yönetici girişi',
    text: 'Mağaza başvurularını onayla, platformu denetle.',
    icon: 'M12 3l7 3v5c0 4.5-3 8-7 10-4-2-7-5.5-7-10V6l7-3Zm-3 9l2 2 4-4',
  },
];

export default function RoleSelection() {
  useEffect(() => { document.title = BRAND_NAME; }, []);

  return (
    <div className="eg-roles">
      <div className="eg-roles__top"><Logo tagline="Online Mağaza" /></div>

      <main className="eg-roles__main">
        <h1>Nasıl devam etmek <em>istersin?</em></h1>
        <p>Hesap türünü seç, sana uygun girişe yönlendirelim.</p>

        <div className="eg-roles__grid">
          {CARDS.map((c) => {
            const oturum = getSession(c.role);
            return (
            <Link key={c.to} to={oturum ? c.panel : c.to} className={`eg-role ${oturum ? 'is-active' : ''}`}>
              {oturum && <span className="eg-role__session">Oturum açık · {(oturum.FullName || oturum.StoreName || '').split(' ')[0]}</span>}
              <span className="eg-role__icon"><Icon d={c.icon} /></span>
              <span className="eg-role__kicker">{c.kicker}</span>
              <span className="eg-role__title">{c.title}</span>
              <span className="eg-role__text">{c.text}</span>
            </Link>
            );
          })}
        </div>
      </main>

      <footer className="eg-roles__foot">© {new Date().getFullYear()} {BRAND_NAME}</footer>
    </div>
  );
}
