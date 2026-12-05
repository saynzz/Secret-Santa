import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import en from './en.json';
import kk from './kk.json';
import ru from './ru.json';

const saved = localStorage.getItem('santa_lang');

i18n.use(initReactI18next).init({
  resources: { ru: { translation: ru }, kk: { translation: kk }, en: { translation: en } },
  lng: saved ?? 'ru',
  fallbackLng: 'ru',
  interpolation: { escapeValue: false },
});

i18n.on('languageChanged', (lng) => {
  localStorage.setItem('santa_lang', lng);
  document.documentElement.lang = lng;
});

const PICKED_KEY = 'santa_lang_picked';

export function pickLanguage(lng: string) {
  try {
    sessionStorage.setItem(PICKED_KEY, lng);
  } catch {
    return i18n.changeLanguage(lng);
  }
  return i18n.changeLanguage(lng);
}

export function takePickedLanguage(): string | null {
  try {
    const v = sessionStorage.getItem(PICKED_KEY);
    sessionStorage.removeItem(PICKED_KEY);
    return v;
  } catch {
    return null;
  }
}

export default i18n;
