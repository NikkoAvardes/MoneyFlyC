import { useEffect, useRef, type ReactNode } from 'react';
import { ChevronLeft } from 'lucide-react';

/* Счётчик блокировок: прокрутка страницы возвращается, только когда закрыты ВСЕ окна.
   (Раньше при закрытии вложенных окон в неверном порядке прокрутка могла остаться заблокированной.) */
let locks = 0;
function useScrollLock() {
  useEffect(() => {
    if (locks++ === 0) document.body.style.overflow = 'hidden';
    return () => { if (--locks === 0) document.body.style.overflow = ''; };
  }, []);
}

/** Нижняя шторка: закрывается свайпом вниз (когда содержимое прокручено в начало). */
export function Sheet({ onClose, children, z = 'z-50' }: { onClose: () => void; children: ReactNode; z?: string }) {
  useScrollLock();
  const panel = useRef<HTMLDivElement>(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  const dismiss = useRef(() => {});
  dismiss.current = () => {
    const el = panel.current;
    if (!el) return closeRef.current();
    el.style.transition = 'transform .22s ease-out';
    el.style.transform = 'translateY(100%)';
    window.setTimeout(() => closeRef.current(), 180);
  };

  useEffect(() => {
    const el = panel.current!;
    let sx = 0, sy = 0, dy = 0, t0 = 0, armed = false, drag = false;
    const start = (e: TouchEvent) => {
      const t = e.touches[0];
      sx = t.clientX; sy = t.clientY; dy = 0; t0 = Date.now(); drag = false;
      armed = el.scrollTop <= 0;
      el.style.transition = 'none';
    };
    const move = (e: TouchEvent) => {
      if (!armed) return;
      const t = e.touches[0];
      const ddy = t.clientY - sy, ddx = t.clientX - sx;
      if (!drag) {
        if (ddy > 8 && ddy > Math.abs(ddx) * 1.2 && el.scrollTop <= 0) drag = true;
        else { if (ddy < -8) armed = false; return; }
      }
      dy = Math.max(0, ddy);
      e.preventDefault();
      el.style.transform = `translateY(${dy}px)`;
    };
    const end = () => {
      if (!drag) return;
      drag = false;
      if (dy > 110 || dy / Math.max(Date.now() - t0, 1) > 0.6) dismiss.current();
      else { el.style.transition = 'transform .2s ease-out'; el.style.transform = ''; }
    };
    el.addEventListener('touchstart', start, { passive: true });
    el.addEventListener('touchmove', move, { passive: false });
    el.addEventListener('touchend', end);
    el.addEventListener('touchcancel', end);
    return () => {
      el.removeEventListener('touchstart', start);
      el.removeEventListener('touchmove', move);
      el.removeEventListener('touchend', end);
      el.removeEventListener('touchcancel', end);
      (document.activeElement as HTMLElement | null)?.blur?.();
    };
  }, []);

  return (
    <div className={`fixed inset-0 ${z}`}>
      <div className="anim-fade absolute inset-0 bg-black/50" onClick={() => dismiss.current()} />
      <div ref={panel} className="anim-up absolute inset-x-0 bottom-0 mx-auto max-h-[94dvh] w-full max-w-[460px] overflow-y-auto overscroll-contain rounded-t-[28px] bg-surface shadow-2xl"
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

/** Полноэкранный раздел: возвращается свайпом от левого края вправо, как в iOS. */
export function Screen({ title, onBack, children }: { title: string; onBack: () => void; children: ReactNode }) {
  useScrollLock();
  const root = useRef<HTMLDivElement>(null);
  const backRef = useRef(onBack);
  backRef.current = onBack;

  useEffect(() => {
    const el = root.current!;
    let sx = 0, sy = 0, dx = 0, t0 = 0, armed = false, drag = false;
    const start = (e: TouchEvent) => {
      const t = e.touches[0];
      sx = t.clientX; sy = t.clientY; dx = 0; t0 = Date.now(); drag = false;
      armed = sx <= 40; // жест начинается у левого края
      el.style.transition = 'none';
    };
    const move = (e: TouchEvent) => {
      if (!armed) return;
      const t = e.touches[0];
      const ddx = t.clientX - sx, ddy = t.clientY - sy;
      if (!drag) {
        if (ddx > 10 && ddx > Math.abs(ddy) * 1.2) drag = true;
        else { if (Math.abs(ddy) > 14) armed = false; return; }
      }
      dx = Math.max(0, ddx);
      e.preventDefault();
      el.style.transform = `translateX(${dx}px)`;
    };
    const end = () => {
      if (!drag) return;
      drag = false; armed = false;
      el.style.transition = 'transform .2s ease-out';
      if (dx > 110 || dx / Math.max(Date.now() - t0, 1) > 0.6) {
        el.style.transform = 'translateX(100%)';
        window.setTimeout(() => backRef.current(), 180);
      } else el.style.transform = '';
    };
    el.addEventListener('touchstart', start, { passive: true });
    el.addEventListener('touchmove', move, { passive: false });
    el.addEventListener('touchend', end);
    el.addEventListener('touchcancel', end);
    return () => {
      el.removeEventListener('touchstart', start);
      el.removeEventListener('touchmove', move);
      el.removeEventListener('touchend', end);
      el.removeEventListener('touchcancel', end);
    };
  }, []);

  return (
    <div ref={root} className="anim-slide fixed inset-0 z-40 overflow-y-auto overscroll-contain bg-bg">
      <div className="mx-auto min-h-full max-w-[460px]">
        <div className="sticky top-0 z-10 flex items-center gap-1 bg-head px-3 pb-3 text-headfg shadow-sm"
          style={{ paddingTop: 'calc(env(safe-area-inset-top) + 10px)' }}>
          <button onClick={onBack} aria-label="Назад" className="grid h-10 w-10 place-items-center rounded-full active:bg-headfg/10">
            <ChevronLeft size={26} />
          </button>
          <h2 className="text-xl font-bold">{title}</h2>
        </div>
        <div className="space-y-4 p-4" style={{ paddingBottom: 'calc(env(safe-area-inset-bottom) + 32px)' }}>{children}</div>
      </div>
    </div>
  );
}
