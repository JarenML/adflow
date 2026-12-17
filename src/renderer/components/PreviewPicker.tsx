import { useState } from 'react';
import { Check, Maximize2 } from 'lucide-react';
import { Button, Modal, cx } from './ui';

export interface PreviewItem {
  id: string;
  label: string;
  /** One short line under the name. */
  text?: string;
  /** The longer explanation, shown when the preview is enlarged. */
  detail?: string;
  /** A looping sample; without one the card shows a colour poster with the name. */
  video?: string;
}

/**
 * A choice shown by its look: one card per item, the preview first (playing), then the name and one short
 * line. The corner button enlarges the preview, with «Usar este» to pick it from there.
 */
export function PreviewPicker({ items, value, onChange, label, min = 150 }: { items: PreviewItem[]; value?: string; onChange: (id: string) => void; label: string; min?: number }) {
  const [big, setBig] = useState<string | null>(null);
  const shown = items.find((i) => i.id === big);
  return (
    <>
      <div role="radiogroup" aria-label={label} className="grid gap-3" style={{ gridTemplateColumns: `repeat(auto-fit, minmax(${min}px, 1fr))`, maxWidth: items.length * 250 }}>
        {items.map((it) => {
          const on = it.id === value;
          return (
            <div key={it.id} className="group relative min-w-0">
              <button
                type="button"
                role="radio"
                aria-checked={on}
                onClick={() => onChange(it.id)}
                className={cx(
                  'block w-full overflow-hidden rounded-xl border text-left transition-all',
                  on ? 'border-brand ring-2 ring-brand/40' : 'border-line hover:border-line-2 hover:-translate-y-0.5',
                )}
              >
                <span className="relative block aspect-[3/4] overflow-hidden bg-black">
                  {it.video ? (
                    <video src={it.video} autoPlay loop muted playsInline aria-hidden="true" className="size-full object-cover" />
                  ) : (
                    <span aria-hidden="true" className="brand-gradient grid size-full place-items-center px-3 text-center text-[17px] font-bold leading-tight text-white/90">
                      {it.label}
                    </span>
                  )}
                  {on && (
                    <span className="absolute left-2 top-2 grid size-6 place-items-center rounded-full bg-brand text-white shadow-lg" aria-hidden="true">
                      <Check className="size-3.5" />
                    </span>
                  )}
                </span>
                <span className={cx('block px-3 py-2.5', on ? 'bg-brand/[0.08]' : 'bg-panel-2/40')}>
                  <span className="block truncate text-[13px] font-semibold text-ink">{it.label}</span>
                  {it.text && <span className="mt-0.5 line-clamp-2 text-[11.5px] leading-snug text-mute">{it.text}</span>}
                </span>
              </button>
              {it.video && (
                <button
                  type="button"
                  title="Ver en grande"
                  aria-label={`Ver en grande: ${it.label}`}
                  onClick={() => setBig(it.id)}
                  className="absolute right-2 top-2 grid size-7 place-items-center rounded-lg bg-black/55 text-white opacity-0 backdrop-blur transition-opacity hover:bg-black/75 focus-visible:opacity-100 group-hover:opacity-100"
                >
                  <Maximize2 className="size-3.5" aria-hidden="true" />
                </button>
              )}
            </div>
          );
        })}
      </div>
      {shown?.video && (
        <Modal
          title={shown.label}
          subtitle={shown.detail ?? shown.text}
          onClose={() => setBig(null)}
          maxWidth={440}
          footer={
            <Button variant="primary" onClick={() => { onChange(shown.id); setBig(null); }} disabled={value === shown.id}>
              {value === shown.id ? 'Es el elegido' : 'Usar este'}
            </Button>
          }
        >
          <video src={shown.video} autoPlay loop muted playsInline controls className="mx-auto aspect-[9/16] h-[min(64vh,640px)] rounded-xl bg-black" />
        </Modal>
      )}
    </>
  );
}
