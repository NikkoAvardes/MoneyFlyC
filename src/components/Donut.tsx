import type { ReactNode } from 'react';

export interface Slice { id: string; value: number; color: string }

const R = 100, SW = 30, C = 2 * Math.PI * R;

export function Donut({ items, selected, onSelect, children }: {
  items: Slice[]; selected: string | null; onSelect: (id: string | null) => void; children: ReactNode;
}) {
  const total = items.reduce((s, i) => s + i.value, 0);
  let offset = 0;
  return (
    <div className="relative mx-auto aspect-square w-full max-w-[300px]">
      <svg viewBox="0 0 264 264" className="h-full w-full -rotate-90" role="img" aria-label="Структура по категориям">
        <circle cx="132" cy="132" r={R} fill="none" stroke="rgb(var(--line))" strokeWidth={SW} />
        {total > 0 && items.map((it) => {
          const len = (it.value / total) * C;
          const gap = items.length > 1 ? 3 : 0;
          const el = (
            <circle key={it.id} cx="132" cy="132" r={R} fill="none" stroke={it.color} strokeWidth={selected === it.id ? SW + 8 : SW}
              strokeDasharray={`${Math.max(len - gap, 0.5)} ${C}`} strokeDashoffset={-offset}
              opacity={selected && selected !== it.id ? 0.25 : 1}
              style={{ transition: 'stroke-dasharray .5s ease, stroke-dashoffset .5s ease, opacity .2s, stroke-width .2s', cursor: 'pointer' }}
              onClick={() => onSelect(selected === it.id ? null : it.id)} />
          );
          offset += len;
          return el;
        })}
      </svg>
      <div className="pointer-events-none absolute inset-0 grid place-items-center">
        <div className="w-[64%] text-center">{children}</div>
      </div>
    </div>
  );
}
