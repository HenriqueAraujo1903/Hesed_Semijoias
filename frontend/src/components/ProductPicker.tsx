import { useEffect, useMemo, useRef, useState } from 'react';

export interface PickerProduct {
  id: string;
  sku: string;
  name: string;
  salePrice?: number;
  stockQuantity?: number;
}

interface Props {
  products: PickerProduct[];
  value: string;
  onChange: (id: string) => void;
  placeholder?: string;
  required?: boolean;
  /** Classes do campo de texto (cada tela usa um estilo de input diferente). */
  inputClassName?: string;
  /** Texto extra exibido à direita de cada opção (ex.: preço). */
  meta?: (p: PickerProduct) => string | null;
}

// Remove acentos e ignora maiúsculas, para "alianca" achar "Aliança".
const norm = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

const MAX_RESULTS = 50;

/**
 * Seletor de produto com busca por nome ou SKU. Substitui o <select> nativo,
 * que obriga a rolar a lista inteira até achar o produto.
 */
export default function ProductPicker({
  products, value, onChange, placeholder = 'Buscar por nome ou SKU...',
  required, inputClassName = 'input-field', meta,
}: Props) {
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const wrapRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLUListElement>(null);

  const selected = useMemo(() => products.find((p) => p.id === value) ?? null, [products, value]);

  const results = useMemo(() => {
    const terms = norm(query).split(/\s+/).filter(Boolean);
    const filtered = terms.length === 0
      ? products
      : products.filter((p) => {
          const hay = norm(`${p.name} ${p.sku}`);
          return terms.every((t) => hay.includes(t));
        });
    return filtered;
  }, [products, query]);

  const visible = results.slice(0, MAX_RESULTS);

  // Fecha ao clicar/tocar fora.
  useEffect(() => {
    if (!open) return;
    function onDown(e: MouseEvent | TouchEvent) {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener('mousedown', onDown);
    document.addEventListener('touchstart', onDown);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('touchstart', onDown);
    };
  }, [open]);

  // Mantém a opção ativa visível ao navegar pelo teclado.
  useEffect(() => {
    if (!open) return;
    const el = listRef.current?.children[active] as HTMLElement | undefined;
    el?.scrollIntoView({ block: 'nearest' });
  }, [active, open]);

  function pick(p: PickerProduct) {
    onChange(p.id);
    setQuery('');
    setOpen(false);
  }

  function clear() {
    onChange('');
    setQuery('');
    setOpen(true);
  }

  function onKeyDown(e: React.KeyboardEvent) {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setOpen(true);
      setActive((a) => Math.min(a + 1, visible.length - 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActive((a) => Math.max(a - 1, 0));
    } else if (e.key === 'Enter') {
      // Só intercepta o Enter enquanto a lista está aberta (evita enviar o formulário sem querer).
      if (open) {
        e.preventDefault();
        if (visible[active]) pick(visible[active]);
      }
    } else if (e.key === 'Escape') {
      if (open) {
        e.stopPropagation();
        setOpen(false);
      }
    }
  }

  const shownText = open ? query : selected ? `${selected.sku} — ${selected.name}` : '';

  return (
    <div ref={wrapRef} className="relative flex-1 min-w-0">
      <input
        type="text"
        value={shownText}
        placeholder={placeholder}
        onChange={(e) => { setQuery(e.target.value); setActive(0); setOpen(true); }}
        onFocus={() => { setOpen(true); setActive(0); }}
        onKeyDown={onKeyDown}
        autoComplete="off"
        role="combobox"
        aria-expanded={open}
        className={`${inputClassName} ${selected ? 'pr-8' : ''}`}
      />
      {selected && (
        <button type="button" onClick={clear} title="Limpar seleção" aria-label="Limpar seleção"
          className="absolute right-2 top-1/2 -translate-y-1/2 px-1 text-stone-400 hover:text-stone-600 dark:text-charcoal-300 dark:hover:text-charcoal-100">
          ✕
        </button>
      )}
      {/* Campo invisível só para a validação "obrigatório" do formulário. */}
      {required && (
        <input tabIndex={-1} aria-hidden required value={value} onChange={() => {}}
          className="pointer-events-none absolute inset-x-0 bottom-0 h-0 w-full opacity-0" />
      )}

      {open && (
        <div className="absolute z-30 mt-1 w-full overflow-hidden rounded-lg border border-stone-200 dark:border-charcoal-600 bg-white dark:bg-charcoal-800 shadow-lg">
          {visible.length === 0 ? (
            <p className="px-3 py-2.5 text-sm text-stone-400 dark:text-charcoal-300">Nenhum produto encontrado.</p>
          ) : (
            <>
              <ul ref={listRef} className="max-h-56 overflow-y-auto divide-y divide-stone-50 dark:divide-charcoal-700">
                {visible.map((p, i) => {
                  const extra = meta?.(p);
                  return (
                    <li key={p.id}>
                      <button type="button"
                        // mousedown (e não click) para o campo não perder o foco antes da escolha.
                        onMouseDown={(e) => { e.preventDefault(); pick(p); }}
                        onMouseEnter={() => setActive(i)}
                        className={`flex w-full items-center gap-2 px-3 py-2.5 text-left ${
                          i === active ? 'bg-stone-100 dark:bg-charcoal-700' : 'hover:bg-stone-50 dark:hover:bg-charcoal-700/50'
                        }`}>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm text-stone-700 dark:text-charcoal-100">{p.name}</span>
                          <span className="block font-mono text-[10px] text-stone-400 dark:text-charcoal-300">{p.sku}</span>
                        </span>
                        {extra && <span className="shrink-0 text-xs text-stone-500 dark:text-charcoal-300">{extra}</span>}
                      </button>
                    </li>
                  );
                })}
              </ul>
              {results.length > MAX_RESULTS && (
                <p className="border-t border-stone-100 dark:border-charcoal-700 px-3 py-1.5 text-[11px] text-stone-400 dark:text-charcoal-300">
                  Mostrando {MAX_RESULTS} de {results.length}. Digite mais para refinar.
                </p>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}
