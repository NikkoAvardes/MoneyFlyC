import { useEffect, useRef, useState } from 'react';
import { Download, FileJson, FileSpreadsheet, Upload } from 'lucide-react';
import { buildBackupJson, buildCsv, inspectBackup, makePlan, parseMonefy, restoreBackup, runImport, saveFile, type Plan } from '../csv';
import { CLOUD_ENABLED } from '../config';
import { signOut, syncNow, useSyncState } from '../sync';
import { fmtDate, todayStr } from '../utils';
import { Btn, Confirm, Screen } from './ui';

type Pending =
  | { kind: 'csv'; name: string; plan: Plan }
  | { kind: 'json'; name: string; text: string; tx: number; cats: number };

export function DataScreen({ txCount, catCount, email, onBack }: { txCount: number; catCount: number; email?: string; onBack: () => void }) {
  const sync = useSyncState();
  const syncText = sync.status === 'syncing' ? 'Идёт синхронизация…'
    : sync.status === 'error' ? (sync.error ?? 'Ошибка синхронизации.')
    : sync.status === 'offline' ? 'Нет связи. Изменения сохранены на телефоне и уйдут в облако позже.'
    : sync.last ? `Последняя синхронизация: ${new Date(sync.last).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' })}` : 'Ещё не синхронизировано.';
  const fileRef = useRef<HTMLInputElement>(null);
  const [pending, setPending] = useState<Pending | null>(null);
  const [mode, setMode] = useState<'merge' | 'replace'>('merge');
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [sure, setSure] = useState(false);
  const [busy, setBusy] = useState(false);
  const [persisted, setPersisted] = useState<boolean | null>(null);

  useEffect(() => { navigator.storage?.persisted?.().then(setPersisted).catch(() => setPersisted(null)); }, []);

  const onFile = async (f: File | undefined) => {
    if (!f) return;
    setMsg(null); setPending(null);
    try {
      const text = await f.text();
      if (text.trim().startsWith('{')) {
        const info = inspectBackup(text);
        setPending({ kind: 'json', name: f.name, text, tx: info.tx, cats: info.cats });
        return;
      }
      const parsed = parseMonefy(text);
      if (!parsed) throw new Error('format');
      if (parsed.rows.length === 0) throw new Error('empty');
      setPending({ kind: 'csv', name: f.name, plan: await makePlan(parsed) });
      setMode('merge');
    } catch (e) {
      const m = (e as Error).message;
      setMsg({ ok: false, text: m === 'empty' ? 'В файле не найдено ни одной операции.' : 'Не удалось прочитать файл. Нужен CSV из Monefy (разделитель «;») или резервная копия .json из этого приложения.' });
    } finally {
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const run = async () => {
    if (!pending) return;
    setBusy(true); setSure(false);
    try {
      if (pending.kind === 'json') {
        await restoreBackup(pending.text);
        setMsg({ ok: true, text: `Восстановлено: операций ${pending.tx}, категорий ${pending.cats}.` });
      } else {
        const r = await runImport(pending.plan.rows, mode);
        setMsg({ ok: true, text: `Добавлено операций: ${r.added}. Пропущено дубликатов: ${r.skipped}. Новых категорий: ${r.newCats}.` });
      }
      setPending(null);
    } catch {
      setMsg({ ok: false, text: 'Импорт не удался. Данные не изменены.' });
    } finally { setBusy(false); }
  };

  const plan = pending?.kind === 'csv' ? pending.plan : null;
  const willAdd = plan ? (mode === 'merge' ? plan.rows.length - plan.dupCount : plan.rows.length) : 0;
  const destructive = pending?.kind === 'json' || mode === 'replace';
  const stamp = todayStr();

  const exp = (fn: () => Promise<void>) => async () => {
    try { await fn(); } catch { setMsg({ ok: false, text: 'Не удалось сохранить файл.' }); }
  };

  return (
    <Screen title="Импорт и экспорт" onBack={onBack}>
      {msg && (
        <div className={`rounded-2xl p-4 text-sm font-medium ${msg.ok ? 'bg-emerald/10 text-emerald' : 'bg-coral/10 text-coral'}`}>{msg.text}</div>
      )}

      <section className="space-y-3 rounded-3xl bg-surface p-4">
        <h3 className="text-lg font-bold">Облачная синхронизация</h3>
        {CLOUD_ENABLED ? (
          <>
            <p className="text-sm text-muted">Аккаунт: <b className="text-ink">{email ?? 'вы вошли'}</b></p>
            <p className={`text-sm ${sync.status === 'error' ? 'font-medium text-coral' : 'text-muted'}`}>{syncText}</p>
            <Btn tone="ink" disabled={sync.status === 'syncing'} onClick={() => syncNow()}>Синхронизировать сейчас</Btn>
            <Btn onClick={() => signOut()}>Выйти из аккаунта</Btn>
          </>
        ) : (
          <p className="text-sm text-muted">Облако не подключено: данные хранятся только на этом устройстве.</p>
        )}
      </section>

      <section className="space-y-3 rounded-3xl bg-surface p-4">
        <h3 className="text-lg font-bold">Загрузить данные</h3>
        <p className="text-sm text-muted">Файл monefy.csv из Monefy или резервная копия .json из этого приложения. Счета при импорте игнорируются: всё идёт в общий баланс.</p>
        <input ref={fileRef} type="file" accept=".csv,.json,.txt,text/csv,application/json,text/plain" className="hidden"
          onChange={(e) => onFile(e.target.files?.[0])} />
        <Btn tone="ink" onClick={() => fileRef.current?.click()} className="flex items-center justify-center gap-2"><Upload size={19} />Выбрать файл</Btn>
      </section>

      {pending && (
        <section className="space-y-3 rounded-3xl bg-surface p-4">
          <h3 className="break-all text-lg font-bold">{pending.name}</h3>
          {plan ? (
            <>
              <dl className="grid grid-cols-2 gap-2 text-sm">
                <div className="rounded-2xl bg-bg p-3"><dt className="text-muted">Распознано строк</dt><dd className="tabular text-xl font-bold">{plan.rows.length}</dd></div>
                <div className="rounded-2xl bg-bg p-3"><dt className="text-muted">Пропущено строк</dt><dd className="tabular text-xl font-bold">{plan.bad}</dd></div>
                <div className="col-span-2 rounded-2xl bg-bg p-3"><dt className="text-muted">Период в файле</dt><dd className="font-semibold">{fmtDate(plan.from)} — {fmtDate(plan.to)}</dd></div>
                <div className="col-span-2 rounded-2xl bg-bg p-3"><dt className="text-muted">Уже есть в базе (дубликаты)</dt><dd className="tabular font-semibold">{plan.dupCount}</dd></div>
              </dl>
              <div>
                <p className="mb-1.5 text-sm font-semibold text-muted">Новые категории: {plan.newCats.length}</p>
                {plan.newCats.length > 0 ? (
                  <div className="flex flex-wrap gap-1.5">
                    {plan.newCats.map((c) => (
                      <span key={c.type + c.name} className={`rounded-full px-3 py-1 text-sm font-medium ${c.type === 'expense' ? 'bg-coral/10 text-coral' : 'bg-emerald/10 text-emerald'}`}>{c.name}</span>
                    ))}
                  </div>
                ) : <p className="text-sm text-muted">Все категории из файла уже есть.</p>}
              </div>
              <div className="space-y-2">
                {([['merge', 'Добавить только новые', 'Дубликаты будут пропущены'], ['replace', 'Очистить операции и загрузить заново', CLOUD_ENABLED ? 'Все текущие операции будут удалены, в том числе у второго пользователя' : 'Все текущие операции будут удалены']] as const).map(([v, t, d]) => (
                  <label key={v} className={`flex cursor-pointer items-start gap-3 rounded-2xl p-3 ${mode === v ? 'bg-bg ring-2 ring-ink' : 'bg-bg'}`}>
                    <input type="radio" name="mode" checked={mode === v} onChange={() => setMode(v)} className="mt-1 h-4 w-4 accent-[#0E1726]" />
                    <span><span className="block font-semibold">{t}</span><span className="text-sm text-muted">{d}</span></span>
                  </label>
                ))}
              </div>
              <Btn tone={mode === 'replace' ? 'coral' : 'ink'} disabled={busy} onClick={() => (destructive ? setSure(true) : run())}>
                {mode === 'replace' ? `Заменить данными: ${willAdd}` : `Импортировать: ${willAdd}`}
              </Btn>
            </>
          ) : pending.kind === 'json' ? (
            <>
              <p className="text-sm text-muted">В копии: операций {pending.tx}, категорий {pending.cats}. Восстановление заменит все текущие данные.</p>
              <Btn tone="coral" disabled={busy} onClick={() => setSure(true)}>Восстановить из копии</Btn>
            </>
          ) : null}
          <Btn onClick={() => setPending(null)}>Отмена</Btn>
        </section>
      )}

      <section className="space-y-3 rounded-3xl bg-surface p-4">
        <h3 className="text-lg font-bold">Резервная копия</h3>
        <p className="text-sm text-muted">На iPhone откроется меню «Поделиться»: выберите «Сохранить в Файлы» или отправьте файл себе.</p>
        <Btn tone="ink" className="flex items-center justify-center gap-2"
          onClick={exp(async () => saveFile(`saldo-backup-${stamp}.json`, 'application/json', await buildBackupJson()))}>
          <FileJson size={19} />Полная копия (.json)
        </Btn>
        <Btn className="flex items-center justify-center gap-2"
          onClick={exp(async () => saveFile(`saldo-export-${stamp}.csv`, 'text/csv', await buildCsv()))}>
          <FileSpreadsheet size={19} />Таблица (.csv, формат Monefy)
        </Btn>
      </section>

      <section className="space-y-2 rounded-3xl bg-surface p-4 text-sm">
        <h3 className="text-lg font-bold">Хранилище</h3>
        <p className="text-muted">Операций: {txCount}, категорий: {catCount}. {CLOUD_ENABLED ? 'Копия хранится на этом устройстве и синхронизируется с облаком.' : 'Данные лежат только в браузере этого устройства.'}</p>
        <p className={persisted ? 'font-medium text-emerald' : 'text-muted'}>
          {persisted === null ? 'Статус защиты от очистки неизвестен.' : persisted ? 'Постоянное хранилище включено: iOS не удалит данные при нехватке памяти.' : 'Постоянное хранилище не подтверждено. Установите приложение на экран «Домой» и делайте резервные копии.'}
        </p>
        {persisted === false && (
          <button className="flex items-center gap-2 font-semibold underline" onClick={async () => setPersisted(await navigator.storage.persist())}>
            <Download size={16} />Запросить ещё раз
          </button>
        )}
      </section>

      {sure && (
        <Confirm title="Заменить данные?" onClose={() => setSure(false)}>
          <p className="text-sm text-muted">{pending?.kind === 'json' ? 'Все текущие операции и категории будут заменены содержимым копии.' : 'Все текущие операции будут удалены и заменены данными из файла.'} Это нельзя отменить, сначала сделайте копию, если сомневаетесь.</p>
          <div className="flex gap-2"><Btn onClick={() => setSure(false)}>Отмена</Btn><Btn tone="coral" onClick={run}>Заменить</Btn></div>
        </Confirm>
      )}
    </Screen>
  );
}
