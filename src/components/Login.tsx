import { useState } from 'react';
import { supabase } from '../sync';
import { Btn } from './ui';

export function Login() {
  const [email, setEmail] = useState('');
  const [pw, setPw] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabase) return;
    setBusy(true); setErr(null);
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password: pw });
    setBusy(false);
    if (error) {
      setErr(/invalid/i.test(error.message) ? 'Неверная почта или пароль.'
        : /fetch|network/i.test(error.message) ? 'Нет подключения к интернету.' : error.message);
    }
  };

  return (
    <div className="mx-auto min-h-[100dvh] max-w-[460px]">
      <header className="rounded-b-[28px] bg-head px-6 pb-10 text-headfg shadow-sm" style={{ paddingTop: 'calc(env(safe-area-inset-top) + 56px)' }}>
        <h1 className="text-4xl font-bold tracking-tight">MoneyDay</h1>
        <p className="mt-2 text-headfg/70">Общий учёт доходов и расходов для семьи.</p>
      </header>
      <form onSubmit={submit} className="space-y-3 p-6">
        <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Почта" autoComplete="username"
          autoCapitalize="none" autoCorrect="off" required className="h-14 w-full rounded-2xl bg-surface px-4 outline-none" />
        <input type="password" value={pw} onChange={(e) => setPw(e.target.value)} placeholder="Пароль" autoComplete="current-password"
          required className="h-14 w-full rounded-2xl bg-surface px-4 outline-none" />
        {err && <p className="rounded-2xl bg-coral/10 p-3 text-sm font-medium text-coral">{err}</p>}
        <Btn tone="ink" type="submit" disabled={busy || !email || !pw} className="h-14">{busy ? 'Входим…' : 'Войти'}</Btn>
        <p className="pt-2 text-center text-sm text-muted">Аккаунты создаёт владелец в панели Supabase. Регистрации в приложении нет.</p>
      </form>
    </div>
  );
}
