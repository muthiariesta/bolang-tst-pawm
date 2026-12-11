import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import * as Api from '../services/ApiService';
import * as Storage from '../services/storage';
import { isAuthError } from '../services/errors';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [token, setToken] = useState(null);
  const [user, setUser] = useState(null);
  const [onboarded, setOnboarded] = useState(false);
  const [mode, setModeState] = useState('wisatawan');
  const [ready, setReady] = useState(false);

  const saveSession = async (nextToken, nextUser) => {
    setToken(nextToken);
    setUser(nextUser);
    await Storage.setItem(Storage.KEYS.token, nextToken);
    await Storage.setItem(Storage.KEYS.user, JSON.stringify(nextUser));
  };

  const logout = useCallback(async () => {
    setToken(null);
    setUser(null);
    setModeState('wisatawan');
    await Storage.removeItem(Storage.KEYS.token);
    await Storage.removeItem(Storage.KEYS.user);
    await Storage.removeItem(Storage.KEYS.mode);
  }, []);

  const setMode = useCallback(async (next) => {
    const value = next === 'agen' ? 'agen' : 'wisatawan';
    setModeState(value);
    await Storage.setItem(Storage.KEYS.mode, value);
  }, []);

  const refreshUser = useCallback(async () => {
    if (!token) return null;
    const me = await Api.getMe(token);
    setUser(me);
    await Storage.setItem(Storage.KEYS.user, JSON.stringify(me));
    return me;
  }, [token]);

  // Pulihkan sesi saat aplikasi dibuka
  useEffect(() => {
    (async () => {
      const [savedToken, savedUser, savedOnboarded, savedMode] = await Promise.all([
        Storage.getItem(Storage.KEYS.token),
        Storage.getItem(Storage.KEYS.user),
        Storage.getItem(Storage.KEYS.onboarded),
        Storage.getItem(Storage.KEYS.mode),
      ]);
      setOnboarded(savedOnboarded === '1');
      if (savedToken && savedMode === 'agen') setModeState('agen');
      if (savedToken) {
        setToken(savedToken);
        try {
          setUser(savedUser ? JSON.parse(savedUser) : null);
        } catch (e) {
          setUser(null);
        }
        // Cek token masih berlaku (JWT berumur 1 jam)
        Api.getMe(savedToken)
          .then((me) => {
            setUser(me);
            Storage.setItem(Storage.KEYS.user, JSON.stringify(me));
          })
          .catch((e) => {
            if (isAuthError(e)) logout();
          });
      }
      setReady(true);
    })();
  }, [logout]);

  const login = async (email, password) => {
    const data = await Api.login(email, password);
    const me = data.user || (await Api.getMe(data.token));
    await saveSession(data.token, me);
    return me;
  };

  const register = async (name, email, password) => {
    await Api.register(name, email, password);
    return login(email, password); // langsung masuk setelah daftar
  };

  const completeOnboarding = async () => {
    setOnboarded(true);
    await Storage.setItem(Storage.KEYS.onboarded, '1');
  };

  // Bungkus panggilan API yang butuh token. Jika token kedaluwarsa (401) → keluar otomatis.
  //   withAuth(Api.getItineraries)            → Api.getItineraries(token)
  //   withAuth(Api.getItinerary, itineraryId) → Api.getItinerary(token, itineraryId)
  const withAuth = useCallback(
    async (fn, ...args) => {
      try {
        return await fn(token, ...args);
      } catch (e) {
        if (isAuthError(e)) await logout();
        throw e;
      }
    },
    [token, logout],
  );

  const isAgent = Boolean(user?.agent_id);
  const value = useMemo(
    () => ({
      token,
      user,
      ready,
      onboarded,
      isLoggedIn: Boolean(token),
      isAdmin: user?.role === 'admin',
      isAgent,
      // mode Agen hanya berlaku bila akun memang agen (mis. peran dicabut → kembali ke Wisatawan)
      mode: isAgent && mode === 'agen' ? 'agen' : 'wisatawan',
      setMode,
      refreshUser,
      login,
      register,
      logout,
      withAuth,
      completeOnboarding,
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [token, user, ready, onboarded, mode, isAgent, logout, withAuth, setMode, refreshUser],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  return useContext(AuthContext);
}
