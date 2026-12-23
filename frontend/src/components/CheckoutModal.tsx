import { useState, useEffect } from 'react';
import { useCustomerAuth, type RegisterData } from '../contexts/CustomerAuthContext';
import api from '../services/api';

interface Product {
  id: string;
  sku: string;
  name: string;
  effectivePrice: number;
  imageUrl: string | null;
}

interface Props {
  products: Product[];
  onClose: () => void;
  onSuccess: (checkoutUrl: string) => void;
}

type Step = 'auth' | 'summary';
type AuthTab = 'login' | 'register';

const BRL = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });

export default function CheckoutModal({ products, onClose, onSuccess }: Props) {
  const { customer, isAuthenticated, login, register } = useCustomerAuth();
  const [step, setStep] = useState<Step>(isAuthenticated ? 'summary' : 'auth');
  const [authTab, setAuthTab] = useState<AuthTab>('login');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  // Login form
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');

  // Register form
  const [regName, setRegName] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [regPhone, setRegPhone] = useState('');
  const [regZip, setRegZip] = useState('');
  const [regStreet, setRegStreet] = useState('');
  const [regNumber, setRegNumber] = useState('');
  const [regComplement, setRegComplement] = useState('');
  const [regNeighborhood, setRegNeighborhood] = useState('');
  const [regCity, setRegCity] = useState('');
  const [regState, setRegState] = useState('');

  const total = products.reduce((s, p) => s + p.effectivePrice, 0);

  // Avança para o resumo quando o cliente loga/registra
  useEffect(() => {
    if (isAuthenticated) setStep('summary');
  }, [isAuthenticated]);

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      await login(loginEmail.trim(), loginPassword);
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { error?: string } } })?.response?.data?.error;
      setError(msg || 'Erro ao fazer login.');
    } finally {
      setLoading(false);
    }
  }

  async function handleRegister(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const data: RegisterData = {
        name: regName.trim(),
        email: regEmail.trim(),
        password: regPassword,
        phone: regPhone.trim() || undefined,
        addressZip: regZip.trim() || undefined,
        addressStreet: regStreet.trim() || undefined,
        addressNumber: regNumber.trim() || undefined,
        addressComplement: regComplement.trim() || undefined,
        addressNeighborhood: regNeighborhood.trim() || undefined,
        addressCity: regCity.trim() || undefined,
        addressState: regState.trim() || undefined,
      };
      await register(data);
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { error?: string } } })?.response?.data?.error;
      setError(msg || 'Erro ao criar conta.');
    } finally {
      setLoading(false);
    }
  }

  async function handlePay() {
    setError('');
    setLoading(true);
    try {
      const res = await api.post('/checkout/init', {
        productIds: products.map((p) => p.id),
      });
      onSuccess(res.data.checkoutUrl);
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { error?: string } } })?.response?.data?.error;
      setError(msg || 'Erro ao iniciar pagamento. Tente novamente.');
    } finally {
      setLoading(false);
    }
  }

  // Busca CEP automaticamente
  async function fetchCep(cep: string) {
    const digits = cep.replace(/\D/g, '');
    if (digits.length !== 8) return;
    try {
      const res = await fetch(`https://viacep.com.br/ws/${digits}/json/`);
      const data = await res.json();
      if (!data.erro) {
        setRegStreet(data.logradouro || '');
        setRegNeighborhood(data.bairro || '');
        setRegCity(data.localidade || '');
        setRegState(data.uf || '');
      }
    } catch {
      // silencioso
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-sm"
         onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="bg-white dark:bg-[#1C1A16] w-full sm:max-w-lg sm:rounded-2xl rounded-t-2xl max-h-[92dvh] overflow-y-auto shadow-2xl">

        {/* Header */}
        <div className="sticky top-0 z-10 flex items-center justify-between px-6 py-4 border-b border-[#F0E4CC] dark:border-[#2D2A24] bg-white dark:bg-[#1C1A16]">
          <h2 className="font-serif text-lg font-medium text-[#353229] dark:text-[#E8E7E5]">
            {step === 'auth' ? 'Acesse sua conta' : 'Resumo do pedido'}
          </h2>
          <button onClick={onClose} className="text-[#A8A5A0] hover:text-[#353229] dark:hover:text-[#E8E7E5] transition-colors">
            <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        <div className="px-6 py-5">

          {/* ── STEP: AUTH ─────────────────────────────────── */}
          {step === 'auth' && (
            <div>
              {/* Tabs login / cadastro */}
              <div className="flex border-b border-[#F0E4CC] dark:border-[#2D2A24] mb-6">
                {(['login', 'register'] as AuthTab[]).map((tab) => (
                  <button key={tab} onClick={() => { setAuthTab(tab); setError(''); }}
                    className={`flex-1 pb-3 text-sm font-medium transition-colors ${
                      authTab === tab
                        ? 'text-[#C8A96E] border-b-2 border-[#C8A96E]'
                        : 'text-[#A8A5A0] hover:text-[#96784A]'
                    }`}>
                    {tab === 'login' ? 'Já tenho conta' : 'Criar conta'}
                  </button>
                ))}
              </div>

              {error && (
                <p className="mb-4 text-sm text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-900/20 px-3 py-2 rounded-lg">
                  {error}
                </p>
              )}

              {/* LOGIN */}
              {authTab === 'login' && (
                <form onSubmit={handleLogin} className="space-y-4">
                  <Field label="E-mail" type="email" value={loginEmail}
                    onChange={setLoginEmail} placeholder="seu@email.com" required />
                  <Field label="Senha" type="password" value={loginPassword}
                    onChange={setLoginPassword} placeholder="••••••••" required />
                  <button type="submit" disabled={loading}
                    className="w-full py-3 rounded-xl bg-[#C8A96E] text-white font-medium hover:bg-[#B8996E] disabled:opacity-50 transition-colors">
                    {loading ? 'Entrando…' : 'Entrar'}
                  </button>
                  <p className="text-center text-sm text-[#A8A5A0]">
                    Não tem conta?{' '}
                    <button type="button" onClick={() => setAuthTab('register')}
                      className="text-[#C8A96E] hover:underline">
                      Criar agora
                    </button>
                  </p>
                </form>
              )}

              {/* CADASTRO */}
              {authTab === 'register' && (
                <form onSubmit={handleRegister} className="space-y-4">
                  <Field label="Nome completo" value={regName} onChange={setRegName}
                    placeholder="Maria da Silva" required />
                  <Field label="E-mail" type="email" value={regEmail} onChange={setRegEmail}
                    placeholder="seu@email.com" required />
                  <Field label="Senha" type="password" value={regPassword} onChange={setRegPassword}
                    placeholder="Mínimo 6 caracteres" required />
                  <Field label="Telefone / WhatsApp" value={regPhone} onChange={setRegPhone}
                    placeholder="(51) 9 9999-9999" />

                  <div className="pt-2 border-t border-[#F0E4CC] dark:border-[#2D2A24]">
                    <p className="text-xs font-medium text-[#96784A] uppercase tracking-wide mb-3">
                      Endereço de entrega
                    </p>
                    <div className="space-y-3">
                      <div className="flex gap-3">
                        <div className="w-36">
                          <Field label="CEP" value={regZip} onChange={(v) => {
                            setRegZip(v);
                            fetchCep(v);
                          }} placeholder="00000-000" />
                        </div>
                        <div className="flex-1">
                          <Field label="Rua / Avenida" value={regStreet} onChange={setRegStreet}
                            placeholder="Rua das Flores" />
                        </div>
                      </div>
                      <div className="flex gap-3">
                        <div className="w-28">
                          <Field label="Número" value={regNumber} onChange={setRegNumber}
                            placeholder="123" />
                        </div>
                        <div className="flex-1">
                          <Field label="Complemento" value={regComplement} onChange={setRegComplement}
                            placeholder="Apto 4" />
                        </div>
                      </div>
                      <Field label="Bairro" value={regNeighborhood} onChange={setRegNeighborhood}
                        placeholder="Centro" />
                      <div className="flex gap-3">
                        <div className="flex-1">
                          <Field label="Cidade" value={regCity} onChange={setRegCity}
                            placeholder="Porto Alegre" />
                        </div>
                        <div className="w-20">
                          <Field label="UF" value={regState} onChange={(v) => setRegState(v.toUpperCase().slice(0, 2))}
                            placeholder="RS" />
                        </div>
                      </div>
                    </div>
                  </div>

                  <button type="submit" disabled={loading}
                    className="w-full py-3 rounded-xl bg-[#C8A96E] text-white font-medium hover:bg-[#B8996E] disabled:opacity-50 transition-colors">
                    {loading ? 'Criando conta…' : 'Criar conta e continuar'}
                  </button>
                </form>
              )}
            </div>
          )}

          {/* ── STEP: SUMMARY ──────────────────────────────── */}
          {step === 'summary' && customer && (
            <div>
              {/* Dados do cliente */}
              <div className="mb-5 p-4 rounded-xl bg-[#FAF7F2] dark:bg-[#252219] border border-[#F0E4CC] dark:border-[#2D2A24]">
                <p className="text-xs text-[#A8A5A0] mb-1 uppercase tracking-wide">Comprando como</p>
                <p className="font-medium text-[#353229] dark:text-[#E8E7E5]">{customer.name}</p>
                <p className="text-sm text-[#7A766F] dark:text-[#A8A5A0]">{customer.email}</p>
                {customer.addressCity && (
                  <p className="text-sm text-[#7A766F] dark:text-[#A8A5A0] mt-0.5">
                    {customer.addressCity}{customer.addressState ? ` — ${customer.addressState}` : ''}
                  </p>
                )}
              </div>

              {/* Itens */}
              <div className="space-y-3 mb-5">
                {products.map((p) => (
                  <div key={p.id} className="flex items-center gap-3">
                    {p.imageUrl ? (
                      <img src={p.imageUrl} alt={p.name}
                        className="w-14 h-14 rounded-lg object-cover border border-[#F0E4CC] dark:border-[#2D2A24] shrink-0" />
                    ) : (
                      <div className="w-14 h-14 rounded-lg bg-[#F5F0EA] dark:bg-[#252219] border border-[#F0E4CC] dark:border-[#2D2A24] shrink-0 flex items-center justify-center">
                        <svg className="w-5 h-5 text-[#C8A96E]" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5}
                            d="M9.813 15.904L9 18.75l-.813-2.846a4.5 4.5 0 00-3.09-3.09L2.25 12l2.846-.813a4.5 4.5 0 003.09-3.09L9 5.25l.813 2.846a4.5 4.5 0 003.09 3.09L15.75 12l-2.846.813a4.5 4.5 0 00-3.09 3.09z" />
                        </svg>
                      </div>
                    )}
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium text-[#353229] dark:text-[#E8E7E5] truncate">{p.name}</p>
                      <p className="text-xs text-[#A8A5A0]">Ref: {p.sku}</p>
                    </div>
                    <p className="text-sm font-semibold text-[#353229] dark:text-[#E8E7E5] shrink-0">
                      {BRL.format(p.effectivePrice)}
                    </p>
                  </div>
                ))}
              </div>

              {/* Total */}
              <div className="border-t border-[#F0E4CC] dark:border-[#2D2A24] pt-4 mb-5">
                <div className="flex justify-between items-center">
                  <span className="font-medium text-[#353229] dark:text-[#E8E7E5]">Total</span>
                  <span className="text-xl font-bold text-[#C8A96E]">{BRL.format(total)}</span>
                </div>
              </div>

              {/* Métodos de pagamento (informativo) */}
              <div className="mb-5 flex flex-wrap gap-2">
                {['Pix', 'Cartão de crédito', 'Cartão de débito', 'Boleto'].map((m) => (
                  <span key={m}
                    className="text-xs px-2.5 py-1 rounded-full bg-[#FAF7F2] dark:bg-[#252219] border border-[#F0E4CC] dark:border-[#2D2A24] text-[#96784A] dark:text-[#C9B892]">
                    {m}
                  </span>
                ))}
              </div>

              {error && (
                <p className="mb-4 text-sm text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-900/20 px-3 py-2 rounded-lg">
                  {error}
                </p>
              )}

              <button onClick={handlePay} disabled={loading}
                className="w-full py-3.5 rounded-xl bg-[#C8A96E] text-white font-semibold text-base hover:bg-[#B8996E] disabled:opacity-50 transition-colors flex items-center justify-center gap-2">
                {loading ? (
                  <>
                    <span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                    Preparando pagamento…
                  </>
                ) : (
                  <>
                    <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                      <path strokeLinecap="round" strokeLinejoin="round"
                        d="M2.25 8.25h19.5M2.25 9h19.5m-16.5 5.25h6m-6 2.25h3m-3.75 3h15a2.25 2.25 0 002.25-2.25V6.75A2.25 2.25 0 0019.5 4.5h-15a2.25 2.25 0 00-2.25 2.25v10.5A2.25 2.25 0 004.5 19.5z" />
                    </svg>
                    Ir para o pagamento
                  </>
                )}
              </button>

              <p className="mt-3 text-center text-xs text-[#A8A5A0]">
                Você será redirecionada para o ambiente seguro do Mercado Pago
              </p>
            </div>
          )}

        </div>
      </div>
    </div>
  );
}

// ── Campo de formulário reutilizável ──────────────────────────────
function Field({
  label, value, onChange, type = 'text', placeholder, required,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  type?: string;
  placeholder?: string;
  required?: boolean;
}) {
  return (
    <div>
      <label className="block text-xs font-medium text-[#7A766F] dark:text-[#A8A5A0] mb-1">
        {label}{required && <span className="text-[#C8A96E] ml-0.5">*</span>}
      </label>
      <input
        type={type}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        required={required}
        className="w-full px-3 py-2.5 rounded-lg border border-[#E8E4DC] dark:border-[#2D2A24] bg-white dark:bg-[#252219] text-[#353229] dark:text-[#E8E7E5] text-sm placeholder:text-[#C8C4BC] dark:placeholder:text-[#5C584F] focus:outline-none focus:ring-2 focus:ring-[#C8A96E]/40 focus:border-[#C8A96E] transition-colors"
      />
    </div>
  );
}
