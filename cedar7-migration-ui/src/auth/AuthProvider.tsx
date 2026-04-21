import { createContext, useContext, useEffect, useState, ReactNode } from 'react';
import { keycloak } from '@/auth/keycloak';

type AuthState = {
  authenticated: boolean;
  token: string | null;
  username: string | null;
  logout: () => void;
};

const AuthContext = createContext<AuthState>({
  authenticated: false,
  token: null,
  username: null,
  logout: () => {},
});

export function useAuth() {
  return useContext(AuthContext);
}

type AuthProviderProps = { children: ReactNode };

// Module-level guard: keycloak-js allows init() exactly once per instance.
// React 18 StrictMode mounts effects twice in dev, so we cache the promise.
let initPromise: Promise<boolean> | null = null;
function initKeycloakOnce(): Promise<boolean> {
  if (!initPromise) {
    initPromise = keycloak.init({
      onLoad: 'login-required',
      checkLoginIframe: false,
      pkceMethod: 'S256',
    });
  }
  return initPromise;
}

export function AuthProvider({ children }: AuthProviderProps) {
  const [authenticated, setAuthenticated] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    initKeycloakOnce()
      .then((auth) => {
        setAuthenticated(auth);
        setLoading(false);
      })
      .catch(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <div className="flex h-screen items-center justify-center">
        <p className="text-lg text-gray-500">Loading...</p>
      </div>
    );
  }

  const value: AuthState = {
    authenticated,
    token: keycloak.token ?? null,
    username: keycloak.tokenParsed?.preferred_username ?? null,
    logout: () => keycloak.logout(),
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
