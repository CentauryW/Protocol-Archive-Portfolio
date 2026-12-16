import {matchLocale} from './localeMatch';
export {translationFor} from './localeMatch';
import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import type { Localized } from './model';

interface Catalog { nativeName: string; messages: Record<string, string> }
const files = import.meta.glob<Catalog>('./locales/*.json', { eager: true, import: 'default' });
const catalogs = Object.entries(files).map(([path, catalog]) => ({
  code: path.slice(path.lastIndexOf('/') + 1, -5), ...catalog,
}));
export const languages = catalogs.map(({code, nativeName}) => ({code, label: nativeName}));
const resources = Object.fromEntries(catalogs.map(({code, messages}) => [code, {translation: messages}]));

const preferenceKey = 'protocol-archive-language';
function initialLanguage() {
  let saved: string | null = null;
  try {
    saved = localStorage.getItem(preferenceKey) ?? JSON.parse(localStorage.getItem('protocol-archive-v1') ?? '{}').lang;
  } catch { /* Private browsing may restrict storage. */ }
  const available = languages.map(({code}) => code);
  for (const request of [saved, 'en']) {
    const code = request && matchLocale(request, available);
    if (code) return code;
  }
  return 'en';
}
void i18n.use(initReactI18next).init({
  resources, lng: initialLanguage(), fallbackLng: 'en', load: 'currentOnly',
  initAsync: false, returnEmptyString: false, interpolation: {escapeValue: false},
});
export function chooseLanguage(code: string) {
  void i18n.changeLanguage(code);
  try { localStorage.setItem(preferenceKey, code); } catch { /* Session still uses the selected language. */ }
}
export function localized(field: Localized | null, language: string, originalLanguage = "en"): string {
  const available = Object.keys(field ?? {}).filter(code => field?.[code]?.trim());
  const code = matchLocale(language, available) ?? matchLocale('en', available) ?? matchLocale(originalLanguage,available) ?? available[0];
  return field && code ? field[code] : i18n.t('unknown');
}
export default i18n;
