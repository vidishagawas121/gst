import axios from 'axios';

export const API_BASE_URL = (import.meta.env.VITE_API_URL || '/api').replace(/\/+$/, '');

export function apiUrl(path: string): string {
  const normalized = path.startsWith('/') ? path : `/${path}`;
  return `${API_BASE_URL}${normalized}`;
}

export const api = axios.create({
  baseURL: API_BASE_URL,
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('erp_token');
  const companyId = localStorage.getItem('erp_company_id');
  const fyId = localStorage.getItem('erp_fy_id');

  if (token) config.headers.Authorization = `Bearer ${token}`;
  if (companyId) config.headers['x-company-id'] = companyId;
  if (fyId) config.headers['x-fy-id'] = fyId;
  return config;
});

api.interceptors.response.use(
  (res) => res,
  (err) => {
    const base = (import.meta.env.BASE_URL || '/').replace(/\/+$/, '');
    const loginPath = `${base}/login`;
    if (err.response?.status === 401 && !window.location.pathname.includes('/login')) {
      localStorage.removeItem('erp_token');
      window.location.href = loginPath;
    }
    return Promise.reject(err);
  },
);
