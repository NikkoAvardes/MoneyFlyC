import { useState } from 'react';
import { ArrowDown, ArrowUp, Plus, X } from 'lucide-react';
import { db, freeColor, PALETTE } from '../db';
import type { Category, Tx, TxType } from '../types';
import { uid } from '../utils';
import { CatBadge, CatIcon, ICON_NAMES } from '../icons';
import { Btn, Confirm, Screen, Segmented, Sheet } from './ui';

function Editor({ cat, type: initType, cats, onClose, onDelete }: {
  cat?: Category; type: TxType; cats: Category[]; onClose: () => void; onDelete: (c: Category) => void;
}) {
  const [name, setName] = useState(cat?.name ?? '');
  const [type, setType] = useState<TxType>(cat?.type ?? initType);
  const [icon, setIcon] = useState(cat?.icon ?? 'Tag');
  // Цвет, занятый другой категорией того же типа, недоступен; у удалённых категорий цвет свободен.
  const usedFor = (t: TxType) => new Set(cats.filter((c) => c.type === t && c.id !== cat?.id && !c.deleted).map((c) => c.color));
  const [color, setColor] = useState(cat?.color ?? freeColor(usedFor(initType)));
  const used = usedFor(type);

  const save = async () => {
    const n = name.trim();
    if (!n) return;
    if (cat) await db.categories.put({ ...cat, name: n, icon, color });
    else {
      const order = Math.max(-1, ...cats.filter((c) => c.type === type).map((c) => c.order)) + 1;
      await db.categories.add({ id: uid(), name: n, type, icon, color, isHidden: false, order });
    }
    onClose();
  };

  return (
    <Sheet onClose={onClose}>
      <div className="space-y-4 px-4 pb-2 pt-4">
        <div className="flex items-center gap-3">
          <CatBadge icon={icon} color={color} size={52} />
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Название категории" maxLength={30}
            className="h-12 min-w-0 flex-1 rounded-2xl bg-bg px-4 outline-none" autoFocus={!cat} />
        </div>
        {!cat && (
          <Segmented value={type} onChange={(t) => { setType(t); if (usedFor(t).has(color)) setColor(freeColor(usedFor(t))); }}
            options={[{ value: 'expense', label: 'Расход', color: '#E5484D' }, { value: 'income', label: 'Доход', color: '#0E9F63' }]} />
        )}
        <div>
          <p className="mb-2 text-sm font-semibold text-muted">Иконка</p>
          <div className="grid grid-cols-6 gap-2">
            {ICON_NAMES.map((n) => (
              <button key={n} onClick={() => setIcon(n)} aria-label={n}
                className={`grid h-11 place-items-center rounded-xl ${icon === n ? 'text-white' : 'bg-bg'}`}
                style={icon === n ? { background: color } : undefined}>
                <CatIcon name={n} size={21} />
              </button>
            ))}
          </div>
        </div>
        <div>
          <p className="mb-2 text-sm font-semibold text-muted">Цвет</p>
          <div className="grid grid-cols-8 gap-2">
            {PALETTE.map((c) => {
              const taken = used.has(c);
              return (
                <button key={c} disabled={taken} onClick={() => setColor(c)} aria-label={taken ? `${c} (занят)` : c}
                  className={`grid h-8 place-items-center rounded-full ${taken ? 'opacity-25' : ''} ${color === c ? 'ring-2 ring-ink ring-offset-2 ring-offset-surface' : ''}`}
                  style={{ background: c }}>
                  {taken && <X size={14} className="text-white" />}
                </button>
              );
            })}
          </div>
          <p className="mt-2 text-xs text-muted">Цвета, уже занятые другими категориями этого типа, отмечены крестиком.</p>
        </div>
        <Btn tone="ink" disabled={!name.trim()} onClick={save}>{cat ? 'Сохранить' : 'Создать категорию'}</Btn>
        {cat && (
          <div className="flex gap-2">
            <Btn onClick={async () => { await db.categories.update(cat.id, { isHidden: !cat.isHidden }); onClose(); }}>
              {cat.isHidden ? 'Показать' : 'Скрыть'}
            </Btn>
            <Btn tone="danger" onClick={() => onDelete(cat)}>Удалить</Btn>
          </div>
        )}
        {cat && !cat.isHidden && (
          <p className="text-xs text-muted">Скрытая категория пропадает из формы новой операции, а прошлые операции и отчёты остаются.</p>
        )}
      </div>
    </Sheet>
  );
}

export function CategoryScreen({ cats, txs, onBack }: { cats: Category[]; txs: Tx[]; onBack: () => void }) {
  const [tab, setTab] = useState<TxType>('expense');
  const [editor, setEditor] = useState<{ cat?: Category } | null>(null);
  const [del, setDel] = useState<Category | null>(null);
  const [target, setTarget] = useState('');

  const list = cats.filter((c) => c.type === tab).sort((a, b) => a.order - b.order);
  const count = (id: string) => txs.reduce((n, t) => n + (t.categoryId === id ? 1 : 0), 0);

  const move = async (c: Category, dir: -1 | 1) => {
    const i = list.findIndex((x) => x.id === c.id), j = i + dir;
    if (j < 0 || j >= list.length) return;
    const arr = [...list];
    [arr[i], arr[j]] = [arr[j], arr[i]];
    await db.categories.bulkPut(arr.map((x, k) => ({ ...x, order: k })));
  };

  const askDelete = (c: Category) => {
    const others = cats.filter((x) => x.type === c.type && x.id !== c.id);
    setTarget((others.find((x) => x.name === 'Разное') ?? others[0])?.id ?? '');
    setEditor(null);
    setDel(c);
  };

  const remove = async (c: Category, mode: 'move' | 'purge' | 'plain') => {
    await db.transaction('rw', db.categories, db.transactions, async () => {
      if (mode === 'move') await db.transactions.where('categoryId').equals(c.id).modify({ categoryId: target });
      if (mode === 'purge') await db.transactions.where('categoryId').equals(c.id).modify({ deleted: true });
      await db.categories.update(c.id, { deleted: true });
    });
    setDel(null);
  };

  const delCount = del ? count(del.id) : 0;
  const targets = del ? cats.filter((x) => x.type === del.type && x.id !== del.id) : [];

  return (
    <Screen title="Категории" onBack={onBack}>
      <Segmented value={tab} onChange={setTab}
        options={[{ value: 'expense', label: 'Расходы', color: '#E5484D' }, { value: 'income', label: 'Доходы', color: '#0E9F63' }]} />

      <div className="divide-y divide-line overflow-hidden rounded-3xl bg-surface">
        {list.map((c, i) => (
          <div key={c.id} className="flex items-center gap-1 pr-2">
            <button onClick={() => setEditor({ cat: c })} className={`flex min-w-0 flex-1 items-center gap-3 px-4 py-3 text-left ${c.isHidden ? 'opacity-50' : ''}`}>
              <CatBadge icon={c.icon} color={c.color} />
              <span className="min-w-0 flex-1">
                <span className="block truncate font-medium">{c.name}</span>
                <span className="block text-xs text-muted">{c.isHidden ? 'Скрыта, ' : ''}операций: {count(c.id)}</span>
              </span>
            </button>
            <button disabled={i === 0} onClick={() => move(c, -1)} aria-label="Выше" className="grid h-9 w-9 place-items-center rounded-full text-muted active:bg-bg disabled:opacity-20"><ArrowUp size={18} /></button>
            <button disabled={i === list.length - 1} onClick={() => move(c, 1)} aria-label="Ниже" className="grid h-9 w-9 place-items-center rounded-full text-muted active:bg-bg disabled:opacity-20"><ArrowDown size={18} /></button>
          </div>
        ))}
        {list.length === 0 && <p className="p-6 text-center text-sm text-muted">Категорий пока нет.</p>}
      </div>

      <Btn tone="ink" onClick={() => setEditor({})} className="flex items-center justify-center gap-2"><Plus size={20} />Новая категория</Btn>

      {editor && <Editor cat={editor.cat} type={tab} cats={cats} onClose={() => setEditor(null)} onDelete={askDelete} />}

      {del && (
        <Confirm title={`Удалить «${del.name}»?`} onClose={() => setDel(null)}>
          {delCount === 0 ? (
            <>
              <p className="text-sm text-muted">Операций в этой категории нет.</p>
              <div className="flex gap-2"><Btn onClick={() => setDel(null)}>Отмена</Btn><Btn tone="coral" onClick={() => remove(del, 'plain')}>Удалить</Btn></div>
            </>
          ) : (
            <>
              <p className="text-sm text-muted">Операций в категории: {delCount}. Что с ними сделать?</p>
              {targets.length > 0 && (
                <>
                  <select value={target} onChange={(e) => setTarget(e.target.value)} className="h-12 w-full rounded-2xl bg-bg px-3">
                    {targets.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
                  </select>
                  <Btn tone="ink" onClick={() => remove(del, 'move')}>Перенести и удалить категорию</Btn>
                </>
              )}
              <Btn tone="danger" onClick={() => remove(del, 'purge')}>Удалить вместе с операциями</Btn>
              <Btn onClick={() => setDel(null)}>Отмена</Btn>
            </>
          )}
        </Confirm>
      )}
    </Screen>
  );
}
