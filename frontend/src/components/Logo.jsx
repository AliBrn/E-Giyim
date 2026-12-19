import { BRAND_NAME } from '../config';
import './Logo.css';

// Amblem: daire içinde alışveriş çantası, üzerinde askı (giyim mağazası)
const CANTA_SAP = 'M25.5 24v-3.5a6.5 6.5 0 0 1 13 0V24';
const CANTA = 'M19.5 23h25a1.5 1.5 0 0 1 1.5 1.6l-1.6 21.2A3.5 3.5 0 0 1 40.9 49H23.1a3.5 3.5 0 0 1-3.5-3.2L18 24.6a1.5 1.5 0 0 1 1.5-1.6Z';
const ASKI = 'M30.3 31.4a1.9 1.9 0 1 1 2.6 1.8c-.6.2-.9.7-.9 1.2v.6m0 0-7.6 5.4c-.6.4-.3 1.3.4 1.3h14.4c.7 0 1-.9.4-1.3L32 35';
export function StoreMark({ size = 28, color = 'currentColor', bg = 'transparent' }) {
  const ic = bg === 'transparent' ? '#fff' : bg;
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
      <circle cx="32" cy="32" r="31" fill={bg} stroke={color} strokeWidth="2" />
      <path d={CANTA_SAP} fill="none" stroke={color} strokeWidth="2.6" strokeLinecap="round" />
      <path d={CANTA} fill={color} />
      <path d={ASKI} fill="none" stroke={ic} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
// Eski ad: diğer sayfalar LeafMark olarak kullanıyor
export const LeafMark = StoreMark;
export const DressMark = StoreMark;

export default function Logo({ tagline, inverse = false }) {
  return (
    <span className={`eg-logo ${inverse ? 'eg-logo--inverse' : ''}`}>
      <StoreMark size={30} color={inverse ? '#efe6d6' : '#2f3b2c'} bg={inverse ? '#2f3b2c' : '#f5f0e8'} />
      <span className="eg-logo__text">
        <span className="eg-logo__name">{BRAND_NAME}</span>
        {tagline && <span className="eg-logo__tag">{tagline}</span>}
      </span>
    </span>
  );
}
