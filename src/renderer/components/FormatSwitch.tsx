// The 9:16 / 4:5 switch of the final video, shared by Render final and Entrega: the format on screen is
// clearly marked (tinted surface, brand ring and a filled shape) and the mark slides when it changes.
import { motion } from 'framer-motion';
import { cx } from './ui';

/** A tiny outline of the format's shape (9:16 tall, 4:5 almost square). */
export function FormatGlyph({ feed, active }: { feed: boolean; active: boolean }) {
  return (
    <span
      aria-hidden="true"
      className={cx('inline-block shrink-0 rounded-[2px] border-[1.5px] transition-colors', feed ? 'h-3 w-2.5' : 'h-3.5 w-2', active ? 'border-brand-2 bg-brand-2/25' : 'border-current opacity-60')}
    />
  );
}

/**
 * Both options measure the same and keep the same weight, so switching never changes the switch's
 * width. `id` keeps two switches on screen from sharing the animation. `feedMissing` greys out 4:5
 * (with why, on hover) when there is no 4:5 yet.
 */
export function FormatSwitch({
  id,
  feed,
  onChange,
  className,
  feedMissing,
}: {
  id: string;
  feed: boolean;
  onChange: (f: boolean) => void;
  className?: string;
  feedMissing?: string;
}) {
  return (
    <div className={cx('grid grid-cols-2 gap-1 rounded-lg border border-line-2 bg-panel-2/60 p-1', className)} role="radiogroup" aria-label="Formato">
      {[false, true].map((f) => {
        const on = feed === f;
        const off = f && Boolean(feedMissing);
        return (
          <button
            key={String(f)}
            type="button"
            role="radio"
            aria-checked={on}
            disabled={off}
            title={off ? feedMissing : f ? 'Formato para los feeds de Instagram, Facebook y LinkedIn' : 'Formato vertical para Reels y TikTok'}
            className={cx(
              'no-drag relative flex min-w-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-md px-2.5 py-1 font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-45',
              on ? 'text-ink' : 'text-mute hover:text-ink',
            )}
            onClick={() => onChange(f)}
          >
            {on && (
              <motion.span
                layoutId={`format-${id}`}
                className="absolute inset-0 rounded-md bg-brand/[0.14] ring-1 ring-inset ring-brand/40 shadow-[0_4px_14px_-8px_rgba(124,92,255,0.8)]"
                transition={{ type: 'spring', stiffness: 500, damping: 38 }}
                aria-hidden="true"
              />
            )}
            <span className="relative flex items-center gap-1.5">
              <FormatGlyph feed={f} active={on} />
              {f ? '4:5 · Feed' : '9:16 · Reels'}
            </span>
          </button>
        );
      })}
    </div>
  );
}
