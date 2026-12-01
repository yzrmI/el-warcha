import axios from 'axios';

export const TOKEN_STORAGE_KEY = 'el_warcha_token';
export const UNAUTHORIZED_EVENT = 'elwarcha:unauthorized';

export const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000/api';

export function getStoredToken() {
  try {
    return localStorage.getItem(TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function setStoredToken(token) {
  try {
    localStorage.setItem(TOKEN_STORAGE_KEY, token);
  } catch {
    // Ignore storage quota errors
  }
}

export function clearStoredToken() {
  try {
    localStorage.removeItem(TOKEN_STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }
}

const apiClient = axios.create({
  baseURL: API_BASE_URL,
  timeout: 15000,
  headers: {
    Accept: 'application/json',
  },
});

// Request interceptor: automatically attach Bearer JWT when available
apiClient.interceptors.request.use(
  (config) => {
    const token = getStoredToken();
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => Promise.reject(error)
);

// Response interceptor: clear session on unexpected 401 responses
apiClient.interceptors.response.use(
  (response) => response,
  (error) => {
    const status = error.response?.status;
    const requestUrl = error.config?.url || '';
    const isAuthCredentialRoute =
      requestUrl.includes('/auth/login') || requestUrl.includes('/auth/register');

    if (status === 401 && !isAuthCredentialRoute && getStoredToken()) {
      clearStoredToken();
      window.dispatchEvent(new CustomEvent(UNAUTHORIZED_EVENT));
    }

    return Promise.reject(error);
  }
);

/**
 * Extracts our standard backend error shape { error, code } from an Axios error,
 * and translates known machine codes via i18next when a translator `t` is passed.
 */
export function getApiErrorMessage(err, t) {
  if (!err?.response) {
    return t ? t('errors.network') : 'Network error';
  }

  const { code, error: serverMessage } = err.response.data || {};

  if (t && code) {
    const key = `errors.${code}`;
    const translated = t(key);
    if (translated !== key) {
      return translated;
    }
  }

  if (serverMessage) {
    return serverMessage;
  }

  return t ? t('errors.generic') : 'Unexpected error';
}

export default apiClient;
