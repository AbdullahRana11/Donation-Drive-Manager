import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { request, useResource } from '../api.js';

const SessionContext = createContext(null);

export function SessionProvider({ children }) {
  const [session, setSession] = useState(undefined);
  const [revision, setRevision] = useState(0);
  const [notice, setNotice] = useState('');
  const [pageError, setPageError] = useState('');
  const initial = useResource(session === undefined ? '/auth/session' : null);
  const current = session ?? (initial.data || null);
  const user = current?.user || null;
  const csrf = current?.csrf || null;

  const clearSession = useCallback(() => {
    setSession({ user: null, csrf: null });
  }, []);

  useEffect(() => {
    window.addEventListener('amanat-expired', clearSession);
    return () => window.removeEventListener('amanat-expired', clearSession);
  }, [clearSession]);

  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(''), 6000);
    return () => clearTimeout(timer);
  }, [notice]);

  const mutate = useCallback((path, method, data) => {
    return request(path, { method, data, csrf });
  }, [csrf]);

  const refresh = useCallback((message = '') => {
    setNotice(message);
    setPageError('');
    setRevision(value => value + 1);
  }, []);

  const signIn = useCallback(value => {
    setSession(value);
    setNotice('');
    setPageError('');
  }, []);

  const signOut = useCallback(async () => {
    try {
      await request('/auth/logout', { method: 'POST', csrf });
      clearSession();
      setNotice('');
      setPageError('');
      return true;
    } catch (cause) {
      setPageError(cause.message);
      return false;
    }
  }, [csrf, clearSession]);

  return <SessionContext.Provider value={{
    user, csrf, initial, loading: session === undefined && (initial.loading || Boolean(initial.error)),
    revision, notice, pageError, setNotice, setPageError, mutate, refresh, signIn, signOut,
  }}>
    {children}
  </SessionContext.Provider>;
}

export function useSession() {
  return useContext(SessionContext);
}
