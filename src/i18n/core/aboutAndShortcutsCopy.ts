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

export const EMPTY_ABOUT_COPY: AboutTabCopy = new Proxy(
  {
    corporateEmailDescs: {} as Record<string, string>,
    liveLegalLinkTitles: {} as Record<string, string>,
  } as AboutTabCopy,
  {
    get(target, prop) {
      if (prop in target) return target[prop as keyof AboutTabCopy];
      return typeof prop === 'string' ? '' : undefined;
    },
  },
);

const EMPTY_SCOPE_LABELS = new Proxy({} as Record<ShortcutsScopeFilter, string>, {
  get(_target, prop) {
    return typeof prop === 'string' ? '' : undefined;
  },
});

const EMPTY_CONFIGURABLE_DEFS = new Proxy({} as ShortcutsTabCopy['configurableDefs'], {
  get(_target, prop) {
    return typeof prop === 'string' ? { desc: '', scope: 'global' as ShortcutScope } : undefined;
  },
});

const EMPTY_CHORD_DESCS = new Proxy({} as Record<ChordActionId, string>, {
  get(_target, prop) {
    return typeof prop === 'string' ? '' : undefined;
  },
});

export const EMPTY_SHORTCUTS_COPY: ShortcutsTabCopy = new Proxy(
  {
    scopeLabels: EMPTY_SCOPE_LABELS,
    configurableDefs: EMPTY_CONFIGURABLE_DEFS,
    chordDescs: EMPTY_CHORD_DESCS,
    fixedRows: [],
  } as unknown as ShortcutsTabCopy,
  {
    get(target, prop) {
      if (prop in target) return target[prop as keyof ShortcutsTabCopy];
      return typeof prop === 'string' ? '' : undefined;
    },
  },
);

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
  return aboutBundleResolver?.(lang) ?? EMPTY_ABOUT_COPY;
}

export function getShortcutsTabCopy(lang: string): ShortcutsTabCopy {
  return shortcutsBundleResolver?.(lang) ?? EMPTY_SHORTCUTS_COPY;
}
