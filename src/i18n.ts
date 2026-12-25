import type { DownloadStatus, LanguageCode } from './types';

export interface Translations {
  appName: string;
  freeTagline: string;
  nav: {
    dashboard: string;
    downloads: string;
    smart: string;
    queues: string;
    scheduled: string;
    categories: string;
    stats: string;
    security: string;
    browser: string;
    plugins: string;
    settings: string;
  };
  modes: {
    basic: string;
    advanced: string;
    expert: string;
  };
  filters: {
    all: string;
    active: string;
    completed: string;
    paused: string;
    failed: string;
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
    analyzeLink: string;
    analyzing: string;
    renameAndKeep: string;
    overwriteExisting: string;
    exportJson: string;
    exportCsv: string;
    importJson: string;
    resetStats: string;
    addCategory: string;
    deleteLabel: string;
    addProfile: string;
    enable: string;
    disable: string;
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
    diskSpace: string;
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
    profileLabel: string;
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
    duplicateTitle: string;
    analysisTitle: string;
  };
  status: Record<DownloadStatus, string>;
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
    shutdownOption: string;
  };
  security: {
    title: string;
    subtitle: string;
    noticeTitle: string;
    noticeBody: string;
    checkFileTitle: string;
    expectedChecksum: string;
    verifyButton: string;
    historyTitle: string;
    noHistory: string;
    noCompleted: string;
  };
  clipboard: {
    detectedTitle: string;
  };
}

const en: Translations = {
  appName: 'MRZ Download Manager',
  freeTagline: 'Free forever · Open source · Local only',
  nav: {
    dashboard: 'Overview',
    downloads: 'Downloads',
    smart: 'Smart Tools',
    queues: 'Download Queue',
    scheduled: 'Scheduled Downloads',
    categories: 'Categories',
    stats: 'Statistics',
    security: 'Security Center',
    browser: 'Browser Integration',
    plugins: 'Plugins',
    settings: 'Settings',
  },
  modes: {
    basic: 'Basic',
    advanced: 'Advanced',
    expert: 'Expert',
  },
  filters: {
    all: 'All',
    active: 'Active',
    completed: 'Completed',
    paused: 'Paused',
    failed: 'Failed',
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
    verify: 'Verify Checksums',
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
    analyzeLink: 'Analyze Link',
    analyzing: 'Analyzing…',
    renameAndKeep: 'Rename & Keep Both',
    overwriteExisting: 'Overwrite Existing',
    exportJson: 'Export JSON',
    exportCsv: 'Export CSV',
    importJson: 'Import JSON',
    resetStats: 'Reset Statistics',
    addCategory: 'Add Category',
    deleteLabel: 'Delete',
    addProfile: 'Add Profile',
    enable: 'Enable',
    disable: 'Disable',
  },
  dashboard: {
    currentSpeed: 'Current Speed',
    totalDownloaded: 'Total Downloaded',
    activeDownloads: 'Active',
    completedDownloads: 'Completed',
    remainingTime: 'Remaining Time',
    networkStatus: 'Transfer State',
    speedGraphTitle: 'Download Speed',
    speedGraphSubtitle: 'Live measurements from active HTTP/HTTPS streams (last 60s)',
    recentDownloads: 'Recent Downloads',
    localTestTitle: 'Built-in Range & Recovery Verification Suite',
    localTestSubtitle: 'Run real local transfers to verify segmentation, drop recovery, ETag drift protection, SHA-256 and SHA-512 checks.',
    emptyTitle: 'No downloads yet',
    emptyBody: 'Analyze a direct HTTP/HTTPS URL or run a built-in verification scenario to test segmented downloads and recovery.',
    networkIdle: 'Idle',
    networkActive: 'Downloading',
    networkLimited: 'Speed limited',
    diskSpace: 'Free Disk Space',
  },
  toolbar: {
    searchPlaceholder: 'Search filename or domain…',
    listView: 'List',
    compactView: 'Compact',
    allCategories: 'All Categories',
  },
  modal: {
    title: 'New Download',
    subtitle: 'Analyze a direct HTTP/HTTPS URL or launch a local Range verification scenario.',
    urlLabel: 'Download URL',
    urlPlaceholder: 'https://example.com/archive.zip',
    filenameLabel: 'Custom Filename (optional)',
    filenamePlaceholder: 'Leave empty to detect automatically',
    connectionsLabel: 'Connections',
    queueLabel: 'Queue',
    profileLabel: 'Download Profile',
    priorityLabel: 'Priority',
    priorityHigh: 'High',
    priorityNormal: 'Normal',
    priorityLow: 'Low',
    expectedShaLabel: 'Expected SHA-256 / SHA-512 (optional)',
    expectedShaPlaceholder: '64-char SHA-256 or 128-char SHA-512 hex digest',
    speedLimitLabel: 'Speed Limit (KB/s, 0 = unlimited)',
    startNowLabel: 'Start download immediately',
    testScenariosTab: 'Local Test Suite',
    manualUrlTab: 'Direct URL',
    addButton: 'Start Download',
    adding: 'Adding…',
    duplicateTitle: 'Duplicate filename detected',
    analysisTitle: 'Link Analysis Report',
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
  verification: {
    unverified: 'Unverified',
    verified: 'Checksum verified',
    mismatch: 'Integrity mismatch',
    calculated_only: 'Hashes recorded',
    warning: 'Security warning',
    missing: 'File missing',
  },
  queues: {
    title: 'Download Queue',
    subtitle: 'Manage concurrent transfers, priority ordering, and scheduling.',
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
    shutdownOption: 'Shut down PC after queue completes (Windows desktop only, explicit confirmation)',
  },
  security: {
    title: 'Security Center',
    subtitle: 'SHA-256 & SHA-512 verification, MIME-vs-extension mismatch alerts, and executable warnings.',
    noticeTitle: 'Security & verification disclosure',
    noticeBody: 'Checksums verify consistency against a trusted expected hash—never safety from malware on their own. Downloaded files are never executed automatically. Windows digital signature inspection and Defender scanning run inside the native Windows Tauri build and are not performed in this Linux preview.',
    checkFileTitle: 'Verify Downloaded File',
    expectedChecksum: 'Expected SHA-256 (64 hex) or SHA-512 (128 hex)',
    verifyButton: 'Run Verification',
    historyTitle: 'Security Reports & History',
    noHistory: 'No security reports yet. Complete a download to generate a full report.',
    noCompleted: 'Complete a download first to run manual checksum verification.',
  },
  clipboard: {
    detectedTitle: 'Downloadable link detected',
  },
};

const tr: Translations = {
  appName: 'MRZ Download Manager',
  freeTagline: 'Sonsuza kadar ücretsiz · Açık kaynak · Yalnızca yerel',
  nav: {
    dashboard: 'Genel Bakış',
    downloads: 'İndirilenler',
    smart: 'Akıllı Araçlar',
    queues: 'İndirme Kuyruğu',
    scheduled: 'Zamanlanmış İndirmeler',
    categories: 'Kategoriler',
    stats: 'İstatistikler',
    security: 'Güvenlik Merkezi',
    browser: 'Tarayıcı Entegrasyonu',
    plugins: 'Eklentiler',
    settings: 'Ayarlar',
  },
  modes: {
    basic: 'Temel',
    advanced: 'Gelişmiş',
    expert: 'Uzman',
  },
  filters: {
    all: 'Tümü',
    active: 'Aktif',
    completed: 'Tamamlanan',
    paused: 'Duraklatılan',
    failed: 'Başarısız',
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
    verify: 'Özet Doğrula',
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
    analyzeLink: 'Bağlantıyı Analiz Et',
    analyzing: 'Analiz ediliyor…',
    renameAndKeep: 'Yeniden Adlandır',
    overwriteExisting: 'Üzerine Yaz',
    exportJson: 'JSON Dışa Aktar',
    exportCsv: 'CSV Dışa Aktar',
    importJson: 'JSON İçe Aktar',
    resetStats: 'İstatistikleri Sıfırla',
    addCategory: 'Kategori Ekle',
    deleteLabel: 'Sil',
    addProfile: 'Profil Ekle',
    enable: 'Etkinleştir',
    disable: 'Devre Dışı Bırak',
  },
  dashboard: {
    currentSpeed: 'Anlık Hız',
    totalDownloaded: 'Toplam İndirilen',
    activeDownloads: 'Aktif',
    completedDownloads: 'Tamamlanan',
    remainingTime: 'Kalan Süre',
    networkStatus: 'Aktarım Durumu',
    speedGraphTitle: 'İndirme Hızı',
    speedGraphSubtitle: 'Aktif HTTP/HTTPS akışlarından canlı ölçüm (son 60 saniye)',
    recentDownloads: 'Son İndirmeler',
    localTestTitle: 'Yerleşik Range ve Kurtarma Doğrulama Paketi',
    localTestSubtitle: 'Parçalı indirme, kopma kurtarma, ETag değişim koruması, SHA-256 ve SHA-512 doğrulamasını test edin.',
    emptyTitle: 'Henüz indirme yok',
    emptyBody: 'Bir HTTP/HTTPS bağlantısını analiz edin veya parçalı indirme ve kurtarmayı test etmek için yerleşik doğrulama senaryosunu başlatın.',
    networkIdle: 'Boşta',
    networkActive: 'İndiriliyor',
    networkLimited: 'Hız sınırlı',
    diskSpace: 'Boş Disk Alanı',
  },
  toolbar: {
    searchPlaceholder: 'Dosya adı veya alan adı ara…',
    listView: 'Liste',
    compactView: 'Kompakt',
    allCategories: 'Tüm Kategoriler',
  },
  modal: {
    title: 'Yeni İndirme',
    subtitle: 'Doğrudan bir HTTP/HTTPS bağlantısını analiz edin veya yerel doğrulama senaryosu başlatın.',
    urlLabel: 'İndirme Bağlantısı (URL)',
    urlPlaceholder: 'https://ornek.com/arsiv.zip',
    filenameLabel: 'Özel Dosya Adı (isteğe bağlı)',
    filenamePlaceholder: 'Otomatik algılamak için boş bırakın',
    connectionsLabel: 'Bağlantı Sayısı',
    queueLabel: 'Kuyruk',
    profileLabel: 'İndirme Profili',
    priorityLabel: 'Öncelik',
    priorityHigh: 'Yüksek',
    priorityNormal: 'Normal',
    priorityLow: 'Düşük',
    expectedShaLabel: 'Beklenen SHA-256 / SHA-512 (isteğe bağlı)',
    expectedShaPlaceholder: '64 karakter SHA-256 veya 128 karakter SHA-512 hex özet',
    speedLimitLabel: 'Hız Sınırı (KB/sn, 0 = sınırsız)',
    startNowLabel: 'İndirmeyi hemen başlat',
    testScenariosTab: 'Yerel Test Paketi',
    manualUrlTab: 'Doğrudan URL',
    addButton: 'İndirmeyi Başlat',
    adding: 'Ekleniyor…',
    duplicateTitle: 'Yinelenen dosya adı tespit edildi',
    analysisTitle: 'Bağlantı Analiz Raporu',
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
  verification: {
    unverified: 'Doğrulanmadı',
    verified: 'Özet doğrulandı',
    mismatch: 'Bütünlük uyuşmuyor',
    calculated_only: 'Özetler hesaplandı',
    warning: 'Güvenlik uyarısı',
    missing: 'Dosya bulunamadı',
  },
  queues: {
    title: 'İndirme Kuyruğu',
    subtitle: 'Eşzamanlı indirmeleri, öncelik sıralamasını ve zamanlama aralıklarını yönetin.',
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
    shutdownOption: 'Kuyruk tamamlandığında bilgisayarı kapat (yalnızca Windows masaüstü sürümü, açık onay gerektirir)',
  },
  security: {
    title: 'Güvenlik Merkezi',
    subtitle: 'SHA-256 ve SHA-512 doğrulaması, MIME-uzantı uyuşmazlığı ve çalıştırılabilir dosya uyarıları.',
    noticeTitle: 'Güvenlik ve doğrulama bilgilendirmesi',
    noticeBody: 'Özet doğrulaması yalnızca güvenilir bir beklenen özetle tutarlılığı ölçer; dosyanın zararsız olduğunu tek başına kanıtlamaz. İndirilen dosyalar asla otomatik çalıştırılmaz. Windows dijital imza kontrolü ve Defender taraması yerel Windows Tauri sürümünde çalışır; bu Linux önizlemesinde yapılmaz.',
    checkFileTitle: 'İndirilen Dosyayı Doğrula',
    expectedChecksum: 'Beklenen SHA-256 (64 hex) veya SHA-512 (128 hex)',
    verifyButton: 'Doğrulamayı Çalıştır',
    historyTitle: 'Güvenlik Raporları ve Geçmiş',
    noHistory: 'Henüz güvenlik raporu yok. Rapor oluşturmak için bir indirme tamamlayın.',
    noCompleted: 'Manuel özet doğrulaması için önce bir indirme tamamlayın.',
  },
  clipboard: {
    detectedTitle: 'İndirilebilir bağlantı algılandı',
  },
};

export function getTranslations(lang: LanguageCode): Translations {
  return lang === 'tr' ? tr : en;
}

export function localizeCategory(name: string, lang: LanguageCode): string {
  if (lang === 'en') return name;
  const map: Record<string, string> = {
    Documents: 'Belgeler',
    Pictures: 'Görseller',
    Images: 'Görseller',
    Videos: 'Videolar',
    Music: 'Müzik',
    Archives: 'Arşivler',
    Software: 'Yazılım',
    Other: 'Diğer',
  };
  return map[name] || name;
}
