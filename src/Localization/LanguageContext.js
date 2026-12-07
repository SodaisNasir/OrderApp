import React, {createContext, useCallback, useContext, useEffect, useState} from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import en from './en.json';
import german from './german.json';

const STORAGE_KEY = '@app_language';

const TRANSLATIONS = {
  en,
  de: german,
};

const LanguageContext = createContext({
  language: 'de',
  setLanguage: () => {},
  t: key => key,
});

export const LanguageProvider = ({children}) => {
  const [language, setLanguageState] = useState('de');

  useEffect(() => {
    AsyncStorage.getItem(STORAGE_KEY)
      .then(saved => {
        if (saved === 'en' || saved === 'de') {
          setLanguageState(saved);
        }
      })
      .catch(() => {});
  }, []);

  const setLanguage = useCallback(async lang => {
    const normalized = lang === 'de' ? 'de' : 'en';
    setLanguageState(normalized);
    try {
      await AsyncStorage.setItem(STORAGE_KEY, normalized);
    } catch (e) {
      console.log('Failed to save language:', e);
    }
  }, []);

  const t = useCallback(
    (key, params) => {
      const dict = TRANSLATIONS[language] || en;
      let text = dict[key] ?? en[key] ?? key;
      if (params && typeof text === 'string') {
        Object.keys(params).forEach(paramKey => {
          text = text.replace(
            new RegExp(`{{\\s*${paramKey}\\s*}}`, 'g'),
            String(params[paramKey]),
          );
        });
      }
      return text;
    },
    [language],
  );

  return (
    <LanguageContext.Provider value={{language, setLanguage, t}}>
      {children}
    </LanguageContext.Provider>
  );
};

export const useLanguage = () => useContext(LanguageContext);
