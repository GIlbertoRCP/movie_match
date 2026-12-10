import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { LanguageContext } from './language';
import { SUPPORTED_LANGUAGES, translate } from '../i18n/translations';

const LANG_KEY = 'movie-match:lang';
const VALID_CODES = new Set(SUPPORTED_LANGUAGES.map((l) => l.code));

function getInitialLanguage() {
  try {
    const saved = localStorage.getItem(LANG_KEY);
    if (saved && VALID_CODES.has(saved)) return saved;
  } catch {
    // ignore
  }
  const nav = (typeof navigator !== 'undefined' && navigator.language ? navigator.language : 'en')
    .slice(0, 2)
    .toLowerCase();
  return VALID_CODES.has(nav) ? nav : 'en';
}

export function LanguageProvider({ children }) {
  const [lang, setLangState] = useState(getInitialLanguage);

  const setLang = useCallback((next) => {
    if (!VALID_CODES.has(next)) return;
    setLangState(next);
    try {
      localStorage.setItem(LANG_KEY, next);
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  const t = useCallback((key, vars) => translate(lang, key, vars), [lang]);

  const value = useMemo(
    () => ({
      lang,
      setLang,
      t,
      languages: SUPPORTED_LANGUAGES,
    }),
    [lang, setLang, t]
  );

  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
}
