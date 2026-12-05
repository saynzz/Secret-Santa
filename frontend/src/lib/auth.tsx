import { useQueryClient } from '@tanstack/react-query';
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { setOnUnauthorized, tokenStore } from '../api/client';
import { api } from '../api/endpoints';
import { connectSocket, disconnectSocket } from '../api/socket';
import type { AuthResponse, Me } from '../api/types';
import i18n, { takePickedLanguage } from '../i18n';
import type { Locale } from '../api/types';

interface AuthCtx {
  user: Me | null;
  loading: boolean;
  setSession: (r: AuthResponse) => void;
  setUser: (u: Me) => void;
  logout: () => void;
}

const Ctx = createContext<AuthCtx>(null!);
export const useAuth = () => useContext(Ctx);

export function AuthProvider({ children }: { children: ReactNode }) {
  const qc = useQueryClient();
  const [user, setUserState] = useState<Me | null>(null);
  const [loading, setLoading] = useState(Boolean(tokenStore.get()));

  const setUser = useCallback((u: Me) => {
    setUserState(u);
    if (u.locale && i18n.language !== u.locale) i18n.changeLanguage(u.locale);
  }, []);

  const logout = useCallback(() => {
    tokenStore.clear();
    disconnectSocket();
    setUserState(null);
    qc.clear();
  }, [qc]);

  const startSocket = useCallback(
    (token: string) => {
      const s = connectSocket(token);
      s.on('chat:message', ({ groupId, side }) => {
        qc.invalidateQueries({ queryKey: ['chat', groupId, side] });
        qc.invalidateQueries({ queryKey: ['group', groupId] });
      });
      s.on('notification', () => {
        qc.invalidateQueries({ queryKey: ['notifications'] });
        qc.invalidateQueries({ queryKey: ['delivery'] });
      });
      s.on('group:updated', ({ groupId }) => {
        qc.invalidateQueries({ queryKey: ['group', groupId] });
        qc.invalidateQueries({ queryKey: ['groups'] });
        qc.invalidateQueries({ queryKey: ['delivery'] });
      });
    },
    [qc],
  );

  const setSession = useCallback(
    (r: AuthResponse) => {
      tokenStore.set(r.token);
      const picked = takePickedLanguage() as Locale | null;
      if (picked && picked !== r.user.locale) {
        setUser({ ...r.user, locale: picked });
        api.me.update({ locale: picked }).then(setUserState).catch(() => {});
      } else {
        setUser(r.user);
      }
      startSocket(r.token);
    },
    [setUser, startSocket],
  );

  useEffect(() => {
    setOnUnauthorized(logout);
    const token = tokenStore.get();
    if (!token) return;
    api.me
      .get()
      .then((u) => {
        setUser(u);
        startSocket(token);
      })
      .catch(() => logout())
      .finally(() => setLoading(false));
  }, [logout, setUser, startSocket]);

  return <Ctx.Provider value={{ user, loading, setSession, setUser, logout }}>{children}</Ctx.Provider>;
}
