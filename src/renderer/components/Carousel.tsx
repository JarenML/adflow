import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { cx } from './ui';

/**
 * The scenes in one row that scrolls sideways (owner's decision, Dec 2026: smaller images, as a
 * carousel). Arrows move a screenful; the shadows at the edges say there is more on that side.
 * Cards are `shrink-0 snap-start` with a fixed width and `data-scene` so `focus` can find them.
 * `fade` is the background the edge shadows blend into: `from-bg` on the page, `from-panel` in a card.
 */
export function Carousel({ children, count, focus, fade = 'from-bg' }: { children: ReactNode; count: number; focus?: string; fade?: 'from-bg' | 'from-panel' }) {
  const ref = useRef<HTMLDivElement>(null);
  const [edges, setEdges] = useState({ prev: false, next: false });
  const measure = () => {
    const el = ref.current;
    if (!el) return;
    setEdges({ prev: el.scrollLeft > 4, next: el.scrollLeft + el.clientWidth < el.scrollWidth - 4 });
  };
  useEffect(() => {
    measure();
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [count]);
  // The scene the chat is about comes into view.
  useEffect(() => {
    if (focus) ref.current?.querySelector(`[data-scene="${focus}"]`)?.scrollIntoView({ behavior: 'smooth', inline: 'nearest', block: 'nearest' });
  }, [focus]);
  const move = (dir: 1 | -1) => ref.current?.scrollBy({ left: dir * ref.current.clientWidth * 0.85, behavior: 'smooth' });
  const arrow = (dir: 1 | -1) => {
    const on = dir === 1 ? edges.next : edges.prev;
    const Icon = dir === 1 ? ChevronRight : ChevronLeft;
    return (
      <button
        type="button"
        onClick={() => move(dir)}
        aria-label={dir === 1 ? 'Ver las escenas siguientes' : 'Ver las escenas anteriores'}
        className={cx(
          'no-drag absolute top-1/2 z-10 grid size-9 -translate-y-1/2 place-items-center rounded-full border border-line-2 bg-panel/95 text-ink shadow-lg backdrop-blur-sm transition-opacity hover:bg-panel-2',
          dir === 1 ? 'right-2' : 'left-2',
          on ? 'opacity-100' : 'pointer-events-none opacity-0',
        )}
      >
        <Icon className="size-4" />
      </button>
    );
  };
  return (
    <div className="relative">
      <div
        ref={ref}
        onScroll={measure}
        tabIndex={0}
        aria-label="Escenas"
        onKeyDown={(e) => {
          if (e.key === 'ArrowRight') move(1);
          if (e.key === 'ArrowLeft') move(-1);
        }}
        className="flex snap-x snap-mandatory scroll-px-1 items-start gap-3 overflow-x-auto px-1 pb-3 pt-1 outline-none"
      >
        {children}
      </div>
      <div className={cx('pointer-events-none absolute inset-y-0 left-0 w-12 bg-gradient-to-r to-transparent transition-opacity', fade, edges.prev ? 'opacity-100' : 'opacity-0')} />
      <div className={cx('pointer-events-none absolute inset-y-0 right-0 w-12 bg-gradient-to-l to-transparent transition-opacity', fade, edges.next ? 'opacity-100' : 'opacity-0')} />
      {arrow(-1)}
      {arrow(1)}
    </div>
  );
}
