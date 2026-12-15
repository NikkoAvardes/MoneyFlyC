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

export const PALETTE = [
  '#F59E0B', '#3B82F6', '#8B5CF6', '#14B8A6', '#EC4899', '#EF4444', '#06B6D4', '#84CC16',
  '#F97316', '#6366F1', '#22C55E', '#EAB308', '#F43F5E', '#A855F7', '#0EA5A5', '#94A3B8',
];

const EXPENSE_SEED: [string, string, string][] = [
  ['Еда', 'ShoppingCart', '#F59E0B'], ['Кафе', 'Coffee', '#C2410C'], ['Транспорт', 'Bus', '#3B82F6'],
  ['Такси', 'CarTaxiFront', '#EAB308'], ['Тачка', 'Car', '#64748B'], ['Жилье', 'Home', '#8B5CF6'],
  ['Счета', 'Receipt', '#14B8A6'], ['Связь', 'Smartphone', '#06B6D4'], ['Одежда', 'Shirt', '#EC4899'],
  ['Здоровье', 'HeartPulse', '#EF4444'], ['Развлечения', 'Popcorn', '#A855F7'], ['Игры', 'Gamepad2', '#6366F1'],
  ['Подарки', 'Gift', '#F43F5E'], ['Семья', 'Users', '#F97316'], ['Товар', 'ShoppingBag', '#84CC16'],
  ['Сбережения', 'PiggyBank', '#22C55E'], ['Crypto', 'Bitcoin', '#F7931A'], ['Долги', 'HandCoins', '#BE123C'],
  ['Разное', 'Shapes', '#94A3B8'],
];
const INCOME_SEED: [string, string, string][] = [
  ['Зарплата', 'Banknote', '#0E9F63'], ['Доход', 'Wallet', '#0EA5A5'],
  ['Продажи', 'TrendingUp', '#3B82F6'], ['Возврат', 'Undo2', '#8B5CF6'],
];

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
