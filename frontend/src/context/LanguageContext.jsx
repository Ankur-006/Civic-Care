import React, { createContext, useContext, useState } from 'react';
import { translate } from '../services/i18n';

const LanguageContext = createContext(null);

export function LanguageProvider({ children }) {
  const [language, setLanguageState] = useState(() => localStorage.getItem('civiccare_lang') || 'en');

  const setLanguage = (lang) => {
    setLanguageState(lang);
    localStorage.setItem('civiccare_lang', lang);
    document.documentElement.lang = lang;
  };

  const t = (key) => translate(language, key);

  return (
    <LanguageContext.Provider value={{ language, setLanguage, t }}>
      {children}
    </LanguageContext.Provider>
  );
}

export function useLanguage() {
  return useContext(LanguageContext);
}

