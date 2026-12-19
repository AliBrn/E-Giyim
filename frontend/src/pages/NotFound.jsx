import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import Logo from '../components/Logo';
import { getSession } from '../session';
import '../components/store/store.css';

export default function NotFound() {
  const girisli = Boolean(getSession('user'));
  useEffect(() => { document.title = 'Sayfa bulunamadı · E-GİYİM'; }, []);
  return (
    <div className="gm-page gm-404">
      <div className="gm-404__top"><Link to={girisli ? '/home' : '/'}><Logo tagline="Giyim Merkezi" /></Link></div>
      <main className="gm-404__main">
        <p className="gm-404__code">404</p>
        <h1>Aradığın sayfayı <em>bulamadık.</em></h1>
        <p>Adres yanlış yazılmış ya da sayfa kaldırılmış olabilir. Seni doğru yere götürelim.</p>
        <div className="gm-404__cta">
          <Link to={girisli ? '/home' : '/login'} className="gm-btn">{girisli ? 'Ana sayfaya dön' : 'Giriş yap'}</Link>
          {girisli && <Link to="/cart" className="gm-btn gm-btn--outline">Sepetime git</Link>}
        </div>
      </main>
    </div>
  );
}
