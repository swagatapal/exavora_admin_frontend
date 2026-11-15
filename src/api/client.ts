import axios, { AxiosError, InternalAxiosRequestConfig } from 'axios';

export const API_URL = import.meta.env.VITE_API_URL ?? 'http://localhost:3000/api/v1';
const KEY = 'exvora_admin_session';

export interface Session { accessToken: string; refreshToken: string }

export const session = {
  get(): Session | null {
    try { return JSON.parse(localStorage.getItem(KEY) ?? 'null'); } catch { return null; }
  },
  set(s: Session | null) {
    try { s ? localStorage.setItem(KEY, JSON.stringify(s)) : localStorage.removeItem(KEY); } catch { /* storage blocked */ }
  },
};

export const api = axios.create({ baseURL: API_URL });

api.interceptors.request.use((cfg) => {
  const s = session.get();
  if (s) cfg.headers.Authorization = `Bearer ${s.accessToken}`;
  return cfg;
});

let refreshing: Promise<Session | null> | null = null;
async function refresh(): Promise<Session | null> {
  const s = session.get();
  if (!s) return null;
  try {
    const { data } = await axios.post(`${API_URL}/auth/refresh`, { refreshToken: s.refreshToken });
    const next = { accessToken: data.accessToken, refreshToken: data.refreshToken };
    session.set(next);
    return next;
  } catch {
    session.set(null);
    return null;
  }
}

api.interceptors.response.use(undefined, async (error: AxiosError) => {
  const cfg = error.config as (InternalAxiosRequestConfig & { _retried?: boolean }) | undefined;
  if (error.response?.status === 401 && cfg && !cfg._retried && !cfg.url?.includes('/auth/')) {
    cfg._retried = true;
    refreshing ??= refresh().finally(() => (refreshing = null));
    const s = await refreshing;
    if (s) {
      cfg.headers.Authorization = `Bearer ${s.accessToken}`;
      return api(cfg);
    }
    window.location.assign('/login');
  }
  return Promise.reject(error);
});

/** Human-readable message from the backend error envelope. */
export function errorMessage(e: unknown): string {
  const data = (e as AxiosError<{ message?: string | string[] }>)?.response?.data;
  const m = data?.message;
  if (Array.isArray(m)) return m.join(', ');
  return m ?? (e as Error)?.message ?? 'Something went wrong';
}

export interface Paged<T> { items: T[]; total: number; page: number; limit: number }
