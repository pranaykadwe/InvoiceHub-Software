import axios from 'axios';

const api = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL?.replace(/\/+$/, '') || '/api',
  headers: {
    'Content-Type': 'application/json',
  },
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('invoicehub_token');
  const activeCompanyId = localStorage.getItem('invoicehub_company_id');

  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  if (activeCompanyId && !config.headers['x-company-id']) {
    config.headers['x-company-id'] = activeCompanyId;
  }
  return config;
});

function notifyBilling(response) {
  const block = response?.data?.billingBlock || response?.data;
  if (['PLAN_REQUIRED', 'PLAN_DAY_LIMIT', 'PLAN_MONTH_LIMIT'].includes(block?.code)) {
    window.dispatchEvent(new CustomEvent('invoicehub:billing-block', { detail: {
      code: block.code, message: block.message, companyId: response.config.headers['x-company-id'],
    } }));
  }
}

api.interceptors.response.use(
  (response) => {
    notifyBilling(response);
    if (response.config.method === 'post' && (response.data?.invoice || response.data?.approvedCount > 0)) {
      window.dispatchEvent(new Event('invoicehub:usage-changed'));
    }
    return response;
  },
  (error) => {
    notifyBilling(error.response);
    if (error.response?.status === 401 && !window.location.pathname.includes('/login')) {
      localStorage.removeItem('invoicehub_token');
      window.location.href = '/login';
    }
    return Promise.reject(error);
  }
);

export default api;
