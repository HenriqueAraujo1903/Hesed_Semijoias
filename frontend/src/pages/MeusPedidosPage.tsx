import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import api from '../services/api';

interface OrderItem {
  productName: string;
  productSku: string;
  quantity: number;
  effectivePrice: number;
  subtotal: number;
}

interface Order {
  id: string;
  orderNumber: string;
  status: string;
  channel: string;
  totalAmount: number;
  orderedAt: string;
  resolvedAt: string | null;
  items: OrderItem[];
}

const BRL = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });

const STATUS_MAP: Record<string, { label: string; cls: string }> = {
  PENDENTE:   { label: 'Pendente',   cls: 'text-amber-700 bg-amber-50 dark:text-amber-400 dark:bg-amber-900/20' },
  CONFIRMADO: { label: 'Confirmado', cls: 'text-green-700 bg-green-50 dark:text-green-400 dark:bg-green-900/20' },
  CANCELADO:  { label: 'Cancelado',  cls: 'text-red-700 bg-red-50 dark:text-red-400 dark:bg-red-900/20' },
};

export default function MeusPedidosPage() {
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.get('/customer/orders')
      .then((r) => setOrders(r.data))
      .catch(() => setOrders([]))
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <span className="w-7 h-7 border-4 border-[#C8A96E] border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <h1 className="text-xl font-serif font-medium text-[#353229] dark:text-[#E8E7E5]">Meus pedidos</h1>

      {orders.length === 0 ? (
        <div className="text-center py-16 bg-white dark:bg-[#1C1A16] rounded-xl border border-[#F0E4CC] dark:border-[#2D2A24]">
          <svg className="w-12 h-12 text-[#E2CFA3] mx-auto mb-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1}
              d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" />
          </svg>
          <p className="text-[#7A766F] dark:text-[#A8A5A0] mb-4">Nenhum pedido ainda</p>
          <Link to="/catalogo"
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#C8A96E] text-white text-sm font-medium hover:bg-[#B8996E] transition-colors">
            Ver catálogo
          </Link>
        </div>
      ) : (
        <div className="space-y-4">
          {orders.map((o) => (
            <OrderCard key={o.id} order={o} />
          ))}
        </div>
      )}
    </div>
  );
}

function OrderCard({ order }: { order: Order }) {
  const s = STATUS_MAP[order.status] ?? { label: order.status, cls: 'text-[#A8A5A0] bg-[#F5F0EA]' };
  const date = new Date(order.orderedAt).toLocaleDateString('pt-BR', {
    day: '2-digit', month: 'long', year: 'numeric'
  });

  return (
    <Link to={`/minha-conta/pedidos/${order.id}`}
      className="block bg-white dark:bg-[#1C1A16] rounded-xl border border-[#F0E4CC] dark:border-[#2D2A24] hover:border-[#C8A96E] transition-colors overflow-hidden">
      {/* Header do pedido */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 border-b border-[#F5F0EA] dark:border-[#252219] bg-[#FAF7F2] dark:bg-[#1E1B15]">
        <div className="flex flex-wrap gap-4 text-xs">
          <div>
            <p className="text-[#A8A5A0] uppercase tracking-wide mb-0.5">Pedido</p>
            <p className="font-medium text-[#353229] dark:text-[#E8E7E5]">{order.orderNumber}</p>
          </div>
          <div>
            <p className="text-[#A8A5A0] uppercase tracking-wide mb-0.5">Data</p>
            <p className="font-medium text-[#353229] dark:text-[#E8E7E5]">{date}</p>
          </div>
          <div>
            <p className="text-[#A8A5A0] uppercase tracking-wide mb-0.5">Total</p>
            <p className="font-semibold text-[#C8A96E]">{BRL.format(order.totalAmount)}</p>
          </div>
        </div>
        <span className={`text-xs font-medium px-2.5 py-1 rounded-full ${s.cls}`}>{s.label}</span>
      </div>

      {/* Itens (preview — até 3) */}
      <div className="px-5 py-3 space-y-1.5">
        {order.items.slice(0, 3).map((item, i) => (
          <div key={i} className="flex justify-between text-sm">
            <span className="text-[#353229] dark:text-[#E8E7E5] truncate mr-3">
              {item.quantity > 1 && <span className="text-[#A8A5A0] mr-1">{item.quantity}x</span>}
              {item.productName}
            </span>
            <span className="text-[#7A766F] dark:text-[#A8A5A0] shrink-0">{BRL.format(item.subtotal ?? item.effectivePrice)}</span>
          </div>
        ))}
        {order.items.length > 3 && (
          <p className="text-xs text-[#A8A5A0]">+ {order.items.length - 3} item(s)</p>
        )}
      </div>

      <div className="px-5 py-3 border-t border-[#F5F0EA] dark:border-[#252219] flex justify-end">
        <span className="text-xs text-[#C8A96E] font-medium flex items-center gap-1">
          Ver detalhes
          <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" />
          </svg>
        </span>
      </div>
    </Link>
  );
}
