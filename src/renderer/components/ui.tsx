import { useEffect, useLayoutEffect, useRef, useState, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { CheckCircle2, Circle, Loader2, X } from 'lucide-react';
import type { StepStatus, TeamProgress, TeamStatus } from '@shared/types';
import { describeProgress, TEAM_STATUS_LABEL } from '@shared/progress';

export function cx(...c: (string | false | null | undefined)[]): string {
  return c.filter(Boolean).join(' ');
}

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger';

export function Button({
  variant = 'secondary',
  size = 'md',
  loading,
  icon,
  children,
  className,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: 'sm' | 'md' | 'lg'; loading?: boolean; icon?: ReactNode }) {
  const styles: Record<Variant, string> = {
    primary: 'brand-gradient text-white shadow-[0_8px_24px_-8px_rgba(124,92,255,0.7)] hover:brightness-110',
    secondary: 'bg-panel-2 text-ink border border-line-2 hover:border-faint hover:bg-[#171b25]',
    ghost: 'text-mute hover:text-ink hover:bg-panel-2',
    danger: 'bg-bad/10 text-bad border border-bad/30 hover:bg-bad/20',
  };
  const sizes = { sm: 'h-8 px-3 text-xs gap-1.5', md: 'h-9 px-3.5 text-sm gap-2', lg: 'h-11 px-5 text-sm gap-2' };
  return (
    <button
      className={cx(
        'no-drag inline-flex shrink-0 items-center justify-center whitespace-nowrap rounded-lg font-medium transition-all disabled:opacity-40 disabled:pointer-events-none',
        styles[variant],
        sizes[size],
        className,
      )}
      {...rest}
      disabled={loading || rest.disabled}
    >
      {loading ? <Loader2 className="size-4 animate-spin" /> : icon}
      {children}
    </button>
  );
}

/**
 * A tooltip on hover or keyboard focus, drawn in <body> (fixed position) so no scrolling container
 * clips it. Above the trigger by default; below when there is no room. Stays inside the window.
 */
export function Tooltip({ content, children, className, width = 280 }: { content: ReactNode; children: ReactNode; className?: string; width?: number }) {
  const ref = useRef<HTMLSpanElement>(null);
  const tip = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null);

  useLayoutEffect(() => {
    if (!open || !ref.current || !tip.current) return;
    const r = ref.current.getBoundingClientRect();
    const t = tip.current.getBoundingClientRect();
    const above = r.top - t.height - 8;
    const top = above > 8 ? above : r.bottom + 8;
    const left = Math.min(window.innerWidth - t.width - 8, Math.max(8, r.left + r.width / 2 - t.width / 2));
    setPos({ top, left });
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const close = () => setOpen(false);
    window.addEventListener('scroll', close, true);
    return () => window.removeEventListener('scroll', close, true);
  }, [open]);

  if (!content) return <>{children}</>;
  return (
    <span
      ref={ref}
      className={cx('inline-flex', className)}
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => {
        setOpen(false);
        setPos(null);
      }}
      onFocus={() => setOpen(true)}
      onBlur={() => {
        setOpen(false);
        setPos(null);
      }}
    >
      {children}
      {open &&
        createPortal(
          <div
            ref={tip}
            role="tooltip"
            className="pointer-events-none fixed z-[60] rounded-lg border border-line-2 bg-[#0a0c11] px-3 py-2 text-[11.5px] font-normal leading-relaxed text-mute shadow-xl"
            style={{ maxWidth: width, top: pos?.top ?? -9999, left: pos?.left ?? -9999, opacity: pos ? 1 : 0, transition: 'opacity 120ms' }}
          >
            {content}
          </div>,
          document.body,
        )}
    </span>
  );
}

/**
 * A centered dialog drawn in <body>: closes with Esc, the X or a click outside. The content scrolls
 * when it is taller than the window.
 */
export function Modal({
  title,
  subtitle,
  icon,
  onClose,
  children,
  footer,
  maxWidth = 1040,
}: {
  title: string;
  subtitle?: ReactNode;
  icon?: ReactNode;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
  maxWidth?: number;
}) {
  useEffect(() => {
    // Only the topmost dialog closes, so a modal opened inside another does not take its parent with it.
    const onKey = (e: KeyboardEvent) => {
      const dialogs = document.querySelectorAll('[role="dialog"]');
      if (e.key === 'Escape' && dialogs[dialogs.length - 1]?.getAttribute('aria-label') === title) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose, title]);
  return createPortal(
    <div className="no-drag fixed inset-0 z-50 grid place-items-center bg-black/70 p-6 backdrop-blur-sm" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="flex max-h-[calc(100vh-3rem)] w-full flex-col overflow-hidden rounded-2xl border border-line-2 bg-panel shadow-2xl"
        style={{ maxWidth }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 border-b border-line px-5 py-4">
          <div className="flex min-w-0 items-start gap-3">
            {icon && <span className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-lg bg-panel-2 text-mute">{icon}</span>}
            <div className="min-w-0">
              <h3 className="text-[15px] font-semibold text-ink">{title}</h3>
              {subtitle && <p className="mt-0.5 text-[12.5px] leading-snug text-mute">{subtitle}</p>}
            </div>
          </div>
          <button className="grid size-8 shrink-0 place-items-center rounded-lg text-mute hover:bg-panel-2 hover:text-ink" onClick={onClose} aria-label="Cerrar">
            <X className="size-4" />
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto p-5">{children}</div>
        {footer && <div className="border-t border-line px-5 py-3">{footer}</div>}
      </div>
    </div>,
    document.body,
  );
}

export function Card({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cx('rounded-2xl border border-line bg-panel', className)}>{children}</div>;
}

export function SectionTitle({ title, hint, right }: { title: string; hint?: string; right?: ReactNode }) {
  return (
    // The title keeps a readable width: when the actions on the right don't fit beside it, they wrap
    // below instead of squeezing the text into a narrow column.
    <div className="mb-4 flex flex-wrap items-end justify-between gap-x-4 gap-y-3">
      <div className="min-w-[260px] flex-1">
        <h3 className="text-[15px] font-semibold text-ink">{title}</h3>
        {hint && <p className="mt-0.5 text-[13px] leading-relaxed text-mute">{hint}</p>}
      </div>
      {right && <div className="flex shrink-0 flex-wrap items-center gap-2">{right}</div>}
    </div>
  );
}

export const STATUS_LABEL: Record<StepStatus, string> = {
  locked: 'Bloqueado',
  ready: 'Listo para empezar',
  working: 'Trabajando',
  review: 'Requiere tu revisión',
  approved: 'Aprobado',
  error: 'Requiere atención',
};

const STATUS_STYLE: Record<StepStatus, string> = {
  locked: 'text-faint bg-white/[0.03] border-line',
  ready: 'text-ink bg-white/[0.04] border-line-2',
  working: 'text-brand-2 bg-brand-2/10 border-brand-2/30',
  review: 'text-warn bg-warn/10 border-warn/30',
  approved: 'text-ok bg-ok/10 border-ok/30',
  error: 'text-bad bg-bad/10 border-bad/30',
};

export function StatusPill({ status, label }: { status: StepStatus; label?: string }) {
  return (
    <span className={cx('inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium', STATUS_STYLE[status])}>
      <span className={cx('size-1.5 rounded-full bg-current', status === 'working' && 'animate-pulse')} />
      {label ?? STATUS_LABEL[status]}
    </span>
  );
}

export function Tag({ children, tone = 'default' }: { children: ReactNode; tone?: 'default' | 'brand' | 'ok' | 'warn' | 'bad' | 'cyan' }) {
  const tones = {
    default: 'text-mute bg-white/[0.04] border-line-2',
    brand: 'text-[#b6a5ff] bg-brand/10 border-brand/30',
    cyan: 'text-brand-2 bg-brand-2/10 border-brand-2/30',
    ok: 'text-ok bg-ok/10 border-ok/30',
    warn: 'text-warn bg-warn/10 border-warn/30',
    bad: 'text-bad bg-bad/10 border-bad/30',
  };
  return <span className={cx('inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[11px] font-medium', tones[tone])}>{children}</span>;
}

export function Empty({ icon, title, hint, action }: { icon: ReactNode; title: string; hint?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-line-2 px-6 py-14 text-center">
      <div className="mb-4 grid size-12 place-items-center rounded-xl bg-panel-2 text-mute">{icon}</div>
      <p className="text-sm font-medium text-ink">{title}</p>
      {hint && <p className="mt-1 max-w-md text-[13px] text-mute">{hint}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="text-[12px] font-medium text-mute">{label}</span>
      <div className="mt-1.5">{children}</div>
      {hint && <span className="mt-1 block text-[11px] text-faint">{hint}</span>}
    </label>
  );
}

export const inputCls =
  'no-drag w-full rounded-lg border border-line-2 bg-[#0a0c11] px-3 py-2 text-sm text-ink placeholder:text-faint outline-none focus:border-brand/60 focus:ring-2 focus:ring-brand/20';

export function Select({ value, onChange, options, disabled }: { value: string; onChange: (v: string) => void; options: { value: string; label: string; disabled?: boolean }[]; disabled?: boolean }) {
  return (
    <select className={cx(inputCls, 'appearance-none pr-8')} value={value} disabled={disabled} onChange={(e) => onChange(e.target.value)}>
      {options.map((o) => (
        <option key={o.value} value={o.value} disabled={o.disabled}>
          {o.label}
        </option>
      ))}
    </select>
  );
}

export function Logo({ size = 28 }: { size?: number }) {
  return (
    // Logo «Flujo»: an A crossed by a flowing line (same drawing as build/icon.svg).
    <svg width={size} height={size} viewBox="0 0 120 120" aria-hidden>
      <defs>
        <linearGradient id="adflow-flow" x1="0" y1="1" x2="1" y2="0">
          <stop offset="0" stopColor="#22d3ee" />
          <stop offset="1" stopColor="#7c5cff" />
        </linearGradient>
      </defs>
      <path d="M22 100 L60 20 L98 100" fill="none" stroke="currentColor" strokeWidth="11" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M10 76 C 40 58, 72 88, 108 62" fill="none" stroke="url(#adflow-flow)" strokeWidth="9" strokeLinecap="round" />
    </svg>
  );
}

export function formatDate(iso?: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  return d.toLocaleString('es-PE', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
}

/** Next to every refresh button: when what is shown was last read. Nothing until the first time. */
export function Updated({ at }: { at?: string | number }) {
  if (!at) return null;
  const iso = new Date(at).toISOString();
  return <time dateTime={iso} className="whitespace-nowrap text-[11.5px] text-faint">Actualizado: {formatDate(iso)}</time>;
}

const TEAM_STYLE: Record<TeamStatus, string> = {
  pendiente: 'text-mute bg-white/[0.04] border-line-2',
  en_produccion: 'text-brand-2 bg-brand-2/10 border-brand-2/30',
  terminado: 'text-[#b6a5ff] bg-brand/10 border-brand/30',
  publicado: 'text-ok bg-ok/10 border-ok/30',
};

/** One of the four team statuses, optionally with the step ("En proceso · Imágenes"). */
export function TeamStatusPill({ progress, status, extra }: { progress?: TeamProgress; status?: TeamStatus; extra?: string }) {
  const s = progress?.status ?? status ?? 'pendiente';
  const label = progress ? describeProgress(progress) : TEAM_STATUS_LABEL[s];
  return (
    <span className={cx('inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-0.5 text-[11px] font-medium', TEAM_STYLE[s])}>
      {s === 'publicado' ? <CheckCircle2 className="size-3" /> : s === 'pendiente' ? <Circle className="size-3" /> : <span className={cx('size-1.5 rounded-full bg-current', s === 'en_produccion' && 'animate-pulse')} />}
      {label}
      {extra && <span className="opacity-70">· {extra}</span>}
      {progress?.waitingForYou && <span className="ml-0.5 size-1.5 rounded-full bg-warn" title="Requiere tu revisión" />}
      {progress?.error && <span className="ml-0.5 size-1.5 rounded-full bg-bad" title="Requiere atención" />}
    </span>
  );
}
