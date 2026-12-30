// «Nuevo episodio» and «Nuevo video» in Crear.
// - An episode is a business's case (type of business, numbered in its series, a demo): the same form
//   as the panel's (Producción de redes → Nuevo episodio).
// - A video is another kind (a format of the playbook: Presentador, Reto, Informativo… with its options,
//   or the one the panel's AI recommends). It has no type of business: its kind is its series
//   («Informativo · 03»), and the panel stores it like an episode, marked with its format.
// Then an optional idea for the
// panel's AI (without one it picks the situation itself, never repeating that type's episodes) and the
// episode it proposes (title, what it is about, the problem and the solution), which the person reviews
// or writes by hand. The panel registers it as Pendiente, numbered inside its type of business.
import { useEffect, useMemo, useRef, useState } from 'react';
import { CheckCircle2, Clapperboard, Film, Info, Loader2, Palette, Plus, Sparkles } from 'lucide-react';
import type { LibraryItem } from '@shared/types';
import type { NewEpisodeBusinessType } from '@shared/api';
import { formatShape, type FormatInfo } from '@shared/playbookConfig';
import { api } from '../lib/api';
import { Button, cx, inputCls, Modal } from './ui';
import { StyleChooser, StyleMatrix } from './StyleChooser';
import { PreviewPicker } from './PreviewPicker';
import informativoPreview from '../assets/formats/informativo.mp4';
import rankingPreview from '../assets/formats/ranking.mp4';
import presentadorPreview from '../assets/formats/presentador.mp4';
import retoPreview from '../assets/formats/reto.mp4';

// ponytail: samples bundled by format id; move them into the playbook if another brand ever uses AdFlow.
const FORMAT_PREVIEW: Record<string, string> = { presentador: presentadorPreview, reto: retoPreview, informativo: informativoPreview, ranking: rankingPreview };
/** The first sentence of a description, as a format card's short line when the playbook has no tagline. */
const firstSentence = (t?: string) => t?.split(/(?<=[.:])\s/)[0];
import { canHaveLife } from '@shared/life';
import { styleMissingWhy, stylesFor, type VisualStyle } from '@shared/visualStyles';

const clean = (err: unknown) => String((err as Error)?.message ?? err).replace(/^Error invoking remote method '[^']+': (Error: )?/, '');

/** Value of the type select that switches to a free name (e.g. «Cualquier negocio»). */
const OTHER_TYPE = '__other__';
/** The panel's limits (robles.ai: createSchema, IDEA_MAX, DETAILS_LIMITS). */
const TITLE_MAX = 160;
const SUMMARY_MAX = 600;
const TEXT_MAX = 1500;

const pad = (n: number) => String(n).padStart(2, '0');

export function NewEpisodeModal({ kind = 'episode', own, episodes, onClose, onCreated }: {
  kind?: 'episode' | 'video';
  /** With one's own playbook: kept on this computer, with no panel. */
  own?: boolean;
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
  const [formats, setFormats] = useState<FormatInfo[]>([]);
  const video = kind === 'video';
  const [format, setFormat] = useState(video ? '' : 'episodio');
  const [choices, setChoices] = useState<Record<string, string>>({});
  /** «Que la IA elija el tipo de video»: the proposal also picks the format and its options. */
  const [auto, setAuto] = useState(false);
  const [why, setWhy] = useState('');
  const [style, setStyle] = useState<VisualStyle>('normal');
  const [matrix, setMatrix] = useState(false);

  useEffect(() => {
    api.newEpisodeBusinessTypes().then(setTypes).catch((err) => setTypesError(clean(err)));
    api.playbookFormats().then(setFormats).catch(() => {});
  }, []);

  /** The kinds a video can be (every format but the playbook's own, the Episodio). */
  const videoFormats = formats.filter((f) => f.id !== 'episodio');
  useEffect(() => {
    if (video && !format && videoFormats[0]) setFormat(videoFormats[0].id);
  }, [video, format, videoFormats]);
  const current = formats.find((f) => f.id === format);
  const noun = video ? 'video' : 'episodio';
  /** The choice of each option of the format (the first one until the person picks another). */
  const picked = Object.fromEntries((current?.options ?? []).map((o) => [o.id, choices[o.id] && o.choices.some((c) => c.id === choices[o.id]) ? choices[o.id] : o.choices[0].id]));
  /** The visual styles this kind of video can use; a style it cannot use falls back to Normal. */
  const shape = formatShape(current, picked);
  const offerStyles = stylesFor(shape);
  const effStyle = offerStyles.includes(style) ? style : 'normal';
  const pickFormat = (id: string) => {
    setFormat(id);
    setChoices({});
    setWhy('');
  };
  const field = (k: 'summary' | 'before' | 'after', name: string, placeholder: string) => ({
    name: current?.brief?.[k]?.label ?? name,
    placeholder: current?.brief?.[k]?.placeholder ? `Ej.: ${current.brief[k]!.placeholder}` : placeholder,
  });
  const fSummary = field('summary', 'De qué trata', 'La situación y cómo la solución la cambia, en una o dos frases.');
  const fBefore = field('before', 'Antes (el problema)', 'Qué pasa hoy, cuándo y qué le cuesta al negocio.');
  const fAfter = field('after', 'Después (la solución)', own ? 'Qué cambia y cómo queda el negocio.' : 'Qué cambia con la solución de Robles.AI.');

  /** The CRM's types and the free names episodes already use, A→Z (as in the panel). */
  const options = useMemo(() => {
    const names = new Map<string, number | null>();
    for (const t of types) names.set(t.name, t.id);
    for (const e of episodes) if (e.businessType && !names.has(e.businessType)) names.set(e.businessType, null);
    return [...names.entries()].map(([name, id]) => ({ name, id })).sort((a, b) => a.name.localeCompare(b.name));
  }, [types, episodes]);

  // A video's series is its kind («Informativo»), not a type of business.
  const typeName = video ? (current?.label ?? '') : type === OTHER_TYPE ? other.trim() : type;
  const existing = typeName ? episodes.filter((e) => e.businessType.toLowerCase() === typeName.toLowerCase()) : [];
  const next = Math.max(0, ...existing.map((e) => e.number ?? 0)) + 1;
  const ready = Boolean(typeName && title.trim());
  const written = Boolean(title.trim() || summary.trim() || before.trim() || after.trim());

  const close = () => {
    if (creating) return;
    if (written && !confirm(`¿Cerrar sin crear el ${noun}? Se pierde lo escrito.`)) return;
    onClose();
  };

  const suggest = async () => {
    if (!typeName || suggesting) return;
    if (written && !proposed && !confirm('La IA reemplazará lo que escribiste. ¿Continuar?')) return;
    setSuggesting(true);
    setSuggestError('');
    try {
      const r = await api.suggestNewEpisode(typeName, idea.trim(), video ? (auto ? 'auto' : format) : undefined);
      if (video && auto && r.format) {
        setFormat(r.format);
        setChoices(r.options ?? {});
        setWhy(r.why ?? '');
      } else if (r.options) setChoices((c) => ({ ...r.options, ...c }));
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
        details: { before: before.trim(), after: after.trim(), ...(video && { format, ...(current?.options.length && { options: picked }) }) },
        visualStyle: effStyle,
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
      title={video ? 'Nuevo video' : 'Nuevo episodio'}
      subtitle={own ? (video ? 'Explica un tema o haz un ranking. Se guarda en esta computadora.' : 'El caso de un tipo de negocio: su problema y cómo se resuelve. Se guarda en esta computadora.') : video ? 'Presentador, reto, informativo… Se registra como pendiente en Producción de redes, en la serie de su tipo.' : 'El caso de un tipo de negocio. Se registra como pendiente en Producción de redes, igual que desde el panel.'}
      icon={video ? <Film className="size-4" /> : <Clapperboard className="size-4" />}
      onClose={close}
      maxWidth={1360}
      footer={
        <div className="flex flex-wrap items-center justify-between gap-3">
          <span className="min-w-0 text-[12px]">{error ? <span className="text-bad">{error}</span> : <span className="text-faint">{video ? '* El título es obligatorio.' : '* El tipo de negocio y el título son obligatorios.'}</span>}</span>
          <span className="flex gap-2">
            <Button variant="ghost" onClick={close} disabled={creating}>Cancelar</Button>
            <Button variant="primary" icon={<Plus className="size-4" />} loading={creating} disabled={!ready || suggesting} onClick={() => void create()}>
              {video ? 'Crear video' : 'Crear episodio'}
            </Button>
          </span>
        </div>
      }
    >
      <form className="grid grid-cols-1 gap-x-8 gap-y-6 lg:grid-cols-2" onSubmit={(ev) => { ev.preventDefault(); void create(); }}>
        {/* 1 · Kind of video (videos only): its own block, each kind shown by a sample */}
        {video && !videoFormats.length && (
          <p className="rounded-xl border border-warn/30 bg-warn/5 px-4 py-3 text-[12.5px] text-warn lg:col-span-2">
            El playbook todavía no tiene tipos de video. Si tu equipo los agrega, llegan con Ajustes → «Actualizar ahora».
          </p>
        )}
        {video && videoFormats.length > 0 && (
          <section className="space-y-3 border-b border-line pb-6 lg:col-span-2">
            <h3 className="flex items-center gap-2 text-[13.5px] font-semibold">{step(1, true)}Tipo de video</h3>
            <PreviewPicker
              label="Tipo de video"
              min={170}
              value={format}
              onChange={pickFormat}
              items={videoFormats.map((f) => ({ id: f.id, label: f.label, text: f.tagline ?? firstSentence(f.description), detail: [f.description, ...f.options.map((o) => `${o.label}: ${o.choices.map((c) => c.label).join(', ')}.`)].join(' '), video: FORMAT_PREVIEW[f.id] }))}
            />
            {current?.options.map((o) => (
              <div key={o.id} className="flex flex-wrap items-center gap-2">
                <span className={label}>{o.label}:</span>
                {o.choices.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    title={c.description}
                    aria-pressed={picked[o.id] === c.id}
                    onClick={() => setChoices((x) => ({ ...x, [o.id]: c.id }))}
                    className={cx('rounded-full border px-3 py-1 text-[12px] transition-colors', picked[o.id] === c.id ? 'border-brand/60 bg-brand/15 text-ink' : 'border-line text-mute hover:border-line-2')}
                  >
                    {c.label}
                  </button>
                ))}
                <span className="text-[11.5px] text-faint">{o.choices.find((c) => c.id === picked[o.id])?.description}</span>
              </div>
            ))}
            {why && (
              <p className="inline-flex items-start gap-1.5 rounded-lg bg-brand/10 px-2.5 py-1.5 text-[12px] text-brand-2">
                <Sparkles className="mt-0.5 size-3 shrink-0" />La IA recomienda {current?.label ?? format}: {why}
              </p>
            )}
          </section>
        )}

        <div className="min-w-0 space-y-6">

        {/* 1 · Type of business (episodes only) */}
        {!video && (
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
        )}
        {video && typeName && (
          <p className="pl-8 text-[12px] text-mute">
            <span className="font-medium text-ink">Será el {typeName} {pad(next)}</span>
            {existing.length > 0 ? <span> · ya hay {existing.length}: {existing.slice(-3).map((e) => `«${e.title}»`).join(', ')}</span> : <span> · el primero de este tipo</span>}
          </p>
        )}

        {/* 3 · AI proposal (the idea is optional) */}
        <section className="space-y-2.5">
          <h3 className="flex items-center gap-2 text-[13.5px] font-semibold">{step(2, proposed)}Proponer con IA</h3>
          <div className={cx('ml-8 rounded-xl border p-3.5 transition-colors', typeName ? 'border-brand/30 bg-brand/[0.06]' : 'border-line bg-panel-2/40')}>
            <p className="text-[12px] leading-relaxed text-mute">
              {video
                ? 'La IA propone el título y los campos de este tipo de video, sin repetir los que ya hay. Después puedes editarlo todo.'
                : 'La IA propone el título, de qué trata, el problema y la solución, sin repetir los episodios que ya tiene este tipo de negocio. Después puedes editarlo todo.'}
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
              placeholder={video ? 'Ej.: explicar qué es MCP con un ejemplo de una clínica' : 'Ej.: el cliente llama para saber si su auto ya está listo y nadie contesta'}
              value={idea}
              onChange={(ev) => setIdea(ev.target.value)}
              onKeyDown={(ev) => { if (ev.key === 'Enter' && (ev.ctrlKey || ev.metaKey)) { ev.preventDefault(); void suggest(); } }}
            />
            {video && videoFormats.length > 1 && (
              <label className="mt-2.5 flex cursor-pointer items-center gap-2 text-[12px] text-mute">
                <input type="checkbox" className="size-3.5 accent-[#7c5cff]" checked={auto} onChange={(ev) => setAuto(ev.target.checked)} />
                Que la IA elija también el tipo de video y sus opciones
              </label>
            )}
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
              <span className="text-[11.5px] text-faint">
                {!typeName ? (video ? 'Primero elige el tipo de video.' : 'Primero elige el tipo de negocio.') : idea.trim() ? 'La IA completará tu idea.' : video ? 'Sin idea, la IA propone un tema.' : 'Sin idea, la IA elige una situación común de este negocio.'}
              </span>
              <Button size="sm" variant="primary" icon={suggesting ? <Loader2 className="size-3.5 animate-spin" /> : <Sparkles className="size-3.5" />} disabled={!typeName || suggesting} onClick={() => void suggest()}>
                {suggesting ? 'Pensando…' : proposed ? 'Proponer otra' : 'Proponer con IA'}
              </Button>
            </div>
            {suggestError && <p role="alert" className="mt-2 text-[12px] text-bad">{suggestError}</p>}
          </div>
        </section>


        </div>

        {/* 4 · The episode */}
        <section ref={episodeSection} className="min-w-0 scroll-mt-2 space-y-3 lg:border-l lg:border-line lg:pl-8" aria-busy={suggesting}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="flex items-center gap-2 text-[13.5px] font-semibold">{step(3, ready)}{video ? 'El video' : 'El episodio'}</h3>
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
                  <input required maxLength={TITLE_MAX} className={inputCls} placeholder={video ? 'Ej.: Qué es MCP' : 'Ej.: La llamada que nadie contestó'} value={title} onChange={(ev) => { setTitle(ev.target.value); touched(); }} />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="flex items-center justify-between"><span className={label}>{fSummary.name}</span>{count(summary.length, SUMMARY_MAX)}</span>
                  <textarea rows={2} maxLength={SUMMARY_MAX} className={cx(inputCls, 'min-h-[3.25rem] resize-y')} placeholder={fSummary.placeholder} value={summary} onChange={(ev) => { setSummary(ev.target.value); touched(); }} />
                </label>
                <div className="grid grid-cols-1 gap-3 xl:grid-cols-2">
                  {([
                    ['before', fBefore.name, before, setBefore, fBefore.placeholder, 'border-bad/25 bg-bad/[0.05]', 'text-bad', 'bg-bad'],
                    ['after', fAfter.name, after, setAfter, fAfter.placeholder, 'border-ok/25 bg-ok/[0.05]', 'text-ok', 'bg-ok'],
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

        {/* Visual style: its own block too (changeable later in Preparación and Render final); a format without images keeps its own look */}
        <section className="space-y-3 border-t border-line pt-6 lg:col-span-2">
          <h3 className="flex items-center gap-2 text-[13.5px] font-semibold">
            <Palette className="size-4 text-brand" aria-hidden="true" />
            Estilo visual <span className="font-normal text-faint">· cómo se mueven las imágenes</span>
            <button type="button" onClick={() => setMatrix(true)} className="ml-1 inline-flex items-center gap-1 rounded-full border border-line px-2 py-0.5 text-[11.5px] font-normal text-muted hover:border-brand hover:text-ink" title="Qué estilo puede usar cada tipo de video">
              <Info className="size-3.5" aria-hidden="true" /> Qué estilo va con cada video
            </button>
          </h3>
          {offerStyles.length > 1 ? (
            <StyleChooser value={effStyle} onChange={setStyle} min={150} shape={shape} offer={offerStyles} />
          ) : (
            <p className="text-[12.5px] text-faint">Este tipo de video solo usa el estilo Normal. {styleMissingWhy(formatShape(current, picked))}</p>
          )}
          {canHaveLife(effStyle) && <p className="text-[12.5px] text-mute">«Personajes con vida» viene activado con este estilo. Lo puedes quitar en Preparación.</p>}
        </section>
        {matrix && <StyleMatrix formats={formats} onClose={() => setMatrix(false)} />}
      </form>
    </Modal>
  );
}
