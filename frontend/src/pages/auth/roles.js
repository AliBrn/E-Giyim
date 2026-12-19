// Her giriş ekranının metinleri, adresleri ve görselleri burada.
const photo = (id) => `https://images.unsplash.com/photo-${id}?auto=format&fit=crop&w=1400&q=80`;

export const AUTH_ROLES = {
  user: {
    key: 'user',
    tagline: 'Online Mağaza',
    loginEndpoint: '/api/login',
    registerEndpoint: '/api/register',
    responseKey: 'user',
    afterLogin: '/home',
    paths: { login: '/login', register: '/register' },
    identifierLabel: 'E-posta veya kullanıcı adı',
    tabs: { login: 'Giriş Yap', register: 'Üye Ol' },
    heading: {
      login: ['Tekrar', 'hoş geldin.'],
      register: ['Gardırobunu', 'yenilemeye başla.'],
      forgot: ['Şifreni', 'yenileyelim.'],
    },
    lead: {
      login: 'Favorilerin, sepetin ve siparişlerin kaldığın yerde seni bekliyor.',
      register: 'Birkaç bilgiyle üye ol; favorilerini kaydet, siparişlerini tek yerden takip et.',
      forgot: 'Hesabına kayıtlı e-posta ve telefon numaranı doğrula, yeni şifreni belirle.',
    },
    visual: {
      login: { src: '/auth-musteri.jpg', fallback: photo('1485968579580-b6d095142e6e'), position: 'center 25%' },
      register: { src: '/auth-musteri-kayit.jpg', fallback: photo('1496747611176-843222e1e57c'), position: 'center 30%' },
      caption: { kicker: 'Yeni sezon', text: 'Fotoğrafını yükle, yapay zeka benzer ürünleri senin için bulsun.' },
    },
    switches: [
      { to: '/seller/login', label: 'Mağazan mı var?', cta: 'Satıcı girişi' },
    ],
    allowRegister: true,
    allowReset: true,
  },

  seller: {
    key: 'seller',
    tagline: 'Satıcı Paneli',
    loginEndpoint: '/api/seller-login',
    registerEndpoint: '/api/seller-register',
    responseKey: 'seller',
    afterLogin: '/seller/dashboard',
    paths: { login: '/seller/login', register: '/seller/register' },
    identifierLabel: 'E-posta veya kullanıcı adı',
    tabs: { login: 'Mağaza Girişi', register: 'Mağaza Başvurusu' },
    heading: {
      login: ['Mağazana', 'hoş geldin.'],
      register: ['Mağazanı', 'birlikte açalım.'],
      forgot: ['Mağaza şifreni', 'yenileyelim.'],
    },
    lead: {
      login: 'Ürünlerini, siparişlerini ve müşteri sorularını tek panelden yönet.',
      register: 'Başvurunu gönder; yönetici onayından sonra mağazan yayına girsin.',
      forgot: 'Mağazana kayıtlı e-posta ve telefon numarasını doğrula, yeni şifreni belirle.',
    },
    visual: {
      login: { src: '/auth-satici.jpg', fallback: photo('1490481651871-ab68de25d43d'), position: 'center' },
      register: { src: '/auth-satici.jpg', fallback: photo('1567401893414-76b7b1e5a7a5'), position: 'center' },
      caption: { kicker: 'Satıcı paneli', text: 'Satış analizleri ve yapay zeka önerileriyle mağazanı büyüt.' },
    },
    switches: [
      { to: '/login', label: 'Alışveriş mi yapacaksın?', cta: 'Müşteri girişi' },
    ],
    allowRegister: true,
    allowReset: true,
  },

  admin: {
    key: 'admin',
    tagline: 'Yönetim',
    loginEndpoint: '/api/admin-login',
    responseKey: 'admin',
    afterLogin: '/admin/dashboard',
    paths: { login: '/admin/login' },
    identifierLabel: 'Kurumsal e-posta',
    tabs: { login: 'Yönetici Girişi' },
    heading: {
      login: ['Yönetim', 'paneli.'],
      forgot: ['Yönetici', 'şifresi.'],
    },
    lead: {
      login: 'Mağaza başvurularını, ürünleri ve siparişleri buradan denetleyebilirsin.',
      forgot: 'Kayıtlı e-posta ve telefon numaranı doğrula, yeni şifreni belirle.',
    },
    visual: null, // yönetici ekranında fotoğraf yok, sade amblem paneli var
    switches: [
      { to: '/login', label: 'Müşteri hesabına mı gireceksin?', cta: 'Müşteri girişi' },
    ],
    allowRegister: false,
    allowReset: true,
  },
};
