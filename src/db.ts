import Dexie, { type Table } from 'dexie';
import type { Category, Tx } from './types';
import { uid } from './utils';
import { CLOUD_ENABLED } from './config';

export interface Setting { key: string; value: unknown }

class AppDB extends Dexie {
  transactions!: Table<Tx, string>;
  categories!: Table<Category, string>;
  settings!: Table<Setting, string>;
  constructor() {
    super('saldo');
    this.version(1).stores({
      transactions: 'id, type, categoryId, date, createdAt, importHash, note',
      categories: 'id, type, order',
      settings: 'key',
    });
    this.version(2).stores({
      transactions: 'id, type, categoryId, date, createdAt, importHash, note, updatedAt',
      categories: 'id, type, order, updatedAt',
      settings: 'key',
    }).upgrade(async (tx) => {
      await tx.table('transactions').toCollection().modify((t: Tx) => { t.updatedAt = t.createdAt || 1; });
      await tx.table('categories').toCollection().modify((c: Category) => { c.updatedAt = 1; });
    });
  }
}
export const db = new AppDB();

/** Служебные переключатели синхронизации (не React-состояние). */
export const syncFlag = { applying: false };
export const hooks = { onLocalChange: () => {} };

// Автоматически ставим updatedAt при любом локальном изменении и просим синхронизацию.
for (const t of [db.transactions, db.categories] as any[]) {
  t.hook('creating', (_k: string, obj: any) => {
    if (obj.updatedAt == null) obj.updatedAt = Date.now();
    if (!syncFlag.applying) hooks.onLocalChange();
  });
  t.hook('updating', (mods: Record<string, unknown>) => {
    if (!syncFlag.applying) hooks.onLocalChange();
    return 'updatedAt' in mods ? undefined : { updatedAt: Date.now() };
  });
}

/** 32 заметно разных цвета: на диаграмме соседние сегменты легко отличить. */
export const PALETTE = [
  '#E5484D', '#F76B15', '#FFB224', '#F5D90A', '#99D52A', '#30A46C', '#12A594', '#00A2C7',
  '#0091FF', '#3E63DD', '#6E56CF', '#AB4ABA', '#D6409F', '#E93D82', '#8B5E3C', '#64748B',
  '#9E1C23', '#C2410C', '#B58900', '#4D7C0F', '#14532D', '#0F766E', '#0369A1', '#1E3A8A',
  '#5B21B6', '#86198F', '#9D174D', '#FF8A8A', '#7DD3FC', '#86EFAC', '#C4B5FD', '#FDBA74',
];

const EXPENSE_SEED: [string, string, string][] = [
  ['Еда', 'ShoppingCart', '#30A46C'], ['Кафе', 'Coffee', '#F76B15'], ['Транспорт', 'Bus', '#0091FF'],
  ['Такси', 'CarTaxiFront', '#F5D90A'], ['Тачка', 'Car', '#64748B'], ['Жилье', 'Home', '#6E56CF'],
  ['Счета', 'Receipt', '#12A594'], ['Связь', 'Smartphone', '#00A2C7'], ['Одежда', 'Shirt', '#D6409F'],
  ['Здоровье', 'HeartPulse', '#E5484D'], ['Развлечения', 'Popcorn', '#AB4ABA'], ['Игры', 'Gamepad2', '#3E63DD'],
  ['Подарки', 'Gift', '#E93D82'], ['Семья', 'Users', '#FFB224'], ['Товар', 'ShoppingBag', '#99D52A'],
  ['Сбережения', 'PiggyBank', '#14532D'], ['Crypto', 'Bitcoin', '#8B5E3C'], ['Долги', 'HandCoins', '#9E1C23'],
  ['Разное', 'Shapes', '#FDBA74'],
];
const INCOME_SEED: [string, string, string][] = [
  ['Зарплата', 'Banknote', '#30A46C'], ['Доход', 'Wallet', '#12A594'],
  ['Продажи', 'TrendingUp', '#0091FF'], ['Возврат', 'Undo2', '#6E56CF'],
];

/** Свободный цвет палитры для категории данного типа. */
export function freeColor(used: Set<string>): string {
  return PALETTE.find((p) => !used.has(p)) ?? PALETTE[used.size % PALETTE.length];
}

/** Один раз на устройство: делает цвета категорий уникальными внутри типа (для данных из первой версии). */
export async function migrateColors(): Promise<void> {
  if ((await db.settings.get('colorsV2'))?.value) return;
  const all = (await db.categories.toArray()).filter((c) => !c.deleted);
  if (!all.length) return;
  const known = new Set(PALETTE);
  const seedMap = new Map<string, string>([
    ...EXPENSE_SEED.map(([n, , c]) => [`expense:${n.toLowerCase()}`, c] as [string, string]),
    ...INCOME_SEED.map(([n, , c]) => [`income:${n.toLowerCase()}`, c] as [string, string]),
  ]);
  for (const type of ['expense', 'income'] as const) {
    const list = all.filter((c) => c.type === type).sort((a, b) => a.order - b.order || a.id.localeCompare(b.id));
    const used = new Set<string>();
    const todo: Category[] = [];
    for (const c of list) { if (known.has(c.color) && !used.has(c.color)) used.add(c.color); else todo.push(c); }
    for (const c of todo) {
      const want = seedMap.get(`${type}:${c.name.toLowerCase()}`);
      const color = want && !used.has(want) ? want : freeColor(used);
      used.add(color);
      await db.categories.update(c.id, { color });
    }
  }
  await db.settings.put({ key: 'colorsV2', value: true });
}

function seed(): Category[] {
  const mk = (list: [string, string, string][], type: Category['type']) =>
    list.map(([name, icon, color], order) => ({ id: uid(), name, type, icon, color, isHidden: false, order }));
  return [...mk(EXPENSE_SEED, 'expense'), ...mk(INCOME_SEED, 'income')];
}

export async function seedIfEmpty(): Promise<void> {
  if ((await db.categories.count()) === 0) await db.categories.bulkAdd(seed());
}

/** Запрашивает постоянное хранилище (iOS не будет чистить IndexedDB) и создаёт стартовые категории. */
export async function initDb(): Promise<void> {
  try { await navigator.storage?.persist?.(); } catch { /* не критично */ }
  // В облачном режиме стартовые категории создаются только после первой загрузки из облака,
  // чтобы у двух устройств не появились дубликаты.
  if (!CLOUD_ENABLED) await seedIfEmpty();
}
