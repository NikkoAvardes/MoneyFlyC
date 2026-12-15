import { useMemo, useState } from 'react';
import { Calendar, Delete, X } from 'lucide-react';
import { db } from '../db';
import type { Category, Tx, TxType } from '../types';
import { addDays, fmtDate, money, round2, todayStr, uid } from '../utils';
import { CatBadge } from '../icons';
import { Btn, Confirm, Segmented, Sheet } from './ui';

export function evalExpr(expr: string): number {
  let sum = 0;
  for (const p of expr.match(/[+-]?[0-9]*\.?[0-9]*/g) ?? []) {
    if (p === '' || p === '+' || p === '-' || p === '.') continue;
    const v = parseFloat(p);
    if (!isNaN(v)) sum += v;
  }
  return round2(sum);
}

const KEYS = ['7', '8', '9', 'back', '4', '5', '6', '+', '1', '2', '3', '-', ',', '0', '00', '='];
const show = (e: string) => e.replace(/\./g, ',').replace(/-/g, '−');

type Init = { type: TxType } | { tx: Tx };

export function TxSheet({ init, cats, txs, onClose }: { init: Init; cats: Category[]; txs: Tx[]; onClose: () => void }) {
  const editing = 'tx' in init ? init.tx : null;
  const today = todayStr(), yesterday = addDays(today, -1);
  const [type, setType] = useState<TxType>(editing?.type ?? (init as { type: TxType }).type);
  const [expr, setExpr] = useState(editing ? String(editing.amount) : '');
  const [note, setNote] = useState(editing?.note ?? '');
  const [date, setDate] = useState(editing?.date ?? today);
  const [catId, setCatId] = useState<string | null>(editing?.categoryId ?? null);
  const [err, setErr] = useState(false);
  const [askDelete, setAskDelete] = useState(false);

  const value = evalExpr(expr);
  const hasOp = /[+-]/.test(expr);
  const accent = type === 'expense' ? 'text-coral' : 'text-emerald';

  const press = (k: string) => {
    setErr(false);
    setExpr((e) => {
      if (k === 'back') return e.slice(0, -1);
      if (k === '=') { const v = evalExpr(e); return v ? String(v) : ''; }
      if (k === '+' || k === '-') return !e ? e : /[+-]$/.test(e) ? e.slice(0, -1) + k : e + k;
      if (e.length > 14) return e;
      const seg = e.split(/[+-]/).pop() ?? '';
      if (k === ',') return seg.includes('.') ? e : e + (seg === '' ? '0.' : '.');
      if (/\.\d\d$/.test(seg)) return e;
      if (k === '00') {
        if (seg === '' ) return e + '0';
        if (seg === '0') return e;
        return /\.\d$/.test(seg) ? e + '0' : e + '00';
      }
      return seg === '0' ? e.slice(0, -1) + k : e + k;
    });
  };

  const save = async (cid: string | null = catId) => {
    if (value <= 0) { setErr(true); navigator.vibrate?.(30); return; }
    if (!cid) return;
    const base = { type, amount: value, categoryId: cid, note: note.trim(), date };
    if (editing) await db.transactions.put({ ...editing, ...base });
    else await db.transactions.add({ id: uid(), createdAt: Date.now(), ...base });
    onClose();
  };

  const freq = useMemo(() => {
    const m = new Map<string, number>();
    for (const t of txs) if (t.type === type && t.note) m.set(t.note, (m.get(t.note) ?? 0) + 1);
    return [...m].sort((a, b) => b[1] - a[1]).map((x) => x[0]);
  }, [txs, type]);
  const sugg = useMemo(() => {
    const q = note.trim().toLocaleLowerCase('ru');
    return freq.filter((n) => n.toLocaleLowerCase('ru').includes(q) && n !== note.trim()).slice(0, 8);
  }, [freq, note]);

  const list = cats
    .filter((c) => c.type === type && (!c.isHidden || c.id === catId))
    .sort((a, b) => a.order - b.order);

  const chip = (on: boolean) =>
    `relative flex h-9 shrink-0 items-center gap-1.5 rounded-full px-3.5 text-sm font-semibold ${on ? 'bg-ink text-surface' : 'bg-bg'}`;

  return (
    <Sheet onClose={onClose}>
      <div className="space-y-3 px-4 pb-1 pt-3">
        <div className="flex items-center gap-2">
          <div className="flex-1">
            <Segmented value={type} onChange={(t) => { setType(t); setCatId(null); }}
              options={[{ value: 'expense', label: 'Расход', color: '#E5484D' }, { value: 'income', label: 'Доход', color: '#0E9F63' }]} />
          </div>
          <button onClick={onClose} aria-label="Закрыть" className="grid h-10 w-10 place-items-center rounded-full bg-bg"><X size={20} /></button>
        </div>

        <div className={`flex min-h-[64px] flex-col items-end justify-center rounded-2xl bg-bg px-4 py-2 ${err ? 'anim-shake ring-2 ring-coral' : ''}`}>
          <div className={`tabular text-[40px] font-bold leading-none ${expr ? accent : 'text-muted'}`}>
            {expr ? show(expr) : '0'}<span className="ml-1 text-2xl text-muted">€</span>
          </div>
          {hasOp && <div className="tabular mt-1 text-sm text-muted">= {money(value)}</div>}
        </div>

        <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Заметка (необязательно)"
          maxLength={120} enterKeyHint="done" className="h-12 w-full rounded-2xl bg-bg px-4 outline-none" />
        {sugg.length > 0 && (
          <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4">
            {sugg.map((s) => <button key={s} onClick={() => setNote(s)} className={chip(false)}>{s}</button>)}
          </div>
        )}

        <div className="flex gap-2">
          <button className={chip(date === today)} onClick={() => setDate(today)}>Сегодня</button>
          <button className={chip(date === yesterday)} onClick={() => setDate(yesterday)}>Вчера</button>
          <label className={chip(date !== today && date !== yesterday)}>
            <Calendar size={16} />{date !== today && date !== yesterday ? fmtDate(date) : 'Другая дата'}
            <input type="date" value={date} onChange={(e) => e.target.value && setDate(e.target.value)}
              className="absolute inset-0 h-full w-full opacity-0" aria-label="Дата операции" />
          </label>
        </div>

        <div className="grid grid-cols-4 gap-2">
          {KEYS.map((k) => (
            <button key={k} onClick={() => press(k)} aria-label={k === 'back' ? 'Стереть' : k}
              className={`grid h-12 place-items-center rounded-2xl bg-bg text-xl font-semibold active:bg-line ${/[+\-=]/.test(k) ? 'text-muted' : ''}`}>
              {k === 'back' ? <Delete size={22} /> : k === '-' ? '−' : k}
            </button>
          ))}
        </div>

        <p className="pt-1 text-sm text-muted">
          {editing ? 'Выберите категорию и нажмите «Сохранить»' : 'Нажмите на категорию — операция сохранится'}
        </p>
        <div className="grid grid-cols-4 gap-1.5">
          {list.map((c) => (
            <button key={c.id} onClick={() => (editing ? setCatId(c.id) : save(c.id))}
              className={`flex flex-col items-center gap-1 rounded-2xl px-1 py-2 active:bg-bg ${catId === c.id ? 'bg-bg ring-2 ring-ink' : ''}`}>
              <CatBadge icon={c.icon} color={c.color} size={46} />
              <span className="w-full truncate text-center text-[11px] font-medium">{c.name}</span>
            </button>
          ))}
          {list.length === 0 && <p className="col-span-4 py-4 text-center text-sm text-muted">Нет активных категорий. Добавьте их в разделе «Категории».</p>}
        </div>

        {editing && (
          <div className="flex gap-2 pt-1">
            <Btn tone="danger" onClick={() => setAskDelete(true)}>Удалить</Btn>
            <Btn tone="ink" disabled={!catId} onClick={() => save()}>Сохранить</Btn>
          </div>
        )}
      </div>

      {askDelete && editing && (
        <Confirm title="Удалить операцию?" onClose={() => setAskDelete(false)}>
          <p className="text-sm text-muted">{money(editing.amount)} от {fmtDate(editing.date)}. Это действие нельзя отменить.</p>
          <div className="flex gap-2">
            <Btn onClick={() => setAskDelete(false)}>Отмена</Btn>
            <Btn tone="coral" onClick={async () => { await db.transactions.update(editing.id, { deleted: true }); onClose(); }}>Удалить</Btn>
          </div>
        </Confirm>
      )}
    </Sheet>
  );
}
