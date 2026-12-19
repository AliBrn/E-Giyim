import { useEffect, useState } from 'react';
import { BOS_RESIM, kucukResim, resimHatasi } from '../../utils/katalog';
import { CloseIcon } from './Icons';

const BEDENLER = ['XS', 'S', 'M', 'L', 'XL', 'XXL'];

export default function SizeModal({ product, onClose, onConfirm, confirmText = 'Sepete ekle' }) {
  const [size, setSize] = useState('M');
  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  if (!product) return null;
  return (
    <div className="gm-modal" role="dialog" aria-modal="true" aria-label="Beden seç" onClick={onClose}>
      <div className="gm-modal__box" onClick={(e) => e.stopPropagation()}>
        <button type="button" className="gm-modal__x" onClick={onClose} aria-label="Kapat"><CloseIcon /></button>
        <div className="gm-modal__product">
          <img src={kucukResim(product.ImageURL)} alt="" onError={(e) => resimHatasi(e, product.ImageURL)} />
          <div>
            <p className="gm-card__brand">{product.Brand || product.SellerName}</p>
            <p className="gm-modal__name">{product.ProductName}</p>
          </div>
        </div>
        <p className="gm-modal__label">Beden seç</p>
        <div className="gm-sizes">
          {BEDENLER.map((b) => (
            <button key={b} type="button" className={size === b ? 'is-on' : ''} onClick={() => setSize(b)}>{b}</button>
          ))}
        </div>
        <button type="button" className="gm-btn gm-btn--block" onClick={() => onConfirm(size)}>{confirmText}</button>
      </div>
    </div>
  );
}
