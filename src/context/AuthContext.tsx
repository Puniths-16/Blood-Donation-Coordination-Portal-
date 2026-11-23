import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { apiRequest, setStoredToken } from '../lib/api.ts';
import type {
  AuthResponse,
  DonorMeResponse,
  HospitalProfile,
  LoginPayload,
  RegisterPayload,
  UserProfile,
} from '../types/user.ts';

interface AuthContextValue {
  user: UserProfile | null;
  hospital: HospitalProfile | null;
  isDonor: boolean;
  loading: boolean;
  login: (payload: LoginPayload) => Promise<UserProfile>;
  register: (payload: RegisterPayload) => Promise<UserProfile>;
  registerHospital: (formData: FormData) => Promise<{ user: UserProfile; hospital: HospitalProfile | null }>;
  logout: () => Promise<void>;
  refreshUser: () => Promise<void>;
  refreshDonorStatus: () => Promise<boolean>;
  setUser: (user: UserProfile | null) => void;
  setHospital: (hospital: HospitalProfile | null) => void;
  setIsDonor: (isDonor: boolean) => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [hospital, setHospital] = useState<HospitalProfile | null>(null);
  const [isDonor, setIsDonor] = useState(false);
  const [loading, setLoading] = useState(true);

  const syncDonorFlag = useCallback(async (activeUser: UserProfile | null): Promise<boolean> => {
    if (!activeUser || activeUser.role !== 'user') {
      setIsDonor(false);
      return false;
    }
    try {
      const res = await apiRequest<DonorMeResponse>('/api/donor/me');
      setIsDonor(Boolean(res.isDonor));
      return Boolean(res.isDonor);
    } catch {
      setIsDonor(false);
      return false;
    }
  }, []);

  const refreshDonorStatus = useCallback(async (): Promise<boolean> => {
    return syncDonorFlag(user);
  }, [syncDonorFlag, user]);

  const refreshUser = useCallback(async () => {
    try {
      const response = await apiRequest<{
        user: UserProfile;
        hospital?: HospitalProfile | null;
      }>('/api/auth/me');
      setUser(response.user);
      setHospital(response.hospital ?? null);
      await syncDonorFlag(response.user);
    } catch {
      setUser(null);
      setHospital(null);
      setIsDonor(false);
      setStoredToken(null);
    } finally {
      setLoading(false);
    }
  }, [syncDonorFlag]);

  useEffect(() => {
    void refreshUser();
  }, [refreshUser]);

  const login = useCallback(
    async (payload: LoginPayload): Promise<UserProfile> => {
      const response = await apiRequest<AuthResponse>('/api/auth/login', {
        method: 'POST',
        body: payload,
      });
      setStoredToken(response.token);
      setUser(response.user);
      setHospital(response.hospital ?? null);
      await syncDonorFlag(response.user);
      return response.user;
    },
    [syncDonorFlag],
  );

  const register = useCallback(async (payload: RegisterPayload): Promise<UserProfile> => {
    const response = await apiRequest<AuthResponse>('/api/auth/register', {
      method: 'POST',
      body: payload,
    });
    setStoredToken(response.token);
    setUser(response.user);
    setHospital(null);
    setIsDonor(false);
    return response.user;
  }, []);

  const registerHospital = useCallback(
    async (
      formData: FormData,
    ): Promise<{ user: UserProfile; hospital: HospitalProfile | null }> => {
      const response = await apiRequest<AuthResponse>('/api/auth/register-hospital', {
        method: 'POST',
        body: formData,
      });
      setStoredToken(response.token);
      setUser(response.user);
      setHospital(response.hospital ?? null);
      setIsDonor(false);
      return { user: response.user, hospital: response.hospital ?? null };
    },
    [],
  );

  const logout = useCallback(async (): Promise<void> => {
    try {
      await apiRequest('/api/auth/logout', { method: 'POST' });
    } finally {
      setStoredToken(null);
      setUser(null);
      setHospital(null);
      setIsDonor(false);
    }
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        hospital,
        isDonor,
        loading,
        login,
        register,
        registerHospital,
        logout,
        refreshUser,
        refreshDonorStatus,
        setUser,
        setHospital,
        setIsDonor,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
