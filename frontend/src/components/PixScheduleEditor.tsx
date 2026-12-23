import { BRL } from '../utils/format';

/** Uma parcela do Pix parcelado: data em que o Pix será recebido e o valor. */
export interface PixRow {
  date: string;    // yyyy-mm-dd
  amount: string;  // texto do input (permite campo vazio enquanto digita)
}

/**
 * Cronograma do Pix parcelado. `auto` = os valores são divididos igualmente e
 * acompanham o total; vira false assim que a operadora edita um valor na mão.
 */
export interface PixPlan {
  rows: PixRow[];
  auto: boolean;
}

export const MIN_PIX_ROWS = 2;
export const MAX_PIX_ROWS = 24;

const round2 = (n: number) => Math.round(n * 100) / 100;

function pad(n: number) { return String(n).padStart(2, '0'); }

/** Hoje no fuso local, como yyyy-mm-dd (não usa toISOString, que é UTC). */
export function todayIso(): string {
  const d = new Date();
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** Soma `n` meses a uma data yyyy-mm-dd, travando o dia no fim do mês (31/01 + 1 mês = 28/02). */
export function addMonthsIso(iso: string, n: number): string {
  const [y, m, d] = iso.split('-').map(Number);
  if (!y || !m || !d) return iso;
  const first = new Date(y, m - 1 + n, 1);
  const lastDay = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
  return `${first.getFullYear()}-${pad(first.getMonth() + 1)}-${pad(Math.min(d, lastDay))}`;
}

/** Divide `total` em `count` parcelas iguais (em centavos); a sobra de centavos vai para a última. */
function splitEqual(total: number, count: number): string[] {
  const cents = Math.round((isNaN(total) ? 0 : total) * 100);
  if (cents <= 0) return Array(count).fill('');
  const base = Math.floor(cents / count);
  return Array.from({ length: count }, (_, i) => {
    const c = i === count - 1 ? cents - base * (count - 1) : base;
    return (c / 100).toFixed(2);
  });
}

/**
 * Monta um cronograma com `count` parcelas iguais. Reaproveita as datas do
 * cronograma anterior (se houver); datas novas ficam 1 mês depois da anterior,
 * a partir de hoje.
 */
export function buildPlan(total: number, count: number, previous?: PixPlan): PixPlan {
  const n = Math.min(MAX_PIX_ROWS, Math.max(MIN_PIX_ROWS, count || MIN_PIX_ROWS));
  const amounts = splitEqual(total, n);
  const dates: string[] = [];
  for (let i = 0; i < n; i++) {
    dates.push(previous?.rows[i]?.date || (i === 0 ? todayIso() : addMonthsIso(dates[i - 1], 1)));
  }
  return { auto: true, rows: dates.map((date, i) => ({ date, amount: amounts[i] })) };
}

/** Soma dos valores digitados. */
export function planSum(plan: PixPlan): number {
  return round2(plan.rows.reduce((s, r) => s + (parseFloat(r.amount) || 0), 0));
}

/** Mensagem de erro do cronograma (ou null se estiver correto para o `total`). */
export function validatePlan(plan: PixPlan | undefined, total: number): string | null {
  if (!plan || plan.rows.length < MIN_PIX_ROWS) return 'Pix parcelado precisa de ao menos 2 parcelas.';
  for (let i = 0; i < plan.rows.length; i++) {
    const r = plan.rows[i];
    if (!r.date) return `Informe a data da parcela ${i + 1} do Pix.`;
    const v = parseFloat(r.amount);
    if (isNaN(v) || v <= 0) return `Informe um valor maior que zero na parcela ${i + 1} do Pix.`;
  }
  const diff = round2(planSum(plan) - total);
  if (diff !== 0) {
    return `A soma das parcelas do Pix (${BRL.format(planSum(plan))}) deve ser igual ao valor do pagamento (${BRL.format(total)}).`;
  }
  return null;
}

/** Cronograma no formato esperado pela API. */
export function planPayload(plan: PixPlan): { date: string; amount: number }[] {
  return plan.rows.map((r) => ({ date: r.date, amount: round2(parseFloat(r.amount)) }));
}

interface Props {
  plan: PixPlan;
  /** Valor total do pagamento, para conferir a soma. */
  total: number;
  onChange: (plan: PixPlan) => void;
}

const fieldCls =
  'w-full min-w-0 rounded border border-charcoal-200 dark:border-charcoal-600 bg-white dark:bg-charcoal-900 px-2 py-1.5 text-sm';

/** Editor das parcelas do Pix parcelado: quantidade, data e valor de cada uma. */
export default function PixScheduleEditor({ plan, total, onChange }: Props) {
  const sum = planSum(plan);
  const diff = round2(total - sum);
  const matches = total > 0 && diff === 0;

  function setCount(raw: string) {
    const n = Math.min(MAX_PIX_ROWS, Math.max(MIN_PIX_ROWS, parseInt(raw, 10) || MIN_PIX_ROWS));
    if (plan.auto) {
      onChange(buildPlan(total, n, plan));
      return;
    }
    // Cronograma já editado à mão: mantém as parcelas existentes e só ajusta a quantidade.
    const rows = plan.rows.slice(0, n);
    while (rows.length < n) {
      rows.push({ date: addMonthsIso(rows[rows.length - 1].date || todayIso(), 1), amount: '' });
    }
    onChange({ ...plan, rows });
  }

  function setRow(i: number, patch: Partial<PixRow>) {
    const rows = plan.rows.map((r, idx) => (idx === i ? { ...r, ...patch } : r));
    // Editar um valor na mão desliga a divisão automática.
    onChange({ rows, auto: patch.amount !== undefined ? false : plan.auto });
  }

  return (
    <div className="space-y-2 rounded-lg bg-cream-100/50 dark:bg-charcoal-900/30 p-2.5">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-[10px] text-charcoal-400 uppercase">Parcelas</span>
        <input type="number" min={MIN_PIX_ROWS} max={MAX_PIX_ROWS} inputMode="numeric" value={plan.rows.length}
          onChange={(e) => setCount(e.target.value)}
          className="w-16 rounded border border-charcoal-200 dark:border-charcoal-600 bg-white dark:bg-charcoal-900 px-2 py-1 text-sm text-center" />
        <button type="button" onClick={() => onChange(buildPlan(total, plan.rows.length, plan))}
          className="text-[11px] text-gold hover:underline">
          Dividir igualmente
        </button>
      </div>

      <div className="space-y-1.5">
        <div className="grid grid-cols-[24px_minmax(0,1fr)_96px] gap-1.5 text-[10px] text-charcoal-400 uppercase">
          <span>Nº</span>
          <span>Data do Pix</span>
          <span className="text-right">Valor (R$)</span>
        </div>
        {plan.rows.map((r, i) => (
          <div key={i} className="grid grid-cols-[24px_minmax(0,1fr)_96px] items-center gap-1.5">
            <span className="text-xs text-charcoal-400">{i + 1}ª</span>
            <input type="date" value={r.date} onChange={(e) => setRow(i, { date: e.target.value })} className={fieldCls} />
            <input type="number" step="0.01" min="0" inputMode="decimal" value={r.amount} placeholder="0,00"
              onChange={(e) => setRow(i, { amount: e.target.value })} className={`${fieldCls} text-right`} />
          </div>
        ))}
      </div>

      <p className={`text-[11px] ${matches ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-600 dark:text-amber-400'}`}>
        {matches
          ? `Soma das parcelas: ${BRL.format(sum)} ✓`
          : total <= 0
            ? 'Informe o valor do pagamento para dividir as parcelas.'
            : diff > 0
              ? `Soma ${BRL.format(sum)} · faltam ${BRL.format(diff)} para fechar ${BRL.format(total)}`
              : `Soma ${BRL.format(sum)} · passou ${BRL.format(-diff)} de ${BRL.format(total)}`}
      </p>
    </div>
  );
}
