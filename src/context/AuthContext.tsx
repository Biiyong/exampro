import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import { User } from '../types/index.ts';
import { authApi, tokenStorage } from '../services/api.ts';

interface AuthContextType {
  user: User | null;
  loading: boolean;
  login: (identifier: string, password: string) => Promise<User>;
  studentExamLogin: (nis: string, examPassword: string) => Promise<User>;
  logout: () => Promise<void>;
  refreshUser: () => Promise<void>;
  isAdmin: boolean;
  isTeacher: boolean;
  isStudent: boolean;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState<boolean>(true);

  useEffect(() => {
    checkCurrentUser();
    const handleSessionExpired = () => {
      setUser(null);
    };
    window.addEventListener('cbt46-session-expired', handleSessionExpired);
    return () => {
      window.removeEventListener('cbt46-session-expired', handleSessionExpired);
    };
  }, []);

  const checkCurrentUser = async () => {
    try {
      const token = tokenStorage.getAccessToken();
      if (!token) {
        const refreshed = await authApi.refresh();
        if (refreshed.success && refreshed.user) {
          setUser(refreshed.user);
        } else {
          tokenStorage.clear();
          setUser(null);
        }
        return;
      }

      const res = await authApi.getMe();
      if (res.success && res.user) {
        setUser(res.user);
      } else {
        tokenStorage.clear();
        setUser(null);
      }
    } catch {
      tokenStorage.clear();
      setUser(null);
    } finally {
      setLoading(false);
    }
  };

  const login = async (identifier: string, password: string): Promise<User> => {
    const res = await authApi.login(identifier, password);
    setUser(res.user);
    return res.user;
  };

  const studentExamLogin = async (nis: string, examPassword: string): Promise<User> => {
    const res = await authApi.studentExamLogin(nis, examPassword);
    setUser(res.user);
    return res.user;
  };

  const logout = async () => {
    try {
      await authApi.logout();
    } catch (err) {
      console.warn('Logout warning:', err);
    } finally {
      setUser(null);
    }
  };

  const refreshUser = async () => {
    try {
      const res = await authApi.getMe();
      if (res.success && res.user) {
        setUser(res.user);
      }
    } catch (err) {
      console.error('Failed to refresh user:', err);
    }
  };

  const isAdmin = user?.role === 'admin';
  const isTeacher = user?.role === 'teacher';
  const isStudent = user?.role === 'student';

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        login,
        studentExamLogin,
        logout,
        refreshUser,
        isAdmin,
        isTeacher,
        isStudent,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
