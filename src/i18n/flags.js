// Crisp inline SVG flags (avoid emoji flags, which render as "TH"/"GB" text on Windows)
// Rounded corners are applied via CSS so multiple instances share no duplicate SVG IDs.

export const FLAG_SVGS = {
  en: `<svg width="22" height="16" viewBox="0 0 28 20" aria-hidden="true" focusable="false">
    <rect width="28" height="20" fill="#012169"/>
    <path d="M0 0L28 20M28 0L0 20" stroke="#FFFFFF" stroke-width="4"/>
    <path d="M0 0L28 20M28 0L0 20" stroke="#C8102E" stroke-width="2"/>
    <path d="M14 0V20M0 10H28" stroke="#FFFFFF" stroke-width="6.4"/>
    <path d="M14 0V20M0 10H28" stroke="#C8102E" stroke-width="3.6"/>
  </svg>`,
  th: `<svg width="22" height="16" viewBox="0 0 28 20" aria-hidden="true" focusable="false">
    <rect width="28" height="20" fill="#A51931"/>
    <rect y="3.333" width="28" height="13.334" fill="#F4F5F8"/>
    <rect y="6.667" width="28" height="6.666" fill="#2D2A4A"/>
  </svg>`
};

export const LANGUAGES = [
  { code: 'en', nativeName: 'English', shortLabel: 'EN', locale: 'en-US' },
  { code: 'th', nativeName: 'ไทย', shortLabel: 'ไทย', locale: 'th-TH' }
];
