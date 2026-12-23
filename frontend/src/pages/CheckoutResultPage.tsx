import { useEffect, useState } from 'react';
import { useSearchParams, Link } from 'react-router-dom';
import api from '../services/api';
import Logo from '../components/Logo';

type PaymentStatus = 'success' | 'failure' | 'pending' | 'loading';

interface OrderSummary {
  orderNumber: string;
  status: string;
  totalAmount: number;
}

const BRL = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });

export default function CheckoutResultPage() {
  const [params] = useSearchParams();
  const rawStatus = params.get('payment') as PaymentStatus | null;
  const orderId = params.get('order');
  const isStub = params.get('stub') === 'true';

  const [status, setStatus] = useState<PaymentStatus>(rawStatus ?? 'loading');
  const [order, setOrder] = useState<OrderSummary | null>(null);
  const [approving, setApproving] = useState(false);

  // Em modo stub, aprova o pedido automaticamente ao chegar nesta página
  useEffect(() => {
    if (isStub && orderId && rawStatus === 'success' && !approving) {
      setApproving(true);
      api.post(`/checkout/webhook/stub-approve?orderId=${orderId}`)
        .catch(() => {/* ignora — pode já ter sido aprovado */})
        .finally(() => setApproving(false));
    }
  }, [isStub, orderId, rawStatus, approving]);

  // Busca os dados do pedido se tivermos o ID
  useEffect(() => {
    if (!orderId) return;
    api.get(`/checkout/order/${orderId}`)
      .then((res) => setOrder({
        orderNumber: res.data.orderNumber,
        status: res.data.status,
        totalAmount: res.data.totalAmount,
      }))
      .catch(() => {/* silencioso */});
  }, [orderId]);

  const content = {
    success: {
      icon: (
        <div className="w-20 h-20 rounded-full bg-green-100 dark:bg-green-900/30 flex items-center justify-center mx-auto mb-6">
          <svg className="w-10 h-10 text-green-600 dark:text-green-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
          </svg>
        </div>
      ),
      title: 'Pagamento confirmado!',
      subtitle: 'Seu pedido foi recebido e está sendo preparado.',
      color: 'text-green-700 dark:text-green-400',
    },
    failure: {
      icon: (
        <div className="w-20 h-20 rounded-full bg-red-100 dark:bg-red-900/30 flex items-center justify-center mx-auto mb-6">
          <svg className="w-10 h-10 text-red-600 dark:text-red-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
          </svg>
        </div>
      ),
      title: 'Pagamento não aprovado',
      subtitle: 'Não foi possível processar o pagamento. Tente novamente ou escolha outra forma.',
      color: 'text-red-700 dark:text-red-400',
    },
    pending: {
      icon: (
        <div className="w-20 h-20 rounded-full bg-amber-100 dark:bg-amber-900/30 flex items-center justify-center mx-auto mb-6">
          <svg className="w-10 h-10 text-amber-600 dark:text-amber-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M12 6v6l4 2m6-2a10 10 0 11-20 0 10 10 0 0120 0z" />
          </svg>
        </div>
      ),
      title: 'Pagamento em análise',
      subtitle: 'Seu pedido está aguardando a confirmação do pagamento. Você receberá uma atualização em breve.',
      color: 'text-amber-700 dark:text-amber-400',
    },
    loading: {
      icon: (
        <div className="w-20 h-20 flex items-center justify-center mx-auto mb-6">
          <span className="w-10 h-10 border-4 border-[#C8A96E] border-t-transparent rounded-full animate-spin" />
        </div>
      ),
      title: 'Verificando pagamento…',
      subtitle: '',
      color: 'text-[#C8A96E]',
    },
  };

  const c = content[status];

  return (
    <div className="min-h-screen bg-[#FDFBF7] dark:bg-[#141210] flex flex-col items-center justify-center px-4">
      <div className="w-full max-w-md">
        <div className="text-center mb-8">
          <Logo className="h-16 mx-auto" />
        </div>

        <div className="bg-white dark:bg-[#1C1A16] rounded-2xl shadow-lg border border-[#F0E4CC] dark:border-[#2D2A24] p-8 text-center">
          {c.icon}
          <h1 className={`text-2xl font-serif font-medium mb-2 ${c.color}`}>{c.title}</h1>
          {c.subtitle && <p className="text-[#7A766F] dark:text-[#A8A5A0] mb-6">{c.subtitle}</p>}

          {order && (
            <div className="bg-[#FAF7F2] dark:bg-[#252219] rounded-xl p-4 mb-6 text-left space-y-1">
              <div className="flex justify-between text-sm">
                <span className="text-[#A8A5A0]">Pedido</span>
                <span className="font-medium text-[#353229] dark:text-[#E8E7E5]">{order.orderNumber}</span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-[#A8A5A0]">Total</span>
                <span className="font-semibold text-[#C8A96E]">{BRL.format(order.totalAmount)}</span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-[#A8A5A0]">Status</span>
                <StatusBadge status={order.status} />
              </div>
            </div>
          )}

          <div className="flex flex-col gap-3">
            {status === 'success' && (
              <Link to="/minha-conta/pedidos"
                className="w-full py-3 rounded-xl bg-[#C8A96E] text-white font-medium hover:bg-[#B8996E] transition-colors text-center">
                Ver meus pedidos
              </Link>
            )}
            {status === 'failure' && (
              <Link to="/catalogo"
                className="w-full py-3 rounded-xl bg-[#C8A96E] text-white font-medium hover:bg-[#B8996E] transition-colors text-center">
                Voltar ao catálogo
              </Link>
            )}
            {status === 'pending' && (
              <Link to="/minha-conta/pedidos"
                className="w-full py-3 rounded-xl bg-[#C8A96E] text-white font-medium hover:bg-[#B8996E] transition-colors text-center">
                Acompanhar pedido
              </Link>
            )}
            <Link to="/catalogo"
              className="w-full py-3 rounded-xl border border-[#E8E4DC] dark:border-[#2D2A24] text-[#7A766F] dark:text-[#A8A5A0] font-medium hover:border-[#C8A96E] hover:text-[#C8A96E] transition-colors text-center">
              Continuar comprando
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}

function StatusBadge({ status }: { status: string }) {
  const map: Record<string, { label: string; cls: string }> = {
    PENDENTE:   { label: 'Pendente',   cls: 'text-amber-700 bg-amber-50 dark:text-amber-400 dark:bg-amber-900/20' },
    CONFIRMADO: { label: 'Confirmado', cls: 'text-green-700 bg-green-50 dark:text-green-400 dark:bg-green-900/20' },
    CANCELADO:  { label: 'Cancelado',  cls: 'text-red-700 bg-red-50 dark:text-red-400 dark:bg-red-900/20' },
  };
  const s = map[status] ?? { label: status, cls: 'text-[#A8A5A0] bg-[#F5F0EA]' };
  return (
    <span className={`text-xs font-medium px-2 py-0.5 rounded-full ${s.cls}`}>{s.label}</span>
  );
}
