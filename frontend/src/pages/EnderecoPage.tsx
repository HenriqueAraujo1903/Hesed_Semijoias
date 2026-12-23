import { useState } from "react";
import { useCustomerAuth } from "../contexts/CustomerAuthContext";
import api from "../services/api";

export default function EnderecoPage() {
  const { customer, refresh } = useCustomerAuth();
  const [zip, setZip] = useState(customer?.addressZip ?? "");
  const [street, setStreet] = useState(customer?.addressStreet ?? "");
  const [number, setNumber] = useState(customer?.addressNumber ?? "");
  const [complement, setComplement] = useState(customer?.addressComplement ?? "");
  const [neighborhood, setNeighborhood] = useState(customer?.addressNeighborhood ?? "");
  const [city, setCity] = useState(customer?.addressCity ?? "");
  const [state, setState] = useState(customer?.addressState ?? "");
  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState("");
  const [error, setError] = useState("");

  async function fetchCep(cep: string) {
    const digits = cep.replace(/\D/g, "");
    if (digits.length !== 8) return;
    try {
      const res = await fetch(`https://viacep.com.br/ws/${digits}/json/`);
      const data = await res.json();
      if (!data.erro) {
        setStreet(data.logradouro || "");
        setNeighborhood(data.bairro || "");
        setCity(data.localidade || "");
        setState(data.uf || "");
      }
    } catch {}
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(""); setSuccess(""); setLoading(true);
    try {
      await api.put("/customer/profile", {
        name: customer?.name,
        email: customer?.email,
        password: "__no_change__",
        phone: customer?.phone,
        addressZip: zip.trim() || undefined,
        addressStreet: street.trim() || undefined,
        addressNumber: number.trim() || undefined,
        addressComplement: complement.trim() || undefined,
        addressNeighborhood: neighborhood.trim() || undefined,
        addressCity: city.trim() || undefined,
        addressState: state.trim() || undefined,
      });
      await refresh();
      setSuccess("Endereço salvo.");
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { error?: string } } })?.response?.data?.error;
      setError(msg || "Erro ao salvar.");
    } finally { setLoading(false); }
  }

  return (
    <div className="space-y-5">
      <h1 className="text-xl font-serif font-medium text-[#353229] dark:text-[#E8E7E5]">Endereços</h1>
      <div className="bg-white dark:bg-[#1C1A16] rounded-xl border border-[#F0E4CC] dark:border-[#2D2A24] p-6">
        <form onSubmit={handleSubmit} className="space-y-4 max-w-md">
          <div className="flex gap-3">
            <div className="w-36">
              <label className="block text-xs font-medium text-[#7A766F] dark:text-[#A8A5A0] mb-1">CEP</label>
              <input value={zip} onChange={(e) => { setZip(e.target.value); fetchCep(e.target.value); }}
                placeholder="00000-000"
                className="w-full px-3 py-2.5 rounded-lg border border-[#E8E4DC] dark:border-[#2D2A24] bg-white dark:bg-[#252219] text-sm text-[#353229] dark:text-[#E8E7E5] focus:outline-none focus:ring-2 focus:ring-[#C8A96E]/40" />
            </div>
            <div className="flex-1">
              <label className="block text-xs font-medium text-[#7A766F] dark:text-[#A8A5A0] mb-1">Rua</label>
              <input value={street} onChange={(e) => setStreet(e.target.value)} placeholder="Rua das Flores"
                className="w-full px-3 py-2.5 rounded-lg border border-[#E8E4DC] dark:border-[#2D2A24] bg-white dark:bg-[#252219] text-sm text-[#353229] dark:text-[#E8E7E5] focus:outline-none focus:ring-2 focus:ring-[#C8A96E]/40" />
            </div>
          </div>
          <div className="flex gap-3">
            <div className="w-28">
              <label className="block text-xs font-medium text-[#7A766F] dark:text-[#A8A5A0] mb-1">Número</label>
              <input value={number} onChange={(e) => setNumber(e.target.value)} placeholder="123"
                className="w-full px-3 py-2.5 rounded-lg border border-[#E8E4DC] dark:border-[#2D2A24] bg-white dark:bg-[#252219] text-sm text-[#353229] dark:text-[#E8E7E5] focus:outline-none focus:ring-2 focus:ring-[#C8A96E]/40" />
            </div>
            <div className="flex-1">
              <label className="block text-xs font-medium text-[#7A766F] dark:text-[#A8A5A0] mb-1">Complemento</label>
              <input value={complement} onChange={(e) => setComplement(e.target.value)} placeholder="Apto 4"
                className="w-full px-3 py-2.5 rounded-lg border border-[#E8E4DC] dark:border-[#2D2A24] bg-white dark:bg-[#252219] text-sm text-[#353229] dark:text-[#E8E7E5] focus:outline-none focus:ring-2 focus:ring-[#C8A96E]/40" />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-[#7A766F] dark:text-[#A8A5A0] mb-1">Bairro</label>
            <input value={neighborhood} onChange={(e) => setNeighborhood(e.target.value)} placeholder="Centro"
              className="w-full px-3 py-2.5 rounded-lg border border-[#E8E4DC] dark:border-[#2D2A24] bg-white dark:bg-[#252219] text-sm text-[#353229] dark:text-[#E8E7E5] focus:outline-none focus:ring-2 focus:ring-[#C8A96E]/40" />
          </div>
          <div className="flex gap-3">
            <div className="flex-1">
              <label className="block text-xs font-medium text-[#7A766F] dark:text-[#A8A5A0] mb-1">Cidade</label>
              <input value={city} onChange={(e) => setCity(e.target.value)} placeholder="Porto Alegre"
                className="w-full px-3 py-2.5 rounded-lg border border-[#E8E4DC] dark:border-[#2D2A24] bg-white dark:bg-[#252219] text-sm text-[#353229] dark:text-[#E8E7E5] focus:outline-none focus:ring-2 focus:ring-[#C8A96E]/40" />
            </div>
            <div className="w-20">
              <label className="block text-xs font-medium text-[#7A766F] dark:text-[#A8A5A0] mb-1">UF</label>
              <input value={state} onChange={(e) => setState(e.target.value.toUpperCase().slice(0,2))} placeholder="RS"
                className="w-full px-3 py-2.5 rounded-lg border border-[#E8E4DC] dark:border-[#2D2A24] bg-white dark:bg-[#252219] text-sm text-[#353229] dark:text-[#E8E7E5] focus:outline-none focus:ring-2 focus:ring-[#C8A96E]/40" />
            </div>
          </div>
          {success && <p className="text-sm text-green-700 dark:text-green-400 bg-green-50 dark:bg-green-900/20 px-3 py-2 rounded-lg">{success}</p>}
          {error && <p className="text-sm text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-900/20 px-3 py-2 rounded-lg">{error}</p>}
          <button type="submit" disabled={loading}
            className="px-6 py-2.5 rounded-xl bg-[#C8A96E] text-white font-medium text-sm hover:bg-[#B8996E] disabled:opacity-50 transition-colors">
            {loading ? "Salvando..." : "Salvar endereço"}
          </button>
        </form>
      </div>
    </div>
  );
}
