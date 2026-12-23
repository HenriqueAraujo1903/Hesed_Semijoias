import { useState } from 'react';
import { Link, Outlet, useLocation, Navigate } from 'react-router-dom';
import { useCustomerAuth } from '../contexts/CustomerAuthContext';
import Logo from '../components/Logo';

const WHATSAPP_NUMBER = '5551983396457';

export default function MinhaContaPage() {
  const { customer, isAuthenticated, loading, logout } = useCustomerAuth();
  const { pathname } = useLocation();
  const [logoutLoading, setLogoutLoading] = useState(false);

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#FDFBF7] dark:bg-[#141210]">
        <span className="w-8 h-8 border-4 border-[#C8A96E] border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/catalogo" replace />;
  }

  async function handleLogout() {
    setLogoutLoading(true);
    await logout();
    setLogoutLoading(false);
  }

  const nav = [
    { to: '/minha-conta', label: 'Resumo da conta', exact: true },
    { to: '/minha-conta/pedidos', label: 'Meus pedidos' },
    { to: '/minha-conta/perfil', label: 'Dados pessoais' },
    { to: '/minha-conta/endereco', label: 'Endereços' },
  ];

  return (
    <div className="min-h-screen bg-[#FDFBF7] dark:bg-[#141210]">
      {/* Header */}
      <header className="bg-white dark:bg-[#1C1A16] border-b border-[#F0E4CC] dark:border-[#2D2A24]">
        <div className="max-w-6xl mx-auto px-4 h-14 flex items-center justify-between">
          <Link to="/catalogo">
            <Logo className="h-10" />
          </Link>
          <div className="flex items-center gap-4">
            <a href={`https://wa.me/${WHATSAPP_NUMBER}`} target="_blank" rel="noopener noreferrer"
              className="hidden sm:flex items-center gap-1.5 text-xs text-[#A8A5A0] hover:text-[#25D366] transition-colors">
              <svg className="w-3.5 h-3.5 text-[#25D366]" fill="currentColor" viewBox="0 0 24 24">
                <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.872.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z"/>
              </svg>
              Fale conosco
            </a>
            <span className="text-sm text-[#7A766F] dark:text-[#A8A5A0] hidden sm:block">
              Olá, <strong className="text-[#353229] dark:text-[#E8E7E5]">{customer?.name.split(' ')[0]}</strong>
            </span>
            <button onClick={handleLogout} disabled={logoutLoading}
              className="text-xs text-[#A8A5A0] hover:text-[#C8A96E] transition-colors">
              {logoutLoading ? 'Saindo…' : 'Sair'}
            </button>
          </div>
        </div>
      </header>

      <div className="max-w-6xl mx-auto px-4 py-6 md:py-10 flex flex-col md:flex-row gap-6 md:gap-8">
        {/* Sidebar */}
        <aside className="md:w-56 shrink-0">
          <div className="bg-white dark:bg-[#1C1A16] rounded-xl border border-[#F0E4CC] dark:border-[#2D2A24] overflow-hidden">
            <div className="px-4 py-4 border-b border-[#F0E4CC] dark:border-[#2D2A24]">
              <p className="text-xs text-[#A8A5A0] uppercase tracking-wide mb-0.5">Minha conta</p>
              <p className="font-medium text-sm text-[#353229] dark:text-[#E8E7E5] truncate">{customer?.name}</p>
              <p className="text-xs text-[#A8A5A0] truncate">{customer?.email}</p>
            </div>
            <nav className="py-1">
              {nav.map(({ to, label, exact }) => {
                const active = exact ? pathname === to : pathname.startsWith(to);
                return (
                  <Link key={to} to={to}
                    className={`block px-4 py-2.5 text-sm transition-colors ${
                      active
                        ? 'bg-[#FAF7F2] dark:bg-[#252219] text-[#C8A96E] font-medium border-l-2 border-[#C8A96E]'
                        : 'text-[#7A766F] dark:text-[#A8A5A0] hover:text-[#353229] dark:hover:text-[#E8E7E5] hover:bg-[#FAF7F2] dark:hover:bg-[#252219]'
                    }`}>
                    {label}
                  </Link>
                );
              })}
            </nav>
          </div>
        </aside>

        {/* Content */}
        <main className="flex-1 min-w-0">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
