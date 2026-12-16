import type {Source} from './model';
export function matchLocale(request: string, available: string[]) {
  try {
    const locale = new Intl.Locale(request);
    const script = locale.maximize().script;
    return available.find(code => code === locale.baseName)
      ?? available.find(code => code === locale.language + '-' + script)
      ?? available.find(code => code === locale.language)
      ?? available.find(code => {
        const candidate = new Intl.Locale(code);
        return candidate.language === locale.language && candidate.maximize().script === script;
      });
  } catch { return undefined; }
}

export function translationFor(source: Source, language: string) {
  const codes = Object.keys(source.translations).filter(code => source.translations[code].text.trim());
  if(language===source.language)return [];
  if(codes.includes(language))return [[language,source.translations[language]] as const];
  if(matchLocale(language,[source.language]))return [];
  const code = matchLocale(language, codes) ?? matchLocale('en', codes);
  return code ? [[code, source.translations[code]] as const] : [];
}
