import React, { createContext, useCallback, useContext, useState } from 'react';
import { apiRequest, setAuthToken } from '../lib/api';
import type { Organization, UserProfile, Workspace } from '../types/bizmind';

interface AuthContextValue {
  user: UserProfile | null;
  organizations: Organization[];
  workspaces: Workspace[];
  activeWorkspace: Workspace | null;
  activeOrganization: Organization | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<void>;
  loginDemo: () => Promise<void>;
  register: (payload: { email: string; name: string; password: string; organizationName?: string; industry?: string }) => Promise<void>;
  logout: () => Promise<void>;
  refreshProfile: () => Promise<void>;
  selectWorkspace: (workspaceId: string) => void;
}

const AuthContext = createContext<AuthContextValue>({} as AuthContextValue);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [organizations, setOrganizations] = useState<Organization[]>([]);
  const [workspaces, setWorkspaces] = useState<Workspace[]>([]);
  const [activeWorkspaceId, setActiveWorkspaceId] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const refreshProfile = useCallback(async () => {
    const res = await apiRequest<{
      user: UserProfile;
      organizations: Organization[];
      workspaces: Workspace[];
    }>('/api/v1/auth/me');
    setUser(res.user);
    setOrganizations(res.organizations);
    setWorkspaces(res.workspaces);
    setActiveWorkspaceId((prev) => {
      if (prev && res.workspaces.some((w) => w.id === prev)) return prev;
      return res.workspaces[0]?.id ?? null;
    });
  }, []);

  const login = async (email: string, password: string) => {
    setLoading(true);
    try {
      const res = await apiRequest<{ user: UserProfile; token: string }>('/api/v1/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      });
      setAuthToken(res.token);
      await refreshProfile();
    } finally {
      setLoading(false);
    }
  };

  const loginDemo = async () => {
    setLoading(true);
    try {
      const res = await apiRequest<{ user: UserProfile; token: string }>('/api/v1/auth/demo', {
        method: 'POST',
      });
      setAuthToken(res.token);
      await refreshProfile();
    } finally {
      setLoading(false);
    }
  };

  const register = async (payload: { email: string; name: string; password: string; organizationName?: string; industry?: string }) => {
    setLoading(true);
    try {
      const res = await apiRequest<{ user: UserProfile; token: string; workspaceId: string }>('/api/v1/auth/register', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      setAuthToken(res.token);
      await refreshProfile();
      setActiveWorkspaceId(res.workspaceId);
    } finally {
      setLoading(false);
    }
  };

  const logout = async () => {
    try {
      await apiRequest('/api/v1/auth/logout', { method: 'POST' });
    } catch {
      // ignore
    }
    setAuthToken(null);
    setUser(null);
    setOrganizations([]);
    setWorkspaces([]);
    setActiveWorkspaceId(null);
  };

  const activeWorkspace = workspaces.find((w) => w.id === activeWorkspaceId) || workspaces[0] || null;
  const activeOrganization =
    organizations.find((o) => o.id === activeWorkspace?.organization_id) || organizations[0] || null;

  return (
    <AuthContext.Provider
      value={{
        user,
        organizations,
        workspaces,
        activeWorkspace,
        activeOrganization,
        loading,
        login,
        loginDemo,
        register,
        logout,
        refreshProfile,
        selectWorkspace: (id) => setActiveWorkspaceId(id),
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
