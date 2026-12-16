import type { LanguageCode } from '../languages';

export interface AiCopyDictionary {
  tabLabel: string;
  pageTitle: string;
  pageSubtitle: string;
  setupButton: string;
  switchPackageButton: string;
  installButton: string;
  confirmInstallTitle: string;
  confirmInstallButton: string;
  cancelButton: string;
  pauseButton: string;
  resumeButton: string;
  repairButton: string;
  redetectHardwareButton: string;
  recommendedBadge: string;
  activeBadge: string;
  statusNotInstalled: string;
  statusReady: string;
  statusRepairNeeded: string;
  statusCustomProvider: string;
  offlineReadyNote: string;
  packagesSectionTitle: string;
  packagesSectionDesc: string;
  packageP01Name: string;
  packageP01Desc: string;
  packageP02Name: string;
  packageP02Desc: string;
  packageP03Name: string;
  packageP03Desc: string;
  packageP04Name: string;
  packageP04Desc: string;
  packageSwitchNote: string;
  compatCompatible: string;
  compatPerformanceRisk: string;
  compatTemporaryBlock: string;
  compatLimitedFeature: string;
  compatUnverified: string;
  compatIncompatible: string;
  modelsReadOnlyTitle: string;
  modelsReadOnlyHint: string;
  incrementalDownloadLabel: string;
  reusedAssetsLabel: string;
  totalDiskLabel: string;
  tempDiskLabel: string;
  peakRamLabel: string;
  equivalentNotice: string;
  performanceRiskAck: string;
  capTaskAssist: string;
  capVoiceGeneral: string;
  capVoiceSpecialist: string;
  capSemanticSearch: string;
  advancedSettingsTitle: string;
  advancedSettingsHint: string;
  hardwareProfileTitle: string;
  hardwareDetectedAtLabel: string;
  internalProfileReadOnlyLabel: string;
  computePrefLabel: string;
  computeAuto: string;
  computeCpuOnly: string;
  computeGpuPreferred: string;
  storageTitle: string;
  cleanupUnusedButton: string;
  uninstallManagedButton: string;
  exportDiagnosticsButton: string;
  copiedDiagnosticsToast: string;
  modeManagedTitle: string;
  modeCustomTitle: string;
  returnToManagedButton: string;
  ollamaUrlLabel: string;
  ollamaConnectButton: string;
  ollamaRemoteConsentLabel: string;
  ollamaBlockCloudLabel: string;
  ollamaNoAsrNotice: string;
  ollamaTaskModelLabel: string;
  ollamaEmbedModelLabel: string;
  ollamaHealthTestButton: string;
  ollamaConnectedLabel: string;
  ollamaDisconnectedLabel: string;
  quickAddMicTitle: string;
  quickAddMicListening: string;
  quickAddAiParseTitle: string;
  aiDraftPreviewTitle: string;
  aiApplyDraftButton: string;
  aiSuggestSubtasksButton: string;
  aiApplySubtasksButton: string;
  aiDailyBriefTitle: string;
  aiDailyBriefAction: string;
  semanticMatchBadge: string;
  aiNotInstalledPrompt: string;
  openAiSettingsButton: string;
}

const EN_AI_COPY: AiCopyDictionary = {
  tabLabel: 'Local AI',
  pageTitle: 'Local AI',
  pageSubtitle:
    'Private, offline-first task planning, 21-language voice dictation, and semantic search running strictly on your computer.',
  setupButton: 'Set up AI',
  switchPackageButton: 'Switch package',
  installButton: 'Install',
  confirmInstallTitle: 'Confirm AI package installation',
  confirmInstallButton: 'Confirm and install',
  cancelButton: 'Cancel',
  pauseButton: 'Pause',
  resumeButton: 'Resume',
  repairButton: 'Repair missing files',
  redetectHardwareButton: 'Re-detect hardware',
  recommendedBadge: 'Recommended',
  activeBadge: 'Active',
  statusNotInstalled: 'Local AI is not installed yet. Core task features work without AI.',
  statusReady: 'AI is ready. You can use supported features completely offline.',
  statusRepairNeeded: 'Some AI files are missing or damaged. Repair restores only missing assets.',
  statusCustomProvider: 'Connected to your own local Ollama models.',
  offlineReadyNote: 'Models matched for your device run 100% locally with zero cloud fees.',
  packagesSectionTitle: 'AI Packages',
  packagesSectionDesc:
    'Choose a package policy. Agendamea automatically selects verified models and runtime settings for your hardware.',
  packageP01Name: 'Light',
  packageP01Desc: 'Lowest memory, disk, and latency footprint while keeping essential quality.',
  packageP02Name: 'Balanced',
  packageP02Desc: 'Best everyday balance between fast responses and accurate multilingual output.',
  packageP03Name: 'Powerful',
  packageP03Desc: 'Prioritizes higher output quality with moderate extra memory and time.',
  packageP04Name: 'Maximum',
  packageP04Desc: 'Highest verified task quality safely achievable on this computer.',
  packageSwitchNote:
    'Different AI packages may include different models. Switching packages may require downloading additional models that are not yet on your device.',
  compatCompatible: 'Compatible',
  compatPerformanceRisk: 'Performance risk',
  compatTemporaryBlock: 'Temporary block',
  compatLimitedFeature: 'Limited features',
  compatUnverified: 'Unverified',
  compatIncompatible: 'Incompatible',
  modelsReadOnlyTitle: 'Included verified models (read-only)',
  modelsReadOnlyHint:
    'Managed package composition is verified automatically and cannot be altered.',
  incrementalDownloadLabel: 'New download',
  reusedAssetsLabel: 'Already on device',
  totalDiskLabel: 'Total storage',
  tempDiskLabel: 'Temporary space needed',
  peakRamLabel: 'Peak memory',
  equivalentNotice:
    'On this device this package resolves to the same verified models and runtime settings as',
  performanceRiskAck:
    'I understand this package may run slower on my current hardware and want to install it anyway.',
  capTaskAssist: 'Smart Task & Subtask Planning (21 languages)',
  capVoiceGeneral: 'Offline Voice Dictation (Whisper Large-v3-Turbo)',
  capVoiceSpecialist: 'African & Global Specialist Voice (Amharic, Swahili, Afrikaans)',
  capSemanticSearch: 'Semantic Task Search (Ctrl+K)',
  advancedSettingsTitle: 'Advanced settings',
  advancedSettingsHint: 'Hardware diagnostics, compute limits, storage cleanup, and Ollama mode.',
  hardwareProfileTitle: 'Recorded Hardware Profile',
  hardwareDetectedAtLabel: 'Last detected',
  internalProfileReadOnlyLabel: 'Internal reference profile (read-only)',
  computePrefLabel: 'Compute preference',
  computeAuto: 'Automatic',
  computeCpuOnly: 'CPU only',
  computeGpuPreferred: 'Prefer GPU',
  storageTitle: 'Model Storage & Maintenance',
  cleanupUnusedButton: 'Clean unused models',
  uninstallManagedButton: 'Remove managed package',
  exportDiagnosticsButton: 'Copy redacted diagnostics',
  copiedDiagnosticsToast: 'Redacted AI diagnostic report copied.',
  modeManagedTitle: 'Mode A: Managed Packages',
  modeCustomTitle: 'Mode B: My Own Local Models (Ollama)',
  returnToManagedButton: 'Return to managed packages',
  ollamaUrlLabel: 'Local Ollama URL',
  ollamaConnectButton: 'Test & discover models',
  ollamaRemoteConsentLabel: 'Allow non-local HTTPS server (requires explicit consent)',
  ollamaBlockCloudLabel: 'Block cloud-proxied models in local-only mode',
  ollamaNoAsrNotice:
    'Ollama does not provide local audio dictation. Voice capture uses managed offline Whisper / Omnilingual ASR when installed.',
  ollamaTaskModelLabel: 'Task Assistant model (verified chat capability)',
  ollamaEmbedModelLabel: 'Semantic Search model (verified embedding capability)',
  ollamaHealthTestButton: 'Run health test',
  ollamaConnectedLabel: 'Connected',
  ollamaDisconnectedLabel: 'Not connected',
  quickAddMicTitle: 'Offline voice dictation',
  quickAddMicListening: 'Listening... click to stop',
  quickAddAiParseTitle: 'Smart parse with local AI',
  aiDraftPreviewTitle: 'Local AI Task Preview',
  aiApplyDraftButton: 'Add task',
  aiSuggestSubtasksButton: 'Suggest subtasks (AI)',
  aiApplySubtasksButton: 'Add selected subtasks',
  aiDailyBriefTitle: 'Daily AI Focus Brief',
  aiDailyBriefAction: 'Generate offline daily focus brief',
  semanticMatchBadge: 'Semantic',
  aiNotInstalledPrompt: 'Set up Local AI in Settings to use offline voice and smart task planning.',
  openAiSettingsButton: 'Set up AI',
};

const TR_AI_COPY: AiCopyDictionary = {
  tabLabel: 'Yerel Yapay Zekâ',
  pageTitle: 'Yerel Yapay Zekâ',
  pageSubtitle:
    'Tamamen bilgisayarınızda çalışan, gizli ve çevrimdışı görev planlama, 21 dilde sesli dikte ve anlamsal arama.',
  setupButton: 'Yapay zekâyı kur',
  switchPackageButton: 'Paketi değiştir',
  installButton: 'Yükle',
  confirmInstallTitle: 'Yapay zekâ paketi kurulumunu onayla',
  confirmInstallButton: 'Onayla ve Yükle',
  cancelButton: 'İptal',
  pauseButton: 'Duraklat',
  resumeButton: 'Devam Et',
  repairButton: 'Eksik dosyaları onar',
  redetectHardwareButton: 'Donanımı yeniden tespit et',
  recommendedBadge: 'Önerilen',
  activeBadge: 'Aktif',
  statusNotInstalled:
    'Yerel yapay zekâ henüz kurulmadı. Tüm temel görev özellikleri yapay zekâ olmadan çalışır.',
  statusReady:
    'Yapay zekâ hazır. Desteklenen özellikleri internet bağlantısı olmadan kullanabilirsiniz.',
  statusRepairNeeded:
    'Bazı yapay zekâ dosyaları eksik veya bozuk. Onarım yalnızca eksik varlıkları geri yükler.',
  statusCustomProvider: 'Kendi yerel Ollama modellerinize bağlı.',
  offlineReadyNote: 'Cihazınıza uygun belirlenen modeller %100 yerelde ve sıfır ücretle çalışır.',
  packagesSectionTitle: 'Yapay Zekâ Paketleri',
  packagesSectionDesc:
    'Kaynak ve kalite tercihinizi seçin. Agendamea cihazınıza uygun doğrulanmış modelleri otomatik belirler.',
  packageP01Name: 'Hafif',
  packageP01Desc: 'Asgari yeterli kaliteyi koruyarak en düşük bellek, disk ve gecikmeyi sunar.',
  packageP02Name: 'Dengeli',
  packageP02Desc: 'Günlük hız ile çok dilli çıktı kalitesi arasında en iyi dengeyi kurar.',
  packageP03Name: 'Güçlü',
  packageP03Desc: 'Kabul edilebilir ek bellek ve süreyle çıktı kalitesine öncelik verir.',
  packageP04Name: 'Maksimum',
  packageP04Desc:
    'Güvenli sınırlar içinde cihazınızda ulaşılabilir en yüksek görev kalitesini hedefler.',
  packageSwitchNote:
    'Farklı yapay zekâ paketleri farklı modeller içerebilir. Paket değiştirdiğinizde cihazınızda bulunmayan modellerin ayrıca indirilmesi gerekebilir.',
  compatCompatible: 'Uyumlu',
  compatPerformanceRisk: 'Performans riski',
  compatTemporaryBlock: 'Geçici engel',
  compatLimitedFeature: 'Sınırlı özellik',
  compatUnverified: 'Doğrulanmadı',
  compatIncompatible: 'Uyumsuz',
  modelsReadOnlyTitle: 'Paketteki doğrulanmış modeller (salt okunur)',
  modelsReadOnlyHint:
    'Yönetilen paket bileşimi sistem tarafından doğrulanır ve tek tek değiştirilemez.',
  incrementalDownloadLabel: 'Ek indirme boyutu',
  reusedAssetsLabel: 'Cihazda zaten mevcut',
  totalDiskLabel: 'Toplam kurulum boyutu',
  tempDiskLabel: 'Gerekli geçici boş alan',
  peakRamLabel: 'Tepe bellek',
  equivalentNotice:
    'Bu cihazda bu paket şu paketle aynı doğrulanmış modelleri ve ayarları kullanıyor:',
  performanceRiskAck:
    'Bu paketin cihazımda daha yavaş çalışabileceğini anlıyorum ve yine de yüklemek istiyorum.',
  capTaskAssist: 'Akıllı Görev ve Alt Görev Planlama (21 dil)',
  capVoiceGeneral: 'Çevrimdışı Sesli Dikte (Whisper Large-v3-Turbo)',
  capVoiceSpecialist: 'Afrika ve Küresel Uzman Dikte (Amharca, Svahili, Afrikaans)',
  capSemanticSearch: 'Anlamsal Görev Arama (Ctrl+K)',
  advancedSettingsTitle: 'Gelişmiş ayarlar',
  advancedSettingsHint:
    'Donanım ayrıntıları, çalışma sınırları, depolama temizliği ve Ollama modu.',
  hardwareProfileTitle: 'Kayıtlı Donanım Profili',
  hardwareDetectedAtLabel: 'Son tespit',
  internalProfileReadOnlyLabel: 'Dahili referans profili (salt okunur)',
  computePrefLabel: 'Donanım tercihi',
  computeAuto: 'Otomatik',
  computeCpuOnly: 'Yalnızca CPU',
  computeGpuPreferred: 'GPU öncelikli',
  storageTitle: 'Model Depolama ve Bakım',
  cleanupUnusedButton: 'Kullanılmayan modelleri temizle',
  uninstallManagedButton: 'Yönetilen paketi kaldır',
  exportDiagnosticsButton: 'Maskelenmiş tanılama raporunu kopyala',
  copiedDiagnosticsToast: 'Hassas verilerden arındırılmış yapay zekâ tanılama raporu kopyalandı.',
  modeManagedTitle: 'Mod A: Hazır Paketler',
  modeCustomTitle: 'Mod B: Kendi Modellerim (Ollama)',
  returnToManagedButton: 'Hazır paketlere dön',
  ollamaUrlLabel: 'Yerel Ollama Adresi',
  ollamaConnectButton: 'Bağlantıyı test et ve modelleri listele',
  ollamaRemoteConsentLabel: 'Uzak HTTPS sunucusuna izin ver (açık veri aktarımı onayı)',
  ollamaBlockCloudLabel: 'Yerel modda bulut yönlendirmeli modelleri engelle',
  ollamaNoAsrNotice:
    'Ollama yerel ses diktesi desteklemez. Sesli görev kaydı kuruluysa yönetilen çevrimdışı Whisper / Omnilingual ASR motorunu kullanır.',
  ollamaTaskModelLabel: 'Görev Asistanı modeli (doğrulanmış sohbet yeteneği)',
  ollamaEmbedModelLabel: 'Anlamsal Arama modeli (doğrulanmış embedding yeteneği)',
  ollamaHealthTestButton: 'Sağlık testi yap',
  ollamaConnectedLabel: 'Bağlı',
  ollamaDisconnectedLabel: 'Bağlı değil',
  quickAddMicTitle: 'Çevrimdışı sesli dikte',
  quickAddMicListening: 'Dinleniyor... durdurmak için tıklayın',
  quickAddAiParseTitle: 'Yerel yapay zekâ ile akıllı ayrıştır',
  aiDraftPreviewTitle: 'Yerel Yapay Zekâ Görev Önizlemesi',
  aiApplyDraftButton: 'Görevi ekle',
  aiSuggestSubtasksButton: 'Alt görev öner (AI)',
  aiApplySubtasksButton: 'Seçilen alt görevleri ekle',
  aiDailyBriefTitle: 'Günlük Yapay Zekâ Odak Özeti',
  aiDailyBriefAction: 'Çevrimdışı günlük odak özeti oluştur',
  semanticMatchBadge: 'Anlamsal',
  aiNotInstalledPrompt:
    'Çevrimdışı sesli dikte ve akıllı görev planlama için Ayarlar üzerinden Yerel Yapay Zekâyı kurun.',
  openAiSettingsButton: 'Yapay zekâyı kur',
};

/** Compact native localization overrides for the remaining 19 global languages (all 21 covered). */
const GLOBAL_AI_OVERRIDES: Partial<Record<LanguageCode, Partial<AiCopyDictionary>>> = {
  de: {
    tabLabel: 'Lokale KI',
    pageTitle: 'Lokale KI',
    setupButton: 'KI einrichten',
    installButton: 'Installieren',
    recommendedBadge: 'Empfohlen',
    activeBadge: 'Aktiv',
    packageP01Name: 'Leicht',
    packageP02Name: 'Ausgewogen',
    packageP03Name: 'Stark',
    packageP04Name: 'Maximum',
    packageSwitchNote:
      'Verschiedene KI-Pakete können unterschiedliche Modelle enthalten. Beim Wechseln müssen fehlende Modelle möglicherweise zusätzlich heruntergeladen werden.',
    advancedSettingsTitle: 'Erweiterte Einstellungen',
    redetectHardwareButton: 'Hardware neu erkennen',
    semanticMatchBadge: 'Semantisch',
  },
  fr: {
    tabLabel: 'IA locale',
    pageTitle: 'IA locale',
    setupButton: 'Configurer l’IA',
    installButton: 'Installer',
    recommendedBadge: 'Recommandé',
    activeBadge: 'Actif',
    packageP01Name: 'Léger',
    packageP02Name: 'Équilibré',
    packageP03Name: 'Puissant',
    packageP04Name: 'Maximum',
    packageSwitchNote:
      'Différents packs d’IA peuvent inclure des modèles différents. Changer de pack peut nécessiter le téléchargement de modèles manquants.',
    advancedSettingsTitle: 'Paramètres avancés',
    redetectHardwareButton: 'Redétecter le matériel',
    semanticMatchBadge: 'Sémantique',
  },
  es: {
    tabLabel: 'IA local',
    pageTitle: 'IA local',
    setupButton: 'Configurar IA',
    installButton: 'Instalar',
    recommendedBadge: 'Recomendado',
    activeBadge: 'Activo',
    packageP01Name: 'Ligero',
    packageP02Name: 'Equilibrado',
    packageP03Name: 'Potente',
    packageP04Name: 'Máximo',
    packageSwitchNote:
      'Los distintos paquetes de IA pueden incluir modelos diferentes. Al cambiar de paquete puede ser necesario descargar modelos adicionales.',
    advancedSettingsTitle: 'Configuración avanzada',
    redetectHardwareButton: 'Volver a detectar hardware',
    semanticMatchBadge: 'Semántica',
  },
  it: {
    tabLabel: 'IA locale',
    pageTitle: 'IA locale',
    setupButton: 'Configura IA',
    installButton: 'Installa',
    recommendedBadge: 'Consigliato',
    activeBadge: 'Attivo',
    packageP01Name: 'Leggero',
    packageP02Name: 'Bilanciato',
    packageP03Name: 'Potente',
    packageP04Name: 'Massimo',
    packageSwitchNote:
      'Pacchetti IA diversi possono includere modelli diversi. Cambiare pacchetto può richiedere il download di modelli aggiuntivi.',
    advancedSettingsTitle: 'Impostazioni avanzate',
    semanticMatchBadge: 'Semantica',
  },
  pt: {
    tabLabel: 'IA local',
    pageTitle: 'IA local',
    setupButton: 'Configurar IA',
    installButton: 'Instalar',
    recommendedBadge: 'Recomendado',
    activeBadge: 'Ativo',
    packageP01Name: 'Leve',
    packageP02Name: 'Equilibrado',
    packageP03Name: 'Potente',
    packageP04Name: 'Máximo',
    packageSwitchNote:
      'Diferentes pacotes de IA podem conter modelos diferentes. Alterar o pacote pode exigir o download de modelos em falta.',
    advancedSettingsTitle: 'Definições avançadas',
    semanticMatchBadge: 'Semântica',
  },
  'pt-BR': {
    tabLabel: 'IA local',
    pageTitle: 'IA local',
    setupButton: 'Configurar IA',
    installButton: 'Instalar',
    recommendedBadge: 'Recomendado',
    activeBadge: 'Ativo',
    packageP01Name: 'Leve',
    packageP02Name: 'Equilibrado',
    packageP03Name: 'Potente',
    packageP04Name: 'Máximo',
    packageSwitchNote:
      'Diferentes pacotes de IA podem incluir modelos diferentes. Trocar de pacote pode exigir o download de modelos adicionais.',
    advancedSettingsTitle: 'Configurações avançadas',
    semanticMatchBadge: 'Semântica',
  },
  nl: {
    tabLabel: 'Lokale AI',
    pageTitle: 'Lokale AI',
    setupButton: 'AI instellen',
    installButton: 'Installeren',
    recommendedBadge: 'Aanbevolen',
    activeBadge: 'Actief',
    packageP01Name: 'Licht',
    packageP02Name: 'Gebalanceerd',
    packageP03Name: 'Krachtig',
    packageP04Name: 'Maximaal',
    advancedSettingsTitle: 'Geavanceerde instellingen',
    semanticMatchBadge: 'Semantisch',
  },
  pl: {
    tabLabel: 'Lokalna AI',
    pageTitle: 'Lokalna AI',
    setupButton: 'Skonfiguruj AI',
    installButton: 'Zainstaluj',
    recommendedBadge: 'Zalecany',
    activeBadge: 'Aktywny',
    packageP01Name: 'Lekki',
    packageP02Name: 'Zrównoważony',
    packageP03Name: 'Wydajny',
    packageP04Name: 'Maksymalny',
    advancedSettingsTitle: 'Ustawienia zaawansowane',
    semanticMatchBadge: 'Semantyczne',
  },
  ru: {
    tabLabel: 'Локальный ИИ',
    pageTitle: 'Локальный ИИ',
    setupButton: 'Настроить ИИ',
    installButton: 'Установить',
    recommendedBadge: 'Рекомендуется',
    activeBadge: 'Активен',
    packageP01Name: 'Лёгкий',
    packageP02Name: 'Сбалансированный',
    packageP03Name: 'Мощный',
    packageP04Name: 'Максимальный',
    packageSwitchNote:
      'Разные пакеты ИИ могут содержать разные модели. При смене пакета может потребоваться загрузка недостающих моделей.',
    advancedSettingsTitle: 'Дополнительные настройки',
    semanticMatchBadge: 'Семантика',
  },
  ar: {
    tabLabel: 'الذكاء الاصطناعي المحلي',
    pageTitle: 'الذكاء الاصطناعي المحلي',
    setupButton: 'إعداد الذكاء الاصطناعي',
    installButton: 'تثبيت',
    recommendedBadge: 'موصى به',
    activeBadge: 'نشط',
    packageP01Name: 'خفيف',
    packageP02Name: 'متوازن',
    packageP03Name: 'قوي',
    packageP04Name: 'أقصى جودة',
    packageSwitchNote:
      'قد تحتوي حزم الذكاء الاصطناعي المختلفة على نماذج مختلفة. قد يتطلب تبديل الحزمة تنزيل نماذج إضافية غير موجودة على جهازك.',
    advancedSettingsTitle: 'إعدادات متقدمة',
    semanticMatchBadge: 'دلالي',
  },
  hi: {
    tabLabel: 'स्थानीय AI',
    pageTitle: 'स्थानीय AI',
    setupButton: 'AI सेटअप करें',
    installButton: 'इंस्टॉल करें',
    recommendedBadge: 'अनुशंसित',
    activeBadge: 'सक्रिय',
    packageP01Name: 'हल्का',
    packageP02Name: 'संतुलित',
    packageP03Name: 'शक्तिशाली',
    packageP04Name: 'अधिकतम',
    advancedSettingsTitle: 'उन्नत सेटिंग्स',
    semanticMatchBadge: 'अर्थगत',
  },
  'zh-CN': {
    tabLabel: '本地 AI',
    pageTitle: '本地 AI',
    setupButton: '设置 AI',
    installButton: '安装',
    recommendedBadge: '推荐',
    activeBadge: '已启用',
    packageP01Name: '轻量',
    packageP02Name: '均衡',
    packageP03Name: '强劲',
    packageP04Name: '极致',
    packageSwitchNote:
      '不同的 AI 套件可能包含不同的模型。切换套件时可能需要额外下载本地尚不存在的模型。',
    advancedSettingsTitle: '高级设置',
    semanticMatchBadge: '语义',
  },
  'zh-TW': {
    tabLabel: '本機 AI',
    pageTitle: '本機 AI',
    setupButton: '設定 AI',
    installButton: '安裝',
    recommendedBadge: '建議',
    activeBadge: '使用中',
    packageP01Name: '輕量',
    packageP02Name: '平衡',
    packageP03Name: '強效',
    packageP04Name: '極致',
    advancedSettingsTitle: '進階設定',
    semanticMatchBadge: '語意',
  },
  ja: {
    tabLabel: 'ローカル AI',
    pageTitle: 'ローカル AI',
    setupButton: 'AI をセットアップ',
    installButton: 'インストール',
    recommendedBadge: 'おすすめ',
    activeBadge: '有効',
    packageP01Name: 'ライト',
    packageP02Name: 'バランス',
    packageP03Name: 'パワフル',
    packageP04Name: 'マックス',
    packageSwitchNote:
      'AI パッケージごとに含まれるモデルが異なる場合があります。パッケージを切り替えると、未保存のモデルを追加ダウンロードする必要があります。',
    advancedSettingsTitle: '詳細設定',
    semanticMatchBadge: 'セマンティック',
  },
  ko: {
    tabLabel: '로컬 AI',
    pageTitle: '로컬 AI',
    setupButton: 'AI 설정',
    installButton: '설치',
    recommendedBadge: '권장',
    activeBadge: '활성',
    packageP01Name: '가볍게',
    packageP02Name: '균형',
    packageP03Name: '강력',
    packageP04Name: '최대',
    advancedSettingsTitle: '고급 설정',
    semanticMatchBadge: '의미 검색',
  },
  id: {
    tabLabel: 'AI Lokal',
    pageTitle: 'AI Lokal',
    setupButton: 'Siapkan AI',
    installButton: 'Pasang',
    recommendedBadge: 'Disarankan',
    activeBadge: 'Aktif',
    packageP01Name: 'Ringan',
    packageP02Name: 'Seimbang',
    packageP03Name: 'Kuat',
    packageP04Name: 'Maksimum',
    advancedSettingsTitle: 'Pengaturan lanjutan',
    semanticMatchBadge: 'Semantik',
  },
  sw: {
    tabLabel: 'AI ya Kifaa',
    pageTitle: 'AI ya Kifaa',
    setupButton: 'Weka AI',
    installButton: 'Sakinisha',
    recommendedBadge: 'Inapendekezwa',
    activeBadge: 'Inatumika',
    packageP01Name: 'Nyepesi',
    packageP02Name: 'Wastani',
    packageP03Name: 'Yenye Nguvu',
    packageP04Name: 'Upeo',
    packageSwitchNote:
      'Vifurushi tofauti vya AI vinaweza kuwa na miundo tofauti. Kubadilisha kifurushi kunaweza kuhitaji kupakua miundo mingine.',
    advancedSettingsTitle: 'Mipangilio ya juu',
    semanticMatchBadge: 'Kimaana',
  },
  af: {
    tabLabel: 'Plaaslike KI',
    pageTitle: 'Plaaslike KI',
    setupButton: 'Stel KI op',
    installButton: 'Installeer',
    recommendedBadge: 'Aanbeveel',
    activeBadge: 'Aktief',
    packageP01Name: 'Lig',
    packageP02Name: 'Gebalanseerd',
    packageP03Name: 'Kragtig',
    packageP04Name: 'Maksimum',
    packageSwitchNote:
      'Verskillende KI-pakkette kan verskillende modelle bevat. As jy van pakket wissel, moet ontbrekende modelle moontlik afgelaai word.',
    advancedSettingsTitle: 'Gevorderde instellings',
    semanticMatchBadge: 'Semanties',
  },
  am: {
    tabLabel: 'የአካባቢ AI',
    pageTitle: 'የአካባቢ AI',
    setupButton: 'AI አዘጋጅ',
    installButton: 'ጫን',
    recommendedBadge: 'የሚመከር',
    activeBadge: 'ንቁ',
    packageP01Name: 'ቀላል',
    packageP02Name: 'ሚዛናዊ',
    packageP03Name: 'ኃይለኛ',
    packageP04Name: 'ከፍተኛ',
    packageSwitchNote: 'የተለያዩ የAI ጥቅሎች የተለያዩ ሞዴሎችን ሊይዙ ይችላሉ። ጥቅል ሲቀይሩ የሌሉ ሞዴሎችን መጫን ሊያስፈልግ ይችላል።',
    advancedSettingsTitle: 'የላቁ ቅንብሮች',
    semanticMatchBadge: 'ትርጉም',
  },
};

export function getAiCopy(lang: LanguageCode): AiCopyDictionary {
  if (lang === 'tr') return TR_AI_COPY;
  if (lang === 'en') return EN_AI_COPY;
  const ov = GLOBAL_AI_OVERRIDES[lang];
  return ov ? { ...EN_AI_COPY, ...ov } : EN_AI_COPY;
}
