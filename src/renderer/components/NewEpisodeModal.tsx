// «Nuevo episodio» in Crear: the same form as the panel's (Producción de redes → Nuevo episodio),
// in AdFlow's look. Three steps read top to bottom: the type of business, an optional idea for the
// panel's AI (without one it picks the situation itself, never repeating that type's episodes) and the
// episode it proposes (title, what it is about, the problem and the solution), which the person reviews
// or writes by hand. The panel registers it as Pendiente, numbered inside its type of business.
import { useEffect, useMemo, useRef, useState } from 'react';
import { CheckCircle2, Clapperboard, Loader2, Plus, Sparkles } from 'lucide-react';
import type { LibraryItem } from '@shared/types';
import type { NewEpisodeBusinessType } from '@shared/api';
import { api } from '../lib/api';
import { Button, cx, inputCls, Modal } from './ui';

const clean = (err: unknown) => String((err as Error)?.message ?? err).replace(/^Error invoking remote method '[^']+': (Error: )?/, '');

/** Value of the type select that switches to a free name (e.g. «Cualquier negocio»). */
const OTHER_TYPE = '__other__';
/** The panel's limits (robles.ai: createSchema, IDEA_MAX, DETAILS_LIMITS). */
const TITLE_MAX = 160;
const SUMMARY_MAX = 600;
const TEXT_MAX = 1500;

const pad = (n: number) => String(n).padStart(2, '0');

export function NewEpisodeModal({ episodes, onClose, onCreated }: {
  /** Every episode of the source, to number the new one and show what its type already has. */
  episodes: LibraryItem[];
  onClose: () => void;
  /** The new episode's id in the library. */
  onCreated: (id: string) => void;
}) {
  const [types, setTypes] = useState<NewEpisodeBusinessType[]>([]);
  const [typesError, setTypesError] = useState('');
  const [type, setType] = useState('');
  const [other, setOther] = useState('');
  const [title, setTitle] = useState('');
  const [summary, setSummary] = useState('');
  const [before, setBefore] = useState('');
  const [after, setAfter] = useState('');
  const [idea, setIdea] = useState('');
  const [suggesting, setSuggesting] = useState(false);
  const [suggestError, setSuggestError] = useState('');
  /** The fields hold the AI's proposal (shown as such until the person changes them). */
  const [proposed, setProposed] = useState(false);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState('');
  const episodeSection = useRef<HTMLElement>(null);

  useEffect(() => {
    api.newEpisodeBusinessTypes().then(setTypes).catch((err) => setTypesError(clean(err)));
  }, []);

  /** The CRM's types and the free names episodes already use, A→Z (as in the panel). */
  const options = useMemo(() => {
    const names = new Map<string, number | null>();
    for (const t of types) names.set(t.name, t.id);
    for (const e of episodes) if (e.businessType && !names.has(e.businessType)) names.set(e.businessType, null);
    return [...names.entries()].map(([name, id]) => ({ name, id })).sort((a, b) => a.name.localeCompare(b.name));
  }, [types, episodes]);

  const typeName = type === OTHER_TYPE ? other.trim() : type;
  const existing = typeName ? episodes.filter((e) => e.businessType.toLowerCase() === typeName.toLowerCase()) : [];
  const next = Math.max(0, ...existing.map((e) => e.number ?? 0)) + 1;
  const ready = Boolean(typeName && title.trim());
  const written = Boolean(title.trim() || summary.trim() || before.trim() || after.trim());

  const close = () => {
    if (creating) return;
    if (written && !confirm('¿Cerrar sin crear el episodio? Se pierde lo escrito.')) return;
    onClose();
  };

  const suggest = async () => {
    if (!typeName || suggesting) return;
    if (written && !proposed && !confirm('La IA reemplazará lo que escribiste. ¿Continuar?')) return;
    setSuggesting(true);
    setSuggestError('');
    try {
      const r = await api.suggestNewEpisode(typeName, idea.trim());
      setTitle(r.title);
      setSummary(r.summary);
      setBefore(r.before);
      setAfter(r.after);
      setProposed(true);
      // Show what came back: the fields are below the AI card.
      requestAnimationFrame(() => episodeSection.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
    } catch (err) {
      setSuggestError(clean(err));
    } finally {
      setSuggesting(false);
    }
  };
  /** Any change by hand: it stops being only the AI's proposal. */
  const touched = () => setProposed(false);

  const create = async () => {
    if (!ready || creating) return;
    const known = options.find((o) => o.name === typeName);
    setCreating(true);
    setError('');
    try {
      const id = await api.createSourceEpisode({
        ...(known?.id ? { businessTypeId: known.id } : { businessType: typeName }),
        title: title.trim(),
        summary: summary.trim(),
        details: { before: before.trim(), after: after.trim() },
      });
      onCreated(id);
    } catch (err) {
      setError(clean(err));
      setCreating(false);
    }
  };

  const step = (n: number, done: boolean) => (
    <span aria-hidden="true" className={cx('grid size-6 shrink-0 place-items-center rounded-full text-[11px] font-semibold text-white', done ? 'bg-ok' : 'brand-gradient')}>
      {done ? <CheckCircle2 className="size-3.5" /> : n}
    </span>
  );
  const label = 'text-[12px] font-medium text-mute';
  const count = (n: number, max: number) => <span className="text-[11px] tabular-nums text-faint">{n}/{max}</span>;

  return (
    <Modal
      title="Nuevo episodio"
      subtitle="Se registra como pendiente en Producción de redes, igual que desde el panel."
      icon={<Clapperboard className="size-4" />}
      onClose={close}
      maxWidth={760}
      footer={
        <div className="flex flex-wrap items-center justify-between gap-3">
          <span className="min-w-0 text-[12px]">{error ? <span className="text-bad">{error}</span> : <span className="text-faint">* El tipo de negocio y el título son obligatorios.</span>}</span>
          <span className="flex gap-2">
            <Button variant="ghost" onClick={close} disabled={creating}>Cancelar</Button>
            <Button variant="primary" icon={<Plus className="size-4" />} loading={creating} disabled={!ready || suggesting} onClick={() => void create()}>
              Crear episodio
            </Button>
          </span>
        </div>
      }
    >
      <form className="space-y-6" onSubmit={(ev) => { ev.preventDefault(); void create(); }}>
        {/* 1 · Type of business */}
        <section className="space-y-2.5">
          <h3 className="flex items-center gap-2 text-[13.5px] font-semibold">{step(1, Boolean(typeName))}Tipo de negocio</h3>
          <div className="grid grid-cols-1 gap-2 pl-8 sm:grid-cols-2">
            <select required aria-label="Tipo de negocio" className={cx(inputCls, 'appearance-none pr-8')} value={type} onChange={(ev) => setType(ev.target.value)}>
              <option value="">Elige el tipo de negocio</option>
              {options.map((o) => <option key={o.name} value={o.name}>{o.name}</option>)}
              <option value={OTHER_TYPE}>Otro (escribir el nombre)…</option>
            </select>
            {type === OTHER_TYPE && (
              <input required autoFocus maxLength={120} aria-label="Nombre del tipo de negocio" className={inputCls} placeholder="Ej.: Cualquier negocio" value={other} onChange={(ev) => setOther(ev.target.value)} />
            )}
          </div>
          {typesError && <p className="pl-8 text-[12px] text-warn">{typesError}</p>}
          {typeName && (
            <div className="pl-8 text-[12px] text-mute">
              <span className="font-medium text-ink">Será el Ep. {pad(next)} de {typeName}</span>
              {existing.length > 0 ? (
                <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                  <span>Ya tiene:</span>
                  {existing.map((e) => (
                    <span key={e.id} className="rounded-full bg-panel-2 px-2 py-0.5 text-[11px] text-mute">«{e.title}»</span>
                  ))}
                </div>
              ) : (
                <span> · el primero de este tipo</span>
              )}
            </div>
          )}
        </section>

        {/* 2 · AI proposal (the idea is optional) */}
        <section className="space-y-2.5">
          <h3 className="flex items-center gap-2 text-[13.5px] font-semibold">{step(2, proposed)}Proponer con IA</h3>
          <div className={cx('ml-8 rounded-xl border p-3.5 transition-colors', typeName ? 'border-brand/30 bg-brand/[0.06]' : 'border-line bg-panel-2/40')}>
            <p className="text-[12px] leading-relaxed text-mute">
              La IA del panel propone el título, de qué trata, el problema y la solución, sin repetir los episodios que ya tiene este tipo de negocio. Después puedes editarlo todo.
            </p>
            <label htmlFor="new-episode-idea" className="mt-3 block text-[12px] font-medium text-mute">
              Tu idea <span className="font-normal text-faint">(opcional)</span>
            </label>
            <textarea
              id="new-episode-idea"
              rows={2}
              maxLength={TEXT_MAX}
              disabled={!typeName}
              className={cx(inputCls, 'mt-1 min-h-[2.75rem] resize-y disabled:cursor-not-allowed disabled:opacity-50')}
              placeholder="Ej.: el cliente llama para saber si su auto ya está listo y nadie contesta"
              value={idea}
              onChange={(ev) => setIdea(ev.target.value)}
              onKeyDown={(ev) => { if (ev.key === 'Enter' && (ev.ctrlKey || ev.metaKey)) { ev.preventDefault(); void suggest(); } }}
            />
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
              <span className="text-[11.5px] text-faint">
                {!typeName ? 'Primero elige el tipo de negocio.' : idea.trim() ? 'La IA completará tu idea.' : 'Sin idea, la IA elige una situación común de este negocio.'}
              </span>
              <Button size="sm" variant="primary" icon={suggesting ? <Loader2 className="size-3.5 animate-spin" /> : <Sparkles className="size-3.5" />} disabled={!typeName || suggesting} onClick={() => void suggest()}>
                {suggesting ? 'Pensando…' : proposed ? 'Proponer otra' : 'Proponer con IA'}
              </Button>
            </div>
            {suggestError && <p role="alert" className="mt-2 text-[12px] text-bad">{suggestError}</p>}
          </div>
        </section>

        {/* 3 · The episode */}
        <section ref={episodeSection} className="scroll-mt-2 space-y-3" aria-busy={suggesting}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="flex items-center gap-2 text-[13.5px] font-semibold">{step(3, ready)}El episodio</h3>
            {proposed && !suggesting && (
              <span className="inline-flex items-center gap-1 rounded-full bg-brand/10 px-2.5 py-1 text-[11px] font-medium text-brand-2">
                <Sparkles className="size-3" />Propuesto por la IA
              </span>
            )}
          </div>
          <div className="space-y-3 pl-8">
            {suggesting ? (
              <div className="space-y-3" aria-live="polite">
                <span className="sr-only">Pensando…</span>
                <div className="h-10 animate-pulse rounded-lg bg-panel-2" />
                <div className="h-16 animate-pulse rounded-lg bg-panel-2" />
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="h-28 animate-pulse rounded-xl bg-panel-2" />
                  <div className="h-28 animate-pulse rounded-xl bg-panel-2" />
                </div>
              </div>
            ) : (
              <>
                <label className="flex flex-col gap-1">
                  <span className="flex items-center justify-between"><span className={label}>Título <span className="text-bad">*</span></span>{count(title.length, TITLE_MAX)}</span>
                  <input required maxLength={TITLE_MAX} className={inputCls} placeholder="Ej.: La llamada que nadie contestó" value={title} onChange={(ev) => { setTitle(ev.target.value); touched(); }} />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="flex items-center justify-between"><span className={label}>De qué trata</span>{count(summary.length, SUMMARY_MAX)}</span>
                  <textarea rows={2} maxLength={SUMMARY_MAX} className={cx(inputCls, 'min-h-[3.25rem] resize-y')} placeholder="La situación y cómo la solución la cambia, en una o dos frases." value={summary} onChange={(ev) => { setSummary(ev.target.value); touched(); }} />
                </label>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {([
                    ['before', 'Antes (el problema)', before, setBefore, 'Qué pasa hoy, cuándo y qué le cuesta al negocio.', 'border-bad/25 bg-bad/[0.05]', 'text-bad', 'bg-bad'],
                    ['after', 'Después (la solución)', after, setAfter, 'Qué cambia con la solución de Robles.AI.', 'border-ok/25 bg-ok/[0.05]', 'text-ok', 'bg-ok'],
                  ] as const).map(([k, name, value, set, placeholder, box, text, dot]) => (
                    <label key={k} className={cx('flex flex-col gap-1.5 rounded-xl border p-3', box)}>
                      <span className={cx('flex items-center gap-1.5 text-[12px] font-semibold', text)}>
                        <span aria-hidden="true" className={cx('size-2 rounded-full', dot)} />
                        {name}
                      </span>
                      <textarea maxLength={TEXT_MAX} className={cx(inputCls, 'min-h-[6.5rem] resize-y')} placeholder={placeholder} value={value} onChange={(ev) => { set(ev.target.value); touched(); }} />
                    </label>
                  ))}
                </div>
                <p className="text-[11.5px] leading-relaxed text-faint">Los personajes, el gancho y las escenas los escribe Claude con el guion.</p>
              </>
            )}
          </div>
        </section>
      </form>
    </Modal>
  );
}
