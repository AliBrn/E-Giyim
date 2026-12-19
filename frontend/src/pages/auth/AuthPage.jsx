import { useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { API_URL, BRAND_NAME } from '../../config';
import { saveSession, getSession, REMEMBER_EMAIL_KEY } from '../../session';
import Logo, { LeafMark } from '../../components/Logo';
import { AUTH_ROLES } from './roles';
import './AuthPage.css';

/* ------------------------------------------------------------------ */
/*  Küçük yardımcı bileşenler                                          */
/* ------------------------------------------------------------------ */

function Field({ label, hint, children }) {
  return (
    <label className="eg-field">
      {children}
      <span className="eg-field__label">{label}</span>
      {hint && <span className="eg-field__hint">{hint}</span>}
    </label>
  );
}

function Input({ label, hint, ...props }) {
  return (
    <Field label={label} hint={hint}>
      <input placeholder=" " {...props} />
    </Field>
  );
}

function PasswordInput({ label, hint, ...props }) {
  const [show, setShow] = useState(false);
  return (
    <Field label={label} hint={hint}>
      <input placeholder=" " type={show ? 'text' : 'password'} {...props} />
      <button type="button" className="eg-field__eye" onClick={() => setShow((v) => !v)}>
        {show ? 'Gizle' : 'Göster'}
      </button>
    </Field>
  );
}

function strength(pw) {
  if (!pw) return 0;
  let s = 0;
  if (pw.length >= 6) s++;
  if (/[A-Za-zÇĞİÖŞÜçğıöşü]/.test(pw) && /\d/.test(pw)) s++;
  if (pw.length >= 10 || (/[A-Z]/.test(pw) && /[^A-Za-z0-9]/.test(pw))) s++;
  return s;
}

function StrengthMeter({ value }) {
  const s = strength(value);
  if (!value) return null;
  const text = ['Çok zayıf', 'Zayıf', 'İyi', 'Güçlü'][s];
  return (
    <div className={`eg-strength eg-strength--${s}`} aria-live="polite">
      <span /><span /><span />
      <em>{text}</em>
    </div>
  );
}

function Consent({ checked, onChange, children }) {
  return (
    <label className="eg-check eg-check--top">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span>{children}</span>
    </label>
  );
}

const pwOk = (pw) => pw.length >= 6 && /[A-Za-zÇĞİÖŞÜçğıöşü]/.test(pw) && /\d/.test(pw);

/* ------------------------------------------------------------------ */
/*  Ana bileşen                                                        */
/* ------------------------------------------------------------------ */

export default function AuthPage({ role = 'user', initialView = 'login' }) {
  const cfg = AUTH_ROLES[role];
  const navigate = useNavigate();
  const location = useLocation();
  // Girişten sonra gidilecek sayfa: korumalı bir sayfadan gelindiyse oraya, yoksa varsayılan panele
  const hedef = (() => {
    const from = location.state?.from;
    if (from?.pathname) return from.pathname + (from.search || '');
    const geri = new URLSearchParams(location.search).get('geri');
    return geri && geri.startsWith('/') && !geri.startsWith('//') ? geri : cfg.afterLogin;
  })();

  const [view, setView] = useState(initialView); // login | register | forgot
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState(() =>
    new URLSearchParams(window.location.search).get('oturum') === 'bitti'
      ? { type: 'info', text: 'Oturumunun süresi doldu. Devam etmek için tekrar giriş yap.' }
      : null,
  ); // { type: 'error' | 'success' | 'info', text }

  // Giriş
  const rememberedEmail = localStorage.getItem(REMEMBER_EMAIL_KEY(role)) || '';
  const [login, setLogin] = useState({ email: rememberedEmail, password: '' });
  const [remember, setRemember] = useState(Boolean(rememberedEmail));

  // Kayıt
  const emptyRegister = role === 'seller'
    ? { storeName: '', username: '', email: '', phone: '', city: '', taxNumber: '', password: '' }
    : { fullName: '', username: '', email: '', phone: '', password: '', address: '' };
  const [reg, setReg] = useState(emptyRegister);
  const [consent, setConsent] = useState(false);

  // Şifremi unuttum
  const [reset, setReset] = useState({ step: 1, email: '', phone: '', password: '', repeat: '' });

  // Hatırlanan oturum varsa doğrudan panele geç
  useEffect(() => {
    if (getSession(role)) navigate(hedef, { replace: true });
  }, [role]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => setView(initialView), [initialView]);

  useEffect(() => {
    const t = view === 'forgot' ? 'Şifremi Unuttum' : cfg.tabs[view] || cfg.tabs.login;
    document.title = `${t} · ${BRAND_NAME}`;
  }, [view, cfg]);

  const go = (next) => {
    setNotice(null);
    setView(next);
    if (next !== 'forgot' && cfg.paths[next]) navigate(cfg.paths[next], { replace: true });
    if (next === 'forgot') setReset({ step: 1, email: login.email.includes('@') ? login.email : '', phone: '', password: '', repeat: '' });
  };

  const post = async (path, body) => {
    const response = await fetch(`${API_URL}${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    let data = {};
    try { data = await response.json(); } catch { /* boş yanıt */ }
    return { ok: response.ok && data.success !== false, data };
  };

  const run = async (fn) => {
    setNotice(null);
    setBusy(true);
    try {
      await fn();
    } catch (err) {
      console.error(err);
      setNotice({ type: 'error', text: 'Sunucuya ulaşılamadı. İnternet bağlantını ve sunucunun açık olduğunu kontrol et.' });
    } finally {
      setBusy(false);
    }
  };

  /* ---------- İşlemler ---------- */
  const onLogin = (e) => {
    e.preventDefault();
    run(async () => {
      const { ok, data } = await post(cfg.loginEndpoint, { email: login.email.trim(), password: login.password, remember });
      if (!ok) return setNotice({ type: 'error', text: data.message || 'Giriş yapılamadı.' });
      if (remember) localStorage.setItem(REMEMBER_EMAIL_KEY(role), login.email.trim());
      else localStorage.removeItem(REMEMBER_EMAIL_KEY(role));
      saveSession(role, data[cfg.responseKey], remember);
      navigate(hedef, { replace: true });
    });
  };

  const onRegister = (e) => {
    e.preventDefault();
    if (!pwOk(reg.password)) return setNotice({ type: 'error', text: 'Şifre en az 6 karakter olmalı ve harf ile rakam içermeli.' });
    if (!consent) return setNotice({ type: 'error', text: 'Devam etmek için koşulları onaylaman gerekiyor.' });
    run(async () => {
      const { ok, data } = await post(cfg.registerEndpoint, reg);
      if (!ok) return setNotice({ type: 'error', text: data.message || 'Kayıt oluşturulamadı.' });
      setLogin({ email: reg.email.trim(), password: '' });
      setReg(emptyRegister);
      setConsent(false);
      setView('login');
      navigate(cfg.paths.login, { replace: true });
      setNotice({
        type: 'success',
        text: role === 'seller'
          ? 'Başvurun alındı. Yönetici onayladıktan sonra bu ekrandan giriş yapabilirsin.'
          : 'Üyeliğin oluşturuldu. Şifrenle giriş yapabilirsin.',
      });
    });
  };

  const onResetVerify = (e) => {
    e.preventDefault();
    run(async () => {
      const { ok, data } = await post('/api/password-reset/verify', { role, email: reset.email.trim(), phone: reset.phone });
      if (!ok) return setNotice({ type: 'error', text: data.message || 'Hesap doğrulanamadı.' });
      setReset((r) => ({ ...r, step: 2 }));
      setNotice({ type: 'info', text: 'Hesabın doğrulandı. Şimdi yeni şifreni belirle.' });
    });
  };

  const onResetSave = (e) => {
    e.preventDefault();
    if (!pwOk(reset.password)) return setNotice({ type: 'error', text: 'Şifre en az 6 karakter olmalı ve harf ile rakam içermeli.' });
    if (reset.password !== reset.repeat) return setNotice({ type: 'error', text: 'Girdiğin şifreler birbiriyle aynı değil.' });
    run(async () => {
      const { ok, data } = await post('/api/password-reset', {
        role, email: reset.email.trim(), phone: reset.phone, newPassword: reset.password,
      });
      if (!ok) return setNotice({ type: 'error', text: data.message || 'Şifre güncellenemedi.' });
      setLogin({ email: reset.email.trim(), password: '' });
      setView('login');
      setNotice({ type: 'success', text: 'Şifren güncellendi. Yeni şifrenle giriş yapabilirsin.' });
    });
  };

  const setL = (e) => setLogin({ ...login, [e.target.name]: e.target.value });
  const setR = (e) => setReg({ ...reg, [e.target.name]: e.target.value });
  const setP = (e) => setReset({ ...reset, [e.target.name]: e.target.value });

  const heading = cfg.heading[view] || cfg.heading.login;
  const lead = cfg.lead[view] || cfg.lead.login;
  const visual = cfg.visual && (cfg.visual[view] || cfg.visual.login);
  const bg = useMemo(
    () => visual && { backgroundImage: `url('${visual.src}'), url('${visual.fallback}')`, backgroundPosition: visual.position },
    [visual],
  );

  /* ---------- Formlar ---------- */
  const loginForm = (
    <form className="eg-form" onSubmit={onLogin} key="login">
      <Input label={cfg.identifierLabel} name="email" type={role === 'admin' ? 'email' : 'text'} value={login.email} onChange={setL} autoComplete="username" required />
      <PasswordInput label="Şifre" name="password" value={login.password} onChange={setL} autoComplete="current-password" required />

      <div className="eg-form__row">
        <label className="eg-check">
          <input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} />
          <span>Beni hatırla</span>
        </label>
        {cfg.allowReset && (
          <button type="button" className="eg-link" onClick={() => go('forgot')}>Şifremi unuttum</button>
        )}
      </div>
      {remember && <p className="eg-note">Bu cihazda oturumun açık kalır. Ortak kullanılan bilgisayarlarda işaretleme.</p>}

      <button className="eg-btn" type="submit" disabled={busy}>
        {busy ? <span className="eg-spinner" /> : null}
        {busy ? 'Kontrol ediliyor' : 'Giriş yap'}
      </button>

      {cfg.allowRegister && (
        <p className="eg-alt">
          {role === 'seller' ? 'Henüz mağazan yok mu?' : 'Hesabın yok mu?'}{' '}
          <button type="button" className="eg-link eg-link--strong" onClick={() => go('register')}>
            {role === 'seller' ? 'Başvuru yap' : 'Hemen üye ol'}
          </button>
        </p>
      )}
    </form>
  );

  const userRegisterForm = (
    <form className="eg-form" onSubmit={onRegister} key="register-user">
      <Input label="Ad soyad" name="fullName" value={reg.fullName} onChange={setR} autoComplete="name" required />
      <div className="eg-form__grid">
        <Input label="Kullanıcı adı" name="username" value={reg.username} onChange={setR} autoComplete="username" required minLength={3} maxLength={30} pattern="[A-Za-z0-9._]+" title="Harf, rakam, nokta ve alt çizgi" />
        <Input label="Telefon" name="phone" type="tel" inputMode="tel" value={reg.phone} onChange={setR} autoComplete="tel" required hint="Şifreni unutursan bununla doğrulayacağız" />
      </div>
      <Input label="E-posta" name="email" type="email" value={reg.email} onChange={setR} autoComplete="email" required />
      <PasswordInput label="Şifre" name="password" value={reg.password} onChange={setR} autoComplete="new-password" required hint="En az 6 karakter, harf ve rakam" />
      <StrengthMeter value={reg.password} />
      <Input label="Teslimat adresi" name="address" value={reg.address} onChange={setR} autoComplete="street-address" required />
      <Consent checked={consent} onChange={setConsent}>
        Üyelik sözleşmesini ve kişisel verilerin işlenmesine dair aydınlatma metnini okudum, kabul ediyorum.
      </Consent>
      <button className="eg-btn" type="submit" disabled={busy}>
        {busy ? <span className="eg-spinner" /> : null}
        {busy ? 'Hesap oluşturuluyor' : 'Üye ol'}
      </button>
      <p className="eg-alt">
        Zaten üye misin? <button type="button" className="eg-link eg-link--strong" onClick={() => go('login')}>Giriş yap</button>
      </p>
    </form>
  );

  const sellerRegisterForm = (
    <form className="eg-form" onSubmit={onRegister} key="register-seller">
      <Input label="Mağaza adı" name="storeName" value={reg.storeName} onChange={setR} autoComplete="organization" required />
      <div className="eg-form__grid">
        <Input label="Kullanıcı adı" name="username" value={reg.username} onChange={setR} autoComplete="username" required minLength={3} maxLength={30} pattern="[A-Za-z0-9._]+" title="Harf, rakam, nokta ve alt çizgi" />
        <Input label="Telefon" name="phone" type="tel" inputMode="tel" value={reg.phone} onChange={setR} autoComplete="tel" required />
      </div>
      <Input label="E-posta" name="email" type="email" value={reg.email} onChange={setR} autoComplete="email" required />
      <div className="eg-form__grid">
        <Input label="Şehir" name="city" value={reg.city} onChange={setR} autoComplete="address-level1" required />
        <Input label="Vergi / T.C. kimlik no" name="taxNumber" inputMode="numeric" value={reg.taxNumber} onChange={setR} required pattern="\d{10,11}" title="10 veya 11 haneli numara" />
      </div>
      <PasswordInput label="Şifre" name="password" value={reg.password} onChange={setR} autoComplete="new-password" required hint="En az 6 karakter, harf ve rakam" />
      <StrengthMeter value={reg.password} />
      <Consent checked={consent} onChange={setConsent}>
        Satıcı sözleşmesini okudum; başvurumun yönetici onayından sonra aktif olacağını biliyorum.
      </Consent>
      <button className="eg-btn" type="submit" disabled={busy}>
        {busy ? <span className="eg-spinner" /> : null}
        {busy ? 'Başvuru gönderiliyor' : 'Başvuruyu gönder'}
      </button>
      <p className="eg-alt">
        Mağazan zaten var mı? <button type="button" className="eg-link eg-link--strong" onClick={() => go('login')}>Giriş yap</button>
      </p>
    </form>
  );

  const forgotForm =
    reset.step === 1 ? (
      <form className="eg-form" onSubmit={onResetVerify} key="forgot-1">
        <ol className="eg-steps"><li className="is-on">Hesabını doğrula</li><li>Yeni şifre</li></ol>
        <Input label="E-posta" name="email" type="email" value={reset.email} onChange={setP} autoComplete="email" required />
        <Input label="Kayıtlı telefon numaran" name="phone" type="tel" inputMode="tel" value={reset.phone} onChange={setP} autoComplete="tel" required hint="Hesabına kayıtlı numara ile aynı olmalı" />
        <button className="eg-btn" type="submit" disabled={busy}>
          {busy ? <span className="eg-spinner" /> : null}
          {busy ? 'Doğrulanıyor' : 'Devam et'}
        </button>
        <p className="eg-alt"><button type="button" className="eg-link" onClick={() => go('login')}>← Girişe dön</button></p>
      </form>
    ) : (
      <form className="eg-form" onSubmit={onResetSave} key="forgot-2">
        <ol className="eg-steps"><li className="is-done">Hesabını doğrula</li><li className="is-on">Yeni şifre</li></ol>
        <p className="eg-note eg-note--plain">{reset.email}</p>
        <PasswordInput label="Yeni şifre" name="password" value={reset.password} onChange={setP} autoComplete="new-password" required hint="En az 6 karakter, harf ve rakam" />
        <StrengthMeter value={reset.password} />
        <PasswordInput label="Yeni şifre (tekrar)" name="repeat" value={reset.repeat} onChange={setP} autoComplete="new-password" required />
        <button className="eg-btn" type="submit" disabled={busy}>
          {busy ? <span className="eg-spinner" /> : null}
          {busy ? 'Kaydediliyor' : 'Şifremi güncelle'}
        </button>
        <p className="eg-alt"><button type="button" className="eg-link" onClick={() => go('login')}>← Girişe dön</button></p>
      </form>
    );

  const form = view === 'login' ? loginForm
    : view === 'register' ? (role === 'seller' ? sellerRegisterForm : userRegisterForm)
    : forgotForm;

  /* ---------- Sayfa ---------- */
  return (
    <div className={`eg-auth eg-auth--${role}`}>
      <section className="eg-auth__side">
        <header className="eg-auth__top">
          <Link to="/" className="eg-auth__home" aria-label="Giriş seçimine dön">
            <Logo tagline={cfg.tagline} />
          </Link>
        </header>

        <div className="eg-auth__body">
          <Link to="/" className="eg-auth__back">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M19 12H5M11 6l-6 6 6 6" /></svg>
            Giriş seçimine dön
          </Link>
          <h1 className="eg-title">
            {heading[0]} <em>{heading[1]}</em>
          </h1>
          <p className="eg-lead">{lead}</p>

          {view !== 'forgot' && (cfg.allowRegister ? (
            <div className="eg-tabs" role="tablist">
              {['login', 'register'].map((t) => (
                <button key={t} type="button" role="tab" aria-selected={view === t}
                  className={`eg-tabs__tab ${view === t ? 'is-on' : ''}`} onClick={() => go(t)}>
                  {cfg.tabs[t]}
                </button>
              ))}
              <span className="eg-tabs__ink" style={{ transform: `translateX(${view === 'register' ? 100 : 0}%)` }} />
            </div>
          ) : null)}

          {notice && <div className={`eg-notice eg-notice--${notice.type}`} role="alert">{notice.text}</div>}

          {form}
        </div>

        <footer className="eg-auth__foot">
          {cfg.switches.map((s) => (
            <span key={s.to}>{s.label} <Link to={s.to}>{s.cta}</Link></span>
          ))}
          <span className="eg-auth__copy">© {new Date().getFullYear()} {BRAND_NAME}</span>
        </footer>
      </section>

      {visual ? (
        <aside className="eg-auth__visual" aria-hidden="true">
          <div className="eg-frame">
            <div className="eg-arch" style={bg} key={visual.fallback} />
            <span className="eg-frame__tag">{BRAND_NAME} · {new Date().getFullYear()}</span>
            <div className="eg-caption">
              <LeafMark size={22} color="#2f3b2c" bg="#efe6d6" />
              <div>
                <strong>{cfg.visual.caption.kicker}</strong>
                <span>{cfg.visual.caption.text}</span>
              </div>
            </div>
          </div>
        </aside>
      ) : (
        <aside className="eg-auth__visual eg-auth__visual--admin" aria-hidden="true">
          <div className="eg-admin-mark">
            <LeafMark size={132} color="#efe6d6" bg="#2f3b2c" />
            <p>{BRAND_NAME}</p>
            <span>Yalnızca yetkili personel içindir.</span>
          </div>
        </aside>
      )}
    </div>
  );
}
