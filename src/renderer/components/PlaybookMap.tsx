import { useState } from 'react';
import { ChevronRight, CircleAlert, Clapperboard, FileText, ListOrdered, Palette, ScrollText } from 'lucide-react';
import type { PlaybookOutline, PlaybookSection } from '@shared/types';
import { STYLE_GROUPS, VISUAL_STYLES } from '@shared/visualStyles';
import { looksLikeMarkdown, Markdown } from './Markdown';
import { PREVIEW } from './StyleChooser';
import { InfoButton } from './InfoButton';
import { Card, cx, Modal, SectionTitle, Tag } from './ui';

type View = 'general' | 'steps' | 'formats' | 'styles';
const VIEWS: { id: View; label: string; hint: string; Icon: typeof FileText }[] = [
  { id: 'general', label: 'Reglas generales', hint: 'Claude las recibe en todos los pasos de todos los videos.', Icon: ScrollText },
  { id: 'steps', label: 'Por paso', hint: 'Lo que cada paso recibe además de las reglas generales.', Icon: ListOrdered },
  { id: 'formats', label: 'Formatos', hint: 'Lo que cambia según el tipo de video. El Episodio usa solo las reglas de cada paso.', Icon: Clapperboard },
  { id: 'styles', label: 'Estilos', hint: 'Cómo se ve el video. Vienen con AdFlow; sirven para cualquier marca.', Icon: Palette },
];

/** Titles written (mostly) in capitals read better in sentence case; the note in brackets goes apart. */
function readable(title: string): { name: string; note?: string } {
  const m = /^(.*?)\s*\((.*)\)\s*$/.exec(title);
  const raw = (m ? m[1] : title).replace(/\.$/, '');
  const letters = raw.replace(/[^\p{L}]/gu, '');
  const upper = letters.replace(/[^\p{Lu}]/gu, '').length;
  // Short acronyms (IA, 3D) stay in capitals.
  const name = letters && upper / letters.length >= 0.7
    ? raw.toLocaleLowerCase('es').replace(/^\P{L}*\p{L}/u, (c) => c.toLocaleUpperCase('es')).replace(/\b(ia|2d|3d)\b/g, (c) => c.toUpperCase())
    : raw;
  return { name: name || 'Sin título', note: m?.[2] };
}
/** «paso1» → «Paso 1», «1-B» → «§1-B»: how the rules themselves cite each other. */
const cite = (id: string) => {
  const paso = /^paso(\d+)$/.exec(id);
  return paso ? `Paso ${paso[1]}` : id === 'intro' ? 'Inicio' : `§${id.replace('estilo:', '')}`;
};

interface Reading { group: string; sections: PlaybookSection[]; id: string }

function Row({ sec, onOpen }: { sec: PlaybookSection; onOpen: () => void }) {
  const { name, note } = readable(sec.title);
  return (
    <button
      type="button"
      disabled={!sec.found}
      onClick={onOpen}
      className={cx('no-drag group flex w-full min-w-0 items-center gap-3 rounded-lg px-3 py-2 text-left transition-colors', sec.found ? 'hover:bg-panel-2' : 'bg-bad/5')}
    >
      {!sec.found && <CircleAlert className="size-4 shrink-0 text-bad" aria-hidden="true" />}
      <span className="min-w-0 flex-1">
        <span className={cx('block truncate text-[13px] font-medium', sec.found ? 'text-ink' : 'text-bad')}>{sec.found ? name : `Falta ${cite(sec.id)} en el playbook`}</span>
        {sec.found && note && <span className="block truncate text-[11.5px] text-mute">{note}</span>}
      </span>
      {sec.found && <span className="shrink-0 text-[11px] tabular-nums text-faint">{cite(sec.id)}</span>}
      {sec.found && <ChevronRight className="size-4 shrink-0 text-faint transition-colors group-hover:text-ink" aria-hidden="true" />}
    </button>
  );
}

function Block({ id, label, hint, badge, sections, empty, onOpen }: { id: string; label: string; hint: string; badge?: number; sections: PlaybookSection[]; empty: string; onOpen: (id: string) => void }) {
  return (
    <section className="min-w-0 rounded-xl border border-line bg-panel-2/30">
      <header className="flex items-start gap-3 border-b border-line px-4 py-3">
        {badge !== undefined && <span className="grid size-6 shrink-0 place-items-center rounded-full bg-brand/15 text-[12px] font-semibold text-[#b6a5ff]" aria-hidden="true">{badge}</span>}
        <div className="min-w-0 flex-1">
          <h4 className="text-[13.5px] font-semibold text-ink">{label}</h4>
          <p className="text-[12px] text-mute">{hint}</p>
        </div>
        <InfoButton id={id} />
      </header>
      <div className="p-1.5">
        {sections.length ? sections.map((x) => <Row key={x.id} sec={x} onOpen={() => onOpen(x.id)} />) : <p className="px-3 py-2 text-[12px] text-faint">{empty}</p>}
      </div>
    </section>
  );
}

/** Ajustes → Playbook: what the playbook holds, by what it is for. Each entry opens its text as Claude gets it. */
export function PlaybookMap({ outline }: { outline: PlaybookOutline }) {
  const [view, setView] = useState<View>('general');
  const [reading, setReading] = useState<Reading | null>(null);
  const [style, setStyle] = useState<string | null>(null);
  const all = [outline.general, ...outline.steps.map((x) => x.sections), ...outline.formats.map((x) => x.sections)].flat();
  const missing = new Set(all.filter((x) => !x.found).map((x) => x.id)).size;
  const count: Record<View, number> = { general: outline.general.length, steps: outline.steps.length, formats: outline.formats.length, styles: outline.styles.length };
  const open = (group: string, sections: PlaybookSection[]) => (id: string) => setReading({ group, sections: sections.filter((x) => x.found), id });
  const shown = VISUAL_STYLES.find((x) => x.id === style);
  const shownRules = outline.styles.find((x) => x.id === style);
  return (
    <Card className="min-w-0 p-5">
      <SectionTitle
        title="Qué contiene el playbook"
        hint="Todo lo que Claude lee para hacer tus videos. Haz clic en cualquier elemento para ver su texto."
        right={<>{missing > 0 && <Tag tone="bad">{missing === 1 ? 'Falta 1 sección' : `Faltan ${missing} secciones`}</Tag>}<InfoButton id="playbook" /></>}
      />
      <div role="tablist" aria-label="Contenido del playbook" className="flex flex-wrap gap-1 rounded-xl border border-line bg-panel-2/40 p-1">
        {VIEWS.map(({ id, label, Icon }) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={view === id}
            onClick={() => setView(id)}
            className={cx('no-drag flex flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-lg px-3 py-2 text-[13px] font-medium transition-colors', view === id ? 'bg-brand/20 text-ink' : 'text-mute hover:text-ink')}
          >
            <Icon className="size-4" aria-hidden="true" />
            {label}
            <span className="text-[11.5px] tabular-nums text-faint">{count[id]}</span>
          </button>
        ))}
      </div>
      <p className="mb-4 mt-3 flex items-center gap-1 text-[12.5px] text-mute">{VIEWS.find((v) => v.id === view)!.hint}<InfoButton id={view} /></p>

      {view === 'general' && (
        outline.general.length
          ? <div className="grid gap-x-3 @min-[52rem]:grid-cols-2">{outline.general.map((x) => <Row key={x.id} sec={x} onOpen={() => open('Reglas generales', outline.general)(x.id)} />)}</div>
          : <p className="text-[12.5px] text-faint">Todavía no hay reglas: crea tu playbook o conecta el de tu equipo.</p>
      )}
      {view === 'steps' && (
        <div className="grid items-start gap-3 @min-[52rem]:grid-cols-2">
          {outline.steps.map((x, n) => <Block key={x.id} id={x.id} badge={n + 1} label={x.label} hint={x.hint} sections={x.sections} empty="Solo usa las reglas generales." onOpen={open(x.label, x.sections)} />)}
        </div>
      )}
      {view === 'formats' && (
        outline.formats.length
          ? <div className="grid items-start gap-3 @min-[52rem]:grid-cols-2">{outline.formats.map((x) => <Block key={x.id} id={x.id} label={x.label} hint={x.hint} sections={x.sections} empty="No cambia ninguna regla." onOpen={open(x.label, x.sections)} />)}</div>
          : <p className="text-[12.5px] text-faint">Este playbook no define formatos.</p>
      )}
      {view === 'styles' && (
        <div className="space-y-6">
          {STYLE_GROUPS.map((g) => (
            <section key={g.label}>
              <h4 className="text-[13.5px] font-semibold text-ink">{g.label}</h4>
              <p className="mb-2.5 text-[12px] text-mute">{g.hint}</p>
              <div className="grid grid-cols-[repeat(auto-fill,minmax(8.5rem,1fr))] gap-3">
                {g.styles.map((id) => {
                  const v = VISUAL_STYLES.find((x) => x.id === id)!;
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setStyle(id)}
                      onMouseEnter={(e) => void e.currentTarget.querySelector('video')?.play().catch(() => undefined)}
                      onMouseLeave={(e) => e.currentTarget.querySelector('video')?.pause()}
                      className="no-drag min-w-0 overflow-hidden rounded-xl border border-line bg-panel-2/40 text-left transition-colors hover:border-brand/50"
                    >
                      {/* Still at 2 s and playing only under the pointer: 28 samples at once are heavy. */}
                      <video src={`${PREVIEW[id]}#t=2`} preload="metadata" loop muted playsInline aria-hidden="true" className="aspect-[4/3] w-full bg-black object-cover" />
                      <span className="block px-3 py-2">
                        <span className="block truncate text-[12.5px] font-semibold text-ink">{v.label}</span>
                        <span className="line-clamp-2 text-[11.5px] leading-snug text-mute">{v.short}</span>
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      )}

      {reading && <Reader reading={reading} onPick={(id) => setReading({ ...reading, id })} onClose={() => setReading(null)} />}
      {shown && (
        <Modal title={shown.label} subtitle={shown.short} icon={<Palette className="size-4" />} onClose={() => setStyle(null)}>
          <div className="grid gap-5 md:grid-cols-[15rem_minmax(0,1fr)]">
            <div>
              <video src={PREVIEW[shown.id]} autoPlay loop muted playsInline aria-hidden="true" className="aspect-[3/4] w-full rounded-xl bg-black object-cover" />
              <p className="mt-3 text-[12.5px] leading-relaxed text-mute">{shown.description}</p>
              <div className="mt-3"><Tag tone={shownRules?.fromPlaybook ? 'brand' : 'default'}>{shownRules?.fromPlaybook ? 'Reglas de tu playbook' : 'Viene con AdFlow'}</Tag></div>
            </div>
            <Text text={shownRules?.text} empty="Este estilo no cambia el guion: solo la cámara y el acabado del montaje." />
          </div>
        </Modal>
      )}
    </Card>
  );
}

/** Markdown is formatted; plain text stays as written. */
function Text({ text, empty }: { text?: string; empty: string }) {
  return (
    <div className="selectable max-h-[62vh] min-w-0 overflow-y-auto rounded-xl border border-line bg-[#0a0c11] p-5">
      {text && looksLikeMarkdown(text) ? <Markdown text={text} /> : <p className="whitespace-pre-wrap break-words text-[13px] leading-relaxed text-mute">{text || empty}</p>}
    </div>
  );
}

/** Reads one section, with the others of its group on the side to jump between them. */
function Reader({ reading, onPick, onClose }: { reading: Reading; onPick: (id: string) => void; onClose: () => void }) {
  const sec = reading.sections.find((x) => x.id === reading.id)!;
  const { name, note } = readable(sec.title);
  const several = reading.sections.length > 1;
  return (
    <Modal title={name} subtitle={[reading.group, note].filter(Boolean).join(' · ')} icon={<FileText className="size-4" />} onClose={onClose}>
      <div className={cx('grid gap-4', several && 'md:grid-cols-[14rem_minmax(0,1fr)]')}>
        {several && (
          <nav aria-label={reading.group} className="max-h-[62vh] space-y-0.5 overflow-y-auto pr-1">
            {reading.sections.map((x) => (
              <button
                key={x.id}
                type="button"
                aria-current={x.id === sec.id}
                onClick={() => onPick(x.id)}
                className={cx('no-drag block w-full rounded-lg px-3 py-2 text-left text-[12.5px] leading-snug', x.id === sec.id ? 'bg-brand/15 font-medium text-ink' : 'text-mute hover:bg-panel-2 hover:text-ink')}
              >
                {readable(x.title).name}
              </button>
            ))}
          </nav>
        )}
        <Text key={sec.id} text={sec.text} empty="Esta sección está vacía." />
      </div>
    </Modal>
  );
}
