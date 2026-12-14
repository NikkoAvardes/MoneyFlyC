import type { PeriodKind, Range } from './types';

export const pad = (n: number) => String(n).padStart(2, '0');
export const toStr = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const parseStr = (s: string) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
export const todayStr = () => toStr(new Date());
export const addDays = (s: string, n: number) => { const d = parseStr(s); d.setDate(d.getDate() + n); return toStr(d); };
export const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;
export const uid = () =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : 'id-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 10);

const nf0 = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 0 });
const nf2 = new Intl.NumberFormat('ru-RU', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export const money = (n: number) => {
  const v = round2(n);
  return `${Number.isInteger(v) ? nf0.format(v) : nf2.format(v)}\u00A0€`;
};

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const fMonthYear = new Intl.DateTimeFormat('ru-RU', { month: 'long', year: 'numeric' });
const fFull = new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'long', year: 'numeric' });
const fShort = new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'short' });
const fDayHead = new Intl.DateTimeFormat('ru-RU', { weekday: 'short', day: 'numeric', month: 'long' });
const fDayHeadY = new Intl.DateTimeFormat('ru-RU', { weekday: 'short', day: 'numeric', month: 'long', year: 'numeric' });

export const fmtDate = (s: string) => fFull.format(parseStr(s));

export function getRange(kind: PeriodKind, anchor: string, cFrom: string, cTo: string): Range | null {
  const d = parseStr(anchor);
  switch (kind) {
    case 'day': return { from: anchor, to: anchor };
    case 'week': {
      const from = addDays(anchor, -((d.getDay() + 6) % 7));
      return { from, to: addDays(from, 6) };
    }
    case 'month': return { from: toStr(new Date(d.getFullYear(), d.getMonth(), 1)), to: toStr(new Date(d.getFullYear(), d.getMonth() + 1, 0)) };
    case 'year': return { from: `${d.getFullYear()}-01-01`, to: `${d.getFullYear()}-12-31` };
    case 'custom': return cFrom <= cTo ? { from: cFrom, to: cTo } : { from: cTo, to: cFrom };
    default: return null;
  }
}

export function shiftAnchor(kind: PeriodKind, anchor: string, dir: 1 | -1): string {
  const d = parseStr(anchor);
  if (kind === 'day') return addDays(anchor, dir);
  if (kind === 'week') return addDays(anchor, 7 * dir);
  if (kind === 'month') return toStr(new Date(d.getFullYear(), d.getMonth() + dir, 1));
  if (kind === 'year') return toStr(new Date(d.getFullYear() + dir, 0, 1));
  return anchor;
}

export function periodLabel(kind: PeriodKind, anchor: string, r: Range | null): string {
  if (!r) return 'Всё время';
  if (kind === 'day') return (anchor === todayStr() ? 'Сегодня, ' : '') + fFull.format(parseStr(anchor));
  if (kind === 'week') return `${fShort.format(parseStr(r.from))} – ${fShort.format(parseStr(r.to))} ${parseStr(r.to).getFullYear()}`;
  if (kind === 'month') return cap(fMonthYear.format(parseStr(anchor)));
  if (kind === 'year') return String(parseStr(anchor).getFullYear());
  return `${fShort.format(parseStr(r.from))} – ${fShort.format(parseStr(r.to))}`;
}

export function dayHeading(s: string): string {
  const t = todayStr();
  if (s === t) return 'Сегодня';
  if (s === addDays(t, -1)) return 'Вчера';
  const d = parseStr(s);
  return cap((d.getFullYear() === new Date().getFullYear() ? fDayHead : fDayHeadY).format(d));
}
