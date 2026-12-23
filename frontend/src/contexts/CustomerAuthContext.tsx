import { createContext, useContext, useState, useEffect, type ReactNode } from 'react';
import api from '../services/api';

export interface CustomerAddress {
  addressZip: string;
  addressStreet: string;
  addressNumber: string;
  addressComplement: string;
  addressNeighborhood: string;
  addressCity: string;
  addressState: string;
}

export interface CustomerUser {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  birthDate: string | null;
  role: string;
  addressZip: string | null;
  addressStreet: string | null;
  addressNumber: string | null;
  addressComplement: string | null;
  addressNeighborhood: string | null;
  addressCity: string | null;
  addressState: string | null;
}

interface CustomerAuthContextType {
  customer: CustomerUser | null;
  isAuthenticated: boolean;
  loading: boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (data: RegisterData) => Promise<void>;
  logout: () => Promise<void>;
  refresh: () => Promise<void>;
}

export interface RegisterData {
  name: string;
  email: string;
  password: string;
  phone?: string;
  birthDate?: string;
  addressZip?: string;
  addressStreet?: string;
  addressNumber?: string;
  addressComplement?: string;
  addressNeighborhood?: string;
  addressCity?: string;
  addressState?: string;
}

const CustomerAuthContext = createContext<CustomerAuthContextType | null>(null);

const STORAGE_KEY = 'hesed_customer';

export function CustomerAuthProvider({ children }: { children: ReactNode }) {
  const [customer, setCustomer] = useState<CustomerUser | null>(() => {
    try {
      const stored = localStorage.getItem(STORAGE_KEY);
      return stored ? JSON.parse(stored) : null;
    } catch {
      return null;
    }
  });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (customer) {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(customer));
    } else {
      localStorage.removeItem(STORAGE_KEY);
    }
  }, [customer]);

  // Verifica a sessão do cliente ao inicializar (cookie jwt_customer)
  useEffect(() => {
    api.get('/customer/me')
      .then((res) => setCustomer(res.data))
      .catch(() => setCustomer(null))
      .finally(() => setLoading(false));
  }, []);

  async function login(email: string, password: string) {
    const res = await api.post('/customer/login', { email, password });
    setCustomer(res.data);
  }

  async function register(data: RegisterData) {
    const res = await api.post('/customer/register', data);
    setCustomer(res.data);
  }

  async function logout() {
    try {
      await api.post('/customer/logout');
    } catch {
      // segue mesmo se falhar
    } finally {
      setCustomer(null);
    }
  }

  async function refresh() {
    try {
      const res = await api.get('/customer/me');
      setCustomer(res.data);
    } catch {
      setCustomer(null);
    }
  }

  return (
    <CustomerAuthContext.Provider value={{
      customer,
      isAuthenticated: !!customer,
      loading,
      login,
      register,
      logout,
      refresh,
    }}>
      {children}
    </CustomerAuthContext.Provider>
  );
}

export function useCustomerAuth(): CustomerAuthContextType {
  const ctx = useContext(CustomerAuthContext);
  if (!ctx) throw new Error('useCustomerAuth must be used inside CustomerAuthProvider');
  return ctx;
}
