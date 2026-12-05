import React, { createContext, useContext, useState } from 'react';
import { AuthUser, UserRole } from '@/types/tracex';

interface AuthContextValue {
  user: AuthUser | null;
  login: (params: { email: string; password: string; roleHint?: UserRole }) => Promise<AuthUser>;
  signup: (params: {
    fullName: string;
    email: string;
    password: string;
    role: UserRole;
  }) => Promise<AuthUser>;
  quickDemoLogin: (role: UserRole) => AuthUser;
  logout: () => void;
}

const STORAGE_KEY = 'tracex_auth_user_v1';

const DEMO_USERS: Record<UserRole, AuthUser> = {
  investigator: {
    id: 'usr-inv-01',
    fullName: 'Det. Elena Vance',
    email: 'elena.vance@tracex-forensics.org',
    role: 'investigator',
    badgeNumber: 'INV-4092',
    department: 'Digital Forensics Unit',
    avatarInitials: 'EV',
  },
  user: {
    id: 'usr-gen-01',
    fullName: 'Jordan Lee',
    email: 'jordan.lee@civic-submit.org',
    role: 'user',
    avatarInitials: 'JL',
  },
};

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

function getInitials(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('') || 'TX';
}

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<AuthUser | null>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      return raw ? (JSON.parse(raw) as AuthUser) : null;
    } catch {
      return null;
    }
  });

  const persistUser = (u: AuthUser | null) => {
    setUser(u);
    try {
      if (u) {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(u));
      } else {
        localStorage.removeItem(STORAGE_KEY);
      }
    } catch {
      // Ignore storage failures in restricted contexts
    }
  };

  const login: AuthContextValue['login'] = async ({ email, roleHint }) => {
    // Mock auth handler structured for future REST/JWT swap
    await new Promise((res) => setTimeout(res, 350));
    const lower = email.toLowerCase();
    const detectedRole: UserRole =
      roleHint ?? (lower.includes('user') || lower.includes('jordan') ? 'user' : 'investigator');

    const base = DEMO_USERS[detectedRole];
    const loggedIn: AuthUser = {
      ...base,
      email: email || base.email,
    };
    persistUser(loggedIn);
    return loggedIn;
  };

  const signup: AuthContextValue['signup'] = async ({ fullName, email, role }) => {
    await new Promise((res) => setTimeout(res, 400));
    const newUser: AuthUser = {
      id: `usr-${Date.now()}`,
      fullName: fullName.trim() || (role === 'investigator' ? 'New Investigator' : 'New Contributor'),
      email: email.trim(),
      role,
      badgeNumber: role === 'investigator' ? `INV-${Math.floor(1000 + Math.random() * 8999)}` : undefined,
      department: role === 'investigator' ? 'Digital Forensics Unit' : undefined,
      avatarInitials: getInitials(fullName),
    };
    persistUser(newUser);
    return newUser;
  };

  const quickDemoLogin = (role: UserRole): AuthUser => {
    const demo = DEMO_USERS[role];
    persistUser(demo);
    return demo;
  };

  const logout = () => {
    persistUser(null);
  };

  return (
    <AuthContext.Provider value={{ user, login, signup, quickDemoLogin, logout }}>
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
