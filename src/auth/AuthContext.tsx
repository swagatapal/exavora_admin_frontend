import { createContext, ReactNode, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { api, session } from '../api/client';

export interface AdminUser { _id: string; name: string; email: string; permissions: string[]; adminRoleId?: { name: string } }

interface AuthState {
  user: AdminUser | null;
  loading: boolean;
  login(email: string, password: string): Promise<void>;
  logout(): void;
  can(...perms: string[]): boolean;
}

const Ctx = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AdminUser | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!session.get()) return setLoading(false);
    api.get('/admin/me').then((r) => setUser(r.data)).catch(() => session.set(null)).finally(() => setLoading(false));
  }, []);

  const login = useCallback(async (email: string, password: string) => {
    const { data } = await api.post('/admin/auth/login', { email, password });
    session.set({ accessToken: data.accessToken, refreshToken: data.refreshToken });
    setUser((await api.get('/admin/me')).data);
  }, []);

  const logout = useCallback(() => {
    const s = session.get();
    if (s) api.post('/auth/logout', { refreshToken: s.refreshToken }).catch(() => undefined);
    session.set(null);
    setUser(null);
  }, []);

  const can = useCallback(
    (...perms: string[]) => !!user && (user.permissions.includes('*') || perms.every((p) => user.permissions.includes(p))),
    [user],
  );

  const value = useMemo(() => ({ user, loading, login, logout, can }), [user, loading, login, logout, can]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAuth() {
  const v = useContext(Ctx);
  if (!v) throw new Error('useAuth outside AuthProvider');
  return v;
}
