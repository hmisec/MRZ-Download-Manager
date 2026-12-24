import type { DownloadCategory, DownloadStatus, LanguageCode } from './types';

export interface Translations {
  appName: string;
  freeTagline: string;
  nav: {
    dashboard: string;
    all: string;
    active: string;
    completed: string;
    paused: string;
    failed: string;
    queues: string;
    categories: string;
    security: string;
    settings: string;
  };
  actions: {
    newDownload: string;
    pauseAll: string;
    resumeAll: string;
    pause: string;
    resume: string;
    restartFresh: string;
    cancel: string;
    remove: string;
    saveFile: string;
    verify: string;
    refreshLink: string;
    apply: string;
    close: string;
    createQueue: string;
    saveSettings: string;
    runTest: string;
    details: string;
    hideDetails: string;
    ignore: string;
    downloadNow: string;
  };
  dashboard: {
    currentSpeed: string;
    totalDownloaded: string;
    activeDownloads: string;
    completedDownloads: string;
    remainingTime: string;
    networkStatus: string;
    speedGraphTitle: string;
    speedGraphSubtitle: string;
    recentDownloads: string;
    localTestTitle: string;
    localTestSubtitle: string;
    emptyTitle: string;
    emptyBody: string;
    networkIdle: string;
    networkActive: string;
    networkLimited: string;
  };
  toolbar: {
    searchPlaceholder: string;
    listView: string;
    compactView: string;
    allCategories: string;
  };
  modal: {
    title: string;
    subtitle: string;
    urlLabel: string;
    urlPlaceholder: string;
    filenameLabel: string;
    filenamePlaceholder: string;
    connectionsLabel: string;
    queueLabel: string;
    priorityLabel: string;
    priorityHigh: string;
    priorityNormal: string;
    priorityLow: string;
    expectedShaLabel: string;
    expectedShaPlaceholder: string;
    speedLimitLabel: string;
    startNowLabel: string;
    testScenariosTab: string;
    manualUrlTab: string;
    addButton: string;
    adding: string;
  };
  status: Record<DownloadStatus, string>;
  categories: Record<DownloadCategory, string>;
  verification: {
    unverified: string;
    verified: string;
    mismatch: string;
    calculated_only: string;
    warning: string;
    missing: string;
  };
  queues: {
    title: string;
    subtitle: string;
    newQueuePlaceholder: string;
    maxConcurrent: string;
    priorityMode: string;
    scheduleWindow: string;
    activeItems: string;
    pausedLabel: string;
    runningLabel: string;
    fifo: string;
    smallFirst: string;
    largeFirst: string;
    manual: string;
  };
  security: {
    title: string;
    subtitle: string;
    noticeTitle: string;
    noticeBody: string;
    checkFileTitle: string;
    selectDownload: string;
    expectedChecksum: string;
    verifyButton: string;
    historyTitle: string;
    noHistory: string;
    noCompleted: string;
  };
  settings: {
    title: string;
    subtitle: string;
    generalSection: string;
    networkSection: string;
    recoverySection: string;
    browserSection: string;
    appearanceSection: string;
    architectureSection: string;
    themeLabel: string;
    themeDark: string;
    themeLight: string;
    themeSystem: string;
    languageLabel: string;
    defaultDir: string;
    maxSimultaneous: string;
    connectionsPerDownload: string;
    bandwidthProfile: string;
    profileUnrestricted: string;
    profileGaming: string;
    profileStreaming: string;
    profileCustom: string;
    globalSpeedLimit: string;
    perDownloadLimit: string;
    autoRetry: string;
    maxRetries: string;
    retryInterval: string;
    autoResumeStartup: string;
    clipboardMonitoring: string;
    autoOrganize: string;
    autoVerify: string;
    cleanupTemp: string;
    browserInterception: string;
    excludedDomains: string;
    savedToast: string;
  };
  clipboard: {
    detectedTitle: string;
    detectedBody: string;
  };
}

const en: Translations = {
  appName: 'MRZ Download Manager',
  freeTagline: 'Free forever · Open source · Local only',
  nav: {
    dashboard: 'Dashboard',
    all: 'All Downloads',
    active: 'Active Downloads',
    completed: 'Completed',
    paused: 'Paused',
    failed: 'Failed',
    queues: 'Download Queue',
    categories: 'Categories',
    security: 'Security Center',
    settings: 'Settings',
  },
  actions: {
    newDownload: 'New Download',
    pauseAll: 'Pause All',
    resumeAll: 'Resume All',
    pause: 'Pause',
    resume: 'Resume',
    restartFresh: 'Restart Fresh',
    cancel: 'Cancel',
    remove: 'Remove',
    saveFile: 'Save File',
    verify: 'Verify SHA-256',
    refreshLink: 'Refresh Link',
    apply: 'Apply',
    close: 'Close',
    createQueue: 'Add Queue',
    saveSettings: 'Save Settings',
    runTest: 'Run Scenario',
    details: 'Segments',
    hideDetails: 'Hide',
    ignore: 'Ignore',
    downloadNow: 'Download',
  },
  dashboard: {
    currentSpeed: 'Current Speed',
    totalDownloaded: 'Total Downloaded',
    activeDownloads: 'Active',
    completedDownloads: 'Completed',
    remainingTime: 'Remaining Time',
    networkStatus: 'Transfer State',
    speedGraphTitle: 'Download Speed',
    speedGraphSubtitle: 'Measured live from active HTTP/HTTPS byte streams (last 60 seconds)',
    recentDownloads: 'Recent Downloads',
    localTestTitle: 'Built-in Range & Recovery Verification Suite',
    localTestSubtitle: 'Run real local transfers to verify segmentation, pause/resume, drop recovery, ETag drift protection, and SHA-256 checks.',
    emptyTitle: 'No downloads yet',
    emptyBody: 'Add a direct HTTP/HTTPS URL or launch a built-in verification scenario to test multi-segment downloads and recovery.',
    networkIdle: 'Idle',
    networkActive: 'Downloading',
    networkLimited: 'Speed limited',
  },
  toolbar: {
    searchPlaceholder: 'Search filename or domain…',
    listView: 'List',
    compactView: 'Compact',
    allCategories: 'All Categories',
  },
  modal: {
    title: 'New Download',
    subtitle: 'Paste a direct HTTP/HTTPS link or run a local Range verification scenario.',
    urlLabel: 'Download URL',
    urlPlaceholder: 'https://example.com/archive.zip',
    filenameLabel: 'Custom Filename (optional)',
    filenamePlaceholder: 'Leave empty to detect automatically',
    connectionsLabel: 'Connections',
    queueLabel: 'Queue',
    priorityLabel: 'Priority',
    priorityHigh: 'High',
    priorityNormal: 'Normal',
    priorityLow: 'Low',
    expectedShaLabel: 'Expected SHA-256 (optional)',
    expectedShaPlaceholder: '64-character hex checksum for verification',
    speedLimitLabel: 'Speed Limit (KB/s, 0 = unlimited)',
    startNowLabel: 'Start download immediately',
    testScenariosTab: 'Local Test Suite',
    manualUrlTab: 'Direct URL',
    addButton: 'Start Download',
    adding: 'Adding…',
  },
  status: {
    Pending: 'Pending',
    Connecting: 'Connecting',
    Downloading: 'Downloading',
    Paused: 'Paused',
    Interrupted: 'Interrupted',
    Recovering: 'Recovering',
    Verifying: 'Verifying',
    Completed: 'Completed',
    Failed: 'Failed',
    Cancelled: 'Cancelled',
  },
  categories: {
    Documents: 'Documents',
    Videos: 'Videos',
    Music: 'Music',
    Images: 'Images',
    Archives: 'Archives',
    Software: 'Software',
    Other: 'Other',
  },
  verification: {
    unverified: 'Unverified',
    verified: 'SHA-256 verified',
    mismatch: 'Checksum mismatch',
    calculated_only: 'Hash recorded',
    warning: 'Executable warning',
    missing: 'File missing',
  },
  queues: {
    title: 'Download Queue',
    subtitle: 'Organize concurrent transfers with priority rules and scheduled windows.',
    newQueuePlaceholder: 'Queue name (e.g. Large Archives)',
    maxConcurrent: 'Max concurrent',
    priorityMode: 'Priority mode',
    scheduleWindow: 'Schedule window',
    activeItems: 'items',
    pausedLabel: 'Paused',
    runningLabel: 'Active',
    fifo: 'First in, first out',
    smallFirst: 'Small files first',
    largeFirst: 'Large files first',
    manual: 'Manual priority',
  },
  security: {
    title: 'Security Center',
    subtitle: 'Inspect SHA-256 checksums, file sizes, detected binary signatures, and executable warnings.',
    noticeTitle: 'Integrity verification notice',
    noticeBody: 'Calculating a SHA-256 hash verifies file consistency against a trusted expected checksum—it does not guarantee a file is free of malware. Downloaded files are never executed automatically. Windows Defender integration runs inside the native Tauri desktop build.',
    checkFileTitle: 'Verify Downloaded File',
    selectDownload: 'Select completed file',
    expectedChecksum: 'Trusted expected SHA-256 (optional)',
    verifyButton: 'Run Verification',
    historyTitle: 'Verification History',
    noHistory: 'No verification records yet. Complete a download to generate an automatic integrity record.',
    noCompleted: 'Complete a download first to run manual checksum verification.',
  },
  settings: {
    title: 'Settings',
    subtitle: 'All preferences persist locally. Zero telemetry, zero accounts, zero tracking.',
    generalSection: 'General & Storage',
    networkSection: 'Bandwidth & Connections',
    recoverySection: 'Retry & Recovery',
    browserSection: 'Browser Integration',
    appearanceSection: 'Appearance & Language',
    architectureSection: 'Desktop Runtime & Updates',
    themeLabel: 'Theme',
    themeDark: 'Dark',
    themeLight: 'Light',
    themeSystem: 'System',
    languageLabel: 'Language',
    defaultDir: 'Default download folder',
    maxSimultaneous: 'Max simultaneous downloads',
    connectionsPerDownload: 'Default connections per download',
    bandwidthProfile: 'Bandwidth profile',
    profileUnrestricted: 'Unrestricted',
    profileGaming: 'Gaming mode (512 KB/s)',
    profileStreaming: 'Video streaming mode (2 MB/s)',
    profileCustom: 'Custom limit',
    globalSpeedLimit: 'Global speed limit (KB/s, 0 = unlimited)',
    perDownloadLimit: 'Default per-download limit (KB/s)',
    autoRetry: 'Automatic retry on transient errors',
    maxRetries: 'Maximum retry attempts',
    retryInterval: 'Retry backoff base (seconds)',
    autoResumeStartup: 'Auto-resume interrupted tasks on startup',
    clipboardMonitoring: 'Prompt when pasting downloadable URLs',
    autoOrganize: 'Automatically sort files into category folders',
    autoVerify: 'Automatically calculate SHA-256 after completion',
    cleanupTemp: 'Remove temporary segment files when cancelled',
    browserInterception: 'Enable browser download interception (via Native Messaging)',
    excludedDomains: 'Excluded domains (comma-separated)',
    savedToast: 'Settings saved locally.',
  },
  clipboard: {
    detectedTitle: 'Downloadable link detected',
    detectedBody: 'Would you like to add this URL to MRZ Download Manager?',
  },
};

const tr: Translations = {
  appName: 'MRZ Download Manager',
  freeTagline: 'Sonsuza kadar ücretsiz · Açık kaynak · Yalnızca yerel',
  nav: {
    dashboard: 'Genel Bakış',
    all: 'Tüm İndirmeler',
    active: 'Aktif İndirmeler',
    completed: 'Tamamlananlar',
    paused: 'Duraklatılanlar',
    failed: 'Başarısızlar',
    queues: 'İndirme Kuyruğu',
    categories: 'Kategoriler',
    security: 'Güvenlik Merkezi',
    settings: 'Ayarlar',
  },
  actions: {
    newDownload: 'Yeni İndirme',
    pauseAll: 'Tümünü Duraklat',
    resumeAll: 'Tümünü Sürdür',
    pause: 'Duraklat',
    resume: 'Devam Et',
    restartFresh: 'Baştan Başlat',
    cancel: 'İptal Et',
    remove: 'Kaldır',
    saveFile: 'Dosyayı Kaydet',
    verify: 'SHA-256 Doğrula',
    refreshLink: 'Bağlantıyı Yenile',
    apply: 'Uygula',
    close: 'Kapat',
    createQueue: 'Kuyruk Ekle',
    saveSettings: 'Ayarları Kaydet',
    runTest: 'Senaryoyu Çalıştır',
    details: 'Parçalar',
    hideDetails: 'Gizle',
    ignore: 'Yoksay',
    downloadNow: 'İndir',
  },
  dashboard: {
    currentSpeed: 'Anlık Hız',
    totalDownloaded: 'Toplam İndirilen',
    activeDownloads: 'Aktif',
    completedDownloads: 'Tamamlanan',
    remainingTime: 'Kalan Süre',
    networkStatus: 'Aktarım Durumu',
    speedGraphTitle: 'İndirme Hızı',
    speedGraphSubtitle: 'Aktif HTTP/HTTPS bayt akışlarından canlı ölçüm (son 60 saniye)',
    recentDownloads: 'Son İndirmeler',
    localTestTitle: 'Yerleşik Range ve Kurtarma Doğrulama Paketi',
    localTestSubtitle: 'Çok parçalı indirme, duraklat/devam et, kopma kurtarma, ETag değişimi koruması ve SHA-256 doğrulamasını gerçek yerel aktarımla test edin.',
    emptyTitle: 'Henüz indirme yok',
    emptyBody: 'Doğrudan bir HTTP/HTTPS bağlantısı ekleyin veya çok parçalı indirme ve kurtarmayı test etmek için yerleşik doğrulama senaryosunu başlatın.',
    networkIdle: 'Boşta',
    networkActive: 'İndiriliyor',
    networkLimited: 'Hız sınırlı',
  },
  toolbar: {
    searchPlaceholder: 'Dosya adı veya alan adı ara…',
    listView: 'Liste',
    compactView: 'Kompakt',
    allCategories: 'Tüm Kategoriler',
  },
  modal: {
    title: 'Yeni İndirme',
    subtitle: 'Doğrudan bir HTTP/HTTPS bağlantısı yapıştırın veya yerel Range doğrulama senaryosu çalıştırın.',
    urlLabel: 'İndirme Bağlantısı (URL)',
    urlPlaceholder: 'https://ornek.com/arsiv.zip',
    filenameLabel: 'Özel Dosya Adı (isteğe bağlı)',
    filenamePlaceholder: 'Otomatik algılamak için boş bırakın',
    connectionsLabel: 'Bağlantı Sayısı',
    queueLabel: 'Kuyruk',
    priorityLabel: 'Öncelik',
    priorityHigh: 'Yüksek',
    priorityNormal: 'Normal',
    priorityLow: 'Düşük',
    expectedShaLabel: 'Beklenen SHA-256 (isteğe bağlı)',
    expectedShaPlaceholder: 'Doğrulama için 64 karakterlik hex özet',
    speedLimitLabel: 'Hız Sınırı (KB/sn, 0 = sınırsız)',
    startNowLabel: 'İndirmeyi hemen başlat',
    testScenariosTab: 'Yerel Test Paketi',
    manualUrlTab: 'Doğrudan URL',
    addButton: 'İndirmeyi Başlat',
    adding: 'Ekleniyor…',
  },
  status: {
    Pending: 'Bekliyor',
    Connecting: 'Bağlanıyor',
    Downloading: 'İndiriliyor',
    Paused: 'Duraklatıldı',
    Interrupted: 'Kesildi',
    Recovering: 'Kurtarılıyor',
    Verifying: 'Doğrulanıyor',
    Completed: 'Tamamlandı',
    Failed: 'Başarısız',
    Cancelled: 'İptal Edildi',
  },
  categories: {
    Documents: 'Belgeler',
    Videos: 'Videolar',
    Music: 'Müzik',
    Images: 'Görseller',
    Archives: 'Arşivler',
    Software: 'Yazılım',
    Other: 'Diğer',
  },
  verification: {
    unverified: 'Doğrulanmadı',
    verified: 'SHA-256 doğrulandı',
    mismatch: 'Özet uyuşmuyor',
    calculated_only: 'Özet hesaplandı',
    warning: 'Çalıştırılabilir dosya uyarısı',
    missing: 'Dosya bulunamadı',
  },
  queues: {
    title: 'İndirme Kuyruğu',
    subtitle: 'Eşzamanlı indirmeleri öncelik kuralları ve zamanlama aralıklarıyla yönetin.',
    newQueuePlaceholder: 'Kuyruk adı (ör. Büyük Arşivler)',
    maxConcurrent: 'Eşzamanlı sınır',
    priorityMode: 'Öncelik kuralı',
    scheduleWindow: 'Zamanlama aralığı',
    activeItems: 'öğe',
    pausedLabel: 'Duraklatıldı',
    runningLabel: 'Aktif',
    fifo: 'İlk giren ilk çıkar',
    smallFirst: 'Küçük dosyalar önce',
    largeFirst: 'Büyük dosyalar önce',
    manual: 'Manuel öncelik',
  },
  security: {
    title: 'Güvenlik Merkezi',
    subtitle: 'SHA-256 özetlerini, dosya boyutlarını, ikili imzaları ve çalıştırılabilir dosya uyarılarını inceleyin.',
    noticeTitle: 'Bütünlük doğrulama bilgilendirmesi',
    noticeBody: 'SHA-256 hesaplaması yalnızca dosyanın güvenilir bir beklenen özetle tutarlılığını doğrular; zararsız olduğunu tek başına kanıtlamaz. İndirilen dosyalar asla otomatik çalıştırılmaz. Windows Defender entegrasyonu yerel Tauri masaüstü sürümünde çalışır.',
    checkFileTitle: 'İndirilen Dosyayı Doğrula',
    selectDownload: 'Tamamlanan dosya seçin',
    expectedChecksum: 'Güvenilir beklenen SHA-256 (isteğe bağlı)',
    verifyButton: 'Doğrulamayı Çalıştır',
    historyTitle: 'Doğrulama Geçmişi',
    noHistory: 'Henüz doğrulama kaydı yok. Otomatik bütünlük kaydı oluşturmak için bir indirme tamamlayın.',
    noCompleted: 'Manuel özet doğrulaması için önce bir indirme tamamlayın.',
  },
  settings: {
    title: 'Ayarlar',
    subtitle: 'Tüm tercihler yerel olarak saklanır. Telemetri yok, hesap zorunluluğu yok, izleme yok.',
    generalSection: 'Genel ve Depolama',
    networkSection: 'Bant Genişliği ve Bağlantılar',
    recoverySection: 'Yeniden Deneme ve Kurtarma',
    browserSection: 'Tarayıcı Entegrasyonu',
    appearanceSection: 'Görünüm ve Dil',
    architectureSection: 'Masaüstü Çalışma Zamanı ve Güncellemeler',
    themeLabel: 'Tema',
    themeDark: 'Koyu',
    themeLight: 'Açık',
    themeSystem: 'Sistem',
    languageLabel: 'Dil',
    defaultDir: 'Varsayılan indirme klasörü',
    maxSimultaneous: 'En fazla eşzamanlı indirme',
    connectionsPerDownload: 'İndirme başına varsayılan bağlantı',
    bandwidthProfile: 'Bant genişliği profili',
    profileUnrestricted: 'Sınırsız',
    profileGaming: 'Oyun modu (512 KB/sn)',
    profileStreaming: 'Video akış modu (2 MB/sn)',
    profileCustom: 'Özel sınır',
    globalSpeedLimit: 'Genel hız sınırı (KB/sn, 0 = sınırsız)',
    perDownloadLimit: 'İndirme başına varsayılan sınır (KB/sn)',
    autoRetry: 'Geçici hatalarda otomatik yeniden dene',
    maxRetries: 'En fazla yeniden deneme',
    retryInterval: 'Yeniden deneme taban süresi (saniye)',
    autoResumeStartup: 'Başlangıçta kesilen indirmeleri otomatik sürdür',
    clipboardMonitoring: 'İndirilebilir bağlantı yapıştırıldığında sor',
    autoOrganize: 'Dosyaları kategori klasörlerine otomatik ayır',
    autoVerify: 'Tamamlandıktan sonra otomatik SHA-256 hesapla',
    cleanupTemp: 'İptal edildiğinde geçici parça dosyalarını temizle',
    browserInterception: 'Tarayıcı indirme yakalamayı etkinleştir (Native Messaging)',
    excludedDomains: 'Hariç tutulan alan adları (virgülle ayrılmış)',
    savedToast: 'Ayarlar yerel olarak kaydedildi.',
  },
  clipboard: {
    detectedTitle: 'İndirilebilir bağlantı algılandı',
    detectedBody: 'Bu bağlantıyı MRZ Download Manager ile indirmek ister misiniz?',
  },
};

export function getTranslations(lang: LanguageCode): Translations {
  return lang === 'tr' ? tr : en;
}
