import axios from 'axios';

export const API_BASE_URL = (
  import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000/api/v1'
).replace(/\/+$/, '');

export const TOKEN_KEY = 'lg7_auth_token';

const api = axios.create({
  baseURL: API_BASE_URL,
  timeout: 15000,
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem(TOKEN_KEY);
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

api.interceptors.response.use(
  (response) => response,
  (error) => {
    // Emit a global event when an authenticated session expires or becomes invalid.
    const status = error.response?.status;
    const isAuthRoute = error.config?.url?.includes('/auth/login') || error.config?.url?.includes('/auth/register');
    if (status === 401 && !isAuthRoute && localStorage.getItem(TOKEN_KEY)) {
      window.dispatchEvent(new CustomEvent('lg7:unauthorized'));
    }
    return Promise.reject(error);
  }
);

export function triggerBlobDownload(blob, fallbackFilename) {
  const url = window.URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fallbackFilename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.URL.revokeObjectURL(url);
}

export function extractFilenameFromHeader(headerValue, fallback) {
  if (!headerValue) return fallback;
  const match = /filename="?([^"]+)"?/i.exec(headerValue);
  return match?.[1] || fallback;
}

export default api;
