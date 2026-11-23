import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { useTranslation } from 'react-i18next';
import { LANGUAGE_STORAGE_KEY, SUPPORTED_LANGUAGES } from '../i18n';
import apiClient from '../api/client';
import { useAuth } from './AuthContext';

const LanguageContext = createContext(null);

export function LanguageProvider({ children }) {
  const { i18n } = useTranslation();
  const { user, isAuthenticated, updateUserState } = useAuth();
  const [language, setLanguageState] = useState(() =>
    SUPPORTED_LANGUAGES.includes(i18n.language) ? i18n.language : 'fr'
  );

  const applyLanguageLocally = useCallback(
    (nextLang) => {
      if (!SUPPORTED_LANGUAGES.includes(nextLang)) return;
      i18n.changeLanguage(nextLang);
      setLanguageState(nextLang);
      document.documentElement.lang = nextLang;
      try {
        localStorage.setItem(LANGUAGE_STORAGE_KEY, nextLang);
      } catch {
        // Ignore storage errors
      }
    },
    [i18n]
  );

  // Sync UI language whenever a user signs in or reloads with a saved preferred_language
  useEffect(() => {
    if (
      user?.preferred_language &&
      SUPPORTED_LANGUAGES.includes(user.preferred_language) &&
      user.preferred_language !== language
    ) {
      applyLanguageLocally(user.preferred_language);
    }
  }, [user?.preferred_language, language, applyLanguageLocally]);

  const setLanguage = useCallback(
    async (nextLang) => {
      if (!SUPPORTED_LANGUAGES.includes(nextLang) || nextLang === language) return;

      applyLanguageLocally(nextLang);

      // Persist language preference to backend when authenticated
      if (isAuthenticated) {
        try {
          const { data } = await apiClient.patch('/users/me', {
            preferred_language: nextLang,
          });
          updateUserState(data);
        } catch {
          // Keep the local switch active even if background sync fails
        }
      }
    },
    [language, applyLanguageLocally, isAuthenticated, updateUserState]
  );

  const toggleLanguage = useCallback(() => {
    const nextLang = language === 'fr' ? 'en' : 'fr';
    return setLanguage(nextLang);
  }, [language, setLanguage]);

  const value = useMemo(
    () => ({
      language,
      setLanguage,
      toggleLanguage,
      supportedLanguages: SUPPORTED_LANGUAGES,
    }),
    [language, setLanguage, toggleLanguage]
  );

  return (
    <LanguageContext.Provider value={value}>
      {children}
    </LanguageContext.Provider>
  );
}

export function useLanguage() {
  const ctx = useContext(LanguageContext);
  if (!ctx) {
    throw new Error('useLanguage must be used within a LanguageProvider');
  }
  return ctx;
}
