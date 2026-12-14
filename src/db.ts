import Dexie, { type Table } from 'dexie';
import type { Category, Tx } from './types';
import { uid } from './utils';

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
  }
}
export const db = new AppDB();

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

/** Запрашивает постоянное хранилище (iOS не будет чистить IndexedDB) и создаёт стартовые категории. */
export async function initDb(): Promise<void> {
  try { await navigator.storage?.persist?.(); } catch { /* не критично */ }
  if ((await db.categories.count()) === 0) await db.categories.bulkAdd(seed());
}
