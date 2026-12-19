// Backend adresi tek yerden yönetilir.
//  - Geliştirme (npm run dev, site :5173'te): backend http://<aynı makine>:3000
//  - Derlenmiş site backend'den sunulunca (Docker ya da npm run hizli): aynı adres → ''
// Farklı bir adres için frontend klasörüne .env dosyası ekleyip VITE_API_URL=... yazabilirsin.
const GELISTIRME = typeof window !== 'undefined' && window.location.port === '5173';
export const API_URL = import.meta.env.VITE_API_URL ?? (GELISTIRME ? `http://${window.location.hostname}:3000` : '');

// Marka adı: logoda ve sayfa başlıklarında kullanılır.
export const BRAND_NAME = 'E-GİYİM';

// İletişim ve sosyal medya: footer'da gösterilir. Boş bırakılan satır görünmez.
export const ILETISIM = {
  gelistirici: 'Ali Baran',
  konum: '',            // ör. 'Kadıköy, İstanbul'
  telefon: '',          // ör. '+90 555 123 45 67'
  eposta: '',           // ör. 'ali@ornek.com'
  instagram: '',        // ör. 'https://instagram.com/kullaniciadi'
  linkedin: '',         // ör. 'https://www.linkedin.com/in/kullaniciadi'
  github: 'https://github.com/AliBrn/E-Giyim',
};
