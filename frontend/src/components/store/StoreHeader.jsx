import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import Logo from '../Logo';
import { clearSession, getSession } from '../../session';
import { CINSIYET, kategoriAdi } from '../../utils/katalog';
import { SearchIcon, HeartIcon, BagIcon, UserIcon, CameraIcon, SparkIcon, LogoutIcon, BoxIcon } from './Icons';
import './store.css';

const POPULER = ['Tshirts', 'Shirts', 'Dresses', 'Jeans', 'Trousers', 'Jackets', 'Sweatshirts', 'Tops'];

export default function StoreHeader({ favCount = 0, cartCount = 0, query = '', activeGender, activeCategory, onSearch }) {
  const aiSayfasi = useLocation().pathname.startsWith('/ai-support');
  const navigate = useNavigate();
  const user = getSession('user');
  const [text, setText] = useState(query);
  const [menu, setMenu] = useState(false);
  const menuRef = useRef(null);
  useEffect(() => setText(query), [query]);
  // Menü dışına tıklanınca veya Esc'e basılınca kapansın
  useEffect(() => {
    if (!menu) return undefined;
    const close = (e) => { if (e.type === 'keydown' ? e.key === 'Escape' : !menuRef.current?.contains(e.target)) setMenu(false); };
    document.addEventListener('mousedown', close);
    document.addEventListener('keydown', close);
    return () => { document.removeEventListener('mousedown', close); document.removeEventListener('keydown', close); };
  }, [menu]);

  const search = (e) => {
    e.preventDefault();
    const q = text.trim();
    if (onSearch) onSearch(q);
    else navigate(q ? `/home?q=${encodeURIComponent(q)}` : '/home');
  };

  const logout = () => { clearSession('user'); navigate('/login'); };
  const firstName = (user?.FullName || '').split(' ')[0];

  return (
    <div className="gm-top">
      <div className="gm-announce">
        <span><strong>500 TL</strong> ve üzeri siparişlerde kargo ücretsiz</span>
        <span className="gm-announce__dot" />
        <span>Fotoğraf yükle, <strong>benzer ürünleri</strong> yapay zeka bulsun</span>
      </div>

      <header className="gm-header">
        <div className="gm-header__inner">
          <div className="gm-header__left">
            {aiSayfasi && (
              <button type="button" className="gm-back" aria-label="Geri dön" title="Geri dön"
                onClick={() => (window.history.state?.idx > 0 ? navigate(-1) : navigate('/home'))}>
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"><path d="M19 12H5M11 6l-6 6 6 6" /></svg>
              </button>
            )}
            <Link to="/home" className="gm-header__logo" aria-label="Ana sayfa"><Logo tagline="Giyim Merkezi" /></Link>
          </div>

          <form className="gm-search" onSubmit={search} role="search">
            <SearchIcon size={19} />
            <input
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="Ürün, kategori veya renk ara (ör. mavi gömlek)"
              aria-label="Ürün ara"
            />
            {text && <button type="button" className="gm-search__clear" onClick={() => { setText(''); onSearch ? onSearch('') : navigate('/home'); }} aria-label="Aramayı temizle">×</button>}
            <button type="button" className="gm-search__cam" onClick={() => navigate('/ai-support')} title="Görselle ara">
              <CameraIcon size={19} />
            </button>
          </form>

          <nav className="gm-actions">
            <Link to="/ai-support" className={`gm-action gm-action--ai ${aiSayfasi ? 'is-on' : ''}`}>
              <span className="gm-action__icon"><SparkIcon /></span>
              <span>Stil Asistanı</span>
            </Link>
            <Link to="/favorites" className="gm-action">
              <span className="gm-action__icon"><HeartIcon />{favCount > 0 && <b>{favCount}</b>}</span>
              <span>Favorilerim</span>
            </Link>
            <Link to="/cart" className="gm-action">
              <span className="gm-action__icon"><BagIcon />{cartCount > 0 && <b>{cartCount}</b>}</span>
              <span>Sepetim</span>
            </Link>
            <div className={`gm-account ${menu ? 'is-open' : ''}`} ref={menuRef}>
              <button type="button" className="gm-action" onClick={() => setMenu((m) => !m)} aria-expanded={menu} aria-haspopup="menu">
                <span className="gm-account__avatar">{(user?.FullName || 'K')[0].toUpperCase()}</span>
                <span>{firstName ? `Merhaba, ${firstName}` : 'Hesabım'}</span>
              </button>
              <div className="gm-account__menu" role="menu" onClick={() => setMenu(false)}>
                <p className="gm-account__name">{user?.FullName || 'Misafir'}<small>{user?.Email}</small></p>
                <Link to="/profile?sekme=siparisler"><BoxIcon size={18} /> Siparişlerim</Link>
                <Link to="/profile?sekme=kuponlar"><SparkIcon size={18} /> Kuponlarım</Link>
                <Link to="/favorites"><HeartIcon size={18} /> Favorilerim</Link>
                <Link to="/profile?sekme=bilgiler"><UserIcon size={18} /> Kullanıcı bilgilerim</Link>
                <Link to="/ai-support"><SparkIcon size={18} /> Stil Asistanı ve görselle ara</Link>
                <Link to="/" className="gm-account__switch"><span aria-hidden="true">⇄</span> Giriş seçimine dön</Link>
                <button type="button" onClick={logout}><LogoutIcon size={18} /> Çıkış yap</button>
              </div>
            </div>
          </nav>
        </div>

        <nav className="gm-nav" aria-label="Kategoriler">
          <div className="gm-nav__inner">
            {CINSIYET.map((g) => (
              <Link key={g.key} to={`/home?cinsiyet=${g.key}`} className={`gm-nav__main ${activeGender === g.key ? 'is-on' : ''}`}>{g.label}</Link>
            ))}
            <span className="gm-nav__sep" />
            {POPULER.map((c) => (
              <Link key={c} to={`/home?kategori=${encodeURIComponent(c)}`} className={activeCategory === c ? 'is-on' : ''}>{kategoriAdi(c)}</Link>
            ))}
          </div>
        </nav>
      </header>

      {!aiSayfasi && (
        <Link to="/ai-support" className="gm-fab" aria-label="Stil Asistanı'nı aç">
          <SparkIcon size={20} />
          <span>Stil Asistanı'na sor</span>
        </Link>
      )}
    </div>
  );
}
