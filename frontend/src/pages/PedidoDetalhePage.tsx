import { useEffect, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import api from '../services/api';

interface OrderItem {
  id: string;
  productSku: string;
  productName: string;
  productCategory: string;
  unitPrice: number;
  effectivePrice: number;
  subtotal: number;
  quantity: number;
  wasPromotion: boolean;
  discountPercent: number | null;
}

interface Order {
  id: string;
  orderNumber: string;
  status: string;
  channel: string;
  totalAmount: number;
  orderedAt: string;
  resolvedAt: string | null;
  customerName: string;
  customerPhone: string | null;
  notes: string | null;
  items: OrderItem[];
}

const BRL = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });

const STATUS_MAP: Record<string, { label: string; cls: string; desc: string }> = {
  PENDENTE: {
    label: 'Aguardando pagamento',
    cls: 'text-amber-700 bg-amber-50 dark:text-amber-400 dark:bg-amber-900/20',
    desc: 'Seu pagamento está sendo processado.',
  },
  CONFIRMADO: {
    label: 'Confirmado',
    cls: 'text-green-700 bg-green-50 dark:text-green-400 dark:bg-green-900/20',
    desc: 'Pagamento confirmado. Seu pedido está sendo preparado.',
  },
  CANCELADO: {
    label: 'Cancelado',
    cls: 'text-red-700 bg-red-50 dark:text-red-400 dark:bg-red-900/20',
    desc: 'Este pedido foi cancelado.',
  },
};

export default function PedidoDetalhePage() {
  const { id } = useParams<{ id: string }>();
  const [order, setOrder] = useState<Order | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);

  useEffect(() => {
    if (!id) return;
    api.get(`/customer/orders/${id}`)
      .then((r) => setOrder(r.data))
      .catch((e) => {
        if (e?.response?.status === 404) setNotFound(true);
      })
      .finally(() => setLoading(false));
  }, [id]);

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <span className="w-7 h-7 border-4 border-[#C8A96E] border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  if (notFound || !order) {
    return (
      <div className="text-center py-16">
        <p className="text-[#A8A5A0] mb-4">Pedido não encontrado.</p>
        <Link to="/minha-conta/pedidos" className="text-[#C8A96E] hover:underline text-sm">
          Ver todos os pedidos
        </Link>
      </div>
    );
  }

  const s = STATUS_MAP[order.status] ?? { label: order.status, cls: 'text-[#A8A5A0] bg-[#F5F0EA]', desc: '' };
  const orderedAt = new Date(order.orderedAt).toLocaleDateString('pt-BR', {
    day: '2-digit', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit'
  });

  return (
    <div className="space-y-5">
      <div className="flex items-center gap-3">
        <Link to="/minha-conta/pedidos"
          className="text-[#A8A5A0] hover:text-[#C8A96E] transition-colors">
          <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" />
          </svg>
        </Link>
        <h1 className="text-xl font-serif font-medium text-[#353229] dark:text-[#E8E7E5]">
          Pedido {order.orderNumber}
        </h1>
      </div>

      {/* Status banner */}
      <div className={`flex items-start gap-3 p-4 rounded-xl border ${s.cls}`}>
        <div className="flex-1">
          <p className="font-medium text-sm">{s.label}</p>
          {s.desc && <p className="text-xs mt-0.5 opacity-80">{s.desc}</p>}
        </div>
      </div>

      {/* Resumo */}
      <div className="bg-white dark:bg-[#1C1A16] rounded-xl border border-[#F0E4CC] dark:border-[#2D2A24] overflow-hidden">
        <div className="px-5 py-4 border-b border-[#F5F0EA] dark:border-[#252219] bg-[#FAF7F2] dark:bg-[#1E1B15]">
          <p className="text-xs font-medium text-[#A8A5A0] uppercase tracking-wide">Detalhes do pedido</p>
        </div>
        <div className="px-5 py-4 grid sm:grid-cols-2 gap-3 text-sm">
          <Info label="Número" value={order.orderNumber} />
          <Info label="Data" value={orderedAt} />
          <Info label="Status" value={s.label} />
          <Info label="Total" value={BRL.format(order.totalAmount)} highlight />
        </div>
      </div>

      {/* Itens */}
      <div className="bg-white dark:bg-[#1C1A16] rounded-xl border border-[#F0E4CC] dark:border-[#2D2A24] overflow-hidden">
        <div className="px-5 py-4 border-b border-[#F5F0EA] dark:border-[#252219] bg-[#FAF7F2] dark:bg-[#1E1B15]">
          <p className="text-xs font-medium text-[#A8A5A0] uppercase tracking-wide">
            Itens ({order.items.length})
          </p>
        </div>
        <div className="divide-y divide-[#F5F0EA] dark:divide-[#252219]">
          {order.items.map((item) => (
            <div key={item.id} className="flex items-center justify-between gap-4 px-5 py-4">
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium text-[#353229] dark:text-[#E8E7E5] truncate">{item.productName}</p>
                <p className="text-xs text-[#A8A5A0]">
                  Ref: {item.productSku}
                  {item.wasPromotion && (
                    <span className="ml-2 text-[#C8A96E]">
                      {item.discountPercent ? `−${Math.round(item.discountPercent)}%` : 'Promoção'}
                    </span>
                  )}
                </p>
              </div>
              <div className="text-right shrink-0">
                <p className="text-sm font-semibold text-[#353229] dark:text-[#E8E7E5]">
                  {BRL.format(item.subtotal ?? item.effectivePrice)}
                </p>
                {item.quantity > 1 && (
                  <p className="text-xs text-[#A8A5A0]">{item.quantity}x {BRL.format(item.effectivePrice)}</p>
                )}
                {item.wasPromotion && item.unitPrice !== item.effectivePrice && (
                  <p className="text-xs text-[#A8A5A0] line-through">{BRL.format(item.unitPrice)}</p>
                )}
              </div>
            </div>
          ))}
        </div>
        <div className="flex justify-between items-center px-5 py-4 border-t border-[#F0E4CC] dark:border-[#2D2A24] bg-[#FAF7F2] dark:bg-[#1E1B15]">
          <p className="font-medium text-sm text-[#353229] dark:text-[#E8E7E5]">Total</p>
          <p className="font-bold text-lg text-[#C8A96E]">{BRL.format(order.totalAmount)}</p>
        </div>
      </div>

      {order.notes && (
        <div className="bg-white dark:bg-[#1C1A16] rounded-xl border border-[#F0E4CC] dark:border-[#2D2A24] px-5 py-4">
          <p className="text-xs font-medium text-[#A8A5A0] uppercase tracking-wide mb-2">Observações</p>
          <p className="text-sm text-[#7A766F] dark:text-[#A8A5A0]">{order.notes}</p>
        </div>
      )}

      <div className="flex justify-center pt-2">
        <Link to="/catalogo"
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl border border-[#E8E4DC] dark:border-[#2D2A24] text-[#7A766F] dark:text-[#A8A5A0] text-sm font-medium hover:border-[#C8A96E] hover:text-[#C8A96E] transition-colors">
          Continuar comprando
        </Link>
      </div>
    </div>
  );
}

function Info({ label, value, highlight }: { label: string; value: string; highlight?: boolean }) {
  return (
    <div>
      <p className="text-xs text-[#A8A5A0] mb-0.5">{label}</p>
      <p className={`text-sm font-medium ${highlight ? 'text-[#C8A96E]' : 'text-[#353229] dark:text-[#E8E7E5]'}`}>
        {value}
      </p>
    </div>
  );
}
