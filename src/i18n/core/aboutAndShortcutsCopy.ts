import type { ChordActionId, ShortcutActionId, ShortcutScope } from '../../utils/shortcuts';

export const VELLIUM_WEBSITE_URL = 'https://vellium.dev';
export const VELLIUM_COMPANY_NAME = 'Vellium Teknoloji Anonim Şirketi';
export const VELLIUM_MSIX_PUBLISHER_NAME = 'Vellium';
export const VELLIUM_MSIX_PUBLISHER_ID = 'CN=1DDB196A-421B-4090-8DC2-62C1AD43C8F0';
export const GITHUB_SPONSORS_URL = 'https://github.com/sponsors/emirtdede';

export interface CorporateEmailItem {
  email: string;
  descTr: string;
  descEn: string;
}

export const CORPORATE_EMAILS: readonly CorporateEmailItem[] = [
  {
    email: 'contact@vellium.dev',
    descTr: 'Genel kurumsal iletişim ve iş birliği',
    descEn: 'General corporate inquiries and partnerships',
  },
  {
    email: 'support@vellium.dev',
    descTr: 'Kullanıcı desteği ve yardım talepleri',
    descEn: 'User support and help requests',
  },
  {
    email: 'privacy@vellium.dev',
    descTr: 'Gizlilik politikası, KVKK ve GDPR veri talepleri',
    descEn: 'Privacy Policy, KVKK, and GDPR data requests',
  },
  {
    email: 'legal@vellium.dev',
    descTr: 'Kullanım koşulları, EULA, telif ve marka bildirimleri',
    descEn: 'Terms of Use, EULA, copyright, and trademark notices',
  },
  {
    email: 'security@vellium.dev',
    descTr: 'Güvenlik politikası ve güvenlik açığı bildirimi',
    descEn: 'Security policy and vulnerability disclosure',
  },
  {
    email: 'billing@vellium.dev',
    descTr: 'Faturalama, ödeme ve abonelik talepleri',
    descEn: 'Billing, payment, and subscription inquiries',
  },
];

export interface LiveLegalLink {
  id: string;
  titleTr: string;
  titleEn: string;
  urlTr: string;
  urlEn: string;
}

export const LIVE_LEGAL_LINKS: readonly LiveLegalLink[] = [
  {
    id: 'legal-center',
    titleTr: 'Yasal Merkez',
    titleEn: 'Legal Center',
    urlTr: 'https://vellium.dev/tr/yasal',
    urlEn: 'https://vellium.dev/en/legal',
  },
  {
    id: 'company-info',
    titleTr: 'Şirket Bilgileri (Yetkili Kaynak)',
    titleEn: 'Company Information (Official Source)',
    urlTr: 'https://vellium.dev/tr/yasal/sirket-bilgileri',
    urlEn: 'https://vellium.dev/en/legal/company-information',
  },
  {
    id: 'privacy',
    titleTr: 'Gizlilik Politikası',
    titleEn: 'Privacy Policy',
    urlTr: 'https://vellium.dev/tr/yasal/gizlilik-politikasi',
    urlEn: 'https://vellium.dev/en/legal/privacy',
  },
  {
    id: 'terms',
    titleTr: 'Hizmet Koşulları (Terms / EULA)',
    titleEn: 'Terms of Service (Terms / EULA)',
    urlTr: 'https://vellium.dev/tr/yasal/hizmet-kosullari',
    urlEn: 'https://vellium.dev/en/legal/terms',
  },
  {
    id: 'support',
    titleTr: 'Destek Politikası',
    titleEn: 'Support Policy',
    urlTr: 'https://vellium.dev/tr/yasal/destek-politikasi',
    urlEn: 'https://vellium.dev/en/legal/support',
  },
  {
    id: 'security',
    titleTr: 'Güvenlik Yaklaşımı',
    titleEn: 'Security Approach',
    urlTr: 'https://vellium.dev/tr/yasal/guvenlik-yaklasimi',
    urlEn: 'https://vellium.dev/en/legal/security',
  },
  {
    id: 'security-disclosure',
    titleTr: 'Güvenlik Açığı Bildirimi',
    titleEn: 'Security Disclosure',
    urlTr: 'https://vellium.dev/tr/yasal/guvenlik-acigi-bildirimi',
    urlEn: 'https://vellium.dev/en/legal/security-disclosure',
  },
  {
    id: 'kvkk',
    titleTr: 'KVKK Aydınlatma Metni',
    titleEn: 'KVKK Privacy Notice',
    urlTr: 'https://vellium.dev/tr/yasal/kvkk-aydinlatma-metni',
    urlEn: 'https://vellium.dev/en/legal/kvkk-notice',
  },
  {
    id: 'cookies',
    titleTr: 'Çerez Politikası',
    titleEn: 'Cookie Policy',
    urlTr: 'https://vellium.dev/tr/yasal/cerez-politikasi',
    urlEn: 'https://vellium.dev/en/legal/cookies',
  },
  {
    id: 'acceptable-use',
    titleTr: 'Kabul Edilebilir Kullanım',
    titleEn: 'Acceptable Use Policy',
    urlTr: 'https://vellium.dev/tr/yasal/kabul-edilebilir-kullanim',
    urlEn: 'https://vellium.dev/en/legal/acceptable-use',
  },
  {
    id: 'ai-usage',
    titleTr: 'Yapay Zeka Kullanım Bildirimi',
    titleEn: 'AI Usage Disclosure',
    urlTr: 'https://vellium.dev/tr/yasal/yapay-zeka-kullanim-bildirimi',
    urlEn: 'https://vellium.dev/en/legal/ai-usage',
  },
  {
    id: 'trademark',
    titleTr: 'Ticari Marka Politikası',
    titleEn: 'Trademark Policy',
    urlTr: 'https://vellium.dev/tr/yasal/ticari-marka-politikasi',
    urlEn: 'https://vellium.dev/en/legal/trademark',
  },
  {
    id: 'data-requests',
    titleTr: 'Kişisel Veri Başvuruları',
    titleEn: 'Personal Data Requests',
    urlTr: 'https://vellium.dev/tr/yasal/kisisel-veri-basvurulari',
    urlEn: 'https://vellium.dev/en/legal/data-requests',
  },
  {
    id: 'products-legal',
    titleTr: 'Ürün Bazlı Yasal Merkez',
    titleEn: 'Product Legal Hub',
    urlTr: 'https://vellium.dev/tr/yasal/urunler',
    urlEn: 'https://vellium.dev/en/legal/products',
  },
  {
    id: 'contact',
    titleTr: 'İletişim',
    titleEn: 'Contact',
    urlTr: 'https://vellium.dev/tr/iletisim',
    urlEn: 'https://vellium.dev/en/contact',
  },
];

export const OFFICIAL_SOCIAL_LINKS = [
  { id: 'github', label: 'GitHub', url: 'https://github.com/VelliumHQ' },
  { id: 'linkedin', label: 'LinkedIn', url: 'https://www.linkedin.com/company/vellium/' },
  { id: 'x', label: 'X (Twitter)', url: 'https://x.com/VelliumDev' },
  { id: 'producthunt', label: 'Product Hunt', url: 'https://www.producthunt.com/@vellium' },
  { id: 'instagram', label: 'Instagram', url: 'https://www.instagram.com/velliumdev/' },
  { id: 'threads', label: 'Threads', url: 'https://www.threads.com/@velliumdev' },
  { id: 'reddit', label: 'Reddit', url: 'https://www.reddit.com/user/VelliumDev/' },
  { id: 'discord', label: 'Discord', url: 'https://discord.gg/ur9KBZBEdj' },
] as const;

export interface AboutTabCopy {
  pageTitle: string;
  pageSubtitle: string;
  companyNameLabel: string;
  officialWebsiteLabel: string;
  sourceRepositoryLabel: string;
  supportProjectLabel: string;
  msixPublisherLabel: string;
  appVersionLabel: string;
  copyLabel: string;
  copiedLabel: string;
  privacyCardAria: string;
  privacyCardTitle: string;
  privacyCardBody: string;
  storeSourceTitle: string;
  storeSourceLinkLabel: string;
  companyInfoUrl: string;
  emailsSectionTitle: string;
  legalDocsSectionTitle: string;
  socialSectionTitle: string;
  openSourceTitle: string;
  openSourceSubtitle: string;
  corporateEmailDescs: Record<string, string>;
  liveLegalLinkTitles: Record<string, string>;
}

export const TR_ABOUT_COPY: AboutTabCopy = {
  pageTitle: 'Hakkında ve Yasal Bilgiler',
  pageSubtitle:
    'Vellium Teknoloji Anonim Şirketi resmi kurumsal kimliği, yasal bağlantılar ve veri güvenliği taahhüdü',
  companyNameLabel: 'Şirket Ünvanı',
  officialWebsiteLabel: 'Resmi Web Sitesi',
  sourceRepositoryLabel: 'Kaynak Kod Deposu',
  supportProjectLabel: 'Projeyi Destekle',
  msixPublisherLabel: 'Windows MSIX Yayıncı',
  appVersionLabel: 'Uygulama Sürümü',
  copyLabel: 'Kopyala',
  copiedLabel: 'Kopyalandı',
  privacyCardAria: 'Gizlilik ve Yerel Güvenlik Mimarisi',
  privacyCardTitle: 'Gizlilik ve Yerel Güvenlik Mimarisi',
  privacyCardBody:
    'Bu uygulama %100 yerel ve çevrimdışı öncelikli çalışır. Hesap, reklam, üçüncü taraf analitik veya telemetri içermez. Görevleriniz, kategorileriniz, uygulama kilidi ayarlarınız ve yedekleriniz yalnızca sizin cihazınızda saklanır.',
  storeSourceTitle: 'Microsoft Store ve Yasal Yetkili Kaynak',
  storeSourceLinkLabel: 'Şirket Bilgileri (Yetkili Kaynak) ->',
  companyInfoUrl: 'https://vellium.dev/tr/yasal/sirket-bilgileri',
  emailsSectionTitle: 'Resmi Kurumsal İletişim Adresleri',
  legalDocsSectionTitle: 'Canlı Yasal Belgeler (vellium.dev)',
  socialSectionTitle: 'Resmi Sosyal Medya ve Topluluk',
  openSourceTitle: 'Üçüncü Taraf Açık Kaynak Lisansları',
  openSourceSubtitle: 'Bu uygulamada kullanılan tüm açık kaynak bağımlılıkları ve lisans bilgileri',
  corporateEmailDescs: {
    'contact@vellium.dev': 'Genel kurumsal iletişim ve iş birliği',
    'support@vellium.dev': 'Kullanıcı desteği ve yardım talepleri',
    'privacy@vellium.dev': 'Gizlilik politikası, KVKK ve GDPR veri talepleri',
    'legal@vellium.dev': 'Kullanım koşulları, EULA, telif ve marka bildirimleri',
    'security@vellium.dev': 'Güvenlik politikası ve güvenlik açığı bildirimi',
    'billing@vellium.dev': 'Faturalama, ödeme ve abonelik talepleri',
  },
  liveLegalLinkTitles: {
    'legal-center': 'Yasal Merkez',
    'company-info': 'Şirket Bilgileri (Yetkili Kaynak)',
    privacy: 'Gizlilik Politikası',
    terms: 'Hizmet Koşulları (Terms / EULA)',
    support: 'Destek Politikası',
    security: 'Güvenlik Yaklaşımı',
    'security-disclosure': 'Güvenlik Açığı Bildirimi',
    kvkk: 'KVKK Aydınlatma Metni',
    cookies: 'Çerez Politikası',
    'acceptable-use': 'Kabul Edilebilir Kullanım',
    'ai-usage': 'Yapay Zeka Kullanım Bildirimi',
    trademark: 'Ticari Marka Politikası',
    'data-requests': 'Kişisel Veri Başvuruları',
    'products-legal': 'Ürün Bazlı Yasal Merkez',
    contact: 'İletişim',
  },
};

export const EN_ABOUT_COPY: AboutTabCopy = {
  pageTitle: 'About & Legal',
  pageSubtitle:
    'Official corporate identity, legal links, and local data security commitment of Vellium Teknoloji Anonim Şirketi',
  companyNameLabel: 'Company Name',
  officialWebsiteLabel: 'Official Website',
  sourceRepositoryLabel: 'Source Repository',
  supportProjectLabel: 'Support the Project',
  msixPublisherLabel: 'Windows MSIX Publisher',
  appVersionLabel: 'Application Version',
  copyLabel: 'Copy',
  copiedLabel: 'Copied',
  privacyCardAria: 'Privacy & Local Security',
  privacyCardTitle: 'Privacy & Local Security Architecture',
  privacyCardBody:
    'This application runs 100% locally and offline-first. It contains no user accounts, ads, third-party analytics, or telemetry. Your tasks, categories, app lock settings, and backups stay strictly on your own device.',
  storeSourceTitle: 'Microsoft Store & Official Legal Source',
  storeSourceLinkLabel: 'Company Information (Official Source) ->',
  companyInfoUrl: 'https://vellium.dev/en/legal/company-information',
  emailsSectionTitle: 'Official Corporate Contact Emails',
  legalDocsSectionTitle: 'Live Legal Documents (vellium.dev)',
  socialSectionTitle: 'Official Social Media & Community',
  openSourceTitle: 'Third-Party Open Source Licenses',
  openSourceSubtitle:
    'All open-source dependencies and license attributions used in this application',
  corporateEmailDescs: {
    'contact@vellium.dev': 'General corporate inquiries and partnerships',
    'support@vellium.dev': 'User support and help requests',
    'privacy@vellium.dev': 'Privacy Policy, KVKK, and GDPR data requests',
    'legal@vellium.dev': 'Terms of Use, EULA, copyright, and trademark notices',
    'security@vellium.dev': 'Security policy and vulnerability disclosure',
    'billing@vellium.dev': 'Billing, payment, and subscription inquiries',
  },
  liveLegalLinkTitles: {
    'legal-center': 'Legal Center',
    'company-info': 'Company Information (Official Source)',
    privacy: 'Privacy Policy',
    terms: 'Terms of Service (Terms / EULA)',
    support: 'Support Policy',
    security: 'Security Approach',
    'security-disclosure': 'Security Disclosure',
    kvkk: 'KVKK Privacy Notice',
    cookies: 'Cookie Policy',
    'acceptable-use': 'Acceptable Use Policy',
    'ai-usage': 'AI Usage Disclosure',
    trademark: 'Trademark Policy',
    'data-requests': 'Personal Data Requests',
    'products-legal': 'Product Legal Hub',
    contact: 'Contact',
  },
};

export type ShortcutsScopeFilter = 'all' | ShortcutScope;

export interface ShortcutsTabCopy {
  pageTitle: string;
  pageSubtitle: string;
  totalLabel: string;
  activeLabel: string;
  customizedLabel: string;
  exportJsonLabel: string;
  resetDefaultsLabel: string;
  globalToggleTitle: string;
  globalToggleDesc: string;
  chordToggleTitle: string;
  chordToggleDesc: string;
  liveTesterTitle: string;
  stopListeningLabel: string;
  startListeningLabel: string;
  liveTesterHint: string;
  noBoundCommandLabel: string;
  listeningPrompt: string;
  autoResolveLabel: string;
  searchInputPlaceholder: string;
  scopeFilterAria: string;
  allScopesOption: string;
  colCommand: string;
  colScope: string;
  colBinding: string;
  colAction: string;
  systemFixedKeyLabel: string;
  runLabel: string;
  cancelLabel: string;
  editLabel: string;
  scopeLabels: Record<ShortcutsScopeFilter, string>;
  configurableDefs: Record<
    ShortcutActionId,
    { title?: string; desc: string; scope: ShortcutScope }
  >;
  chordDescs: Record<ChordActionId, string>;
  fixedRows: Array<{
    id: string;
    title: string;
    desc: string;
    scope: ShortcutScope;
    tokens: string[];
  }>;
}

export const TR_SHORTCUTS_COPY: ShortcutsTabCopy = {
  pageTitle: 'Klavye Kısayolları ve Global Komutlar',
  pageSubtitle:
    'Uygulamanın her yerinden çalışan global kısayollar, G-akoru hızlı gezintisi, canlı tuş testi ve özel tuş atamaları.',
  totalLabel: 'Toplam Kısayol',
  activeLabel: 'Global Aktif',
  customizedLabel: 'Özelleştirilmiş',
  exportJsonLabel: 'JSON Dışa Aktar',
  resetDefaultsLabel: 'Varsayılanlara Sıfırla',
  globalToggleTitle: 'Global Kısayollar Aktif',
  globalToggleDesc: 'Herhangi bir ekrandayken Ctrl/Alt kombinasyonlarıyla anında komut çalıştırın.',
  chordToggleTitle: 'Hızlı Gezinti Akoru (G + Tuş)',
  chordToggleDesc:
    'Metin girişi dışındayken önce G ardından hedef harfe basarak görünüm değiştirin.',
  liveTesterTitle: 'Canlı Tuş Test Alanı',
  stopListeningLabel: 'Dinlemeyi Durdur',
  startListeningLabel: 'Tuş Dinlemeyi Başlat',
  liveTesterHint: 'Bir tuş kombinasyonuna basın; bağlı olduğu komutu ve kapsamını anında görün.',
  noBoundCommandLabel: 'Eşleşen komut yok',
  listeningPrompt: 'Dinleniyor... Bir kısayol tuşlayın',
  autoResolveLabel: 'Otomatik Çöz',
  searchInputPlaceholder: 'Kısayol, işlem veya tuş kombinasyonu ara (ör. Ctrl+K, Kanban, Alt+N)...',
  scopeFilterAria: 'Kapsam filtresi',
  allScopesOption: 'Tüm Kapsamlar',
  colCommand: 'Komut ve Açıklama',
  colScope: 'Kapsam',
  colBinding: 'Tuş Kombinasyonu',
  colAction: 'İşlem',
  systemFixedKeyLabel: 'Sistem sabit tuşu',
  runLabel: 'Çalıştır',
  cancelLabel: 'İptal',
  editLabel: 'Değiştir',
  scopeLabels: {
    all: 'Tümü',
    global: 'Global',
    navigation: 'Gezinti',
    tasks: 'Görevler',
    view: 'Görünüm',
    accessibility: 'Erişilebilirlik',
    notifications: 'Bildirimler',
    settings: 'Ayarlar',
    contextual: 'Bağlamsal',
  },
  configurableDefs: {
    commandPalette: {
      title: 'Komut Paletini Aç / Kapat',
      desc: 'Tüm görevler, kategoriler ve eylemler arasında anında arama yapar.',
      scope: 'global',
    },
    openSettings: {
      title: 'Ayarlar Penceresini Aç / Kapat',
      desc: 'Görünüm, erişilebilirlik, bildirimler ve gizlilik ayarlarını açar.',
      scope: 'global',
    },
    openNotifications: {
      title: 'Bildirim Merkezini Aç / Kapat',
      desc: 'Uygulama içi hatırlatmalar ve bildirim geçmişini görüntüler.',
      scope: 'notifications',
    },
    toggleSidebar: {
      title: 'Kenar Menüyü Daralt / Genişlet',
      desc: 'Masaüstü gezinme menüsünü daraltır veya genişletir.',
      scope: 'global',
    },
    navBack: {
      title: 'Önceki Görünüme Git (Geri)',
      desc: 'Görünüm geçmişinde bir adım geriye döner.',
      scope: 'navigation',
    },
    navForward: {
      title: 'Sonraki Görünüme Git (İleri)',
      desc: 'Görünüm geçmişinde bir adım ileriye gider.',
      scope: 'navigation',
    },
    newTask: {
      desc: 'Hızlı görev ekleme alanına odaklanarak anında yeni görev oluşturur.',
      scope: 'tasks',
    },
    search: {
      desc: 'Kenar çubuğundaki görev arama kutusuna odaklanır.',
      scope: 'global',
    },
    toggleThemeMode: {
      title: 'Açık / Koyu Tema Geçişi',
      desc: 'Aydınlık ve karanlık görünüm modu arasında anında geçiş yapar.',
      scope: 'settings',
    },
    viewList: {
      desc: 'Çalışma alanını klasik dikey görev listesi düzenine geçirir.',
      scope: 'view',
    },
    viewKanban: {
      desc: 'Görevleri öncelik veya durum sütunlarında Kanban panosu olarak gösterir.',
      scope: 'view',
    },
    viewCalendar: {
      desc: 'Görevleri aylık takvim görünümü üzerinde tarihleriyle listeler.',
      scope: 'view',
    },
    reorderUp: {
      title: 'Seçili Görevi Yukarı Taşı',
      desc: 'Manuel sıralamada seçili görevi bir üst sıraya taşır.',
      scope: 'tasks',
    },
    reorderDown: {
      title: 'Seçili Görevi Aşağı Taşı',
      desc: 'Manuel sıralamada seçili görevi bir alt sıraya taşır.',
      scope: 'tasks',
    },
    zoomIn: {
      title: 'Arayüz Ölçeğini Büyüt',
      desc: 'Uygulama genelindeki yazı ve arayüz ölçeğini bir kademe büyütür.',
      scope: 'accessibility',
    },
    zoomOut: {
      title: 'Arayüz Ölçeğini Küçült',
      desc: 'Uygulama genelindeki yazı ve arayüz ölçeğini bir kademe küçültür.',
      scope: 'accessibility',
    },
    zoomReset: {
      title: 'Ölçeği Sıfırla (%100)',
      desc: 'Arayüz ölçeğini varsayılan %100 boyutuna döndürür.',
      scope: 'accessibility',
    },
    toggleHighContrast: {
      title: 'Yüksek Kontrast Modunu Aç / Kapat',
      desc: 'Sınır ve metin kontrastını yüksek görünürlük düzeyine taşır.',
      scope: 'accessibility',
    },
  },
  chordDescs: {
    chordAll: 'Tüm görevler görünümüne hızlıca geçer.',
    chordToday: 'Bugün planlanan görevler görünümüne geçer.',
    chordImportant: 'Önemli olarak işaretlenen görevleri açar.',
    chordCompleted: 'Tamamlanan görevler listesini açar.',
    chordSettings: 'Ayarlar penceresini Görünüm ve Tema sekmesinde açar.',
    chordShortcuts: 'Klavye kısayolları ve tuş testi ekranını açar.',
    chordData: 'Veri, JSON yedekleme ve klasör eşitleme ayarlarını açar.',
    chordTrash: 'Çöp kutusu ve otomatik temizleme ekranını açar.',
  },
  fixedRows: [
    {
      id: 'fixed-esc',
      title: 'Aktif Pencereyi veya Menüyü Kapat',
      desc: 'Ayarlar, komut paleti, bildirim merkezi veya açılır menüyü güvenli biçimde kapatır.',
      scope: 'global',
      tokens: ['Esc'],
    },
    {
      id: 'fixed-arrows',
      title: 'Listede, Menüde veya Palette Gezin',
      desc: 'Görev listesi, komut paleti ve sekmeler arasında sonraki/önceki öğeye geçer.',
      scope: 'contextual',
      tokens: ['↑ / ↓'],
    },
    {
      id: 'fixed-enter',
      title: 'Seçili Öğeyi Aç veya Çalıştır',
      desc: 'Odaklanılan görevi, komutu veya düğmeyi klavye ile tetikler.',
      scope: 'contextual',
      tokens: ['Enter'],
    },
    {
      id: 'fixed-select-all',
      title: 'Görünür Tüm Görevleri Seç',
      desc: 'Aktif listedeki tüm görevleri toplu işlem için seçer.',
      scope: 'contextual',
      tokens: ['Ctrl', 'A'],
    },
    {
      id: 'fixed-clipboard',
      title: 'Görev Kopyala / Kes / Yapıştır',
      desc: 'Seçili görevleri panoya kopyalar, keser veya mevcut görünüme yapıştırır.',
      scope: 'contextual',
      tokens: ['Ctrl', 'C / X / V'],
    },
    {
      id: 'fixed-undo',
      title: 'Son Silme İşlemini Geri Al',
      desc: 'Çöp kutusuna taşınan son görevi anında geri yükler.',
      scope: 'contextual',
      tokens: ['Ctrl', 'Z'],
    },
    {
      id: 'fixed-delete',
      title: 'Seçili Görevi Çöp Kutusuna Taşı',
      desc: 'Seçili görev veya görevleri çöp kutusuna gönderir.',
      scope: 'contextual',
      tokens: ['Delete'],
    },
    {
      id: 'fixed-tab',
      title: 'Odak İleri / Geri',
      desc: 'Açık iletişim kutuları içinde klavye odağıyla gezinir.',
      scope: 'contextual',
      tokens: ['Tab', 'Shift+Tab'],
    },
  ],
};

export const EN_SHORTCUTS_COPY: ShortcutsTabCopy = {
  pageTitle: 'Keyboard Shortcuts & Global Commands',
  pageSubtitle:
    'Global shortcuts available anywhere in the app, G-chord quick navigation, live key tester, and custom bindings.',
  totalLabel: 'Total Shortcuts',
  activeLabel: 'Active',
  customizedLabel: 'Customized',
  exportJsonLabel: 'Export JSON',
  resetDefaultsLabel: 'Reset Defaults',
  globalToggleTitle: 'Global Shortcuts Enabled',
  globalToggleDesc: 'Run commands immediately with Ctrl/Alt combinations from any view.',
  chordToggleTitle: 'Quick Navigation Chords (G + Key)',
  chordToggleDesc: 'Press G followed by a target key outside text inputs to jump views.',
  liveTesterTitle: 'Live Key Tester',
  stopListeningLabel: 'Stop Listening',
  startListeningLabel: 'Start Listening',
  liveTesterHint: 'Press any key combination to immediately inspect its bound command and scope.',
  noBoundCommandLabel: 'No bound command',
  listeningPrompt: 'Listening... Press any shortcut',
  autoResolveLabel: 'Auto Resolve',
  searchInputPlaceholder: 'Search shortcut, action, or key combination (e.g. Ctrl+K, Kanban)...',
  scopeFilterAria: 'Scope filter',
  allScopesOption: 'All Scopes',
  colCommand: 'Command & Description',
  colScope: 'Scope',
  colBinding: 'Key Binding',
  colAction: 'Action',
  systemFixedKeyLabel: 'System fixed key',
  runLabel: 'Run',
  cancelLabel: 'Cancel',
  editLabel: 'Edit',
  scopeLabels: {
    all: 'All',
    global: 'Global',
    navigation: 'Navigation',
    tasks: 'Tasks',
    view: 'View',
    accessibility: 'Accessibility',
    notifications: 'Notifications',
    settings: 'Settings',
    contextual: 'Contextual',
  },
  configurableDefs: {
    commandPalette: {
      title: 'Open / Close Command Palette',
      desc: 'Instantly search across all tasks, categories, and commands.',
      scope: 'global',
    },
    openSettings: {
      title: 'Open / Close Settings Popup',
      desc: 'Open appearance, accessibility, notification, and privacy settings.',
      scope: 'global',
    },
    openNotifications: {
      title: 'Open / Close Notification Center',
      desc: 'View in-app reminders and notification history.',
      scope: 'notifications',
    },
    toggleSidebar: {
      title: 'Toggle Left Sidebar',
      desc: 'Collapse or expand the left navigation sidebar.',
      scope: 'global',
    },
    navBack: {
      title: 'Navigate Back',
      desc: 'Step backward in workspace view history.',
      scope: 'navigation',
    },
    navForward: {
      title: 'Navigate Forward',
      desc: 'Step forward in workspace view history.',
      scope: 'navigation',
    },
    newTask: {
      desc: 'Focus the Quick Add bar to create a task immediately.',
      scope: 'tasks',
    },
    search: {
      desc: 'Focus the sidebar task search field.',
      scope: 'global',
    },
    toggleThemeMode: {
      title: 'Toggle Light / Dark Theme',
      desc: 'Instantly switch between light and dark theme modes.',
      scope: 'settings',
    },
    viewList: {
      desc: 'Switch workspace to the standard vertical task list.',
      scope: 'view',
    },
    viewKanban: {
      desc: 'Display tasks in a Kanban board grouped by priority or status.',
      scope: 'view',
    },
    viewCalendar: {
      desc: 'View scheduled tasks across the monthly calendar planner.',
      scope: 'view',
    },
    reorderUp: {
      title: 'Move Selected Task Up',
      desc: 'Move the selected task up one slot in manual order.',
      scope: 'tasks',
    },
    reorderDown: {
      title: 'Move Selected Task Down',
      desc: 'Move the selected task down one slot in manual order.',
      scope: 'tasks',
    },
    zoomIn: {
      title: 'Zoom In Interface',
      desc: 'Increase application interface zoom by one preset step.',
      scope: 'accessibility',
    },
    zoomOut: {
      title: 'Zoom Out Interface',
      desc: 'Decrease application interface zoom by one preset step.',
      scope: 'accessibility',
    },
    zoomReset: {
      title: 'Reset Zoom (100%)',
      desc: 'Reset interface zoom back to 100%.',
      scope: 'accessibility',
    },
    toggleHighContrast: {
      title: 'Toggle High Contrast Mode',
      desc: 'Boost border and text contrast for enhanced readability.',
      scope: 'accessibility',
    },
  },
  chordDescs: {
    chordAll: 'Jump to All Tasks view.',
    chordToday: 'Jump to Today view.',
    chordImportant: 'Jump to Important tasks view.',
    chordCompleted: 'Jump to Completed tasks view.',
    chordSettings: 'Open Settings popup on Appearance & Theme.',
    chordShortcuts: 'Open Keyboard Shortcuts and Live Key Tester.',
    chordData: 'Open Data, JSON Backup & Folder Sync settings.',
    chordTrash: 'Open Trash and retention policy settings.',
  },
  fixedRows: [
    {
      id: 'fixed-esc',
      title: 'Close Active Modal or Menu',
      desc: 'Safely close settings, command palette, notification center, or popups.',
      scope: 'global',
      tokens: ['Esc'],
    },
    {
      id: 'fixed-arrows',
      title: 'Navigate Lists & Menus',
      desc: 'Move between items in task lists, command palette, and tab strips.',
      scope: 'contextual',
      tokens: ['↑ / ↓'],
    },
    {
      id: 'fixed-enter',
      title: 'Open or Run Focused Item',
      desc: 'Activate the currently focused task, command, or button.',
      scope: 'contextual',
      tokens: ['Enter'],
    },
    {
      id: 'fixed-select-all',
      title: 'Select All Visible Tasks',
      desc: 'Select all visible tasks for bulk actions.',
      scope: 'contextual',
      tokens: ['Ctrl', 'A'],
    },
    {
      id: 'fixed-clipboard',
      title: 'Copy / Cut / Paste Tasks',
      desc: 'Copy, cut, or paste selected tasks across views.',
      scope: 'contextual',
      tokens: ['Ctrl', 'C / X / V'],
    },
    {
      id: 'fixed-undo',
      title: 'Undo Last Delete',
      desc: 'Restore the most recently soft-deleted task.',
      scope: 'contextual',
      tokens: ['Ctrl', 'Z'],
    },
    {
      id: 'fixed-delete',
      title: 'Move Selected Task to Trash',
      desc: 'Move the selected task(s) into Trash.',
      scope: 'contextual',
      tokens: ['Delete'],
    },
    {
      id: 'fixed-tab',
      title: 'Focus Next / Previous Control',
      desc: 'Cycle keyboard focus safely across interactive controls.',
      scope: 'contextual',
      tokens: ['Tab', 'Shift+Tab'],
    },
  ],
};

let aboutBundleResolver: ((lang: string) => AboutTabCopy | undefined) | null = null;
let shortcutsBundleResolver: ((lang: string) => ShortcutsTabCopy | undefined) | null = null;

export function registerAboutAndShortcutsResolvers(
  aboutResolver: (lang: string) => AboutTabCopy | undefined,
  shortcutsResolver: (lang: string) => ShortcutsTabCopy | undefined,
): void {
  aboutBundleResolver = aboutResolver;
  shortcutsBundleResolver = shortcutsResolver;
}

export function getAboutTabCopy(lang: string): AboutTabCopy {
  if (lang === 'tr') return TR_ABOUT_COPY;
  if (lang === 'en') return EN_ABOUT_COPY;
  return aboutBundleResolver?.(lang) ?? EN_ABOUT_COPY;
}

export function getShortcutsTabCopy(lang: string): ShortcutsTabCopy {
  if (lang === 'tr') return TR_SHORTCUTS_COPY;
  if (lang === 'en') return EN_SHORTCUTS_COPY;
  return shortcutsBundleResolver?.(lang) ?? EN_SHORTCUTS_COPY;
}
