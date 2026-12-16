import type {
  AiCapabilityId,
  AiInstallProgressEvent,
  AiResolvedCapabilityBinding,
} from '../../types/ai';
import type { LanguageCode } from '../languages';

export interface AiCopyDictionary {
  tabLabel: string;
  pageTitle: string;
  pageSubtitle: string;
  setupButton: string;
  switchPackageButton: string;
  installButton: string;
  reverifyButton: string;
  confirmInstallTitle: string;
  selectedPackageLabel: string;
  confirmInstallButton: string;
  uninstallConfirmTitle: string;
  uninstallConfirmDesc: string;
  uninstallConfirmButton: string;
  whatCanAiDoButton: string;
  infoModalTitle: string;
  infoModalSubtitle: string;
  infoWhereLabel: string;
  infoExampleLabel: string;
  infoDictationTitle: string;
  infoDictationWhere: string;
  infoDictationDesc: string;
  infoDictationExample: string;
  infoSmartParseTitle: string;
  infoSmartParseWhere: string;
  infoSmartParseDesc: string;
  infoSmartParseExample: string;
  infoSubtasksTitle: string;
  infoSubtasksWhere: string;
  infoSubtasksDesc: string;
  infoSubtasksExample: string;
  infoDailyBriefTitle: string;
  infoDailyBriefWhere: string;
  infoDailyBriefDesc: string;
  infoDailyBriefExample: string;
  infoSemanticTitle: string;
  infoSemanticWhere: string;
  infoSemanticDesc: string;
  infoSemanticExample: string;
  infoPrivacyNote: string;
  infoGotItButton: string;
  cancelButton: string;
  pauseButton: string;
  resumeButton: string;
  repairButton: string;
  redetectHardwareButton: string;
  redetectingHardwareButton: string;
  hardwareRedetectedNotice: string;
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
  modelsListToggleLabel: string;
  modelsCountUnit: string;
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
  coverageQwen35: string;
  coverageQwen35Flagship: string;
  coverageGemma4: string;
  coverageWhisperCompact: string;
  coverageWhisperTurbo: string;
  coverageWhisperTurboQ8: string;
  coverageOmnilingual: string;
  coverageEmbeddingQ8: string;
  coverageEmbeddingF16: string;
  reasonAllVerified: string;
  reasonPerformanceRisk: string;
  reasonDirNotWritable: string;
  reasonDiskInsufficient: string;
  reasonOptionalOmitted: string;
  reasonIncompatible: string;
  warningLowFreeRam: string;
  limitationCompact: string;
  limitationEveryday: string;
  limitationTextOnly: string;
  limitationGpuFaster: string;
  limitationHighRam: string;
  limitationVoiceAfrican: string;
  limitationVoiceShortMemo: string;
  limitationReindexEmbed: string;
  limitationUseLighter: string;
  stageIdle: string;
  stagePreparing: string;
  stageDownloading: string;
  stagePaused: string;
  stageVerifying: string;
  stageInstalling: string;
  stageTesting: string;
  stageReady: string;
  stageCancelled: string;
  stageError: string;
  advancedSettingsTitle: string;
  advancedSettingsHint: string;
  hardwareProfileTitle: string;
  hardwareCpuLabel: string;
  hardwareRamLabel: string;
  hardwareGpuLabel: string;
  hardwareCpuOnlyValue: string;
  hardwareCoresShort: string;
  hardwareThreadsShort: string;
  hardwareDetectedAtLabel: string;
  hardwareTriggerFirstRun: string;
  hardwareTriggerManual: string;
  hardwareTriggerAppUpdate: string;
  hardwareTriggerCorrupted: string;
  hardwareUnknown: string;
  internalProfileReadOnlyLabel: string;
  computePrefLabel: string;
  computeAuto: string;
  computeCpuOnly: string;
  computeGpuPreferred: string;
  storageTitle: string;
  cleanupUnusedButton: string;
  cleanupCompletedPrefix: string;
  uninstallManagedButton: string;
  uninstalledManagedNotice: string;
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
  ollamaHealthOkLabel: string;
  ollamaConnectedLabel: string;
  ollamaDisconnectedLabel: string;
  ollamaCapChat: string;
  ollamaCapEmbedding: string;
  ollamaCapVision: string;
  ollamaCapTools: string;
  errInstallInProgress: string;
  errInstallCancelled: string;
  errRateLimited: string;
  errNetworkDownload: string;
  errDiskOrStorage: string;
  errOllamaUnreachable: string;
  errOllamaRemoteBlocked: string;
  errOllamaHttpsRequired: string;
  errOllamaInvalidUrl: string;
  errMicPermission: string;
  errAudioTooShort: string;
  errNoSpeechDetected: string;
  errDesktopOnly: string;
  errGeneric: string;
  quickAddMicTitle: string;
  quickAddMicListening: string;
  quickAddAiParseTitle: string;
  aiDraftPreviewTitle: string;
  aiApplyDraftButton: string;
  aiSuggestSubtasksButton: string;
  aiApplySubtasksButton: string;
  aiDailyBriefTitle: string;
  aiDailyBriefAction: string;
  aiDailyBriefLoading: string;
  aiDailyBriefEmpty: string;
  semanticMatchBadge: string;
  aiNotInstalledPrompt: string;
  openAiSettingsButton: string;
}

const EN_AI_COPY: AiCopyDictionary = {
  tabLabel: 'Local AI',
  pageTitle: 'Local AI',
  pageSubtitle: 'Offline task planning, voice dictation, and semantic search.',
  setupButton: 'Set up AI',
  switchPackageButton: 'Switch package',
  installButton: 'Install',
  reverifyButton: 'Re-verify',
  confirmInstallTitle: 'Confirm AI package installation',
  selectedPackageLabel: 'Selected package',
  confirmInstallButton: 'Confirm and install',
  uninstallConfirmTitle: 'Remove Local AI package?',
  uninstallConfirmDesc:
    'Downloaded models and AI runtimes will be deleted from this device to free disk space. Your tasks, categories, and settings will not be affected.',
  uninstallConfirmButton: 'Remove package',
  whatCanAiDoButton: 'What can AI do?',
  infoModalTitle: 'What can you do with Local AI?',
  infoModalSubtitle: 'Five optional offline tools built right into your daily workflow.',
  infoWhereLabel: 'Where',
  infoExampleLabel: 'Example',
  infoDictationTitle: 'Voice Dictation',
  infoDictationWhere: 'Quick Add › Microphone',
  infoDictationDesc:
    'Speak instead of typing. Your voice is transcribed directly on your computer into the task box across 21 global languages.',
  infoDictationExample: '"Call mom tomorrow at 6 PM and pick up milk"',
  infoSmartParseTitle: 'Smart Task Parsing',
  infoSmartParseWhere: 'Quick Add › Sparkles',
  infoSmartParseDesc:
    'Write or dictate a natural sentence and let AI automatically extract the clean title, due date, time, priority, tags, and subtasks.',
  infoSmartParseExample: '"Send urgent client invoice Friday at 14:30 #finance"',
  infoSubtasksTitle: 'Subtask Breakdown',
  infoSubtasksWhere: 'Task Detail › Suggest subtasks',
  infoSubtasksDesc:
    'Turn a large task into 3 to 5 concrete checklist steps, then pick the ones you want to add with one click.',
  infoSubtasksExample: '"Prepare moving checklist" › Pack essentials, update address, book movers',
  infoDailyBriefTitle: 'Daily Focus Brief',
  infoDailyBriefWhere: 'Command Palette (Ctrl+K) › Focus Brief',
  infoDailyBriefDesc:
    'Reviews your active and upcoming tasks to give a calm summary and a suggested order to start your day.',
  infoDailyBriefExample: 'Open Ctrl+K in the morning to see what matters first today.',
  infoSemanticTitle: 'Semantic Task Search',
  infoSemanticWhere: 'Command Palette (Ctrl+K) › Search',
  infoSemanticDesc:
    'Find tasks by meaning even when you do not remember the exact words you typed.',
  infoSemanticExample: 'Search "doctor" or "health" to find "Dentist appointment".',
  infoPrivacyNote:
    'Runs 100% offline on your computer. Zero cloud uploads, completely optional, and removable anytime without affecting your tasks.',
  infoGotItButton: 'Got it',
  cancelButton: 'Cancel',
  pauseButton: 'Pause',
  resumeButton: 'Resume',
  repairButton: 'Repair missing files',
  redetectHardwareButton: 'Re-detect hardware',
  redetectingHardwareButton: 'Detecting...',
  hardwareRedetectedNotice: 'Hardware profile updated',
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
  modelsListToggleLabel: 'Verified models in this package',
  modelsCountUnit: 'models',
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
  capVoiceGeneral: 'Offline Voice Dictation (Whisper)',
  capVoiceSpecialist: 'African & Global Specialist Voice (Amharic, Swahili, Afrikaans)',
  capSemanticSearch: 'Semantic Task Search (Ctrl+K)',
  coverageQwen35: '201 global languages including all 21 Agendamea locales',
  coverageQwen35Flagship: '201 global languages with near-FP16 flagship planning quality',
  coverageGemma4: '140+ pre-trained global languages with strong multilingual accuracy',
  coverageWhisperCompact: '99 languages compact fast offline voice dictation',
  coverageWhisperTurbo: '99 languages turbo decoder (6 to 8x faster offline dictation)',
  coverageWhisperTurboQ8: '99 languages high-precision offline voice dictation',
  coverageOmnilingual: '1,600+ languages specialist (native Amharic, Swahili, Afrikaans)',
  coverageEmbeddingQ8: '100+ languages high-precision semantic search (shared runtime)',
  coverageEmbeddingF16: '100+ languages full-precision semantic search (shared runtime)',
  reasonAllVerified: 'All required and optional AI capabilities verified within device limits.',
  reasonPerformanceRisk:
    'Higher quality models fit physical bounds but may respond slower on this hardware.',
  reasonDirNotWritable: 'Model storage directory is not writable right now.',
  reasonDiskInsufficient: 'Insufficient free disk space for this package.',
  reasonOptionalOmitted: 'Some optional AI features were omitted to stay within device limits.',
  reasonIncompatible:
    'No verified model combination meets this package memory limits on this device.',
  warningLowFreeRam:
    'Available RAM is temporarily low; closing heavy apps will improve AI response speed.',
  limitationCompact: 'Compact model favors fast task parsing over long multi-step reasoning.',
  limitationEveryday: 'Optimized for responsive everyday task parsing and subtask breakdown.',
  limitationTextOnly: 'Text-only profile keeps memory usage lower.',
  limitationGpuFaster: 'Runs fastest with a dedicated GPU; slower on CPU-only devices.',
  limitationHighRam: 'Requires 16+ GB system RAM for smooth operation.',
  limitationVoiceAfrican: 'Pairs with Meta Omnilingual ASR specialist for Amharic and Swahili.',
  limitationVoiceShortMemo: 'Optimized for offline voice notes up to 30 seconds per capture.',
  limitationReindexEmbed: 'Re-indexes local task vectors automatically when changed.',
  limitationUseLighter: 'Choose a lighter compatible package or connect local Ollama instead.',
  stageIdle: 'Ready',
  stagePreparing: 'Preparing installation...',
  stageDownloading: 'Downloading model files...',
  stagePaused: 'Download paused',
  stageVerifying: 'Verifying file integrity...',
  stageInstalling: 'Installing verified files...',
  stageTesting: 'Running local health checks...',
  stageReady: 'AI package verified and ready for offline use.',
  stageCancelled: 'Installation cancelled. Partial files kept for resume.',
  stageError: 'Installation could not complete.',
  advancedSettingsTitle: 'Advanced settings',
  advancedSettingsHint: 'Hardware diagnostics, compute limits, storage cleanup, and Ollama mode.',
  hardwareProfileTitle: 'Recorded Hardware Profile',
  hardwareCpuLabel: 'Processor',
  hardwareRamLabel: 'Memory',
  hardwareGpuLabel: 'Graphics',
  hardwareCpuOnlyValue: 'CPU only',
  hardwareCoresShort: 'C',
  hardwareThreadsShort: 'T',
  hardwareDetectedAtLabel: 'Last detected',
  hardwareTriggerFirstRun: 'Initial scan',
  hardwareTriggerManual: 'Manual scan',
  hardwareTriggerAppUpdate: 'App update',
  hardwareTriggerCorrupted: 'Recovery scan',
  hardwareUnknown: 'Unknown',
  internalProfileReadOnlyLabel: 'Internal reference profile (read-only)',
  computePrefLabel: 'Compute preference',
  computeAuto: 'Automatic',
  computeCpuOnly: 'CPU only',
  computeGpuPreferred: 'Prefer GPU',
  storageTitle: 'Model Storage & Maintenance',
  cleanupUnusedButton: 'Clean unused models',
  cleanupCompletedPrefix: 'Cleaned unused files:',
  uninstallManagedButton: 'Remove managed package',
  uninstalledManagedNotice: 'Managed AI package removed.',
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
  ollamaEmbedModelLabel: 'Semantic Search model (verified vector capability)',
  ollamaHealthTestButton: 'Run health test',
  ollamaHealthOkLabel: 'Healthy',
  ollamaConnectedLabel: 'Connected',
  ollamaDisconnectedLabel: 'Not connected',
  ollamaCapChat: 'Chat',
  ollamaCapEmbedding: 'Semantic search',
  ollamaCapVision: 'Vision',
  ollamaCapTools: 'Tools',
  errInstallInProgress: 'An AI package installation is already in progress.',
  errInstallCancelled: 'Installation was cancelled.',
  errRateLimited: 'Please wait a moment before repeating this action.',
  errNetworkDownload: 'Could not download model files. Check your internet connection and retry.',
  errDiskOrStorage: 'Not enough free disk space or write access in the model storage folder.',
  errOllamaUnreachable: 'Could not connect to Ollama at this address. Make sure Ollama is running.',
  errOllamaRemoteBlocked:
    'Non-local Ollama host blocked. Enable explicit remote HTTPS consent to allow it.',
  errOllamaHttpsRequired: 'Remote Ollama servers require HTTPS for security.',
  errOllamaInvalidUrl: 'Enter a valid http:// or https:// Ollama server address.',
  errMicPermission: 'Microphone access was denied or no microphone was detected.',
  errAudioTooShort: 'Recording was too short. Speak clearly and try again.',
  errNoSpeechDetected: 'No speech was detected. Speak clearly near your microphone and try again.',
  errDesktopOnly: 'Local AI requires the Agendamea desktop application.',
  errGeneric: 'Local AI could not complete the request. Please try again.',
  quickAddMicTitle: 'Offline voice dictation',
  quickAddMicListening: 'Listening... click to stop',
  quickAddAiParseTitle: 'Smart parse with local AI',
  aiDraftPreviewTitle: 'Local AI Task Preview',
  aiApplyDraftButton: 'Add task',
  aiSuggestSubtasksButton: 'Suggest subtasks (AI)',
  aiApplySubtasksButton: 'Add selected subtasks',
  aiDailyBriefTitle: 'Daily AI Focus Brief',
  aiDailyBriefAction: 'Generate offline daily focus brief',
  aiDailyBriefLoading: 'Preparing your offline daily focus brief...',
  aiDailyBriefEmpty: 'There are no active tasks to summarize right now.',
  semanticMatchBadge: 'Semantic',
  aiNotInstalledPrompt: 'Set up Local AI in Settings to use offline voice and smart task planning.',
  openAiSettingsButton: 'Set up AI',
};

const TR_AI_COPY: AiCopyDictionary = {
  tabLabel: 'Yerel Yapay Zekâ',
  pageTitle: 'Yerel Yapay Zekâ',
  pageSubtitle: 'Çevrimdışı görev planlama, sesli dikte ve anlamsal arama.',
  setupButton: 'Yapay zekâyı kur',
  switchPackageButton: 'Paketi değiştir',
  installButton: 'Yükle',
  reverifyButton: 'Yeniden doğrula',
  confirmInstallTitle: 'Yapay zekâ paketi kurulumunu onayla',
  selectedPackageLabel: 'Seçilen paket',
  confirmInstallButton: 'Onayla ve Yükle',
  uninstallConfirmTitle: 'Yerel Yapay Zekâ paketi kaldırılsın mı?',
  uninstallConfirmDesc:
    'İndirilen modeller ve yapay zekâ motorları disk alanı açmak için cihazdan silinir. Görevleriniz, kategorileriniz ve ayarlarınız etkilenmez.',
  uninstallConfirmButton: 'Paketi kaldır',
  whatCanAiDoButton: 'Neler yapılabilir?',
  infoModalTitle: 'Yerel Yapay Zekâ ile neler yapabilirsiniz?',
  infoModalSubtitle: 'Günlük görev akışınıza doğrudan entegre 5 isteğe bağlı çevrimdışı araç.',
  infoWhereLabel: 'Nerede',
  infoExampleLabel: 'Örnek',
  infoDictationTitle: 'Sesli Dikte',
  infoDictationWhere: 'Yeni görev ekle › Mikrofon',
  infoDictationDesc:
    'Klavyeyle yazmak yerine konuşarak görev ekleyin. Sesiniz internet olmadan cihazınızda yazıya çevrilip doğrudan görev kutusuna yazılır.',
  infoDictationExample: '"Yarın akşam altıda annemi ara ve marketten süt al"',
  infoSmartParseTitle: 'Akıllı Görev Ayrıştırma',
  infoSmartParseWhere: 'Yeni görev ekle › Yıldız',
  infoSmartParseDesc:
    'Normal bir cümle yazın veya dikte edin; yapay zekâ içinden temiz başlık, bitiş tarihi, saat, öncelik, etiket ve alt görevleri otomatik çıkarır.',
  infoSmartParseExample: '"Cuma 14:30 acil müşteri faturasını gönder #finans"',
  infoSubtasksTitle: 'Alt Görev Önerisi',
  infoSubtasksWhere: 'Görev Detayı › Alt görev öner',
  infoSubtasksDesc:
    'Büyük bir işi 3 ile 5 arasında somut adıma böler; beğendiklerinizi işaretleyip tek tıkla kontrol listesi olarak eklersiniz.',
  infoSubtasksExample: '"Taşınma hazırlığı" › Koli hazırla, adres bildir, nakliye ayarla',
  infoDailyBriefTitle: 'Günlük Odak Özeti',
  infoDailyBriefWhere: 'Komut Paleti (Ctrl+K) › Odak Özeti',
  infoDailyBriefDesc:
    'Aktif ve yaklaşan görevlerinize bakarak kısa bir özet ve güne hangi işlerle başlamanız gerektiğini sıralar.',
  infoDailyBriefExample: 'Sabah Ctrl+K açıp bugün ilk olarak nelere odaklanacağınızı görün.',
  infoSemanticTitle: 'Anlamsal Görev Arama',
  infoSemanticWhere: 'Komut Paleti (Ctrl+K) › Arama',
  infoSemanticDesc:
    'Görevin tam adını hatırlamasanız bile anlamından bulur; normal arama sonuçlarıyla birlikte gösterir.',
  infoSemanticExample: '"sağlık" veya "doktor" yazdığınızda "Dişçi randevusu" görevini bulur.',
  infoPrivacyNote:
    '%100 bilgisayarınızda çevrimdışı çalışır. Buluta veri göndermez, tamamen isteğe bağlıdır ve görevlerinize dokunmadan dilediğiniz zaman kaldırılabilir.',
  infoGotItButton: 'Anladım',
  cancelButton: 'İptal',
  pauseButton: 'Duraklat',
  resumeButton: 'Devam Et',
  repairButton: 'Eksik dosyaları onar',
  redetectHardwareButton: 'Donanımı yeniden tespit et',
  redetectingHardwareButton: 'Taranıyor...',
  hardwareRedetectedNotice: 'Donanım profili güncellendi',
  recommendedBadge: 'Önerilen',
  activeBadge: 'Aktif',
  statusNotInstalled:
    'Yerel yapay zekâ henüz kurulmadı. Tüm temel görev özellikleri yapay zekâ olmadan çalışır.',
  statusReady:
    'Yapay zekâ hazır. Desteklenen özellikleri internet bağlantısı olmadan kullanabilirsiniz.',
  statusRepairNeeded:
    'Bazı yapay zekâ dosyaları eksik veya bozuk. Onarım yalnızca eksik dosyaları geri yükler.',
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
  modelsListToggleLabel: 'Paketteki doğrulanmış modeller',
  modelsCountUnit: 'model',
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
  capVoiceGeneral: 'Çevrimdışı Sesli Dikte (Whisper)',
  capVoiceSpecialist: 'Afrika ve Küresel Uzman Dikte (Amharca, Svahili, Afrikaans)',
  capSemanticSearch: 'Anlamsal Görev Arama (Ctrl+K)',
  coverageQwen35: '21 Agendamea dili dahil 201 küresel dilde doğal anlama ve planlama',
  coverageQwen35Flagship: '201 küresel dilde tam hassasiyete yakın üst düzey planlama kalitesi',
  coverageGemma4: '140+ küresel dilde yüksek çok dilli doğruluk ve hızlı yanıt',
  coverageWhisperCompact: '99 dilde düşük bellekli hızlı çevrimdışı sesli dikte',
  coverageWhisperTurbo: '99 dilde hızlandırılmış turbo çevrimdışı sesli dikte',
  coverageWhisperTurboQ8: '99 dilde yüksek hassasiyetli çevrimdışı sesli dikte',
  coverageOmnilingual: '1.600+ dil uzman modeli (Amharca, Svahili ve Afrikaans için özel)',
  coverageEmbeddingQ8: '100+ dilde yüksek hassasiyetli anlamsal arama (ortak motor)',
  coverageEmbeddingF16: '100+ dilde tam hassasiyetli anlamsal arama (ortak motor)',
  reasonAllVerified:
    'Zorunlu ve isteğe bağlı tüm yapay zekâ yetenekleri cihaz sınırlarında doğrulandı.',
  reasonPerformanceRisk:
    'Daha yüksek kaliteli modeller donanıma sığar ancak bu cihazda daha yavaş yanıt verebilir.',
  reasonDirNotWritable: 'Model depolama klasörüne şu an yazma izni yok.',
  reasonDiskInsufficient: 'Bu paket için diskte yeterli boş alan bulunmuyor.',
  reasonOptionalOmitted:
    'Cihaz bellek sınırında kalmak için bazı isteğe bağlı özellikler hariç tutuldu.',
  reasonIncompatible:
    'Bu paketin bellek ve kalite sınırlarını karşılayan doğrulanmış bir model bu cihaza sığmıyor.',
  warningLowFreeRam:
    'Kullanılabilir bellek geçici olarak düşük; ağır arka plan uygulamalarını kapatmak hızı artırır.',
  limitationCompact:
    'Kompakt model çok adımlı uzun analiz yerine hızlı görev ayrıştırmaya odaklanır.',
  limitationEveryday:
    'Günlük hızlı görev ayrıştırma ve alt görev önerisi için optimize edilmiştir.',
  limitationTextOnly: 'Yalnızca metin profili bellek kullanımını düşük tutar.',
  limitationGpuFaster:
    'Ayrık ekran kartı (GPU) ile en hızlı çalışır; yalnızca işlemcide daha yavaş olabilir.',
  limitationHighRam: 'Akıcı çalışma için 16 GB ve üzeri sistem belleği önerilir.',
  limitationVoiceAfrican:
    'Amharca ve Svahili dillerinde Meta Omnilingual uzman ses motoruyla birlikte çalışır.',
  limitationVoiceShortMemo:
    'Tek seferde 30 saniyeye kadar çevrimdışı sesli görev notları için uygundur.',
  limitationReindexEmbed:
    'Model değiştirildiğinde yerel görev vektörleri otomatik yeniden indekslenir.',
  limitationUseLighter:
    'Daha hafif uyumlu bir paket seçin veya yerel Ollama bağlantısını kullanın.',
  stageIdle: 'Hazır',
  stagePreparing: 'Kurulum hazırlanıyor...',
  stageDownloading: 'Model dosyaları indiriliyor...',
  stagePaused: 'İndirme duraklatıldı',
  stageVerifying: 'Dosya bütünlüğü doğrulanıyor...',
  stageInstalling: 'Doğrulanmış dosyalar kuruluyor...',
  stageTesting: 'Yerel sağlık testleri çalıştırılıyor...',
  stageReady: 'Yapay zekâ paketi doğrulandı ve çevrimdışı kullanıma hazır.',
  stageCancelled: 'Kurulum iptal edildi. Kısmi dosyalar devam etmek için saklandı.',
  stageError: 'Kurulum tamamlanamadı.',
  advancedSettingsTitle: 'Gelişmiş ayarlar',
  advancedSettingsHint:
    'Donanım ayrıntıları, çalışma sınırları, depolama temizliği ve Ollama modu.',
  hardwareProfileTitle: 'Kayıtlı Donanım Profili',
  hardwareCpuLabel: 'İşlemci',
  hardwareRamLabel: 'Bellek',
  hardwareGpuLabel: 'Ekran Kartı',
  hardwareCpuOnlyValue: 'Yalnızca işlemci (CPU)',
  hardwareCoresShort: 'Çekirdek',
  hardwareThreadsShort: 'İş Parçacığı',
  hardwareDetectedAtLabel: 'Son tespit',
  hardwareTriggerFirstRun: 'İlk tarama',
  hardwareTriggerManual: 'Manuel tarama',
  hardwareTriggerAppUpdate: 'Sürüm güncellemesi',
  hardwareTriggerCorrupted: 'Kurtarma taraması',
  hardwareUnknown: 'Bilinmiyor',
  internalProfileReadOnlyLabel: 'Dahili referans profili (salt okunur)',
  computePrefLabel: 'Donanım tercihi',
  computeAuto: 'Otomatik',
  computeCpuOnly: 'Yalnızca işlemci',
  computeGpuPreferred: 'GPU öncelikli',
  storageTitle: 'Model Depolama ve Bakım',
  cleanupUnusedButton: 'Kullanılmayan modelleri temizle',
  cleanupCompletedPrefix: 'Temizlenen dosya:',
  uninstallManagedButton: 'Yönetilen paketi kaldır',
  uninstalledManagedNotice: 'Yönetilen yapay zekâ paketi kaldırıldı.',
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
    'Ollama yerel ses diktesi desteklemez. Sesli görev kaydı kuruluysa yönetilen çevrimdışı Whisper / Omnilingual ses motorunu kullanır.',
  ollamaTaskModelLabel: 'Görev Asistanı modeli (doğrulanmış sohbet yeteneği)',
  ollamaEmbedModelLabel: 'Anlamsal Arama modeli (doğrulanmış vektör yeteneği)',
  ollamaHealthTestButton: 'Sağlık testi yap',
  ollamaHealthOkLabel: 'Başarılı',
  ollamaConnectedLabel: 'Bağlı',
  ollamaDisconnectedLabel: 'Bağlı değil',
  ollamaCapChat: 'Sohbet',
  ollamaCapEmbedding: 'Anlamsal arama',
  ollamaCapVision: 'Görsel',
  ollamaCapTools: 'Araçlar',
  errInstallInProgress: 'Bir yapay zekâ paketi kurulumu zaten devam ediyor.',
  errInstallCancelled: 'Kurulum kullanıcı tarafından iptal edildi.',
  errRateLimited: 'Lütfen bu işlemi tekrarlamadan önce kısa bir süre bekleyin.',
  errNetworkDownload:
    'Model dosyaları indirilemedi. İnternet bağlantınızı kontrol edip tekrar deneyin.',
  errDiskOrStorage: 'Model klasöründe yeterli boş disk alanı veya yazma izni yok.',
  errOllamaUnreachable:
    'Bu adresteki Ollama sunucusuna ulaşılamadı. Ollama çalıştığından emin olun.',
  errOllamaRemoteBlocked:
    'Yerel olmayan Ollama adresi engellendi. İzin vermek için uzak HTTPS onayını açın.',
  errOllamaHttpsRequired: 'Uzak Ollama sunucuları güvenlik için HTTPS gerektirir.',
  errOllamaInvalidUrl: 'Geçerli bir http:// veya https:// Ollama adresi girin.',
  errMicPermission: 'Mikrofon erişimi reddedildi veya cihazda mikrofon bulunamadı.',
  errAudioTooShort: 'Ses kaydı çok kısa. Net bir şekilde konuşup tekrar deneyin.',
  errNoSpeechDetected: 'Konuşma algılanamadı. Mikrofona yakın ve net konuşup tekrar deneyin.',
  errDesktopOnly: 'Yerel yapay zekâ özellikleri Agendamea masaüstü uygulamasında çalışır.',
  errGeneric: 'Yerel yapay zekâ isteği tamamlanamadı. Lütfen tekrar deneyin.',
  quickAddMicTitle: 'Çevrimdışı sesli dikte',
  quickAddMicListening: 'Dinleniyor... durdurmak için tıklayın',
  quickAddAiParseTitle: 'Yerel yapay zekâ ile akıllı ayrıştır',
  aiDraftPreviewTitle: 'Yerel Yapay Zekâ Görev Önizlemesi',
  aiApplyDraftButton: 'Görevi ekle',
  aiSuggestSubtasksButton: 'Alt görev öner (YZ)',
  aiApplySubtasksButton: 'Seçilen alt görevleri ekle',
  aiDailyBriefTitle: 'Günlük Yapay Zekâ Odak Özeti',
  aiDailyBriefAction: 'Çevrimdışı günlük odak özeti oluştur',
  aiDailyBriefLoading: 'Çevrimdışı günlük odak özetiniz hazırlanıyor...',
  aiDailyBriefEmpty: 'Şu an özetlenecek aktif görev bulunmuyor.',
  semanticMatchBadge: 'Anlamsal',
  aiNotInstalledPrompt:
    'Çevrimdışı sesli dikte ve akıllı görev planlama için Ayarlar üzerinden Yerel Yapay Zekâyı kurun.',
  openAiSettingsButton: 'Yapay zekâyı kur',
};

/** Native localization overrides for the remaining 19 global languages (all 21 covered). */
const GLOBAL_AI_OVERRIDES: Partial<Record<LanguageCode, Partial<AiCopyDictionary>>> = {
  de: {
    tabLabel: 'Lokale KI',
    pageTitle: 'Lokale KI',
    setupButton: 'KI einrichten',
    switchPackageButton: 'Paket wechseln',
    installButton: 'Installieren',
    reverifyButton: 'Neu prüfen',
    cancelButton: 'Abbrechen',
    pauseButton: 'Pause',
    resumeButton: 'Fortsetzen',
    recommendedBadge: 'Empfohlen',
    activeBadge: 'Aktiv',
    packageP01Name: 'Leicht',
    packageP02Name: 'Ausgewogen',
    packageP03Name: 'Stark',
    packageP04Name: 'Maximum',
    compatCompatible: 'Kompatibel',
    compatPerformanceRisk: 'Leistungsrisiko',
    compatTemporaryBlock: 'Vorübergehend blockiert',
    compatLimitedFeature: 'Eingeschränkt',
    compatIncompatible: 'Inkompatibel',
    modelsListToggleLabel: 'Geprüfte Modelle in diesem Paket',
    modelsCountUnit: 'Modelle',
    packageSwitchNote:
      'Verschiedene KI-Pakete können unterschiedliche Modelle enthalten. Beim Wechseln müssen fehlende Modelle möglicherweise zusätzlich heruntergeladen werden.',
    advancedSettingsTitle: 'Erweiterte Einstellungen',
    redetectHardwareButton: 'Hardware neu erkennen',
    redetectingHardwareButton: 'Erkennung...',
    hardwareRedetectedNotice: 'Hardwareprofil aktualisiert',
    semanticMatchBadge: 'Semantisch',
    openAiSettingsButton: 'KI einrichten',
  },
  fr: {
    tabLabel: 'IA locale',
    pageTitle: 'IA locale',
    setupButton: 'Configurer l’IA',
    switchPackageButton: 'Changer de pack',
    installButton: 'Installer',
    reverifyButton: 'Revérifier',
    cancelButton: 'Annuler',
    pauseButton: 'Pause',
    resumeButton: 'Reprendre',
    recommendedBadge: 'Recommandé',
    activeBadge: 'Actif',
    packageP01Name: 'Léger',
    packageP02Name: 'Équilibré',
    packageP03Name: 'Puissant',
    packageP04Name: 'Maximum',
    compatCompatible: 'Compatible',
    compatPerformanceRisk: 'Risque de performance',
    compatIncompatible: 'Incompatible',
    modelsListToggleLabel: 'Modèles vérifiés dans ce pack',
    modelsCountUnit: 'modèles',
    packageSwitchNote:
      'Différents packs d’IA peuvent inclure des modèles différents. Changer de pack peut nécessiter le téléchargement de modèles manquants.',
    advancedSettingsTitle: 'Paramètres avancés',
    redetectHardwareButton: 'Redétecter le matériel',
    redetectingHardwareButton: 'Détection...',
    hardwareRedetectedNotice: 'Profil matériel mis à jour',
    semanticMatchBadge: 'Sémantique',
    openAiSettingsButton: 'Configurer l’IA',
  },
  es: {
    tabLabel: 'IA local',
    pageTitle: 'IA local',
    setupButton: 'Configurar IA',
    switchPackageButton: 'Cambiar paquete',
    installButton: 'Instalar',
    reverifyButton: 'Verificar',
    cancelButton: 'Cancelar',
    pauseButton: 'Pausar',
    resumeButton: 'Reanudar',
    recommendedBadge: 'Recomendado',
    activeBadge: 'Activo',
    packageP01Name: 'Ligero',
    packageP02Name: 'Equilibrado',
    packageP03Name: 'Potente',
    packageP04Name: 'Máximo',
    compatCompatible: 'Compatible',
    compatPerformanceRisk: 'Riesgo de rendimiento',
    compatIncompatible: 'Incompatible',
    modelsListToggleLabel: 'Modelos verificados en este paquete',
    modelsCountUnit: 'modelos',
    packageSwitchNote:
      'Los distintos paquetes de IA pueden incluir modelos diferentes. Al cambiar de paquete puede ser necesario descargar modelos adicionales.',
    advancedSettingsTitle: 'Configuración avanzada',
    redetectHardwareButton: 'Volver a detectar hardware',
    redetectingHardwareButton: 'Detectando...',
    hardwareRedetectedNotice: 'Perfil de hardware actualizado',
    semanticMatchBadge: 'Semántica',
    openAiSettingsButton: 'Configurar IA',
  },
  it: {
    tabLabel: 'IA locale',
    pageTitle: 'IA locale',
    setupButton: 'Configura IA',
    switchPackageButton: 'Cambia pacchetto',
    installButton: 'Installa',
    cancelButton: 'Annulla',
    recommendedBadge: 'Consigliato',
    activeBadge: 'Attivo',
    packageP01Name: 'Leggero',
    packageP02Name: 'Bilanciato',
    packageP03Name: 'Potente',
    packageP04Name: 'Massimo',
    modelsListToggleLabel: 'Modelli verificati in questo pacchetto',
    modelsCountUnit: 'modelli',
    packageSwitchNote:
      'Pacchetti IA diversi possono includere modelli diversi. Cambiare pacchetto può richiedere il download di modelli aggiuntivi.',
    advancedSettingsTitle: 'Impostazioni avanzate',
    redetectHardwareButton: 'Rileva di nuovo hardware',
    hardwareRedetectedNotice: 'Profilo hardware aggiornato',
    semanticMatchBadge: 'Semantica',
    openAiSettingsButton: 'Configura IA',
  },
  pt: {
    tabLabel: 'IA local',
    pageTitle: 'IA local',
    setupButton: 'Configurar IA',
    switchPackageButton: 'Mudar pacote',
    installButton: 'Instalar',
    cancelButton: 'Cancelar',
    recommendedBadge: 'Recomendado',
    activeBadge: 'Ativo',
    packageP01Name: 'Leve',
    packageP02Name: 'Equilibrado',
    packageP03Name: 'Potente',
    packageP04Name: 'Máximo',
    modelsListToggleLabel: 'Modelos verificados neste pacote',
    modelsCountUnit: 'modelos',
    packageSwitchNote:
      'Diferentes pacotes de IA podem conter modelos diferentes. Alterar o pacote pode exigir o download de modelos em falta.',
    advancedSettingsTitle: 'Definições avançadas',
    redetectHardwareButton: 'Detetar hardware novamente',
    hardwareRedetectedNotice: 'Perfil de hardware atualizado',
    semanticMatchBadge: 'Semântica',
    openAiSettingsButton: 'Configurar IA',
  },
  'pt-BR': {
    tabLabel: 'IA local',
    pageTitle: 'IA local',
    setupButton: 'Configurar IA',
    switchPackageButton: 'Trocar pacote',
    installButton: 'Instalar',
    cancelButton: 'Cancelar',
    recommendedBadge: 'Recomendado',
    activeBadge: 'Ativo',
    packageP01Name: 'Leve',
    packageP02Name: 'Equilibrado',
    packageP03Name: 'Potente',
    packageP04Name: 'Máximo',
    modelsListToggleLabel: 'Modelos verificados neste pacote',
    modelsCountUnit: 'modelos',
    packageSwitchNote:
      'Diferentes pacotes de IA podem incluir modelos diferentes. Trocar de pacote pode exigir o download de modelos adicionais.',
    advancedSettingsTitle: 'Configurações avançadas',
    redetectHardwareButton: 'Detectar hardware novamente',
    hardwareRedetectedNotice: 'Perfil de hardware atualizado',
    semanticMatchBadge: 'Semântica',
    openAiSettingsButton: 'Configurar IA',
  },
  nl: {
    tabLabel: 'Lokale AI',
    pageTitle: 'Lokale AI',
    setupButton: 'AI instellen',
    installButton: 'Installeren',
    cancelButton: 'Annuleren',
    recommendedBadge: 'Aanbevolen',
    activeBadge: 'Actief',
    packageP01Name: 'Licht',
    packageP02Name: 'Gebalanceerd',
    packageP03Name: 'Krachtig',
    packageP04Name: 'Maximaal',
    modelsListToggleLabel: 'Geverifieerde modellen in dit pakket',
    modelsCountUnit: 'modellen',
    advancedSettingsTitle: 'Geavanceerde instellingen',
    redetectHardwareButton: 'Hardware opnieuw detecteren',
    hardwareRedetectedNotice: 'Hardwareprofiel bijgewerkt',
    semanticMatchBadge: 'Semantisch',
  },
  pl: {
    tabLabel: 'Lokalna AI',
    pageTitle: 'Lokalna AI',
    setupButton: 'Skonfiguruj AI',
    installButton: 'Zainstaluj',
    cancelButton: 'Anuluj',
    recommendedBadge: 'Zalecany',
    activeBadge: 'Aktywny',
    packageP01Name: 'Lekki',
    packageP02Name: 'Zrównoważony',
    packageP03Name: 'Wydajny',
    packageP04Name: 'Maksymalny',
    modelsListToggleLabel: 'Zweryfikowane modele w pakiecie',
    modelsCountUnit: 'modele',
    advancedSettingsTitle: 'Ustawienia zaawansowane',
    redetectHardwareButton: 'Wykryj sprzęt ponownie',
    hardwareRedetectedNotice: 'Profil sprzętu zaktualizowany',
    semanticMatchBadge: 'Semantyczne',
  },
  ru: {
    tabLabel: 'Локальный ИИ',
    pageTitle: 'Локальный ИИ',
    setupButton: 'Настроить ИИ',
    switchPackageButton: 'Сменить пакет',
    installButton: 'Установить',
    cancelButton: 'Отмена',
    recommendedBadge: 'Рекомендуется',
    activeBadge: 'Активен',
    packageP01Name: 'Лёгкий',
    packageP02Name: 'Сбалансированный',
    packageP03Name: 'Мощный',
    packageP04Name: 'Максимальный',
    modelsListToggleLabel: 'Проверенные модели в пакете',
    modelsCountUnit: 'мод.',
    packageSwitchNote:
      'Разные пакеты ИИ могут содержать разные модели. При смене пакета может потребоваться загрузка недостающих моделей.',
    advancedSettingsTitle: 'Дополнительные настройки',
    redetectHardwareButton: 'Обновить профиль железа',
    hardwareRedetectedNotice: 'Профиль оборудования обновлён',
    semanticMatchBadge: 'Семантика',
  },
  ar: {
    tabLabel: 'الذكاء الاصطناعي المحلي',
    pageTitle: 'الذكاء الاصطناعي المحلي',
    setupButton: 'إعداد الذكاء الاصطناعي',
    installButton: 'تثبيت',
    cancelButton: 'إلغاء',
    recommendedBadge: 'موصى به',
    activeBadge: 'نشط',
    packageP01Name: 'خفيف',
    packageP02Name: 'متوازن',
    packageP03Name: 'قوي',
    packageP04Name: 'أقصى جودة',
    modelsListToggleLabel: 'النماذج المعتمدة في هذه الحزمة',
    modelsCountUnit: 'نماذج',
    packageSwitchNote:
      'قد تحتوي حزم الذكاء الاصطناعي المختلفة على نماذج مختلفة. قد يتطلب تبديل الحزمة تنزيل نماذج إضافية غير موجودة على جهازك.',
    advancedSettingsTitle: 'إعدادات متقدمة',
    redetectHardwareButton: 'إعادة فحص العتاد',
    hardwareRedetectedNotice: 'تم تحديث ملف العتاد',
    semanticMatchBadge: 'دلالي',
  },
  hi: {
    tabLabel: 'स्थानीय AI',
    pageTitle: 'स्थानीय AI',
    setupButton: 'AI सेटअप करें',
    installButton: 'इंस्टॉल करें',
    cancelButton: 'रद्द करें',
    recommendedBadge: 'अनुशंसित',
    activeBadge: 'सक्रिय',
    packageP01Name: 'हल्का',
    packageP02Name: 'संतुलित',
    packageP03Name: 'शक्तिशाली',
    packageP04Name: 'अधिकतम',
    modelsListToggleLabel: 'इस पैकेज के सत्यापित मॉडल',
    modelsCountUnit: 'मॉडल',
    advancedSettingsTitle: 'उन्नत सेटिंग्स',
    redetectHardwareButton: 'हार्डवेयर फिर से जाँचें',
    hardwareRedetectedNotice: 'हार्डवेयर प्रोफ़ाइल अपडेट की गई',
    semanticMatchBadge: 'अर्थगत',
  },
  'zh-CN': {
    tabLabel: '本地 AI',
    pageTitle: '本地 AI',
    setupButton: '设置 AI',
    switchPackageButton: '切换套件',
    installButton: '安装',
    cancelButton: '取消',
    recommendedBadge: '推荐',
    activeBadge: '已启用',
    packageP01Name: '轻量',
    packageP02Name: '均衡',
    packageP03Name: '强劲',
    packageP04Name: '极致',
    modelsListToggleLabel: '此套件包含的已验证模型',
    modelsCountUnit: '个模型',
    packageSwitchNote:
      '不同的 AI 套件可能包含不同的模型。切换套件时可能需要额外下载本地尚不存在的模型。',
    advancedSettingsTitle: '高级设置',
    redetectHardwareButton: '重新检测硬件',
    hardwareRedetectedNotice: '硬件配置已更新',
    semanticMatchBadge: '语义',
  },
  'zh-TW': {
    tabLabel: '本機 AI',
    pageTitle: '本機 AI',
    setupButton: '設定 AI',
    installButton: '安裝',
    cancelButton: '取消',
    recommendedBadge: '建議',
    activeBadge: '使用中',
    packageP01Name: '輕量',
    packageP02Name: '平衡',
    packageP03Name: '強效',
    packageP04Name: '極致',
    modelsListToggleLabel: '此套件包含的已驗證模型',
    modelsCountUnit: '個模型',
    advancedSettingsTitle: '進階設定',
    redetectHardwareButton: '重新偵測硬體',
    hardwareRedetectedNotice: '硬體設定已更新',
    semanticMatchBadge: '語意',
  },
  ja: {
    tabLabel: 'ローカル AI',
    pageTitle: 'ローカル AI',
    setupButton: 'AI をセットアップ',
    installButton: 'インストール',
    cancelButton: 'キャンセル',
    recommendedBadge: 'おすすめ',
    activeBadge: '有効',
    packageP01Name: 'ライト',
    packageP02Name: 'バランス',
    packageP03Name: 'パワフル',
    packageP04Name: 'マックス',
    modelsListToggleLabel: 'パッケージ内の検証済みモデル',
    modelsCountUnit: 'モデル',
    packageSwitchNote:
      'AI パッケージごとに含まれるモデルが異なる場合があります。パッケージを切り替えると、未保存のモデルを追加ダウンロードする必要があります。',
    advancedSettingsTitle: '詳細設定',
    redetectHardwareButton: 'ハードウェアを再検出',
    hardwareRedetectedNotice: 'ハードウェア情報を更新しました',
    semanticMatchBadge: 'セマンティック',
  },
  ko: {
    tabLabel: '로컬 AI',
    pageTitle: '로컬 AI',
    setupButton: 'AI 설정',
    installButton: '설치',
    cancelButton: '취소',
    recommendedBadge: '권장',
    activeBadge: '활성',
    packageP01Name: '가볍게',
    packageP02Name: '균형',
    packageP03Name: '강력',
    packageP04Name: '최대',
    modelsListToggleLabel: '패키지에 포함된 검증된 모델',
    modelsCountUnit: '개 모델',
    advancedSettingsTitle: '고급 설정',
    redetectHardwareButton: '하드웨어 다시 감지',
    hardwareRedetectedNotice: '하드웨어 프로필이 업데이트되었습니다',
    semanticMatchBadge: '의미 검색',
  },
  id: {
    tabLabel: 'AI Lokal',
    pageTitle: 'AI Lokal',
    setupButton: 'Siapkan AI',
    installButton: 'Pasang',
    cancelButton: 'Batal',
    recommendedBadge: 'Disarankan',
    activeBadge: 'Aktif',
    packageP01Name: 'Ringan',
    packageP02Name: 'Seimbang',
    packageP03Name: 'Kuat',
    packageP04Name: 'Maksimum',
    modelsListToggleLabel: 'Model terverifikasi dalam paket ini',
    modelsCountUnit: 'model',
    advancedSettingsTitle: 'Pengaturan lanjutan',
    redetectHardwareButton: 'Deteksi ulang perangkat keras',
    hardwareRedetectedNotice: 'Profil perangkat keras diperbarui',
    semanticMatchBadge: 'Semantik',
  },
  sw: {
    tabLabel: 'AI ya Kifaa',
    pageTitle: 'AI ya Kifaa',
    setupButton: 'Weka AI',
    installButton: 'Sakinisha',
    cancelButton: 'Ghairi',
    recommendedBadge: 'Inapendekezwa',
    activeBadge: 'Inatumika',
    packageP01Name: 'Nyepesi',
    packageP02Name: 'Wastani',
    packageP03Name: 'Yenye Nguvu',
    packageP04Name: 'Upeo',
    modelsListToggleLabel: 'Miundo iliyothibitishwa kwenye kifurushi',
    modelsCountUnit: 'miundo',
    packageSwitchNote:
      'Vifurushi tofauti vya AI vinaweza kuwa na miundo tofauti. Kubadilisha kifurushi kunaweza kuhitaji kupakua miundo mingine.',
    advancedSettingsTitle: 'Mipangilio ya juu',
    redetectHardwareButton: 'Tambua tena maunzi',
    hardwareRedetectedNotice: 'Wasifu wa maunzi umesasishwa',
    semanticMatchBadge: 'Kimaana',
  },
  af: {
    tabLabel: 'Plaaslike KI',
    pageTitle: 'Plaaslike KI',
    setupButton: 'Stel KI op',
    installButton: 'Installeer',
    cancelButton: 'Kanselleer',
    recommendedBadge: 'Aanbeveel',
    activeBadge: 'Aktief',
    packageP01Name: 'Lig',
    packageP02Name: 'Gebalanseerd',
    packageP03Name: 'Kragtig',
    packageP04Name: 'Maksimum',
    modelsListToggleLabel: 'Geverifieerde modelle in hierdie pakket',
    modelsCountUnit: 'modelle',
    packageSwitchNote:
      'Verskillende KI-pakkette kan verskillende modelle bevat. As jy van pakket wissel, moet ontbrekende modelle moontlik afgelaai word.',
    advancedSettingsTitle: 'Gevorderde instellings',
    redetectHardwareButton: 'Herken hardeware weer',
    hardwareRedetectedNotice: 'Hardewareprofiel bygewerk',
    semanticMatchBadge: 'Semanties',
  },
  am: {
    tabLabel: 'የአካባቢ AI',
    pageTitle: 'የአካባቢ AI',
    setupButton: 'AI አዘጋጅ',
    installButton: 'ጫን',
    cancelButton: 'ሰርዝ',
    recommendedBadge: 'የሚመከር',
    activeBadge: 'ንቁ',
    packageP01Name: 'ቀላል',
    packageP02Name: 'ሚዛናዊ',
    packageP03Name: 'ኃይለኛ',
    packageP04Name: 'ከፍተኛ',
    modelsListToggleLabel: 'በዚህ ጥቅል ውስጥ የተረጋገጡ ሞዴሎች',
    modelsCountUnit: 'ሞዴሎች',
    packageSwitchNote: 'የተለያዩ የAI ጥቅሎች የተለያዩ ሞዴሎችን ሊይዙ ይችላሉ። ጥቅል ሲቀይሩ የሌሉ ሞዴሎችን መጫን ሊያስፈልግ ይችላል።',
    advancedSettingsTitle: 'የላቁ ቅንብሮች',
    redetectHardwareButton: 'ሃርድዌር እንደገና ፈትሽ',
    hardwareRedetectedNotice: 'የሃርድዌር መረጃ ተዘምኗል',
    semanticMatchBadge: 'ትርጉም',
  },
};

export function getAiCopy(lang: LanguageCode): AiCopyDictionary {
  if (lang === 'tr') return TR_AI_COPY;
  if (lang === 'en') return EN_AI_COPY;
  const ov = GLOBAL_AI_OVERRIDES[lang];
  return ov ? { ...EN_AI_COPY, ...ov } : EN_AI_COPY;
}

export function localizeCapabilityLabel(cap: AiCapabilityId, copy: AiCopyDictionary): string {
  switch (cap) {
    case 'task_assist':
      return copy.capTaskAssist;
    case 'voice_dictation_general':
      return copy.capVoiceGeneral;
    case 'voice_dictation_low_resource':
      return copy.capVoiceSpecialist;
    case 'semantic_search':
      return copy.capSemanticSearch;
  }
}

/** Localizes model coverage descriptions strictly from variant metadata (zero raw English leaks). */
export function localizeModelCoverage(
  binding: Pick<
    AiResolvedCapabilityBinding,
    'variantId' | 'family' | 'quantization' | 'capability'
  >,
  copy: AiCopyDictionary,
): string {
  const id = binding.variantId.toLowerCase();
  if (id.includes('qwen3.5-9b-q8')) return copy.coverageQwen35Flagship;
  if (id.includes('qwen3.5')) return copy.coverageQwen35;
  if (id.includes('gemma4')) return copy.coverageGemma4;
  if (id.includes('whisper-small')) return copy.coverageWhisperCompact;
  if (id.includes('whisper-large-v3-turbo-q8')) return copy.coverageWhisperTurboQ8;
  if (id.includes('whisper')) return copy.coverageWhisperTurbo;
  if (id.includes('omnilingual')) return copy.coverageOmnilingual;
  if (id.includes('embedding') && id.includes('f16')) return copy.coverageEmbeddingF16;
  if (id.includes('embedding')) return copy.coverageEmbeddingQ8;
  return localizeCapabilityLabel(binding.capability, copy);
}

/** Localizes Rust resolver compatibility reasons into the active UI language. */
export function localizeCompatibilityReason(raw: string, copy: AiCopyDictionary): string {
  const lower = raw.toLowerCase();
  if (lower.includes('all required and optional')) return copy.reasonAllVerified;
  if (lower.includes('may respond slower') || lower.includes('performance')) {
    return copy.reasonPerformanceRisk;
  }
  if (lower.includes('not writable')) return copy.reasonDirNotWritable;
  if (lower.includes('insufficient free disk')) {
    const match = raw.match(/\(([^)]+)\)/);
    return match ? `${copy.reasonDiskInsufficient} (${match[1]})` : copy.reasonDiskInsufficient;
  }
  if (lower.includes('optional capability')) return copy.reasonOptionalOmitted;
  if (lower.includes('no verified model combination')) return copy.reasonIncompatible;
  if (lower.includes('free ram is temporarily low')) return copy.warningLowFreeRam;
  return copy.reasonAllVerified;
}

/** Localizes model limitations emitted from the verified catalog. */
export function localizeModelLimitation(raw: string, copy: AiCopyDictionary): string {
  const lower = raw.toLowerCase();
  if (lower.includes('0.8b') || lower.includes('compact')) return copy.limitationCompact;
  if (lower.includes('everyday') || lower.includes('sweet-spot')) return copy.limitationEveryday;
  if (lower.includes('text-only')) return copy.limitationTextOnly;
  if (lower.includes('16+ gb')) return copy.limitationHighRam;
  if (lower.includes('vram') || lower.includes('gpu') || lower.includes('slightly higher memory')) {
    return copy.limitationGpuFaster;
  }
  if (lower.includes('amharic') || lower.includes('swahili')) return copy.limitationVoiceAfrican;
  if (lower.includes('30s') || lower.includes('voice memo')) return copy.limitationVoiceShortMemo;
  if (
    lower.includes('re-indexes') ||
    lower.includes('embedding precision') ||
    lower.includes('fp16')
  ) {
    return copy.limitationReindexEmbed;
  }
  if (lower.includes('lighter compatible') || lower.includes('ollama')) {
    return copy.limitationUseLighter;
  }
  return copy.limitationEveryday;
}

/** Localizes install progress stages so raw English Rust messages never leak into UI. */
export function localizeInstallStageMessage(
  progress: Pick<AiInstallProgressEvent, 'stage' | 'currentFile'>,
  copy: AiCopyDictionary,
): string {
  switch (progress.stage) {
    case 'idle':
      return copy.stageIdle;
    case 'downloading':
      return copy.stageDownloading;
    case 'paused':
      return copy.stagePaused;
    case 'verifying':
      return copy.stageVerifying;
    case 'installing':
      return copy.stageInstalling;
    case 'testing':
      return copy.stageTesting;
    case 'ready':
      return copy.stageReady;
    case 'cancelled':
      return copy.stageCancelled;
    case 'error':
      return copy.stageError;
    default:
      return copy.stagePreparing;
  }
}

export function localizeHardwareTrigger(trigger: string, copy: AiCopyDictionary): string {
  switch (trigger) {
    case 'first_run':
      return copy.hardwareTriggerFirstRun;
    case 'manual':
      return copy.hardwareTriggerManual;
    case 'app_update':
      return copy.hardwareTriggerAppUpdate;
    case 'corrupted_recovery':
      return copy.hardwareTriggerCorrupted;
    default:
      return copy.hardwareUnknown;
  }
}

export function localizeOllamaCapability(cap: string, copy: AiCopyDictionary): string {
  const lower = cap.toLowerCase();
  if (lower === 'completion' || lower === 'chat') return copy.ollamaCapChat;
  if (lower === 'embedding') return copy.ollamaCapEmbedding;
  if (lower === 'vision') return copy.ollamaCapVision;
  if (lower === 'tools') return copy.ollamaCapTools;
  return cap;
}

/** Localizes any Rust/WebView AI error into clean, natural user-facing copy (zero English leaks). */
export function localizeAiError(
  err: unknown,
  copy: AiCopyDictionary,
): {
  text: string;
  needsSetup: boolean;
} {
  const raw = err instanceof Error ? err.message : String(err ?? '');
  const lower = raw.toLowerCase();

  if (
    lower.includes('not installed') ||
    lower.includes('requires a managed') ||
    lower.includes('no ollama') ||
    lower.includes('no active ai') ||
    lower.includes('llama-server.exe not found')
  ) {
    return { text: copy.aiNotInstalledPrompt, needsSetup: true };
  }
  if (
    lower.includes('ai_rate_limited') ||
    lower.includes('already processing') ||
    lower.includes('already in progress')
  ) {
    return {
      text: lower.includes('installation') ? copy.errInstallInProgress : copy.errRateLimited,
      needsSetup: false,
    };
  }
  if (lower.includes('cancelled')) {
    return { text: copy.errInstallCancelled, needsSetup: false };
  }
  if (lower.includes('remote ollama host blocked')) {
    return { text: copy.errOllamaRemoteBlocked, needsSetup: false };
  }
  if (lower.includes('require https')) {
    return { text: copy.errOllamaHttpsRequired, needsSetup: false };
  }
  if (
    lower.includes('invalid ollama') ||
    lower.includes('missing a host') ||
    lower.includes('must use http')
  ) {
    return { text: copy.errOllamaInvalidUrl, needsSetup: false };
  }
  if (
    lower.includes('ollama') &&
    (lower.includes('not reachable') || lower.includes('returned http') || lower.includes('failed'))
  ) {
    return { text: copy.errOllamaUnreachable, needsSetup: false };
  }
  if (lower.includes('disk') || lower.includes('writable') || lower.includes('space')) {
    return { text: copy.errDiskOrStorage, needsSetup: false };
  }
  if (
    lower.includes('network') ||
    lower.includes('http ') ||
    lower.includes('download') ||
    lower.includes('interrupted') ||
    lower.includes('timeout')
  ) {
    return { text: copy.errNetworkDownload, needsSetup: false };
  }
  if (
    lower.includes('notallowederror') ||
    lower.includes('notfounderror') ||
    lower.includes('microphone') ||
    lower.includes('getusermedia')
  ) {
    return { text: copy.errMicPermission, needsSetup: false };
  }
  if (lower.includes('desktop application')) {
    return { text: copy.errDesktopOnly, needsSetup: false };
  }
  return { text: copy.errGeneric, needsSetup: false };
}
