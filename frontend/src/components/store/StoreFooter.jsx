import { Link } from 'react-router-dom';
import Logo from '../Logo';
import { BRAND_NAME, ILETISIM } from '../../config';
import { kategoriAdi } from '../../utils/katalog';
import { PinIcon, PhoneIcon, MailIcon, InstagramIcon, LinkedinIcon, GithubIcon } from './Icons';

const SOSYAL = [
  ['instagram', 'Instagram', InstagramIcon],
  ['linkedin', 'LinkedIn', LinkedinIcon],
  ['github', 'GitHub', GithubIcon],
];

export default function StoreFooter() {
  const c = ILETISIM;
  const sosyal = SOSYAL.filter(([k]) => c[k]);
  const iletisim = [
    c.konum && { icon: PinIcon, text: c.konum, href: `https://www.google.com/maps/search/${encodeURIComponent(c.konum)}` },
    c.telefon && { icon: PhoneIcon, text: c.telefon, href: `tel:${c.telefon.replace(/[^\d+]/g, '')}` },
    c.eposta && { icon: MailIcon, text: c.eposta, href: `mailto:${c.eposta}` },
  ].filter(Boolean);

  return (
    <footer className="gm-footer">
      <div className="gm-footer__inner">
        <div className="gm-footer__brand">
          <Logo tagline="Giyim Merkezi" inverse />
          <p>Kadın, erkek ve çocuk giyimde yeni sezon parçalar. Beğendiğin bir parçanın fotoğrafını yükle, benzerlerini yapay zeka ile birlikte bulalım.</p>
          {sosyal.length > 0 && (
            <div className="gm-social">
              {sosyal.map(([k, label, Icon]) => (
                <a key={k} href={c[k]} target="_blank" rel="noopener noreferrer" aria-label={label} title={label}><Icon size={19} /></a>
              ))}
            </div>
          )}
        </div>
        <div>
          <h4>Alışveriş</h4>
          <Link to="/home?cinsiyet=kadin">Kadın</Link>
          <Link to="/home?cinsiyet=erkek">Erkek</Link>
          <Link to="/home?cinsiyet=cocuk">Çocuk</Link>
          <Link to="/home?hizli=1">Hızlı teslimat</Link>
          {['Tshirts', 'Dresses', 'Jeans'].map((k) => (
            <Link key={k} to={`/home?kategori=${encodeURIComponent(k)}`}>{kategoriAdi(k)}</Link>
          ))}
        </div>
        <div>
          <h4>Hesabım</h4>
          <Link to="/profile">Siparişlerim</Link>
          <Link to="/favorites">Favorilerim</Link>
          <Link to="/cart">Sepetim</Link>
          <Link to="/ai-support">Yapay zeka asistanı</Link>
          <Link to="/seller/login">Satıcı girişi</Link>
          <Link to="/">Giriş seçimi (müşteri / satıcı / yönetici)</Link>
        </div>
        <div className="gm-footer__contact">
          <h4>İletişim</h4>
          {iletisim.map(({ icon: Icon, text, href }) => (
            <a key={text} href={href} target={href.startsWith('http') ? '_blank' : undefined} rel="noopener noreferrer">
              <Icon size={17} /><span>{text}</span>
            </a>
          ))}
          {c.github && (
            <a href={c.github} target="_blank" rel="noopener noreferrer"><GithubIcon size={17} /><span>Proje kaynak kodu</span></a>
          )}
          {c.gelistirici && <p className="gm-footer__dev">Geliştirici: <strong>{c.gelistirici}</strong></p>}
        </div>
      </div>
      <div className="gm-footer__bottom">
        <span>© {new Date().getFullYear()} {BRAND_NAME}. Tüm hakları saklıdır.</span>
        <span>Yapay zeka destekli moda alışverişi</span>
      </div>
    </footer>
  );
}
