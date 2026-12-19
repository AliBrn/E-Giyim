// Sade çizgi ikonlar (emoji yerine)
const base = { fill: 'none', stroke: 'currentColor', strokeWidth: 1.6, strokeLinecap: 'round', strokeLinejoin: 'round' };
const I = ({ size = 22, children, ...p }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" {...base} {...p}>{children}</svg>
);

export const SearchIcon = (p) => <I {...p}><circle cx="11" cy="11" r="6.5" /><path d="m20 20-4.2-4.2" /></I>;
export const HeartIcon = ({ filled, ...p }) => (
  <I {...p} fill={filled ? 'currentColor' : 'none'}><path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10Z" /></I>
);
export const BagIcon = (p) => <I {...p}><path d="M5 8h14l-1 12H6L5 8Z" /><path d="M9 8V6.5a3 3 0 0 1 6 0V8" /></I>;
export const UserIcon = (p) => <I {...p}><circle cx="12" cy="8" r="3.5" /><path d="M5 20c1.2-3.6 4-5.5 7-5.5s5.8 1.9 7 5.5" /></I>;
export const CameraIcon = (p) => <I {...p}><path d="M4 8h3l1.5-2h7L17 8h3v11H4V8Z" /><circle cx="12" cy="13" r="3.5" /></I>;
export const SparkIcon = (p) => <I {...p}><path d="M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5 18 18M6 18l2.5-2.5M15.5 8.5 18 6" /></I>;
export const TruckIcon = (p) => <I {...p}><path d="M3 7h11v9H3zM14 10h4l3 3v3h-7" /><circle cx="7" cy="17.5" r="1.6" /><circle cx="17" cy="17.5" r="1.6" /></I>;
export const ReturnIcon = (p) => <I {...p}><path d="M9 7 5 11l4 4" /><path d="M5 11h9a5 5 0 0 1 0 10h-2" /></I>;
export const BoltIcon = (p) => <I {...p}><path d="M13 3 5 14h6l-1 7 8-11h-6l1-7Z" /></I>;
export const FilterIcon = (p) => <I {...p}><path d="M4 6h16M7 12h10M10 18h4" /></I>;
export const CloseIcon = (p) => <I {...p}><path d="M6 6l12 12M18 6 6 18" /></I>;
export const ChevronIcon = (p) => <I {...p}><path d="m9 6 6 6-6 6" /></I>;
export const LogoutIcon = (p) => <I {...p}><path d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3M10 16l-4-4 4-4M6 12h10" /></I>;
export const BoxIcon = (p) => <I {...p}><path d="m12 3 8 4v10l-8 4-8-4V7l8-4Z" /><path d="m4 7 8 4 8-4M12 11v10" /></I>;
export const PinIcon = (p) => <I {...p}><path d="M12 21s-6.5-5.6-6.5-11A6.5 6.5 0 0 1 18.5 10c0 5.4-6.5 11-6.5 11Z" /><circle cx="12" cy="10" r="2.4" /></I>;
export const PhoneIcon = (p) => <I {...p}><path d="M6.5 3.5h3l1.5 4-2 1.3a11 11 0 0 0 6.2 6.2l1.3-2 4 1.5v3a2 2 0 0 1-2 2A16.5 16.5 0 0 1 4.5 5.5a2 2 0 0 1 2-2Z" /></I>;
export const MailIcon = (p) => <I {...p}><rect x="3.5" y="5.5" width="17" height="13" rx="2" /><path d="m4 7 8 6 8-6" /></I>;
export const InstagramIcon = (p) => <I {...p}><rect x="3.5" y="3.5" width="17" height="17" rx="5" /><circle cx="12" cy="12" r="4" /><circle cx="17.2" cy="6.8" r=".6" fill="currentColor" /></I>;
export const LinkedinIcon = (p) => <I {...p}><rect x="3.5" y="3.5" width="17" height="17" rx="3" /><path d="M8 10.5v6M8 7.5v.01M11.5 16.5v-6M11.5 13c0-1.5 1-2.5 2.3-2.5s2.2.9 2.2 2.5v3.5" /></I>;
export const GithubIcon = (p) => <I {...p}><path d="M9 19c-4 1.3-4-2-5.5-2.5M14.5 21v-3.1a2.7 2.7 0 0 0-.8-2.1c2.6-.3 5.3-1.3 5.3-5.8a4.5 4.5 0 0 0-1.2-3.1 4.2 4.2 0 0 0-.1-3.1s-1-.3-3.2 1.2a11 11 0 0 0-5.8 0C6.5 3.5 5.5 3.8 5.5 3.8a4.2 4.2 0 0 0-.1 3.1A4.5 4.5 0 0 0 4.2 10c0 4.5 2.7 5.5 5.3 5.8a2.7 2.7 0 0 0-.8 2.1V21" /></I>;
