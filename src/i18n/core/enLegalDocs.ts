import { EN_DICTIONARY } from './enDictionary';
import type { LegalDocId, LegalDocumentContent } from './types';

export const EN_LEGAL_DOCUMENTS: Record<LegalDocId, LegalDocumentContent> = {
  privacy: {
    id: 'privacy',
    title: EN_DICTIONARY.legalPrivacyTitle,
    subtitle: EN_DICTIONARY.legalLastUpdated,
    sections: [
      {
        heading: '1. Local-First (Offline-First) Data Architecture',
        paragraphs: [
          'Vellium Tasks is built by Vellium Teknoloji Anonim Şirketi (vellium.dev) with a strict local-first privacy architecture. All tasks, dates, subtasks, notes, categories, and preferences are stored exclusively on your device (%APPDATA%\\vellium-tasks\\vellium-tasks.db SQLite WAL database).',
          'Zero task data is sent to Vellium servers, shared with third parties, or used for advertising or profiling. Local diagnostic logs (%APPDATA%\\vellium-tasks\\logs) redact secrets and credentials.',
          'Reminders, smart natural-language task parsing, adaptive category suggestions, offline Windows dictionary spell checking, Windows desktop notifications, Focus Mode profiles, App Lock PIN protection, and customizable keyboard shortcuts run 100% locally on your device without external servers. Optional Windows 11 Voice Typing (Win + H) is strictly user-initiated and governed by your Windows Speech privacy settings.',
        ],
      },
      {
        heading: '2. Zero Telemetry, Tracking, or Analytics',
        paragraphs: [
          'Vellium Tasks contains no analytics trackers, advertising identifiers, or behavioral telemetry and works at full capability completely offline.',
        ],
      },
      {
        heading: '3. Updates, Folder Backups & Data Portability',
        paragraphs: [
          'Microsoft Store installations receive updates exclusively through Microsoft Store without querying external update endpoints (Microsoft Store Policy 10.2.7). Direct GitHub desktop builds perform privacy-safe HTTPS checks against GitHub Releases with SHA-512 verification.',
          'Optional Backup Folder Sync collects zero credentials or OAuth tokens and only writes atomic JSON snapshots to your chosen local folder. You can export or import JSON backups or erase all data at any time.',
          'Official Privacy Policy: https://vellium.dev/en/legal/privacy · Privacy Inquiries: privacy@vellium.dev',
        ],
      },
    ],
  },
  terms: {
    id: 'terms',
    title: EN_DICTIONARY.legalTermsTitle,
    subtitle: EN_DICTIONARY.legalLastUpdated,
    sections: [
      {
        heading: '1. License Grant & Permitted Use',
        paragraphs: [
          'Vellium Tasks is provided free for personal and commercial task management by Vellium Teknoloji Anonim Şirketi (Microsoft Store ID: 9MT5X1NGZJXZ) under the MIT License and Microsoft Store Standard Application License Terms.',
        ],
      },
      {
        heading: '2. Backups & Local Data Responsibility',
        paragraphs: [
          'Because records reside locally on your device, you are responsible for periodic backups via JSON export or optional local Backup Folder Sync in Settings > Data & Backup.',
        ],
      },
      {
        heading: '3. Disclaimer of Warranties & Intellectual Property',
        paragraphs: [
          'The software is provided "AS IS" without warranty of any kind to the fullest extent permitted by law. The Vellium Tasks name, emblem, and Vellium brand are property of Vellium Teknoloji Anonim Şirketi (vellium.dev).',
          'Terms of Service: https://vellium.dev/en/legal/terms · Company Information: https://vellium.dev/en/legal/company-information · Legal Contact: legal@vellium.dev',
        ],
      },
    ],
  },
  gdpr: {
    id: 'gdpr',
    title: EN_DICTIONARY.legalKvkkGdprTitle,
    subtitle: EN_DICTIONARY.legalLastUpdated,
    sections: [
      {
        heading: '1. Data Controller, Legal Basis & Local Processing',
        paragraphs: [
          'Under GDPR, UK GDPR, and Turkish KVKK (Law No. 6698), Vellium Teknoloji Anonim Şirketi does not access on-device task records, host personal user data on central servers, or perform cross-border transfers. If you voluntarily email privacy@vellium.dev or support@vellium.dev, correspondence is processed solely to handle your request (GDPR Art. 6(1)(b)-(f) / KVKK Art. 5).',
        ],
      },
      {
        heading: '2. Local Isolation, Retention & Erasure',
        paragraphs: [
          'All settings and task records stay within your OS user profile and communicate with the native Rust core strictly over port-free Tauri v2 IPC. Retention and deletion are fully under your control via Trash Auto-Purge, Clean Start reset, and the uninstaller full-wipe option.',
        ],
      },
      {
        heading: '3. Data Subject Rights (GDPR Arts. 15-22 / KVKK Art. 11)',
        paragraphs: [
          'You hold rights of access, rectification, erasure, portability, objection, and complaint to a supervisory authority; for all on-device data, you exercise these controls directly and immediately inside Vellium Tasks.',
          'KVKK & Data Protection Notice: https://vellium.dev/en/legal/kvkk-notice · Data Requests: privacy@vellium.dev',
        ],
      },
    ],
  },
  opensource: {
    id: 'opensource',
    title: EN_DICTIONARY.legalOpenSourceTitle,
    subtitle: EN_DICTIONARY.legalLastUpdated,
    sections: [
      {
        heading: '1. Vellium Tasks License (MIT) & Commercial-Safe Audit',
        paragraphs: [
          '© 2026 Vellium Teknoloji Anonim Şirketi (https://vellium.dev). Released under the MIT License. All runtime dependencies are audited for permissive commercial-safe licenses (MIT, Apache 2.0, BSD, ISC, Public Domain; zero GPL/LGPL runtime dependencies).',
        ],
      },
      {
        heading: '2. Third-Party Open Source Attributions',
        paragraphs: [
          'Tauri 2 (MIT / Apache 2.0) · Rust & Serde (MIT / Apache 2.0) · Tokio (MIT) · Rusqlite (MIT) · SQLite (Public Domain) · React & React DOM 19 (MIT) · Tailwind CSS & @tailwindcss/vite 4 (MIT) · Lucide React (ISC) · Vite 8 & @vitejs/plugin-react 6 (MIT) · .NET 10 WPF (MIT).',
        ],
      },
    ],
  },
  accessibility: {
    id: 'accessibility',
    title: EN_DICTIONARY.legalAccessibilityTitle,
    subtitle: EN_DICTIONARY.legalLastUpdated,
    sections: [
      {
        heading: '1. Keyboard, Zoom & Screen Reader Accessibility',
        paragraphs: [
          'Vellium Tasks is engineered for WCAG 2.2 AA contrast compliance, High Contrast Mode, Reduced Motion, Strong Focus Ring, 80%-150% Zoom (Ctrl + / - / 0), ARIA semantic controls, customizable global and in-app keyboard shortcuts, and G-chord quick navigation.',
        ],
      },
      {
        heading: '2. 73 Languages & Right-to-Left (RTL) Support',
        paragraphs: [
          'The interface supports 73 world languages spanning Europe, the Americas, Asia, Africa, and Oceania with automatic document direction switching for right-to-left (RTL) scripts including Arabic, Persian, Hebrew, and Urdu.',
        ],
      },
      {
        heading: '3. Microsoft Store Compliance & Publisher Support',
        paragraphs: [
          'Publisher: Vellium Teknoloji Anonim Şirketi · Store ID: 9MT5X1NGZJXZ · Website: https://vellium.dev · Support Policy: https://vellium.dev/en/legal/support · Security Disclosure: https://vellium.dev/en/legal/security-disclosure',
          'Technical support & help: support@vellium.dev · General inquiries & partnerships: contact@vellium.dev · Privacy, GDPR & data requests: privacy@vellium.dev · Legal & licensing inquiries: legal@vellium.dev · Security vulnerability reports: security@vellium.dev · Billing & enterprise inquiries: billing@vellium.dev',
        ],
      },
    ],
  },
};
