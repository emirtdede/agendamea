import { TR_DICTIONARY } from './trDictionary';
import type { LegalDocId, LegalDocumentContent } from './types';

export const TR_LEGAL_DOCUMENTS: Record<LegalDocId, LegalDocumentContent> = {
  privacy: {
    id: 'privacy',
    title: TR_DICTIONARY.legalPrivacyTitle,
    subtitle: TR_DICTIONARY.legalLastUpdated,
    sections: [
      {
        heading: '1. Yerel Öncelikli (Offline-First) Veri Mimarisi',
        paragraphs: [
          'Vellium Tasks, Vellium Teknoloji Anonim Şirketi (vellium.dev) tarafından gizlilik öncelikli olarak geliştirilmiştir. Oluşturduğunuz tüm görevler, tarihler, alt görevler, notlar, kategoriler ve tercihler yalnızca cihazınızda (%APPDATA%\\vellium-tasks\\vellium-tasks.db SQLite WAL veritabanı) saklanır.',
          'Hiçbir görev verisi Vellium sunucularına aktarılmaz, üçüncü taraflarla paylaşılmaz veya reklam/profilleme amacıyla işlenmez. Yerel tanılama günlükleri (%APPDATA%\\vellium-tasks\\logs) gizli anahtar ve kimlik bilgilerini maskeler.',
          'Hatırlatmalar, akıllı doğal dil görev çözümleme, uyarlanabilir kategori önerileri, çevrimdışı Windows sözlüğüyle yazım denetimi, Windows masaüstü bildirimleri, Odak Modu profilleri, Uygulama Kilidi PIN koruması ve özelleştirilebilir klavye kısayolları harici sunucular olmadan %100 cihaz içinde çalışır. İsteğe bağlı Windows 11 Sesle Yazma (Win + H) yalnızca siz başlattığınızda açılır ve Windows Konuşma gizliliği ayarlarınıza tabidir.',
        ],
      },
      {
        heading: '2. Telemetri, İzleme ve Analitik Yokluğu',
        paragraphs: [
          'Vellium Tasks içinde hiçbir kullanıcı izleme kodu, analitik izleyicisi, reklam kimliği veya davranışsal telemetri bulunmaz; uygulama internet bağlantısı olmadan tam kapasiteyle çalışır.',
        ],
      },
      {
        heading: '3. Güncellemeler, Klasör Yedekleri ve Veri Taşınabilirliği',
        paragraphs: [
          'Microsoft Store sürümlerinde güncellemeler yalnızca Microsoft Store tarafından yönetilir ve harici güncelleme uç noktası sorgulanmaz (Microsoft Store Politikası 10.2.7). Doğrudan GitHub kurulumları kişisel veri içermeyen HTTPS isteğiyle GitHub Releases üzerinden SHA-512 doğrulamalı sürüm kontrolü yapar.',
          'İsteğe bağlı Yedek Klasörü Eşitleme hiçbir hesap şifresi veya OAuth belirteci toplamaz; yalnızca seçtiğiniz yerel klasöre atomik JSON anlık görüntüleri yazar. Verilerinizi dilediğiniz zaman JSON olarak dışa veya içe aktarabilir ya da tek tıkla kalıcı silebilirsiniz.',
          'Resmi Gizlilik Politikası: https://vellium.dev/tr/yasal/gizlilik-politikasi · Gizlilik İletişim: privacy@vellium.dev',
        ],
      },
    ],
  },
  terms: {
    id: 'terms',
    title: TR_DICTIONARY.legalTermsTitle,
    subtitle: TR_DICTIONARY.legalLastUpdated,
    sections: [
      {
        heading: '1. Lisans Kapsamı ve Kullanım Hakkı',
        paragraphs: [
          'Vellium Tasks, Vellium Teknoloji Anonim Şirketi (Microsoft Store ID: 9MT5X1NGZJXZ) tarafından MIT Açık Kaynak Lisansı ve Microsoft Store Standart Uygulama Lisans Koşulları kapsamında kişisel ve ticari kullanım için ücretsiz sunulmaktadır.',
        ],
      },
      {
        heading: '2. Yedekleme ve Yerel Veri Sorumluluğu',
        paragraphs: [
          'Veriler cihazınızda tutulduğundan Ayarlar > Veri ve Yedekleme bölümünden düzenli JSON yedeği almak veya isteğe bağlı yerel Yedek Klasörü Eşitleme kullanmak kullanıcının sorumluluğundadır.',
        ],
      },
      {
        heading: '3. Garanti Reddi ve Fikri Mülkiyet',
        paragraphs: [
          'Yazılım, yasaların izin verdiği azami ölçüde herhangi bir garanti olmaksızın "olduğu gibi" (AS-IS) sunulur. Vellium Tasks adı, amblemi ve Vellium markası Vellium Teknoloji Anonim Şirketi (vellium.dev) mülkiyetindedir.',
          'Hizmet Koşulları: https://vellium.dev/tr/yasal/hizmet-kosullari · Şirket Bilgileri: https://vellium.dev/tr/yasal/sirket-bilgileri · Hukuki İletişim: legal@vellium.dev',
        ],
      },
    ],
  },
  gdpr: {
    id: 'gdpr',
    title: TR_DICTIONARY.legalKvkkGdprTitle,
    subtitle: TR_DICTIONARY.legalLastUpdated,
    sections: [
      {
        heading: '1. Veri Sorumlusu, Hukuki Sebep ve İşleme Kapsamı',
        paragraphs: [
          '6698 sayılı KVKK, AB GDPR ve Birleşik Krallık GDPR kapsamında Vellium Teknoloji Anonim Şirketi cihazınızda tutulan görev verilerine erişmez, merkezi sunucuda kişisel veri toplamaz ve yurt dışına veri aktarmaz. Yalnızca destek veya gizlilik başvurusu için e-posta göndermeniz halinde iletişim verileriniz talebinizi yanıtlamak amacıyla (KVKK m.5 / GDPR m.6(1)(b)-(f)) işlenir.',
        ],
      },
      {
        heading: '2. Yerel Güvenlik, Saklama Süresi ve İmha',
        paragraphs: [
          'Tüm kayıtlar işletim sistemi kullanıcı profilinizde saklanır ve yerel Rust çekirdeği dışa kapalı, port açmayan Tauri v2 IPC sınırında çalışır. Çöp Kutusu otomatik temizleme süresi, Verileri Sıfırla ve kaldırıcı veri temizleme seçenekleriyle saklama ve imha kontrolü tamamen sizdedir.',
        ],
      },
      {
        heading: '3. İlgili Kişi Hakları (KVKK m.11 / GDPR m.15-22)',
        paragraphs: [
          'Verilerinize erişme, düzeltme, kalıcı silme, dışa aktarma, itiraz etme ve yetkili veri koruma otoritesine (KVKK Kurulu / ilgili AB denetim makamı) başvurma haklarına sahipsiniz; yerel veriler üzerindeki işlemlerinizi doğrudan uygulama içinden anında gerçekleştirebilirsiniz.',
          'KVKK Aydınlatma Metni: https://vellium.dev/tr/yasal/kvkk-aydinlatma-metni · Başvuru: privacy@vellium.dev',
        ],
      },
    ],
  },
  opensource: {
    id: 'opensource',
    title: TR_DICTIONARY.legalOpenSourceTitle,
    subtitle: TR_DICTIONARY.legalLastUpdated,
    sections: [
      {
        heading: '1. Vellium Tasks Lisansı (MIT) ve Ticari Uyumluluk',
        paragraphs: [
          '© 2026 Vellium Teknoloji Anonim Şirketi (https://vellium.dev). Bu yazılım MIT Lisansı ile lisanslanmıştır. Tüm çalışma zamanı bağımlılıkları yalnızca izinli açık kaynak lisanslarından (MIT, Apache 2.0, BSD, ISC, Kamu Malı; sıfır GPL/LGPL çalışma zamanı bağımlılığı) seçilmiştir.',
        ],
      },
      {
        heading: '2. Üçüncü Taraf Açık Kaynak Bileşenleri',
        paragraphs: [
          'Tauri 2 (MIT / Apache 2.0) · Rust & Serde (MIT / Apache 2.0) · Tokio (MIT) · Rusqlite (MIT) · SQLite (Kamu Malı) · React & React DOM 19 (MIT) · Tailwind CSS & @tailwindcss/vite 4 (MIT) · Lucide React (ISC) · Vite 8 & @vitejs/plugin-react 6 (MIT) · .NET 10 WPF (MIT).',
        ],
      },
    ],
  },
  accessibility: {
    id: 'accessibility',
    title: TR_DICTIONARY.legalAccessibilityTitle,
    subtitle: TR_DICTIONARY.legalLastUpdated,
    sections: [
      {
        heading: '1. Klavye, Yakınlaştırma ve Ekran Okuyucu Erişilebilirliği',
        paragraphs: [
          'Vellium Tasks, WCAG 2.2 AA kontrast hedefleri, Yüksek Kontrast Modu, Azaltılmış Hareket, Güçlü Odak Halkası, %80-%150 Yakınlaştırma (Ctrl + / - / 0), ARIA semantik kontrolleri, özelleştirilebilir global ve uygulama içi klavye kısayolları ile G-akoru hızlı gezinti desteğiyle tasarlanmıştır.',
        ],
      },
      {
        heading: '2. 73 Dil ve Sağdan Sola (RTL) Yazım Desteği',
        paragraphs: [
          'Arayüz Avrupa, Amerika, Asya, Afrika ve Okyanusya genelinde 73 dili ve Arapça, Farsça, İbranice ve Urduca gibi sağdan sola (RTL) diller için otomatik belge yönlendirmesini destekler.',
        ],
      },
      {
        heading: '3. Microsoft Store Sertifikasyon ve Destek İletişimi',
        paragraphs: [
          'Yayıncı: Vellium Teknoloji Anonim Şirketi · Store ID: 9MT5X1NGZJXZ · Web Sitesi: https://vellium.dev · Destek Politikası: https://vellium.dev/tr/yasal/destek-politikasi · Güvenlik: https://vellium.dev/tr/yasal/guvenlik-acigi-bildirimi',
          'Teknik destek ve yardım: support@vellium.dev · Genel iletişim ve iş birliği: contact@vellium.dev · Gizlilik ve KVKK talepleri: privacy@vellium.dev · Hukuki ve lisans konuları: legal@vellium.dev · Güvenlik açığı bildirimi: security@vellium.dev · Faturalandırma ve kurumsal talepler: billing@vellium.dev',
        ],
      },
    ],
  },
};
