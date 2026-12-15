import { useEffect, useState, useSyncExternalStore } from 'react';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { CLOUD_ENABLED, SUPABASE_ANON_KEY, SUPABASE_URL } from './config';
import { db, hooks, seedIfEmpty, syncFlag } from './db';
import type { Category, Tx } from './types';

export const supabase: SupabaseClient | null = CLOUD_ENABLED
  ? createClient(SUPABASE_URL, SUPABASE_ANON_KEY, { auth: { persistSession: true, autoRefreshToken: true } })
  : null;

/* ---------- состояние синхронизации ---------- */
export interface SyncState { status: 'idle' | 'syncing' | 'error' | 'offline'; last: number | null; error: string | null }
let state: SyncState = { status: 'idle', last: null, error: null };
const subs = new Set<() => void>();
const setState = (p: Partial<SyncState>) => { state = { ...state, ...p }; subs.forEach((f) => f()); };
export const useSyncState = () =>
  useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f); }; }, () => state);

/* ---------- вход ---------- */
export interface Auth { status: 'loading' | 'in' | 'out'; email?: string }

/** Сохранённая сессия нужна, чтобы приложение открывалось офлайн, когда токен нельзя обновить. */
function storedEmail(): string | null {
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i) ?? '';
      if (k.startsWith('sb-') && k.endsWith('-auth-token')) {
        const v = JSON.parse(localStorage.getItem(k) || 'null');
        if (v) return v.user?.email ?? '';
      }
    }
  } catch { /* ignore */ }
  return null;
}

export function useAuth(): Auth {
  const [a, setA] = useState<Auth>({ status: 'loading' });
  useEffect(() => {
    if (!supabase) return;
    let alive = true;
    supabase.auth.getSession().then(({ data }) => {
      if (!alive) return;
      const s = data.session, st = storedEmail();
      setA(s ? { status: 'in', email: s.user.email } : st !== null ? { status: 'in', email: st || undefined } : { status: 'out' });
    });
    const { data: sub } = supabase.auth.onAuthStateChange((ev, s) => {
      if (s) setA({ status: 'in', email: s.user.email });
      else if (ev === 'SIGNED_OUT') setA({ status: 'out' });
    });
    return () => { alive = false; sub.subscription.unsubscribe(); };
  }, []);
  return a;
}

export const signOut = () => supabase?.auth.signOut();

/* ---------- преобразование строк ---------- */
type Row = Record<string, any>;
const catToRow = (c: Category): Row => ({ id: c.id, name: c.name, type: c.type, icon: c.icon, color: c.color, is_hidden: c.isHidden, sort_order: c.order, deleted: !!c.deleted, updated_at: c.updatedAt ?? 1 });
const rowToCat = (r: Row): Category => ({ id: r.id, name: r.name, type: r.type, icon: r.icon, color: r.color, isHidden: r.is_hidden, order: r.sort_order, deleted: r.deleted, updatedAt: Number(r.updated_at) });
const txToRow = (t: Tx): Row => ({ id: t.id, type: t.type, amount: t.amount, category_id: t.categoryId, note: t.note, date: t.date, created_at: t.createdAt, import_hash: t.importHash ?? null, deleted: !!t.deleted, updated_at: t.updatedAt ?? 1 });
const rowToTx = (r: Row): Tx => ({ id: r.id, type: r.type, amount: Number(r.amount), categoryId: r.category_id, note: r.note ?? '', date: r.date, createdAt: Number(r.created_at), importHash: r.import_hash ?? undefined, deleted: r.deleted, updatedAt: Number(r.updated_at) });

const getS = async <T,>(k: string) => (await db.settings.get(k))?.value as T | undefined;
const setS = (k: string, v: unknown) => db.settings.put({ key: k, value: v });

/* ---------- забрать из облака (побеждает более свежее изменение) ---------- */
async function applyRows(name: 'categories' | 'transactions', rows: Row[]) {
  syncFlag.applying = true;
  try {
    if (name === 'categories') {
      const inc = rows.map(rowToCat);
      const local = await db.categories.bulkGet(inc.map((r) => r.id));
      const put = inc.filter((r, i) => !local[i] || (local[i]!.updatedAt ?? 0) < (r.updatedAt ?? 0));
      if (put.length) await db.categories.bulkPut(put);
    } else {
      const inc = rows.map(rowToTx);
      const local = await db.transactions.bulkGet(inc.map((r) => r.id));
      const put = inc.filter((r, i) => !local[i] || (local[i]!.updatedAt ?? 0) < (r.updatedAt ?? 0));
      if (put.length) await db.transactions.bulkPut(put);
    }
  } finally { syncFlag.applying = false; }
}

async function pullTable(name: 'categories' | 'transactions') {
  const key = `cursor:${name}`;
  let cursor = (await getS<string>(key)) ?? '1970-01-01T00:00:00+00:00';
  for (;;) {
    const { data, error } = await supabase!.from(name).select('*').gt('synced_at', cursor)
      .order('synced_at', { ascending: true }).limit(1000);
    if (error) throw error;
    if (!data || data.length === 0) break;
    await applyRows(name, data);
    cursor = data[data.length - 1].synced_at;
    await setS(key, cursor);
    if (data.length < 1000) break;
  }
}

/* ---------- отправить в облако ---------- */
async function push(started: number) {
  const last = (await getS<number>('lastPush')) ?? 0;
  const cats = await db.categories.where('updatedAt').above(last).toArray();
  const txs = await db.transactions.where('updatedAt').above(last).toArray();
  const jobs: [string, Row[]][] = [['categories', cats.map(catToRow)], ['transactions', txs.map(txToRow)]];
  for (const [name, rows] of jobs) {
    for (let i = 0; i < rows.length; i += 500) {
      const { error } = await supabase!.from(name).upsert(rows.slice(i, i + 500), { onConflict: 'id' });
      if (error) throw error;
    }
  }
  await setS('lastPush', started);
}

/* ---------- запуск ---------- */
let running = false, queued = false;
let timer: number | undefined;

export function schedule(ms = 1500) {
  window.clearTimeout(timer);
  timer = window.setTimeout(() => { void syncNow(); }, ms);
}

export async function syncNow() {
  if (!supabase) return;
  if (running) { queued = true; return; }
  running = true;
  setState({ status: 'syncing', error: null });
  try {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) throw new Error(navigator.onLine ? 'Нужно войти снова: сессия истекла.' : 'offline');
    const started = Date.now();
    await pullTable('categories');
    await pullTable('transactions');
    await seedIfEmpty(); // только после первой загрузки: на втором устройстве категории придут из облака
    await push(started);
    setState({ status: 'idle', last: Date.now() });
  } catch (e) {
    const msg = String((e as { message?: string })?.message ?? e);
    const off = !navigator.onLine || /failed to fetch|network|load failed|offline/i.test(msg);
    setState({ status: off ? 'offline' : 'error', error: off ? null : msg });
  } finally {
    running = false;
    if (queued) { queued = false; schedule(500); }
  }
}

export function startAutoSync() {
  hooks.onLocalChange = () => schedule(1500);
  const visible = () => { if (document.visibilityState === 'visible') void syncNow(); };
  const online = () => { void syncNow(); };
  document.addEventListener('visibilitychange', visible);
  window.addEventListener('online', online);
  const iv = window.setInterval(visible, 45000);
  void syncNow();
  return () => {
    document.removeEventListener('visibilitychange', visible);
    window.removeEventListener('online', online);
    window.clearInterval(iv);
    window.clearTimeout(timer);
    hooks.onLocalChange = () => {};
  };
}
