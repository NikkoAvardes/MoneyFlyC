export type TxType = 'expense' | 'income';

export interface Tx {
  id: string;
  type: TxType;
  amount: number;
  categoryId: string;
  note: string;
  date: string; // YYYY-MM-DD
  createdAt: number;
  importHash?: string;
  updatedAt?: number; // для синхронизации
  deleted?: boolean; // «надгробие» вместо физического удаления
}

export interface Category {
  id: string;
  name: string;
  type: TxType;
  icon: string;
  color: string;
  isHidden: boolean;
  order: number;
  updatedAt?: number;
  deleted?: boolean;
}

export type PeriodKind = 'day' | 'week' | 'month' | 'year' | 'all' | 'custom';
export interface Range { from: string; to: string }
