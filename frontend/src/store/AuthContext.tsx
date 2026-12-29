import { createContext, useContext, useState, useCallback, useEffect, type ReactNode } from 'react';
import { setAuthToken, getAuthToken, api } from '../services/api';
import type { RoleName } from '@workspace/shared';

export type TokenScope = 'app' | 'onboarding';

interface User {
  id: number;
  name: string;
  email: string;
  role: RoleName;
  studentId?: number;
  status?: string;
}

interface LoginResult {
  needsOnboarding?: boolean;
  tokenScope: TokenScope;
  registrationStatus?: string;
}

interface AuthContextValue {
  user: User | null;
  token: string | null;
  tokenScope: TokenScope;
  registrationStatus: string | null;
  isLoading: boolean;
  isInitializing: boolean;
  loginWithGoogle: (credential: string) => Promise<LoginResult>;
  markPendingApproval: () => void;
  logout: () => void;
  isAuthenticated: boolean;
}

const TOKEN_KEY = 'workspace_token';
const USER_KEY = 'workspace_user';
const SCOPE_KEY = 'workspace_token_scope';
const REG_STATUS_KEY = 'workspace_reg_status';

const AuthContext = createContext<AuthContextValue | null>(null);

function loadFromStorage(): { token: string | null; user: User | null; tokenScope: TokenScope; registrationStatus: string | null } {
  try {
    const token = localStorage.getItem(TOKEN_KEY);
    const userStr = localStorage.getItem(USER_KEY);
    const rawScope = localStorage.getItem(SCOPE_KEY);
    const tokenScope: TokenScope = rawScope === 'onboarding' ? 'onboarding' : 'app';
    const registrationStatus = localStorage.getItem(REG_STATUS_KEY);
    if (token && userStr) {
      const user = JSON.parse(userStr) as User;
      setAuthToken(token);
      return { token, user, tokenScope, registrationStatus };
    }
  } catch {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
    localStorage.removeItem(SCOPE_KEY);
    localStorage.removeItem(REG_STATUS_KEY);
  }
  return { token: null, user: null, tokenScope: 'app', registrationStatus: null };
}

function saveToStorage(token: string, user: User, tokenScope: TokenScope, registrationStatus: string | null): void {
  localStorage.setItem(TOKEN_KEY, token);
  localStorage.setItem(USER_KEY, JSON.stringify(user));
  localStorage.setItem(SCOPE_KEY, tokenScope);
  if (registrationStatus) {
    localStorage.setItem(REG_STATUS_KEY, registrationStatus);
  } else {
    localStorage.removeItem(REG_STATUS_KEY);
  }
}

function clearStorage(): void {
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(USER_KEY);
  localStorage.removeItem(SCOPE_KEY);
  localStorage.removeItem(REG_STATUS_KEY);
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [tokenScope, setTokenScope] = useState<TokenScope>('app');
  const [registrationStatus, setRegistrationStatus] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [isInitializing, setIsInitializing] = useState(true);

  useEffect(() => {
    const saved = loadFromStorage();
    if (saved.token && saved.user) {
      setToken(saved.token);
      setUser(saved.user);
      setTokenScope(saved.tokenScope);
      setRegistrationStatus(saved.registrationStatus);

      if (saved.tokenScope === 'onboarding') {
        api<{ status: string }>('/api/auth/onboarding/status')
          .then((res) => {
            setRegistrationStatus(res.status);
            saveToStorage(saved.token!, saved.user!, 'onboarding', res.status);
          })
          .catch(() => {
            setUser(null);
            setToken(null);
            setTokenScope('app');
            setRegistrationStatus(null);
            setAuthToken(null);
            clearStorage();
          })
          .finally(() => setIsInitializing(false));
      } else {
        api<{ id: number; name: string; email: string; role: RoleName; studentId?: number; status?: string }>('/api/auth/me')
          .then((userData) => {
            const freshUser: User = {
              id: userData.id,
              name: userData.name,
              email: userData.email,
              role: userData.role,
              studentId: userData.studentId,
              status: userData.status,
            };
            setUser(freshUser);
            setTokenScope('app');
            setRegistrationStatus(userData.status ?? null);
            saveToStorage(saved.token!, freshUser, 'app', userData.status ?? null);
          })
          .catch(() => {
            setUser(null);
            setToken(null);
            setTokenScope('app');
            setRegistrationStatus(null);
            setAuthToken(null);
            clearStorage();
          })
          .finally(() => setIsInitializing(false));
      }
    } else {
      setIsInitializing(false);
    }
  }, []);

  const loginWithGoogle = useCallback(async (credential: string): Promise<LoginResult> => {
    setIsLoading(true);
    try {
      const response = await api<{
        token: string;
        tokenScope?: TokenScope;
        registrationStatus?: string;
        user: User;
        needsOnboarding?: boolean;
      }>('/api/auth/google', {
        method: 'POST',
        body: { credential },
      });
      const scope: TokenScope = response.tokenScope === 'onboarding' ? 'onboarding' : 'app';
      const status = response.registrationStatus ?? response.user.status ?? null;
      setToken(response.token);
      setUser(response.user);
      setTokenScope(scope);
      setRegistrationStatus(status);
      setAuthToken(response.token);
      saveToStorage(response.token, response.user, scope, status);
      return {
        needsOnboarding: response.needsOnboarding,
        tokenScope: scope,
        registrationStatus: status ?? undefined,
      };
    } finally {
      setIsLoading(false);
    }
  }, []);

  const markPendingApproval = useCallback(() => {
    if (!token || !user || !getAuthToken()) return;
    setRegistrationStatus('pending_approval');
    saveToStorage(token, user, tokenScope, 'pending_approval');
  }, [token, user, tokenScope]);

  const logout = useCallback(() => {
    const currentToken = getAuthToken();
    if (currentToken) {
      api('/api/auth/logout', { method: 'POST' }).catch(() => {});
    }
    setUser(null);
    setToken(null);
    setTokenScope('app');
    setRegistrationStatus(null);
    setAuthToken(null);
    clearStorage();
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        tokenScope,
        registrationStatus,
        isLoading,
        isInitializing,
        loginWithGoogle,
        markPendingApproval,
        logout,
        isAuthenticated: !!token && !!user,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
