import { useState } from 'react';
import { useCustomerAuth } from '../contexts/CustomerAuthContext';
import api from '../services/api';

export default function PerfilPage() {
  const { customer, refresh } = useCustomerAuth();
  const [name, setName] = useState(customer?.name ?? '');
  const [phone, setPhone] = useState(customer?.phone ?? '');
  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState('');
  const [error, setError] = useState('');

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setSuccess('');
    setLoading(true);
    try {
      await api.put('/customer/profile', {
        name: name.trim(),
        email: customer?.email,
        password: '__no_change__',
        phone: phone.trim() || undefined,
        addressZip: customer?.addressZip,
        addressStreet: customer?.addressStreet,
        addressNumber: customer?.addressNumber,
        addressComplement: customer?.addressComplement,
        addressNeighborhood: customer?.addressNeighborhood,
        addressCity: customer?.addressCity,
        addressState: customer?.addressState,
      });
      await refresh();
      setSuccess('Dados atualizados com sucesso.');
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { error?: string } } })?.response?.data?.error;
      setError(msg || 'Erro ao salvar.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-5">
      <h1 className="text-xl font-serif font-medium text-[#353229] dark:text-[#E8E7E5]">Dados pessoais</h1>

      <div className="bg-white dark:bg-[#1C1A16] rounded-xl border border-[#F0E4CC] dark:border-[#2D2A24] p-6">
        <form onSubmit={handleSubmit} className="space-y-4 max-w-md">
          <div>
            <label className="block text-xs font-medium text-[#7A766F] dark:text-[#A8A5A0] mb-1">
              Nome completo <span className="text-[#C8A96E]">*</span>
            </label>
            <input value={name} onChange={(e) => setName(e.target.value)} required
              className="w-full px-3 py-2.5 rounded-lg border border-[#E8E4DC] dark:border-[#2D2A24] bg-white dark:bg-[#252219] text-sm text-[#353229] dark:text-[#E8E7E5] focus:outline-none focus:ring-2 focus:ring-[#C8A96E]/40 focus:border-[#C8A96E]" />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#7A766F] dark:text-[#A8A5A0] mb-1">E-mail</label>
            <input value={customer?.email ?? ''} disabled
              className="w-full px-3 py-2.5 rounded-lg border border-[#E8E4DC] dark:border-[#2D2A24] bg-[#F5F0EA] dark:bg-[#1A1816] text-sm text-[#A8A5A0] cursor-not-allowed" />
            <p className="text-xs text-[#A8A5A0] mt-1">O e-mail não pode ser alterado.</p>
          </div>
          <div>
            <label className="block text-xs font-medium text-[#7A766F] dark:text-[#A8A5A0] mb-1">
              Telefone / WhatsApp
            </label>
            <input value={phone} onChange={(e) => setPhone(e.target.value)}
              placeholder="(51) 9 9999-9999"
              className="w-full px-3 py-2.5 rounded-lg border border-[#E8E4DC] dark:border-[#2D2A24] bg-white dark:bg-[#252219] text-sm text-[#353229] dark:text-[#E8E7E5] focus:outline-none focus:ring-2 focus:ring-[#C8A96E]/40 focus:border-[#C8A96E]" />
          </div>

          {success && (
            <p className="text-sm text-green-700 dark:text-green-400 bg-green-50 dark:bg-green-900/20 px-3 py-2 rounded-lg">
              {success}
            </p>
          )}
          {error && (
            <p className="text-sm text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-900/20 px-3 py-2 rounded-lg">
              {error}
            </p>
          )}

          <button type="submit" disabled={loading}
            className="px-6 py-2.5 rounded-xl bg-[#C8A96E] text-white font-medium text-sm hover:bg-[#B8996E] disabled:opacity-50 transition-colors">
            {loading ? 'Salvando…' : 'Salvar alterações'}
          </button>
        </form>
      </div>
    </div>
  );
}
