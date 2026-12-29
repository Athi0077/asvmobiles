import axios from 'axios';

let baseURL = import.meta.env.VITE_API_URL || '/api';
if (baseURL.startsWith('http') && !baseURL.endsWith('/api') && !baseURL.endsWith('/api/')) {
  baseURL = baseURL.replace(/\/$/, '') + '/api';
}

const api = axios.create({
  baseURL,
  timeout: 30000,
});

const RETRYABLE_METHODS = new Set(['get', 'head', 'options']);
const RETRYABLE_STATUS_CODES = new Set([502, 503, 504]);
const MAX_RETRIES = 2;

// Add a request interceptor
api.interceptors.request.use(
  (config) => {
    try {
      const user = JSON.parse(localStorage.getItem('user'));
      if (user && user.token) {
        config.headers.Authorization = `Bearer ${user.token}`;
      }
    } catch {
      localStorage.removeItem('user');
    }
    return config;
  },
  (error) => {
    return Promise.reject(error);
  }
);

// Retry idempotent requests on transient network/5xx errors (e.g., Render free-tier cold starts)
api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const config = error.config;
    if (!config) return Promise.reject(error);

    const method = (config.method || '').toLowerCase();
    const status = error.response?.status;
    const isTransient = !error.response || RETRYABLE_STATUS_CODES.has(status);
    const retryCount = config.__retryCount || 0;

    if (RETRYABLE_METHODS.has(method) && isTransient && retryCount < MAX_RETRIES) {
      config.__retryCount = retryCount + 1;
      const delayMs = 2000 * config.__retryCount;
      await new Promise((resolve) => setTimeout(resolve, delayMs));
      return api(config);
    }

    return Promise.reject(error);
  }
);

export default api;
