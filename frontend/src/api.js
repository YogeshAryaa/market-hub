import axios from 'axios';
export const api = axios.create({ baseURL: import.meta.env.VITE_API_URL || '/api/v1', timeout: 120000 });
api.interceptors.request.use((c) => { const t = localStorage.getItem('mh_token'); if (t) c.headers.Authorization = `Bearer ${t}`; return c; });
api.interceptors.response.use((r) => r, (e) => {
  if (e.response?.status === 401 && !/\/auth\/(login|register)/.test(e.config?.url || '')) { localStorage.removeItem('mh_token'); if (!location.pathname.startsWith('/login')) location.href = '/login'; }
  return Promise.reject(e);
});
export const errMsg = (e) => e?.response?.data?.error || (e?.code === 'ERR_NETWORK' ? 'Cannot reach the server. Is the backend running?' : e?.message || 'Something went wrong');
export const get = (u, params) => api.get(u, { params }).then((r) => r.data);
export const post = (u, d, cfg) => api.post(u, d, cfg).then((r) => r.data);
export const put = (u, d) => api.put(u, d).then((r) => r.data);
export const del = (u, d) => api.delete(u, { data: d }).then((r) => r.data);
export async function download(url, params, filename) {
  const r = await api.get(url, { params, responseType: 'blob' });
  const a = document.createElement('a'); a.href = URL.createObjectURL(r.data); a.download = filename; a.click(); URL.revokeObjectURL(a.href);
}
