import { useEffect, type ReactNode } from 'react';
import { ChevronLeft } from 'lucide-react';

function useScrollLock() {
  useEffect(() => {
    const o = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = o; };
  }, []);
}

export function Sheet({ onClose, children, z = 'z-50' }: { onClose: () => void; children: ReactNode; z?: string }) {
  useScrollLock();
  return (
    <div className={`fixed inset-0 ${z}`}>
      <div className="anim-fade absolute inset-0 bg-black/50" onClick={onClose} />
      <div className="anim-up absolute inset-x-0 bottom-0 mx-auto max-h-[94dvh] w-full max-w-[460px] overflow-y-auto overscroll-contain rounded-t-[28px] bg-surface shadow-2xl"
        style={{ paddingBottom: 'max(env(safe-area-inset-bottom), 14px)' }}>
        <div className="mx-auto mt-2 h-1 w-9 rounded-full bg-line" />
        {children}
      </div>
    </div>
  );
}

export function Confirm({ title, children, onClose }: { title: string; children: ReactNode; onClose: () => void }) {
  useScrollLock();
  return (
    <div className="fixed inset-0 z-[60] grid place-items-center p-6">
      <div className="anim-fade absolute inset-0 bg-black/55" onClick={onClose} />
      <div className="anim-fade relative w-full max-w-[340px] space-y-3 rounded-3xl bg-surface p-5 shadow-2xl">
        <h3 className="text-lg font-bold">{title}</h3>
        {children}
      </div>
    </div>
  );
}

export function Btn({ tone = 'plain', className = '', ...p }: React.ButtonHTMLAttributes<HTMLButtonElement> & { tone?: 'plain' | 'ink' | 'coral' | 'emerald' | 'danger' }) {
  const tones = {
    plain: 'bg-bg text-ink', ink: 'bg-ink text-surface', coral: 'bg-coral text-white', emerald: 'bg-emerald text-white',
    danger: 'bg-coral/10 text-coral',
  };
  return <button {...p} className={`h-12 w-full rounded-2xl px-4 font-semibold transition active:scale-[.98] disabled:opacity-40 ${tones[tone]} ${className}`} />;
}

export function Segmented<T extends string>({ value, options, onChange }: {
  value: T; options: { value: T; label: string; color?: string }[]; onChange: (v: T) => void;
}) {
  return (
    <div className="flex rounded-2xl bg-bg p-1">
      {options.map((o) => {
        const on = o.value === value;
        return (
          <button key={o.value} onClick={() => onChange(o.value)}
            className={`h-10 flex-1 rounded-xl text-[15px] font-semibold transition ${on ? 'bg-surface shadow-sm' : 'text-muted'}`}
            style={on && o.color ? { color: o.color } : undefined}>
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

export function Screen({ title, onBack, children }: { title: string; onBack: () => void; children: ReactNode }) {
  useScrollLock();
  return (
    <div className="anim-slide fixed inset-0 z-40 overflow-y-auto overscroll-contain bg-bg">
      <div className="mx-auto min-h-full max-w-[460px]">
        <div className="sticky top-0 z-10 flex items-center gap-1 bg-head px-3 pb-3 text-white"
          style={{ paddingTop: 'calc(env(safe-area-inset-top) + 10px)' }}>
          <button onClick={onBack} aria-label="Назад" className="grid h-10 w-10 place-items-center rounded-full active:bg-white/10">
            <ChevronLeft size={26} />
          </button>
          <h2 className="text-xl font-bold">{title}</h2>
        </div>
        <div className="space-y-4 p-4" style={{ paddingBottom: 'calc(env(safe-area-inset-bottom) + 32px)' }}>{children}</div>
      </div>
    </div>
  );
}
