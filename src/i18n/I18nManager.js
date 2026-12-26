// Lightweight zero-dependency i18n manager for AquaSort 3D

import en from './locales/en.js';
import th from './locales/th.js';
import { LANGUAGES } from './flags.js';

const STORAGE_KEY = 'aquasort_language_v1';
const SUPPORTED_LANGS = ['en', 'th'];
const DICTS = { en, th };
const LOCALE_MAP = new Map(LANGUAGES.map((l) => [l.code, l.locale]));

function normalizeLangTag(raw) {
  if (!raw || typeof raw !== 'string') return null;
  const primary = raw.trim().toLowerCase().replace('_', '-').split('-')[0];
  return SUPPORTED_LANGS.includes(primary) ? primary : null;
}

function getNestedValue(obj, keyPath) {
  if (!obj || !keyPath) return undefined;
  const parts = keyPath.split('.');
  let cur = obj;
  for (let i = 0; i < parts.length; i++) {
    if (cur === null || cur === undefined || typeof cur !== 'object') {
      return undefined;
    }
    cur = cur[parts[i]];
  }
  return cur;
}

function interpolate(template, params) {
  if (typeof template !== 'string' || !params) return template;
  return template.replace(/\{(\w+)\}/g, (match, name) => {
    return Object.prototype.hasOwnProperty.call(params, name)
      ? String(params[name])
      : match;
  });
}

class I18nManager {
  constructor() {
    this.listeners = new Set();
    this.lang = this.resolveInitialLanguage();
  }

  detectBrowserLanguage() {
    try {
      const candidates = [];
      if (typeof navigator !== 'undefined') {
        if (Array.isArray(navigator.languages) && navigator.languages.length > 0) {
          candidates.push(...navigator.languages);
        }
        if (navigator.language) {
          candidates.push(navigator.language);
        }
      }
      if (typeof Intl !== 'undefined' && Intl.DateTimeFormat) {
        const resolved = Intl.DateTimeFormat().resolvedOptions().locale;
        if (resolved) candidates.push(resolved);
      }

      for (const candidate of candidates) {
        const matched = normalizeLangTag(candidate);
        if (matched) return matched;
      }
    } catch {
      // Ignore environment errors and fall back to English
    }
    return 'en';
  }

  resolveInitialLanguage() {
    try {
      if (typeof window !== 'undefined' && window.location) {
        const urlLang = normalizeLangTag(new URLSearchParams(window.location.search).get('lang'));
        if (urlLang) return urlLang;
      }
    } catch {
      // Ignore URL parse errors
    }

    try {
      if (typeof localStorage !== 'undefined') {
        const saved = normalizeLangTag(localStorage.getItem(STORAGE_KEY));
        if (saved) return saved;
      }
    } catch {
      // Ignore storage access errors
    }

    return this.detectBrowserLanguage();
  }

  getLanguage() {
    return this.lang;
  }

  getLocale() {
    return LOCALE_MAP.get(this.lang) || 'en-US';
  }

  setLanguage(lang, { persist = true } = {}) {
    const normalized = normalizeLangTag(lang);
    if (!normalized) return this.lang;

    const changed = normalized !== this.lang;
    this.lang = normalized;

    if (persist) {
      try {
        if (typeof localStorage !== 'undefined') {
          localStorage.setItem(STORAGE_KEY, normalized);
        }
      } catch {
        // Ignore storage write errors
      }
    }

    this.applyDocumentMeta();

    if (changed) {
      this.listeners.forEach((fn) => {
        try {
          fn(this.lang);
        } catch (err) {
          console.warn('i18n listener error:', err);
        }
      });
    }

    return this.lang;
  }

  t(key, params = {}) {
    const activeDict = DICTS[this.lang] || en;
    let value = getNestedValue(activeDict, key);
    if (value === undefined && activeDict !== en) {
      value = getNestedValue(en, key);
    }
    if (typeof value !== 'string') {
      return key;
    }
    return interpolate(value, params);
  }

  colorName(englishName) {
    if (!englishName) return '';
    if (this.lang === 'th') {
      return th.colors?.[englishName] || englishName;
    }
    return englishName;
  }

  applyDocumentMeta() {
    if (typeof document === 'undefined') return;
    document.documentElement.lang = this.lang;
    document.title = this.t('meta.title');
    const descMeta = document.querySelector('meta[name="description"]');
    if (descMeta) {
      descMeta.setAttribute('content', this.t('meta.description'));
    }
  }

  applyToDOM(root = document) {
    if (!root) return;
    this.applyDocumentMeta();

    root.querySelectorAll('[data-i18n]').forEach((el) => {
      const key = el.getAttribute('data-i18n');
      if (key) el.textContent = this.t(key);
    });

    root.querySelectorAll('[data-i18n-html]').forEach((el) => {
      const key = el.getAttribute('data-i18n-html');
      if (key) el.innerHTML = this.t(key);
    });

    root.querySelectorAll('[data-i18n-title]').forEach((el) => {
      const key = el.getAttribute('data-i18n-title');
      if (key) el.setAttribute('title', this.t(key));
    });

    root.querySelectorAll('[data-i18n-aria]').forEach((el) => {
      const key = el.getAttribute('data-i18n-aria');
      if (key) el.setAttribute('aria-label', this.t(key));
    });
  }

  onChange(listener) {
    if (typeof listener !== 'function') return () => {};
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }
}

export const i18n = new I18nManager();
