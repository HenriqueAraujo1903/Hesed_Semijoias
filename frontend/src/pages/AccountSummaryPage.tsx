import { Link } from 'react-router-dom';
import { useCustomerAuth } from '../contexts/CustomerAuthContext';

export default function AccountSummaryPage() {
  const { customer } = useCustomerAuth();
  if (!customer) return null;

  const hasAddress = customer.addressStreet && customer.addressCity;

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-serif font-medium text-[#353229] dark:text-[#E8E7E5]">
        Resumo da conta
      </h1>

      <div className="grid sm:grid-cols-2 gap-4">
        <Card
          title="Pedidos"
          description="Acompanhe seus pedidos e histórico de compras."
          to="/minha-conta/pedidos"
          icon={
            <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
              <path strokeLinecap="round" strokeLinejoin="round"
                d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" />
            </svg>
          }
        />
        <Card
          title="Dados pessoais"
          description="Gerencie seu nome, e-mail e telefone."
          to="/minha-conta/perfil"
          icon={
            <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
              <path strokeLinecap="round" strokeLinejoin="round"
                d="M15.75 6a3.75 3.75 0 11-7.5 0 3.75 3.75 0 017.5 0zM4.501 20.118a7.5 7.5 0 0114.998 0A17.933 17.933 0 0112 21.75c-2.676 0-5.216-.584-7.499-1.632z" />
            </svg>
          }
        />
        <Card
          title="Endereços"
          description={hasAddress ? `${customer.addressCity} — ${customer.addressState}` : "Adicione um endereço de entrega."}
          to="/minha-conta/endereco"
          icon={
            <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
              <path strokeLinecap="round" strokeLinejoin="round"
                d="M15 10.5a3 3 0 11-6 0 3 3 0 016 0z" />
              <path strokeLinecap="round" strokeLinejoin="round"
                d="M19.5 10.5c0 7.142-7.5 11.25-7.5 11.25S4.5 17.642 4.5 10.5a7.5 7.5 0 1115 0z" />
            </svg>
          }
        />
        <a href="https://wa.me/5551983396457" target="_blank" rel="noopener noreferrer"
          className="flex items-start gap-4 p-5 rounded-xl bg-white dark:bg-[#1C1A16] border border-[#F0E4CC] dark:border-[#2D2A24] hover:border-[#C8A96E] transition-colors group">
          <div className="shrink-0 w-11 h-11 rounded-full bg-[#FAF7F2] dark:bg-[#252219] flex items-center justify-center text-[#25D366] group-hover:bg-[#C8A96E]/10 transition-colors">
            <svg className="w-6 h-6" fill="currentColor" viewBox="0 0 24 24">
              <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.872.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z"/>
            </svg>
          </div>
          <div>
            <p className="font-medium text-sm text-[#353229] dark:text-[#E8E7E5] mb-0.5">Fale conosco</p>
            <p className="text-xs text-[#A8A5A0]">Atendimento via WhatsApp</p>
          </div>
        </a>
      </div>
    </div>
  );
}

function Card({ title, description, to, icon }: {
  title: string; description: string; to: string; icon: React.ReactNode;
}) {
  return (
    <Link to={to}
      className="flex items-start gap-4 p-5 rounded-xl bg-white dark:bg-[#1C1A16] border border-[#F0E4CC] dark:border-[#2D2A24] hover:border-[#C8A96E] transition-colors group">
      <div className="shrink-0 w-11 h-11 rounded-full bg-[#FAF7F2] dark:bg-[#252219] flex items-center justify-center text-[#C8A96E] group-hover:bg-[#C8A96E]/10 transition-colors">
        {icon}
      </div>
      <div>
        <p className="font-medium text-sm text-[#353229] dark:text-[#E8E7E5] mb-0.5">{title}</p>
        <p className="text-xs text-[#A8A5A0]">{description}</p>
      </div>
    </Link>
  );
}
