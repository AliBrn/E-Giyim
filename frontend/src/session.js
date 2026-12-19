// Oturum yönetimi (frontend)
// Asıl oturum, sunucunun verdiği HttpOnly çerezdir (JavaScript okuyamaz, sahte üretilemez).
// Burada sadece arayüzde kullanılacak kullanıcı bilgileri tutulur.
// "Beni hatırla" işaretliyse bilgiler localStorage'a da yazılır ve sunucu çerezi 30 gün geçerli olur.
import { API_URL } from './config';

const ROLE_KEYS = {
  user: ['user', 'kullaniciGirisYapti'],
  seller: ['seller'],
  admin: ['admin'],
};
const LOGIN_PATH = { user: '/login', seller: '/seller/login', admin: '/admin/login' };
const persistKey = (role) => `egiyim_session_${role}`;
export const REMEMBER_EMAIL_KEY = (role) => `egiyim_email_${role}`;

export function saveSession(role, data, remember) {
  const values = role === 'user' ? { user: JSON.stringify(data), kullaniciGirisYapti: 'true' } : { [role]: JSON.stringify(data) };
  Object.entries(values).forEach(([k, v]) => sessionStorage.setItem(k, v));
  if (remember) localStorage.setItem(persistKey(role), JSON.stringify(values));
  else localStorage.removeItem(persistKey(role));
}

function forget(role) {
  (ROLE_KEYS[role] || []).forEach((k) => sessionStorage.removeItem(k));
  localStorage.removeItem(persistKey(role));
}

// Çıkış: tarayıcıdaki bilgileri sil ve sunucudaki çerezi kapat
export function clearSession(role) {
  forget(role);
  // Ortak bilgisayarlarda bir sonraki kişi görmesin
  if (role === 'user') localStorage.removeItem('egiyim_son_bakilan');
  fetch(`${API_URL}/api/logout`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ role }),
    credentials: 'include',
    keepalive: true,
  }).catch(() => {});
}

export function restoreSessions() {
  Object.keys(ROLE_KEYS).forEach((role) => {
    try {
      const saved = localStorage.getItem(persistKey(role));
      if (!saved || sessionStorage.getItem(ROLE_KEYS[role][0])) return;
      Object.entries(JSON.parse(saved)).forEach(([k, v]) => sessionStorage.setItem(k, v));
    } catch {
      localStorage.removeItem(persistKey(role));
    }
  });
}

export function getSession(role) {
  try {
    const raw = sessionStorage.getItem(ROLE_KEYS[role][0]);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

// Tarayıcıda oturum bilgisi olan her rol için sunucuya "çerez hâlâ geçerli mi?" diye sorar.
// Geçerli değilse (süresi dolmuş, başka tarayıcıdan çıkış yapılmış vb.) yerel bilgiyi siler.
export async function verifySessions() {
  await Promise.all(Object.keys(ROLE_KEYS).map(async (role) => {
    if (!getSession(role)) return;
    try {
      const res = await fetch(`${API_URL}/api/auth/me?role=${role}`, { credentials: 'include' });
      if (res.status === 401) {
        forget(role);
        return;
      }
      if (res.ok) {
        const data = await res.json();
        if (data[role]) {
          const remember = Boolean(localStorage.getItem(persistKey(role)));
          saveSession(role, data[role], remember);
        }
      }
    } catch { /* sunucuya ulaşılamadı: bilgiyi koru */ }
  }));
}

// Tüm backend isteklerine çerezi ekler; oturum düşerse giriş sayfasına yönlendirir.
export function installApiFetch() {
  if (window.__egFetchInstalled) return;
  window.__egFetchInstalled = true;
  const original = window.fetch.bind(window);

  window.fetch = async (input, init = {}) => {
    const url = typeof input === 'string' ? input : input?.url || '';
    if (!url.startsWith(API_URL)) return original(input, init);

    const res = await original(input, { credentials: 'include', ...init });
    const pathName = url.slice(API_URL.length);
    const isAuthCall = /^\/api\/(login|seller-login|admin-login|auth\/me|logout|password-reset)/.test(pathName);
    if (res.status === 401 && !isAuthCall) {
      const role = pathName.startsWith('/api/seller') ? 'seller' : pathName.startsWith('/api/admin') ? 'admin' : 'user';
      if (getSession(role)) {
        forget(role);
        const geri = encodeURIComponent(window.location.pathname + window.location.search);
        const target = `${LOGIN_PATH[role]}?oturum=bitti&geri=${geri}`;
        if (window.location.pathname !== LOGIN_PATH[role]) window.location.assign(target);
      }
    }
    return res;
  };
}
