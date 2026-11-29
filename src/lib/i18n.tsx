'use client';

import React, { createContext, useContext, useEffect, useState } from 'react';
import type { Language } from '@/types/echo';

const dictionary = {
  id: {
    brandSubtitle: 'Co-Pilot Kuliah Multimodal Real-Time',
    calmMode: 'Mode Tenang',
    bionicMode: 'Bionic Read',
    apiKeys: 'API Keys',
    supabaseLive: 'Supabase Terhubung',
    supabaseOffline: 'Mode Lokal',
    heroBadge: 'SMART CAMPUS • AKSESIBILITAS KULIAH',
    heroTitle: 'Pahami Setiap Kuliah Secara Real-Time.',
    heroSubtitle:
      'Sinkronkan slide PDF atau suara dosen menjadi ringkasan terstruktur, diagram visual otomatis, penanda ujian DHH, dan kuis audio bertimestamp.',
    demoJudgeBtn: '⚡ Jalankan Demo Live',
    hostCardTitle: 'Buka Kelas Baru',
    hostCardDesc:
      'Mulai sesi kuliah kolaboratif, rekam suara dosen real-time, dan bagikan kode room ke mahasiswa.',
    roomTitleLabel: 'Judul Mata Kuliah',
    roomTitlePlaceholder: 'Contoh: Struktur Data & Algoritma Graf',
    modeAutoSlide: 'Auto-Listen → PPT',
    modeAutoSlideDesc:
      'Rekam penjelasan dosen penuh (2–3 jam), lalu klik Stop untuk langsung jadi slide PPT bergambar.',
    modePdfSync: 'PDF Sync Co-Pilot',
    modePdfSyncDesc:
      'Upload slide PDF dosen. Fokus materi inti otomatis, bebas header/footer, & sinkron ID/EN.',
    uploadPdfLabel: 'Unggah File PDF Slide Kuliah',
    pdfLoadedPages: 'halaman siap disinkronkan',
    createRoomBtn: 'Mulai Sesi & Buka Room',
    creatingRoom: 'Menyiapkan Room...',
    joinCardTitle: 'Gabung Kelas',
    joinCardDesc:
      'Masukkan kode room 6 karakter dari dosen atau pilih kelas aktif di bawah.',
    roomCodePlaceholder: 'Contoh: ITB402',
    joinRoomBtn: 'Gabung Room',
    recentRoomsTitle: 'Room Aktif Terbaru',
    noRecentRooms: 'Belum ada room aktif. Buat room baru atau jalankan Demo Live.',
    featuresHeading: 'Fitur Utama & Inovasi Aksesibilitas',
    feat1Title: 'PDF Sync & Auto-Slide',
    feat1Desc: 'Suara dosen langsung disaring menjadi slide ringkas terstruktur atau disinkronkan ke halaman PDF.',
    feat2Title: 'Highlight → Flowchart',
    feat2Desc: 'Blok kalimat sulit untuk memunculkan analogi sederhana dan diagram Mermaid.js seketika.',
    feat3Title: 'DHH Exam Alert',
    feat3Desc: 'Deteksi otomatis kata kunci ujian ("keluar di UTS") dan radar kebingungan anonim.',
    feat4Title: 'Kuis Audio Timestamp',
    feat4Desc: 'Salah menjawab? Klik tombol timestamp untuk memutar ulang detik penjelasan dosen.',
    // Workspace
    backLobby: '← Lobi',
    roleHost: 'Peran: Host (Dosen/Mic)',
    roleStudent: 'Peran: Mahasiswa',
    switchRole: 'Ganti Peran',
    copyCode: 'Salin Kode',
    copied: 'Tersalin!',
    confusionHeatmap: 'Radar Slide Sulit',
    exportNotes: 'Ekspor Catatan (.md)',
    goToQuiz: 'Buka Kuis',
    leftPdfTitle: 'Slide PDF Kuliah (Auto-Sync)',
    leftAutoTitle: 'Daftar Slide Otomatis & Transkrip Suara',
    followHost: 'Ikuti Slide Aktif',
    prevSlide: 'Prev',
    nextSlide: 'Next',
    highlightHint: 'Blok / seleksi teks di bawah ini untuk membuat Analogi & Flowchart AI:',
    explainBtn: '✨ Jelaskan AI',
    explaining: 'Menganalisis...',
    flagConfusedBtn: '✋ Tandai Slide Sulit',
    flaggedToast: 'Tanda bingung anonim terkirim ke kelas!',
    smartSlideHeader: 'SMART READABLE SLIDE',
    examAlertBadge: '🚨 POTENSI UJIAN',
    keyTermLabel: 'ISTILAH KUNCI',
    noSmartSlideYet: 'Mulai mikrofon atau demo dosen di bawah agar AI otomatis menyusun slide yang mudah dibaca.',
    recommendationsTitle: '🎯 Rekomendasi Pintar AI',
    recPrereq: 'Konsep Prasyarat',
    recAsk: 'Pertanyaan untuk Dosen',
    recNext: 'Topik Lanjutan',
    highlightResultsTitle: '🧠 Penjelasan Visual & Analogi Mahasiswa',
    analogyLabel: 'Analogi Sederhana',
    flowchartLabel: 'Diagram Alur (Mermaid.js)',
    // STT Dock
    startMic: '🎙️ Mulai Mic',
    stopMic: '⏹️ Stop Mic',
    cutNewSlide: '➕ Slide Baru',
    simulateStep: '▶️ Demo',
    autoPlayDemo: '⚡ Auto-Play Simulasi Penuh',
    stopAutoDemo: '⏸️ Jeda Simulasi',
    manualSpeechPlaceholder: 'Ketik atau tempel ucapan dosen di sini...',
    sendSpeech: 'Kirim',
    endAndQuizBtn: '🏁 Kuis',
    generatingQuiz: 'Menyusun Kuis & Menyimpan Audio...',
    liveCaptionTitle: 'LIVE CAPTION DHH',
    micUnsupported: 'Browser ini tidak mendukung Web Speech API; gunakan Chrome/Edge, Deepgram key, atau input teks/demo.',
    // Quiz
    quizTitle: 'Kuis Pemahaman & Audio Seek',
    quizSubtitle: 'Uji pemahamanmu dari kuliah barusan. Jika keliru, klik tombol timestamp untuk langsung mendengar ulang penjelasan dosen.',
    scoreLabel: 'Skor',
    backToRoom: 'Kembali ke Ruang Kuliah',
    audioPlayerTitle: 'Rekaman Audio Kuliah',
    noAudioRecording: 'Sesi ini memakai mode simulasi/teks tanpa file audio mic — klik tombol Replay di tiap soal untuk memutar ulang suara AI tepat pada penjelasan dosen.',
    seekAudioBtn: '⏪ Putar di',
    correctLabel: 'Tepat! Pemahaman sudah sinkron.',
    incorrectLabel: 'Perlu Review — Dengarkan lagi penjelasan dosen:',
    questionWord: 'Pertanyaan',
    slidesTab: 'Slide',
    // Cute Roblox TTS & Tabs
    previewVoiceBtn: '🔊 Coba Suara AI',
    readSlideBtn: '🔊 Bacakan Slide',
    stopVoiceBtn: '⏹️ Stop Suara',
    listenAnalogyBtn: '🔊 Dengar Analogi',
    tabSummary: 'Ringkasan',
    tabFlowchart: 'Flowchart',
    tabRecs: 'Insights',
    autoFixBadge: '✨ Auto-Fix',
    quickTestChip: 'Tes Auto-Fix: "kita buat flocar untuk binari tri secara ril taim"',
    voiceStyleLabel: 'Kecepatan Suara AI',
    voiceChibi: 'Tenang',
    voiceEnergetic: 'Cepat',
    voiceNormal: 'Normal',
    testVoiceBtn: '🔊 Tes Suara',
    noFlowchartYet: 'Belum ada diagram pada slide ini. Blok kalimat sulit untuk membuat flowchart!',
    noRecsYet: 'Mulai bicara atau kirim kalimat dosen untuk memunculkan rekomendasi belajar AI.',
    // Settings & Refined UI
    settingsTitle: 'Pengaturan',
    accessibilitySection: 'Aksesibilitas',
    voiceSection: 'Kecepatan Suara AI (TTS)',
    configSection: 'Konfigurasi',
    calmModeDesc: 'Redam kontras & animasi untuk fokus ADHD',
    bionicModeDesc: 'Tebalkan awal kata agar lebih cepat dibaca',
    defaultBadge: 'Utama',
    retryQuiz: 'Ulangi Kuis',
    tabTranscript: 'Transkrip',
    pdfDropHint: 'Klik untuk memilih file .pdf dari perangkatmu',
    quizEmptyHint: 'Kuis belum dibuat untuk room ini. Pilih jumlah soal di atas (default 5 soal) lalu klik Buat Kuis untuk menggabungkan semua materi kuliah secara otomatis.',
    quizDoneSummary: 'Semua soal terjawab. Gunakan tombol timestamp kapan saja untuk mengulang bagian yang belum mantap.',
  },
  en: {
    brandSubtitle: 'Real-Time Multimodal Lecture Co-Pilot',
    calmMode: 'Calm Mode',
    bionicMode: 'Bionic Read',
    apiKeys: 'API Keys',
    supabaseLive: 'Supabase Connected',
    supabaseOffline: 'Local Sync',
    heroBadge: 'SMART CAMPUS • ACCESSIBLE LECTURES',
    heroTitle: 'Understand Every Lecture in Real Time.',
    heroSubtitle:
      'Sync lecture PDFs or live speech into structured smart slides, instant visual flowcharts, DHH exam alerts, and timestamped audio quizzes.',
    demoJudgeBtn: '⚡ Launch Live Demo',
    hostCardTitle: 'Host Lecture',
    hostCardDesc:
      'Start a live collaborative classroom. Capture lecturer speech in real time and share the room code.',
    roomTitleLabel: 'Lecture Title',
    roomTitlePlaceholder: 'e.g. Data Structures & Graph Algorithms',
    modeAutoSlide: 'Auto-Listen → PPT',
    modeAutoSlideDesc:
      'Record full lectures (up to 2–3 hrs), then hit Stop to compile a visual PPT deck with cute illustrations.',
    modePdfSync: 'PDF Sync Co-Pilot',
    modePdfSyncDesc:
      'Upload lecture PDF slides. Extracts core material only, strips noise, and syncs live ID/EN.',
    uploadPdfLabel: 'Upload Lecture PDF Slides',
    pdfLoadedPages: 'pages ready to sync',
    createRoomBtn: 'Start Lecture Room',
    creatingRoom: 'Creating Room...',
    joinCardTitle: 'Join Classroom',
    joinCardDesc:
      'Enter the 6-character room code from your host or pick an active classroom below.',
    roomCodePlaceholder: 'e.g. ITB402',
    joinRoomBtn: 'Join Room',
    recentRoomsTitle: 'Recent Live Rooms',
    noRecentRooms: 'No active rooms yet. Create one or launch the Live Demo.',
    featuresHeading: 'Core Features & Accessibility Innovations',
    feat1Title: 'PDF Sync & Auto-Slide',
    feat1Desc: 'Spoken explanations become crisp structured slides or auto-scroll alongside uploaded PDF pages.',
    feat2Title: 'Highlight → Flowchart',
    feat2Desc: 'Select confusing slide text to instantly generate an everyday analogy and Mermaid.js flowchart.',
    feat3Title: 'DHH Exam Alert',
    feat3Desc: 'Auto-flags spoken exam hints plus live anonymous slide confusion tracking.',
    feat4Title: 'Audio Timestamp Quiz',
    feat4Desc: 'Missed a question? Click the timestamp button to replay the exact second the lecturer explained it.',
    backLobby: '← Lobby',
    roleHost: 'Role: Host (Mic/Slides)',
    roleStudent: 'Role: Student',
    switchRole: 'Switch Role',
    copyCode: 'Copy Code',
    copied: 'Copied!',
    confusionHeatmap: 'Confusion Heatmap',
    exportNotes: 'Export Study Pack (.md)',
    goToQuiz: 'Open Quiz',
    leftPdfTitle: 'Lecturer PDF Slides (Auto-Sync)',
    leftAutoTitle: 'Auto-Generated Slide Deck & Speech Stream',
    followHost: 'Follow Active Slide',
    prevSlide: 'Prev',
    nextSlide: 'Next',
    highlightHint: 'Select / highlight any text below to generate an AI Analogy & Flowchart:',
    explainBtn: '✨ Explain AI',
    explaining: 'Analyzing...',
    flagConfusedBtn: '✋ Flag Confusing Slide',
    flaggedToast: 'Anonymous confusion flag sent to the room!',
    smartSlideHeader: 'SMART READABLE SLIDE',
    examAlertBadge: '🚨 EXAM ALERT',
    keyTermLabel: 'KEY TERM',
    noSmartSlideYet: 'Start the microphone or click Demo below so AI builds readable slides in real time.',
    recommendationsTitle: '🎯 AI Smart Study Recommendations',
    recPrereq: 'Prerequisite Concept',
    recAsk: 'Suggested Question for Lecturer',
    recNext: 'Next Study Topic',
    highlightResultsTitle: '🧠 Student Highlight Analogies & Flowcharts',
    analogyLabel: 'Simple Analogy',
    flowchartLabel: 'Visual Flowchart (Mermaid.js)',
    startMic: '🎙️ Start Mic',
    stopMic: '⏹️ Stop Mic',
    cutNewSlide: '➕ New Slide',
    simulateStep: '▶️ Demo',
    autoPlayDemo: '⚡ Auto-Play Full Demo',
    stopAutoDemo: '⏸️ Pause Demo',
    manualSpeechPlaceholder: 'Type or paste a lecturer sentence here...',
    sendSpeech: 'Send',
    endAndQuizBtn: '🏁 Quiz',
    generatingQuiz: 'Generating Quiz & Saving Audio...',
    liveCaptionTitle: 'DHH LIVE CAPTIONS',
    micUnsupported: 'Web Speech API unavailable here; use Chrome/Edge, Deepgram key, or the demo/text box.',
    quizTitle: 'Comprehension Quiz & Audio Seek',
    quizSubtitle: 'Check your understanding. On any missed answer, click the timestamp button to jump right back to that moment.',
    scoreLabel: 'Score',
    backToRoom: 'Back to Lecture Room',
    audioPlayerTitle: 'Lecture Audio Recording',
    noAudioRecording: 'This session ran without a mic recording — clicking Replay speaks the exact timestamped lecturer excerpt using AI voice.',
    seekAudioBtn: '⏪ Replay at',
    correctLabel: 'Spot on! Concept mastered.',
    incorrectLabel: 'Review needed — Jump back to the lecturer explanation:',
    questionWord: 'Question',
    slidesTab: 'Slide',
    // Cute Roblox TTS & Tabs
    previewVoiceBtn: '🔊 Preview AI Voice',
    readSlideBtn: '🔊 Read Slide Aloud',
    stopVoiceBtn: '⏹️ Stop Voice',
    listenAnalogyBtn: '🔊 Hear Analogy',
    tabSummary: 'Summary',
    tabFlowchart: 'Flowchart',
    tabRecs: 'Insights',
    autoFixBadge: '✨ Auto-Fix',
    quickTestChip: 'Test Auto-Fix: "we make a flocar for binari tri in ril taim"',
    voiceStyleLabel: 'AI Reading Speed',
    voiceChibi: 'Calm',
    voiceEnergetic: 'Fast',
    voiceNormal: 'Normal',
    testVoiceBtn: '🔊 Test Voice',
    noFlowchartYet: 'No flowchart on this slide yet. Highlight any tricky sentence to generate one!',
    noRecsYet: 'Start speaking or send a lecturer sentence to unlock AI study recommendations.',
    // Settings & Refined UI
    settingsTitle: 'Settings',
    accessibilitySection: 'Accessibility',
    voiceSection: 'AI Reading Speed (TTS)',
    configSection: 'Configuration',
    calmModeDesc: 'Soften accents & motion for ADHD focus',
    bionicModeDesc: 'Bold word stems for faster scanning',
    defaultBadge: 'Default',
    retryQuiz: 'Retry Quiz',
    tabTranscript: 'Transcript',
    pdfDropHint: 'Click to browse a .pdf file from your device',
    quizEmptyHint: 'No quiz generated yet for this room. Choose your question count above (default 5) and click Generate Quiz to combine all lecture materials automatically.',
    quizDoneSummary: 'All questions answered. Use any timestamp replay button above to revisit tricky moments.',
  },
} as const;

type DictionaryKey = keyof typeof dictionary.id;
type Dictionary = Record<DictionaryKey, string>;

interface LanguageContextValue {
  lang: Language;
  setLang: (l: Language) => void;
  t: Dictionary;
  calmMode: boolean;
  setCalmMode: (v: boolean) => void;
  bionicMode: boolean;
  setBionicMode: (v: boolean) => void;
}

const LanguageContext = createContext<LanguageContextValue | null>(null);

export function AppPreferencesProvider({ children }: { children: React.ReactNode }) {
  const [lang, setLangState] = useState<Language>('id');
  const [calmMode, setCalmModeState] = useState(false);
  const [bionicMode, setBionicModeState] = useState(false);

  useEffect(() => {
    const savedLang = localStorage.getItem('echo_lang');
    if (savedLang === 'id' || savedLang === 'en') setLangState(savedLang);
    setCalmModeState(localStorage.getItem('echo_calm') === 'true');
    setBionicModeState(localStorage.getItem('echo_bionic') === 'true');
  }, []);

  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.body.classList.toggle('calm-mode', calmMode);
    }
  }, [calmMode]);

  const setLang = (l: Language) => {
    setLangState(l);
    localStorage.setItem('echo_lang', l);
  };

  const setCalmMode = (v: boolean) => {
    setCalmModeState(v);
    localStorage.setItem('echo_calm', String(v));
  };

  const setBionicMode = (v: boolean) => {
    setBionicModeState(v);
    localStorage.setItem('echo_bionic', String(v));
  };

  return (
    <LanguageContext.Provider
      value={{
        lang,
        setLang,
        t: dictionary[lang],
        calmMode,
        setCalmMode,
        bionicMode,
        setBionicMode,
      }}
    >
      {children}
    </LanguageContext.Provider>
  );
}

export function usePreferences() {
  const ctx = useContext(LanguageContext);
  if (!ctx) throw new Error('usePreferences must be used inside AppPreferencesProvider');
  return ctx;
}
