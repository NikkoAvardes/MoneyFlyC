import { useEffect, useMemo, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { ChevronLeft, ChevronRight, Cloud, CloudOff, Database, Moon, RefreshCw, Search, Sun, Tags, X } from 'lucide-react';
import { db, migrateColors } from './db';
import { CLOUD_ENABLED } from './config';
import { startAutoSync, syncNow, useAuth, useSyncState } from './sync';
import { Login } from './components/Login';
import type { Category, PeriodKind, Tx, TxType } from './types';
import { dayHeading, getRange, money, periodLabel, round2, shiftAnchor, todayStr, toStr } from './utils';
import { CatBadge } from './icons';
import { Donut } from './components/Donut';
import { TxSheet } from './components/TxSheet';
import { CategoryScreen } from './components/CategoryScreen';
import { DataScreen } from './components/DataScreen';
import { Segmented } from './components/ui';

const KINDS: { k: PeriodKind; l: string }[] = [
  { k: 'day', l: 'День' }, { k: 'week', l: 'Неделя' }, { k: 'month', l: 'Месяц' },
  { k: 'year', l: 'Год' }, { k: 'all', l: 'Всё время' }, { k: 'custom', l: 'Период' },
];
const PAGE = 80;
const FALLBACK: Category = { id: '', name: 'Без категории', type: 'expense', icon: 'Tag', color: '#94A3B8', isHidden: false, order: 0 };

function Main({ email }: { email?: string }) {
  const txs = useLiveQuery(() => db.transactions.filter((t) => !t.deleted).toArray(), []);
  const cats = useLiveQuery(() => db.categories.orderBy('order').filter((c) => !c.deleted).toArray(), []);
  const sync = useSyncState();
  useEffect(() => (CLOUD_ENABLED ? startAutoSync() : undefined), []);
  const themeRow = useLiveQuery(() => db.settings.get('theme'), []);
  const T = useMemo(() => txs ?? [], [txs]);
  const C = useMemo(() => cats ?? [], [cats]);

  const [kind, setKind] = useState<PeriodKind>('month');
  const [anchor, setAnchor] = useState(todayStr());
  const [cFrom, setCFrom] = useState(() => toStr(new Date(new Date().getFullYear(), new Date().getMonth(), 1)));
  const [cTo, setCTo] = useState(todayStr());
  const [shifted, setShifted] = useState(false);
  const [query, setQuery] = useState('');
  const [tab, setTab] = useState<TxType>('expense');
  const [selCat, setSelCat] = useState<string | null>(null);
  const [visible, setVisible] = useState(PAGE);
  const [sheet, setSheet] = useState<{ type: TxType } | { tx: Tx } | null>(null);
  const [screen, setScreen] = useState<'main' | 'cats' | 'data'>('main');
  const [sysDark, setSysDark] = useState(() => matchMedia('(prefers-color-scheme: dark)').matches);

  /* ---- тема ---- */
  useEffect(() => {
    const mq = matchMedia('(prefers-color-scheme: dark)');
    const h = (e: MediaQueryListEvent) => setSysDark(e.matches);
    mq.addEventListener('change', h);
    return () => mq.removeEventListener('change', h);
  }, []);
  const chosen = themeRow?.value as 'light' | 'dark' | undefined;
  const dark = chosen ? chosen === 'dark' : sysDark;
  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark);
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#0E1420' : '#FFFFFF');
    try { chosen ? localStorage.setItem('saldo-theme', chosen) : localStorage.removeItem('saldo-theme'); } catch { /* ignore */ }
  }, [dark, chosen]);

  /* ---- если за текущий месяц ничего нет — показываем последний месяц с данными ---- */
  const inited = useRef(false);
  useEffect(() => {
    if (inited.current || !txs) return;
    inited.current = true;
    if (txs.length && !txs.some((t) => t.date.startsWith(todayStr().slice(0, 7)))) {
      setAnchor(txs.reduce((m, t) => (t.date > m ? t.date : m), '0000-00-00'));
      setShifted(true);
    }
  }, [txs]);

  // Однократно делает цвета категорий различимыми (старые данные из первой версии).
  useEffect(() => { if (cats?.length) void migrateColors(); }, [cats?.length]);

  const range = getRange(kind, anchor, cFrom, cTo);
  const tokens = query.trim().toLocaleLowerCase('ru').split(/\s+/).filter(Boolean);
  const catMap = useMemo(() => new Map(C.map((c) => [c.id, c])), [C]);

  const filtered = useMemo(() => T.filter((t) => {
    if (range && (t.date < range.from || t.date > range.to)) return false;
    if (!tokens.length) return true;
    const hay = `${t.note} ${catMap.get(t.categoryId)?.name ?? ''}`.toLocaleLowerCase('ru');
    return tokens.every((k) => hay.includes(k));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }), [T, catMap, range?.from, range?.to, query]);

  const exp = round2(filtered.reduce((s, t) => s + (t.type === 'expense' ? t.amount : 0), 0));
  const inc = round2(filtered.reduce((s, t) => s + (t.type === 'income' ? t.amount : 0), 0));
  const bal = round2(inc - exp);

  const slices = useMemo(() => {
    const m = new Map<string, number>();
    for (const t of filtered) if (t.type === tab) m.set(t.categoryId, (m.get(t.categoryId) ?? 0) + t.amount);
    return [...m].map(([id, value]) => ({ id, value: round2(value), cat: catMap.get(id) ?? FALLBACK }))
      .sort((a, b) => b.value - a.value);
  }, [filtered, tab, catMap]);
  const tabTotal = tab === 'expense' ? exp : inc;

  const list = useMemo(() => filtered.filter((t) => !selCat || t.categoryId === selCat)
    .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : b.createdAt - a.createdAt)), [filtered, selCat]);
  const groups = useMemo(() => {
    const out: { date: string; items: Tx[]; e: number; i: number }[] = [];
    for (const t of list.slice(0, visible)) {
      let g = out[out.length - 1];
      if (!g || g.date !== t.date) { g = { date: t.date, items: [], e: 0, i: 0 }; out.push(g); }
      g.items.push(t);
      if (t.type === 'expense') g.e += t.amount; else g.i += t.amount;
    }
    return out;
  }, [list, visible]);

  useEffect(() => { setVisible(PAGE); }, [kind, anchor, cFrom, cTo, query, selCat]);

  const changeKind = (k: PeriodKind) => { setKind(k); setShifted(false); setSelCat(null); };
  const nav = (d: 1 | -1) => { setAnchor(shiftAnchor(kind, anchor, d)); setShifted(false); setSelCat(null); };
  const toggleTheme = () => db.settings.put({ key: 'theme', value: dark ? 'light' : 'dark' });

  if (!txs || !cats) return <div className="min-h-[100dvh]" />;

  const iconBtn = 'grid h-10 w-10 place-items-center rounded-full active:bg-headfg/10';
  const dateInput = 'h-11 w-full min-w-0 rounded-xl bg-headfg/10 px-3 text-headfg outline-none';

  return (
    <div className="mx-auto min-h-[100dvh] max-w-[460px]">
      {/* ---------- шапка ---------- */}
      <header className="rounded-b-[28px] bg-head px-4 pb-4 text-headfg shadow-sm"
        style={{ paddingTop: 'calc(env(safe-area-inset-top) + 10px)' }}>
        <div className="flex items-center justify-between">
          <h1 className="text-[22px] font-bold tracking-tight">MoneyDay</h1>
          <div className="flex gap-1">
            {CLOUD_ENABLED && (
              <button className={iconBtn} aria-label="Синхронизация" onClick={() => syncNow()}>
                {sync.status === 'syncing' ? <RefreshCw size={20} className="animate-spin" />
                  : sync.status === 'idle' ? <Cloud size={21} />
                  : <CloudOff size={21} className={sync.status === 'error' ? 'text-coral' : ''} />}
              </button>
            )}
            <button className={iconBtn} aria-label="Категории" onClick={() => setScreen('cats')}><Tags size={21} /></button>
            <button className={iconBtn} aria-label="Импорт и экспорт" onClick={() => setScreen('data')}><Database size={21} /></button>
            <button className={iconBtn} aria-label="Сменить тему" onClick={toggleTheme}>{dark ? <Sun size={21} /> : <Moon size={21} />}</button>
          </div>
        </div>

        <div className="no-scrollbar -mx-4 mt-3 flex gap-1.5 overflow-x-auto px-4">
          {KINDS.map(({ k, l }) => (
            <button key={k} onClick={() => changeKind(k)}
              className={`h-9 shrink-0 rounded-full px-4 text-sm font-semibold transition ${kind === k ? 'bg-headfg text-head' : 'bg-headfg/10 text-headfg/80'}`}>{l}</button>
          ))}
        </div>

        <div className="mt-3">
          {kind === 'custom' ? (
            <div className="flex items-center gap-2">
              <input type="date" value={cFrom} onChange={(e) => e.target.value && setCFrom(e.target.value)} className={dateInput} aria-label="С даты" />
              <span className="text-headfg/60">—</span>
              <input type="date" value={cTo} onChange={(e) => e.target.value && setCTo(e.target.value)} className={dateInput} aria-label="По дату" />
            </div>
          ) : (
            <div className="flex items-center justify-between">
              <button className={iconBtn} aria-label="Назад" disabled={kind === 'all'} onClick={() => nav(-1)} style={{ opacity: kind === 'all' ? 0.2 : 1 }}><ChevronLeft size={24} /></button>
              <span className="text-[17px] font-semibold">{periodLabel(kind, anchor, range)}</span>
              <button className={iconBtn} aria-label="Вперёд" disabled={kind === 'all'} onClick={() => nav(1)} style={{ opacity: kind === 'all' ? 0.2 : 1 }}><ChevronRight size={24} /></button>
            </div>
          )}
        </div>

        <label className="mt-3 flex h-12 items-center gap-2 rounded-2xl bg-headfg/[.08] px-3.5 ring-1 ring-headfg/15 focus-within:ring-2 focus-within:ring-headfg/50">
          <Search size={19} className="shrink-0 text-headfg/60" />
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Поиск по заметкам и категориям"
            enterKeyHint="search" className="min-w-0 flex-1 bg-transparent text-headfg outline-none placeholder:text-headfg/50" />
          {query && <button aria-label="Очистить поиск" onClick={() => setQuery('')} className="grid h-7 w-7 place-items-center rounded-full bg-headfg/15"><X size={15} /></button>}
        </label>
      </header>

      <main className="space-y-4 px-4 pt-4" style={{ paddingBottom: 'calc(env(safe-area-inset-bottom) + 110px)' }}>
        {shifted && (
          <div className="flex items-center justify-between gap-3 rounded-2xl bg-surface p-3 text-sm">
            <span className="text-muted">В этом месяце операций ещё нет, показан последний месяц с данными.</span>
            <button className="shrink-0 rounded-full bg-ink px-3 py-1.5 font-semibold text-surface"
              onClick={() => { setAnchor(todayStr()); setShifted(false); }}>Текущий</button>
          </div>
        )}

        {tokens.length > 0 && (
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 rounded-2xl bg-surface p-4 text-[15px]">
            <span>Найдено операций: <b className="tabular">{filtered.length}</b></span><span className="text-muted">|</span>
            <span>Потрачено: <b className="tabular text-coral">{money(exp)}</b></span><span className="text-muted">|</span>
            <span>Получено: <b className="tabular text-emerald">{money(inc)}</b></span>
          </div>
        )}

        <Segmented value={tab} onChange={(t) => { setTab(t); setSelCat(null); }}
          options={[{ value: 'expense', label: 'Расходы', color: '#E5484D' }, { value: 'income', label: 'Доходы', color: '#0E9F63' }]} />

        <Donut selected={selCat} onSelect={setSelCat}
          items={slices.map((s) => ({ id: s.id, value: s.value, color: s.cat.color }))}>
          <div className="text-xs font-medium text-muted">{tab === 'expense' ? 'Расходы' : 'Доходы'}</div>
          <div className={`tabular font-bold leading-tight ${money(tabTotal).length > 11 ? 'text-2xl' : 'text-[30px]'}`}>{money(tabTotal)}</div>
          <div className="tabular mt-1.5 space-y-0.5 text-xs text-muted">
            <div>{tab === 'expense' ? 'Доходы' : 'Расходы'}: <span className={tab === 'expense' ? 'text-emerald' : 'text-coral'}>{tab === 'expense' ? '+' : '−'}{money(tab === 'expense' ? inc : exp)}</span></div>
            <div>Баланс: <span className={`font-semibold ${bal >= 0 ? 'text-emerald' : 'text-coral'}`}>{bal > 0 ? '+' : ''}{money(bal)}</span></div>
          </div>
        </Donut>

        {slices.length > 0 && (
          <div className="space-y-2">
            {slices.map((s) => {
              const on = selCat === s.id;
              return (
                <button key={s.id} onClick={() => setSelCat(on ? null : s.id)}
                  className={`flex w-full items-center gap-3 rounded-2xl bg-surface px-4 py-2.5 text-left transition duration-200 ${on ? '-translate-y-0.5 scale-[1.02]' : selCat ? 'opacity-55' : ''}`}
                  style={on ? { boxShadow: `0 0 0 2px ${s.cat.color}, 0 10px 22px -10px ${s.cat.color}` } : undefined}>
                  <CatBadge icon={s.cat.icon} color={s.cat.color} size={38} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">{s.cat.name}</span>
                    <span className="mt-1 block h-1 overflow-hidden rounded-full bg-line">
                      <span className="block h-full rounded-full" style={{ width: `${(s.value / tabTotal) * 100}%`, background: s.cat.color }} />
                    </span>
                  </span>
                  <span className="text-right">
                    <span className="tabular block font-semibold">{money(s.value)}</span>
                    <span className="tabular block text-xs text-muted">{Math.round((s.value / tabTotal) * 100)}%</span>
                  </span>
                </button>
              );
            })}
          </div>
        )}

        <div className="flex items-center justify-between pt-2">
          <h2 className="text-lg font-bold">Операции</h2>
          {selCat && (
            <button onClick={() => setSelCat(null)} className="flex items-center gap-1.5 rounded-full bg-surface py-1 pl-3 pr-2 text-sm font-semibold">
              {catMap.get(selCat)?.name ?? 'Категория'} <X size={15} />
            </button>
          )}
        </div>

        {groups.length === 0 && (
          <div className="rounded-3xl bg-surface p-8 text-center text-muted">
            {tokens.length ? 'По этому запросу ничего не найдено. Попробуйте другой период или слово.'
              : T.length ? 'За выбранный период операций нет.' : 'Пока пусто. Нажмите «− Расход» или «+ Доход», либо загрузите monefy.csv через значок базы данных вверху.'}
          </div>
        )}

        {groups.map((g) => (
          <section key={g.date} className="overflow-hidden rounded-3xl bg-surface">
            <div className="flex items-baseline justify-between px-4 pb-1 pt-3 text-sm">
              <span className="font-semibold">{dayHeading(g.date)}</span>
              <span className="tabular flex gap-2 font-medium">
                {g.i > 0 && <span className="text-emerald">+{money(g.i)}</span>}
                {g.e > 0 && <span className="text-muted">−{money(g.e)}</span>}
              </span>
            </div>
            <div className="divide-y divide-line">
              {g.items.map((t) => {
                const c = catMap.get(t.categoryId) ?? FALLBACK;
                return (
                  <button key={t.id} onClick={() => setSheet({ tx: t })} className="flex w-full items-center gap-3 px-4 py-2.5 text-left active:bg-bg">
                    <CatBadge icon={c.icon} color={c.color} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium">{c.name}</span>
                      {t.note && <span className="block truncate text-sm text-muted">{t.note}</span>}
                    </span>
                    <span className={`tabular font-semibold ${t.type === 'expense' ? 'text-coral' : 'text-emerald'}`}>
                      {t.type === 'expense' ? '−' : '+'}{money(t.amount)}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>
        ))}

        {list.length > visible && (
          <button onClick={() => setVisible((v) => v + PAGE)} className="h-12 w-full rounded-2xl bg-surface font-semibold">
            Показать ещё ({list.length - visible})
          </button>
        )}
      </main>

      {/* ---------- кнопки быстрого ввода ---------- */}
      <div className="pointer-events-none fixed inset-x-0 bottom-0 z-30 mx-auto max-w-[460px] bg-gradient-to-t from-bg via-bg/90 to-transparent px-4 pt-8"
        style={{ paddingBottom: 'max(env(safe-area-inset-bottom), 12px)' }}>
        <div className="pointer-events-auto flex gap-3">
          <button onClick={() => setSheet({ type: 'expense' })}
            className="h-14 flex-1 rounded-2xl bg-coral text-lg font-bold text-white shadow-lg shadow-coral/30 transition active:scale-[.97]">− Расход</button>
          <button onClick={() => setSheet({ type: 'income' })}
            className="h-14 flex-1 rounded-2xl bg-emerald text-lg font-bold text-white shadow-lg shadow-emerald/30 transition active:scale-[.97]">+ Доход</button>
        </div>
      </div>

      {sheet && <TxSheet key={'tx' in sheet ? sheet.tx.id : sheet.type} init={sheet} cats={C} txs={T} onClose={() => setSheet(null)} />}
      {screen === 'cats' && <CategoryScreen cats={C} txs={T} onBack={() => setScreen('main')} />}
      {screen === 'data' && <DataScreen txCount={T.length} catCount={C.length} email={email} onBack={() => setScreen('main')} />}
    </div>
  );
}

export default function App() {
  const auth = useAuth();
  if (!CLOUD_ENABLED) return <Main />;
  if (auth.status === 'loading') return <div className="min-h-[100dvh]" />;
  if (auth.status === 'out') return <Login />;
  return <Main email={auth.email} />;
}
