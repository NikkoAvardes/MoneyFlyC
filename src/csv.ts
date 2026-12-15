import { db, freeColor } from './db';
import type { Category, Tx, TxType } from './types';
import { pad, round2, uid } from './utils';

/* ---------- CSV-парсер (кавычки, переносы строк, BOM) ---------- */
export function parseCsv(text: string, sep = ';'): string[][] {
  const rows: string[][] = [];
  let row: string[] = [], cur = '', q = false;
  const endRow = () => { row.push(cur); cur = ''; if (row.some((c) => c.trim() !== '')) rows.push(row); row = []; };
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) {
      if (ch === '"') { if (text[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += ch;
    } else if (ch === '"') q = true;
    else if (ch === sep) { row.push(cur); cur = ''; }
    else if (ch === '\n' || ch === '\r') { if (ch === '\r' && text[i + 1] === '\n') i++; endRow(); }
    else cur += ch;
  }
  endRow();
  return rows;
}

export function hashStr(s: string): string {
  let h1 = 0xdeadbeef, h2 = 0x41c6ce57;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 2654435761); h2 = Math.imul(h2 ^ c, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36);
}

function normDate(s: string): string | null {
  let m = s.match(/^(\d{1,2})[./](\d{1,2})[./](\d{4})$/);
  let y: number, mo: number, d: number;
  if (m) { d = +m[1]; mo = +m[2]; y = +m[3]; }
  else if ((m = s.match(/^(\d{4})-(\d{2})-(\d{2})/))) { y = +m[1]; mo = +m[2]; d = +m[3]; }
  else return null;
  if (mo < 1 || mo > 12 || d < 1 || d > 31) return null;
  return `${y}-${pad(mo)}-${pad(d)}`;
}

/* ---------- Monefy ---------- */
export interface ImportRow { date: string; category: string; type: TxType; amount: number; note: string; hash: string }

const GUESS: [RegExp, string][] = [
  [/еда|продукт|магазин|супермаркет/i, 'ShoppingCart'], [/кафе|ресторан|кофе/i, 'Coffee'],
  [/такси/i, 'CarTaxiFront'], [/авто|тачк|машин|бензин/i, 'Car'], [/транспорт|метро|автобус/i, 'Bus'],
  [/жиль|дом|аренд|квартир/i, 'Home'], [/счет|счёт|коммунал/i, 'Receipt'], [/связь|телефон|интернет/i, 'Smartphone'],
  [/одежд|обув/i, 'Shirt'], [/здоров|аптек|врач|лекарств/i, 'HeartPulse'], [/игр/i, 'Gamepad2'],
  [/развлеч|кино|театр/i, 'Popcorn'], [/подар/i, 'Gift'], [/семь|дет/i, 'Users'], [/сбереж|накоп/i, 'PiggyBank'],
  [/crypto|крипт|bitcoin/i, 'Bitcoin'], [/долг|кредит/i, 'HandCoins'], [/товар|покупк/i, 'ShoppingBag'],
  [/зарплат/i, 'Banknote'], [/продаж/i, 'TrendingUp'], [/возврат|кэшбэк|кешбэк/i, 'Undo2'], [/доход/i, 'Wallet'],
  [/спорт|фитнес/i, 'Dumbbell'], [/путешеств|отпуск|авиа|перелёт|перелет/i, 'Plane'], [/образован|учёб|учеб|курс/i, 'GraduationCap'],
];
export const guessIcon = (name: string, type: TxType) =>
  GUESS.find(([re]) => re.test(name))?.[1] ?? (type === 'income' ? 'Wallet' : 'Tag');

export function parseMonefy(raw: string): { rows: ImportRow[]; bad: number } | null {
  const text = raw.replace(/^\uFEFF/, '');
  const first = text.split(/\r?\n/, 1)[0] ?? '';
  const sep = first.includes(';') ? ';' : first.includes('\t') ? '\t' : ',';
  const table = parseCsv(text, sep);
  if (table.length < 1) return null;
  const head = table[0].map((h) => h.trim().replace(/^"+|"+$/g, '').toLowerCase());
  const iDate = head.indexOf('date'), iCat = head.indexOf('category'), iAmt = head.indexOf('amount');
  const iDesc = head.lastIndexOf('description');
  if (iDate < 0 || iCat < 0 || iAmt < 0) return null;

  const seen = new Map<string, number>();
  const rows: ImportRow[] = [];
  let bad = 0;
  for (const r of table.slice(1)) {
    const date = normDate((r[iDate] ?? '').trim());
    const amtRaw = (r[iAmt] ?? '').replace(/[\s\u00A0]/g, '').replace(',', '.');
    const val = Number(amtRaw);
    if (!date || !amtRaw || !isFinite(val) || val === 0) { bad++; continue; }
    const category = (r[iCat] ?? '').trim().replace(/^"+|"+$/g, '').trim() || 'Разное';
    const note = (iDesc >= 0 ? r[iDesc] ?? '' : '').trim().replace(/^"+|"+$/g, '').trim();
    const amount = round2(Math.abs(val));
    const key = `${date}|${category.toLowerCase()}|${val < 0 ? '-' : '+'}${amount}|${note.toLowerCase()}`;
    const n = (seen.get(key) ?? 0) + 1;
    seen.set(key, n);
    rows.push({ date, category, type: val < 0 ? 'expense' : 'income', amount, note, hash: hashStr(`${key}#${n}`) });
  }
  return { rows, bad };
}

export interface Plan {
  rows: ImportRow[]; bad: number; from: string; to: string;
  newCats: { name: string; type: TxType }[]; dupCount: number;
}

export async function makePlan(p: { rows: ImportRow[]; bad: number }): Promise<Plan> {
  const cats = (await db.categories.toArray()).filter((c) => !c.deleted);
  const known = new Set(cats.map((c) => `${c.type}:${c.name.toLowerCase()}`));
  const hashes = new Set((await db.transactions.toArray()).filter((t) => !t.deleted).map((t) => t.importHash).filter(Boolean));
  const newMap = new Map<string, { name: string; type: TxType }>();
  let from = '9999-99-99', to = '0000-00-00', dupCount = 0;
  for (const r of p.rows) {
    const k = `${r.type}:${r.category.toLowerCase()}`;
    if (!known.has(k) && !newMap.has(k)) newMap.set(k, { name: r.category, type: r.type });
    if (r.date < from) from = r.date;
    if (r.date > to) to = r.date;
    if (hashes.has(r.hash)) dupCount++;
  }
  return { rows: p.rows, bad: p.bad, from, to, newCats: [...newMap.values()], dupCount };
}

export async function runImport(rows: ImportRow[], mode: 'merge' | 'replace') {
  return db.transaction('rw', db.transactions, db.categories, async () => {
    if (mode === 'replace') await db.transactions.toCollection().modify({ deleted: true });
    const cats = (await db.categories.toArray()).filter((c) => !c.deleted);
    const map = new Map(cats.map((c) => [`${c.type}:${c.name.toLowerCase()}`, c.id]));
    const order = {
      expense: Math.max(-1, ...cats.filter((c) => c.type === 'expense').map((c) => c.order)) + 1,
      income: Math.max(-1, ...cats.filter((c) => c.type === 'income').map((c) => c.order)) + 1,
    };
    const usedColors = {
      expense: new Set(cats.filter((c) => c.type === 'expense').map((c) => c.color)),
      income: new Set(cats.filter((c) => c.type === 'income').map((c) => c.color)),
    };
    const existing = new Set<string>(
      mode === 'merge' ? ((await db.transactions.toArray()).filter((t) => !t.deleted).map((t) => t.importHash).filter(Boolean) as string[]) : [],
    );
    const newCats: Category[] = [];
    const add: Tx[] = [];
    let skipped = 0;
    const now = Date.now();
    rows.forEach((r, i) => {
      const key = `${r.type}:${r.category.toLowerCase()}`;
      let id = map.get(key);
      if (!id) {
        id = uid(); map.set(key, id);
        const color = freeColor(usedColors[r.type]);
        usedColors[r.type].add(color);
        newCats.push({ id, name: r.category, type: r.type, icon: guessIcon(r.category, r.type),
          color, isHidden: false, order: order[r.type]++ });
      }
      if (existing.has(r.hash)) { skipped++; return; }
      existing.add(r.hash);
      add.push({ id: uid(), type: r.type, amount: r.amount, categoryId: id, note: r.note, date: r.date, createdAt: now + i, importHash: r.hash });
    });
    if (newCats.length) await db.categories.bulkAdd(newCats);
    await db.transactions.bulkAdd(add);
    return { added: add.length, skipped, newCats: newCats.length };
  });
}

/* ---------- Экспорт / восстановление ---------- */
export async function buildBackupJson(): Promise<string> {
  const [transactions, categories, settings] = await Promise.all([
    db.transactions.filter((t) => !t.deleted).toArray(),
    db.categories.orderBy('order').filter((c) => !c.deleted).toArray(),
    db.settings.filter((s) => s.key === 'theme').toArray(),
  ]);
  return JSON.stringify({ app: 'saldo', version: 1, exportedAt: new Date().toISOString(), currency: 'EUR', settings, categories, transactions }, null, 1);
}

export function inspectBackup(text: string): { tx: number; cats: number } {
  const j = JSON.parse(text);
  if (!j || !Array.isArray(j.transactions) || !Array.isArray(j.categories)) throw new Error('bad');
  return { tx: j.transactions.length, cats: j.categories.length };
}

export async function restoreBackup(text: string) {
  const j = JSON.parse(text);
  inspectBackup(text);
  await db.transaction('rw', db.transactions, db.categories, db.settings, async () => {
    await db.transactions.toCollection().modify({ deleted: true });
    await db.categories.toCollection().modify({ deleted: true });
    const now = Date.now() + 1;
    await db.categories.bulkPut((j.categories as Category[]).map((c) => ({ ...c, deleted: false, updatedAt: now })));
    await db.transactions.bulkPut((j.transactions as Tx[]).map((t) => ({ ...t, deleted: false, updatedAt: now })));
    if (Array.isArray(j.settings)) await db.settings.bulkPut(j.settings.filter((s: { key: string }) => s.key === 'theme'));
  });
}

const q = (s: string) => `"${s.replace(/"/g, '""')}"`;
export async function buildCsv(): Promise<string> {
  const [txs, cats] = await Promise.all([db.transactions.filter((t) => !t.deleted).toArray(), db.categories.toArray()]);
  const name = new Map(cats.map((c) => [c.id, c.name]));
  txs.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.createdAt - b.createdAt));
  const lines = ['date;account;category;amount;currency;converted amount;currency;description'];
  for (const t of txs) {
    const [y, m, d] = t.date.split('-');
    const v = (t.type === 'expense' ? -t.amount : t.amount).toFixed(2);
    lines.push([`${d}.${m}.${y}`, 'Наличные', name.get(t.categoryId) ?? 'Разное', v, 'EUR', v, 'EUR', q(t.note)].join(';'));
  }
  return '\uFEFF' + lines.join('\r\n') + '\r\n';
}

/** На iPhone открывает системное меню «Поделиться» (Сохранить в Файлы); иначе — обычное скачивание. */
export async function saveFile(name: string, mime: string, content: string) {
  const blob = new Blob([content], { type: mime });
  const file = new File([blob], name, { type: mime });
  const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
  if (nav.canShare?.({ files: [file] })) {
    try { await nav.share({ files: [file], title: name }); return; }
    catch (e) { if ((e as Error)?.name === 'AbortError') return; }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}
