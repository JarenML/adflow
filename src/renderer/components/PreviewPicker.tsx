import { Fragment, useState } from 'react';
import { Check, Clapperboard, Code2, Image, Info } from 'lucide-react';
import type { StyleUse } from '@shared/visualStyles';
import { Button, Modal, cx } from './ui';

export interface PreviewItem {
  id: string;
  label: string;
  /** One short line under the name. */
  text?: string;
  /** The longer explanation, shown by the card's «i» button with the enlarged preview. */
  detail?: string;
  /** A looping sample; without one the card shows a colour poster with the name. */
  video?: string;
  /** What choosing it uses: tags on the card, explained in the enlarged preview. */
  uses?: StyleUse[];
  /** Heading over the first item of each group (items come sorted by group); none if they are all in one. */
  group?: { label: string; hint: string };
}

const USE_LOOK = {
  images: { Icon: Image, cls: 'bg-brand/15 text-brand-2' },
  clips: { Icon: Clapperboard, cls: 'bg-warn/15 text-warn' },
  claude: { Icon: Code2, cls: 'bg-ok/15 text-ok' },
};
function UseTag({ use }: { use: StyleUse }) {
  const { Icon, cls } = USE_LOOK[use.id];
  return (
    <span className={cx('inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full px-1.5 py-0.5 text-[10.5px] font-medium leading-none', cls)}>
      <Icon className="size-3" aria-hidden="true" />{use.label}
    </span>
  );
}

/**
 * A choice shown by its look: one card per item, the preview first (playing), then the name and one short
 * line. The corner «i» opens the preview enlarged with the whole explanation, and «Usar este» to pick it from there.
 */
export function PreviewPicker({ items, value, onChange, label, min = 150 }: { items: PreviewItem[]; value?: string; onChange: (id: string) => void; label: string; min?: number }) {
  const [big, setBig] = useState<string | null>(null);
  const shown = items.find((i) => i.id === big);
  const grouped = new Set(items.map((i) => i.group?.label)).size > 1;
  return (
    <>
      <div role="radiogroup" aria-label={label} className="grid gap-3" style={{ gridTemplateColumns: `repeat(auto-fit, minmax(${min}px, 1fr))`, maxWidth: items.length * 250 }}>
        {items.map((it, n) => {
          const on = it.id === value;
          return (
            <Fragment key={it.id}>
            {grouped && it.group && it.group.label !== items[n - 1]?.group?.label && (
              <div className={cx('col-span-full', n > 0 && 'mt-3')}>
                <h4 className="text-[13px] font-semibold text-ink">{it.group.label}</h4>
                <p className="text-[12px] text-mute">{it.group.hint}</p>
              </div>
            )}
            <div className="group relative min-w-0">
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
                  {it.uses && <span className="mt-1.5 flex flex-wrap gap-1">{it.uses.map((u) => <UseTag key={u.id} use={u} />)}</span>}
                </span>
              </button>
              <button
                type="button"
                title="De qué trata"
                aria-label={`De qué trata: ${it.label}`}
                onClick={() => setBig(it.id)}
                className="absolute right-2 top-2 grid size-7 place-items-center rounded-full bg-black/55 text-white backdrop-blur transition-colors hover:bg-black/80"
              >
                <Info className="size-4" aria-hidden="true" />
              </button>
            </div>
            </Fragment>
          );
        })}
      </div>
      {shown && (
        <Modal
          title={shown.label}
          subtitle={shown.text}
          onClose={() => setBig(null)}
          maxWidth={440}
          footer={
            <Button variant="primary" onClick={() => { onChange(shown.id); setBig(null); }} disabled={value === shown.id}>
              {value === shown.id ? 'Es el elegido' : 'Usar este'}
            </Button>
          }
        >
          {shown.video && <video src={shown.video} autoPlay loop muted playsInline controls className="mx-auto h-[min(46vh,560px)] rounded-xl bg-black" />}
          {shown.uses && (
            <div className="mt-4">
              <h4 className="text-[12.5px] font-semibold text-ink">Qué usa en este video</h4>
              <ul className="mt-2 space-y-2">
                {shown.uses.map((u) => (
                  <li key={u.id} className="flex items-start gap-2 text-[12.5px] leading-relaxed text-mute"><UseTag use={u} /><span>{u.detail}</span></li>
                ))}
              </ul>
            </div>
          )}
          {shown.detail && <p className="mt-4 text-[13px] leading-relaxed text-mute">{shown.detail}</p>}
        </Modal>
      )}
    </>
  );
}
