import React, { createContext, useContext, useMemo } from 'react';
import { ClerkProvider, useAuth as useClerkAuth, useUser } from '@clerk/react';
import { AuthUser } from '@/types/tracex';

interface AuthContextValue {
  user: AuthUser | null;
  isLoaded: boolean;
  configurationError: string | null;
  getToken: () => Promise<string | null>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);
const publishableKey = (import.meta.env.VITE_CLERK_PUBLISHABLE_KEY as string | undefined)?.trim();

function getInitials(name: string): string {
  return (
    name
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() || '')
      .join('') || 'TX'
  );
}

const ClerkAuthStateProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { isLoaded: authLoaded, isSignedIn, getToken, signOut } = useClerkAuth();
  const { user: clerkUser, isLoaded: userLoaded } = useUser();

  const user = useMemo<AuthUser | null>(() => {
    if (!isSignedIn || !clerkUser) return null;

    const email =
      clerkUser.primaryEmailAddress?.emailAddress ||
      clerkUser.emailAddresses[0]?.emailAddress ||
      '';
    const fullName =
      clerkUser.fullName ||
      [clerkUser.firstName, clerkUser.lastName].filter(Boolean).join(' ') ||
      email ||
      'TraceX User';

    return {
      id: clerkUser.id,
      fullName,
      email,
      role: 'investigator',
      avatarInitials: getInitials(fullName),
    };
  }, [clerkUser, isSignedIn]);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      isLoaded: authLoaded && userLoaded,
      configurationError: null,
      getToken,
      logout: () => signOut(),
    }),
    [authLoaded, getToken, signOut, user, userLoaded]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  if (!publishableKey) {
    return (
      <AuthContext.Provider
        value={{
          user: null,
          isLoaded: true,
          configurationError: 'Set VITE_CLERK_PUBLISHABLE_KEY to enable sign-in.',
          getToken: async () => null,
          logout: async () => undefined,
        }}
      >
        {children}
      </AuthContext.Provider>
    );
  }

  return (
    <ClerkProvider publishableKey={publishableKey}>
      <ClerkAuthStateProvider>{children}</ClerkAuthStateProvider>
    </ClerkProvider>
  );
};

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used inside AuthProvider');
  return context;
}
