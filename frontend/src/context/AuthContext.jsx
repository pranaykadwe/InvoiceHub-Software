import { createContext, useContext, useState, useEffect, useCallback } from 'react';
import api from '../api/client';

const AuthContext = createContext(null);

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [companies, setCompanies] = useState([]);
  const [activeCompany, setActiveCompany] = useState(null);
  const [loading, setLoading] = useState(true);

  const syncCompanySelection = useCallback((userData) => {
    const list = userData?.companies || [];
    setCompanies(list);

    const savedId = localStorage.getItem('invoicehub_company_id');
    const matched =
      list.find((c) => c._id === savedId) ||
      list.find((c) => c._id === userData?.companyId) ||
      list[0] ||
      null;

    if (matched) {
      localStorage.setItem('invoicehub_company_id', matched._id);
      setActiveCompany(matched);
    } else {
      localStorage.removeItem('invoicehub_company_id');
      setActiveCompany(null);
    }
  }, []);

  const loadSession = useCallback(async () => {
    const token = localStorage.getItem('invoicehub_token');
    if (!token) {
      setLoading(false);
      return;
    }
    try {
      const { data } = await api.get('/auth/me');
      setUser(data.user);
      localStorage.setItem('invoicehub_user', JSON.stringify(data.user));
      syncCompanySelection(data.user);
    } catch {
      localStorage.removeItem('invoicehub_token');
      localStorage.removeItem('invoicehub_company_id');
      localStorage.removeItem('invoicehub_user');
      setUser(null);
      setActiveCompany(null);
    } finally {
      setLoading(false);
    }
  }, [syncCompanySelection]);

  useEffect(() => {
    loadSession();
  }, [loadSession]);

  const login = async (identifier, password, demo = false) => {
    const clean = String(identifier || '').trim();
    const { data } = await api.post('/auth/login', demo ? { showcase: true } : {
      identifier: clean,
      email: clean,
      phone: clean,
      password,
    });
    localStorage.setItem('invoicehub_token', data.token);
    localStorage.setItem('invoicehub_user', JSON.stringify(data.user));
    setUser(data.user);
    syncCompanySelection(data.user);
    return data.user;
  };

  const register = async (payload) => {
    const { data } = await api.post('/auth/register', payload);
    localStorage.setItem('invoicehub_token', data.token);
    localStorage.setItem('invoicehub_user', JSON.stringify(data.user));
    setUser(data.user);
    syncCompanySelection(data.user);
    return data.user;
  };

  const logout = () => {
    localStorage.removeItem('invoicehub_token');
    localStorage.removeItem('invoicehub_company_id');
    localStorage.removeItem('invoicehub_user');
    setUser(null);
    setCompanies([]);
    setActiveCompany(null);
  };

  const updateAvatar = async (avatarUrl) => {
    const previousUser = user;
    const optimisticUser = user ? { ...user, avatarUrl: avatarUrl || '' } : user;
    if (optimisticUser) {
      setUser(optimisticUser);
      localStorage.setItem('invoicehub_user', JSON.stringify(optimisticUser));
    }

    try {
      const { data } = await api.put('/auth/avatar', { avatarUrl: avatarUrl || '' });
      setUser(data.user);
      localStorage.setItem('invoicehub_user', JSON.stringify(data.user));
      return data.user;
    } catch (err) {
      if (previousUser) {
        setUser(previousUser);
        localStorage.setItem('invoicehub_user', JSON.stringify(previousUser));
      }
      throw err;
    }
  };

  const switchCompany = (companyId) => {
    const found = companies.find((c) => c._id === companyId);
    if (found) {
      localStorage.setItem('invoicehub_company_id', found._id);
      setActiveCompany(found);
    }
  };

  const refreshCompanies = async () => {
    const { data } = await api.get('/companies');
    setCompanies(data.companies);
    const currentId = localStorage.getItem('invoicehub_company_id');
    const updatedActive = data.companies.find((c) => c._id === currentId) || data.companies[0] || null;
    if (updatedActive) {
      localStorage.setItem('invoicehub_company_id', updatedActive._id);
      setActiveCompany(updatedActive);
    }
    return data.companies;
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        companies,
        activeCompany,
        loading,
        login,
        register,
        logout,
        switchCompany,
        refreshCompanies,
        updateAvatar,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
};
