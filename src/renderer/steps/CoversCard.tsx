// Entrega, step 3 (after the final video and the texts): the miniaturas (covers), made in one of three
// styles: «Ilustrada» (Claude writes the copy and one image prompt per format, Codex draws the 9:16 and
// the 4:5), «Intermedia» (Codex draws one scene, AdFlow sets the texts) or «Minimalista» (AdFlow composes it
// from the episode's own pictures). One miniatura per style. Each miniatura
// is one design in both formats: the person picks one and sends it whole to the team's panel, which makes
// the last one sent the post's cover on Instagram and Facebook (LinkedIn and TikTok take it by hand). The
// send bar keeps asking while a miniatura made is not in the panel.
import { useState, type ReactNode } from 'react';
import { CheckCircle2, ImageIcon, LayoutTemplate, Layers, Loader2, Lock, RotateCcw, Sparkles, Wand2 } from 'lucide-react';
import type { EpisodeState } from '@shared/types';
import { sendsToPanel } from '@shared/auto';
import { FORMAT_LABEL, type VideoFormat } from '@shared/finalVideo';
import { COVER_FORMATS, COVER_STYLES, COVER_VARIANT_LABEL, coverInPanel, coversPending, coversToSend, STYLE_VARIANT, variantStyle, type CoverItem, type CoverStyle, type CoversView, type CoverVariant } from '@shared/covers';
import { api, useLive } from '../lib/api';
import { Button, Card, cx, inputCls, Tooltip } from '../components/ui';
import { SendBar, SendToPanelButton } from '../components/SendToPanel';

const errorText = (err: unknown) => String((err as Error).message ?? err).replace(/^.*?Error: /, '');

/** The hook with its highlighted words on a cyan band, as the cover shows them. */
function Hook({ text, marked }: { text: string; marked: string[] }) {
  if (!marked.length) return <>{text}</>;
  const re = new RegExp(`(${marked.map((m) => m.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})`, 'gi');
  return (
    <>
      {text.split(re).map((part, i) =>
        marked.some((m) => m.toLowerCase() === part.toLowerCase()) ? (
          <mark key={i} className="rounded bg-cyan-400/90 px-1 text-[#06121a]">
            {part}
          </mark>
        ) : (
          <span key={i}>{part}</span>
        ),
      )}
    </>
  );
}

const STYLE: Record<CoverStyle, { label: string; hint: string; working: string }> = {
  ilustrada: {
    label: 'Ilustrada · Codex',
    hint: 'Claude escribe el titular y el cierre a partir del guion; Codex dibuja una sola escena, limpia y con el mismo estilo visual del video.',
    working: 'Claude escribe el texto de la miniatura y Codex la dibuja en los dos formatos…',
  },
  intermedia: {
    label: 'Intermedia',
    hint: 'Entre las dos: Codex dibuja una sola escena sin letras y AdFlow le pone encima el logo, el título y el cierre, siempre nítidos.',
    working: 'Claude escribe los textos y la escena, Codex la dibuja y AdFlow compone los dos formatos…',
  },
  minimalista: {
    label: 'Minimalista',
    hint: 'Sin dibujar con IA: AdFlow compone la miniatura con la persona y la pantalla del propio episodio, el título y el cierre.',
    working: 'Claude elige los textos y las imágenes del episodio; AdFlow compone los dos formatos…',
  },
};

const STYLE_ICON = { ilustrada: Wand2, intermedia: Layers, minimalista: LayoutTemplate };

/** A miniatura at its real shape, opening the file on click, with what is on top of it. */
function Thumb({ episode, file, url, format, width, label, children }: { episode: EpisodeState; file?: string; url?: string; format: VideoFormat; width: number; label: string; children?: ReactNode }) {
  return (
    <div className="relative overflow-hidden rounded-md bg-black" style={{ width, aspectRatio: format === '9x16' ? '9 / 16' : '4 / 5' }}>
      {file && url ? (
        <button type="button" className="no-drag block size-full" onClick={() => api.openPath(`${episode.dir}/${file}`)} aria-label={`Abrir ${label}`}>
          <img src={url} alt={label} className="size-full object-cover" />
        </button>
      ) : (
        <div className="grid size-full place-items-center text-[11px] text-faint">Sin imagen</div>
      )}
      {children}
    </div>
  );
}

/** Where a miniatura stands with the panel. */
function SentBadge({ item }: { item: CoverItem }) {
  if (item.status === 'new') return <span className="text-faint">Sin enviar</span>;
  if (item.status === 'changed') return <span className="text-amber-300">Cambió: envíala de nuevo</span>;
  return item.current ? (
    <span className="inline-flex items-center gap-1 text-ok">
      <CheckCircle2 className="size-3" /> Portada del panel · p{item.sent?.version}
    </span>
  ) : (
    <span className="text-mute">En el panel · p{item.sent?.version}</span>
  );
}

/** One miniatura: its two formats side by side, picked as a whole to send it. */
function Miniatura({
  episode,
  variant,
  item,
  selected,
  onSelect,
  spinner,
  footer,
}: {
  episode: EpisodeState;
  variant: CoverVariant;
  item?: CoverItem;
  selected: boolean;
  onSelect: () => void;
  spinner: ReactNode;
  footer?: (format: VideoFormat) => ReactNode;
}) {
  const label = COVER_VARIANT_LABEL[variant];
  return (
    <div className={cx('rounded-xl border p-3 transition-colors', selected ? 'border-brand/70 bg-brand/[0.06] ring-1 ring-brand/40' : 'border-line bg-[#0a0c11]')}>
      <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2 text-[11.5px]">
        <button
          type="button"
          role="radio"
          aria-checked={selected}
          className="no-drag flex items-center gap-2 font-medium text-ink disabled:opacity-50"
          disabled={!item?.complete}
          onClick={onSelect}
        >
          <span className={cx('grid size-3.5 place-items-center rounded-full border', selected ? 'border-brand' : 'border-line-2')}>
            {selected && <span className="size-1.5 rounded-full bg-brand" />}
          </span>
          {label}
        </button>
        {item && <SentBadge item={item} />}
      </div>
      <div className="flex items-end gap-3">
        {COVER_FORMATS.map((format) => {
          const c = item?.files[format];
          const w = format === '9x16' ? 112 : 150;
          return (
            <figure key={format} className="space-y-1.5">
              <Thumb episode={episode} file={c?.file} url={c?.url} format={format} width={w} label={`${label} ${FORMAT_LABEL[format]}`}>
                {spinner}
              </Thumb>
              <figcaption className="flex items-center justify-between gap-1 text-[11px] text-mute" style={{ width: w }}>
                <span>{FORMAT_LABEL[format]}</span>
                {footer?.(format)}
              </figcaption>
            </figure>
          );
        })}
      </div>
    </div>
  );
}

export function CoversCard({ episode, step, locked = null }: { episode: EpisodeState; step: number; locked?: string | null }) {
  const [view, reload] = useLive<CoversView>(() => api.coversView(episode.id), [episode.id], episode.id);
  const [message, setMessage] = useState('');
  const [target, setTarget] = useState<'both' | VideoFormat>('both');
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [picked, setPicked] = useState<CoverVariant | null>(null);

  const state = episode.covers;
  const [style, setStyle] = useState<CoverStyle>(state?.style ?? 'ilustrada');
  const working = state?.status === 'working';
  const plan = view?.plan ?? null;
  // The «intermedia» and the «minimalista» say the same things.
  const composed = (style === 'intermedia' ? view?.mid : style === 'minimalista' ? view?.minimal : null)?.texto ?? null;
  const items = view?.items ?? [];
  const pending = coversPending(items);
  const remoteCurrent = (view?.remote ?? []).find((c) => c.isCurrent);
  const ofStyle = items.filter((i) => variantStyle(i.variant) === style);
  const written = style === 'ilustrada' ? Boolean(plan) : Boolean(composed);
  const has = written || ofStyle.length > 0;
  const StyleIcon = STYLE_ICON[style];
  // The miniatura to send: the one picked, or the first still to send, or the panel's.
  const complete = items.filter((i) => i.complete);
  const selected = complete.find((i) => i.variant === picked) ?? pending[0] ?? complete.find((i) => i.current) ?? complete[0];
  // Done once the panel's cover is a miniatura as it is now (the others need not go).
  const done = coverInPanel(items);
  // The work in progress belongs to the style it was started with.
  const busyHere = working && (state?.style ?? 'ilustrada') === style;

  const create = () => api.act(episode.id, { step: 'publish', type: 'covers', style });
  const redraw = (format?: VideoFormat) => api.act(episode.id, { step: 'publish', type: 'coversRedraw', format, style: style === 'intermedia' ? 'intermedia' : 'ilustrada' });
  const change = () => {
    if (!message.trim()) return;
    void api.act(episode.id, { step: 'publish', type: 'coversFeedback', message: message.trim(), format: target === 'both' ? undefined : target, style });
    setMessage('');
  };
  // One click sends every pending miniatura together; the selected one goes last, so it ends up as the panel's cover.
  const queue = coversToSend(items, selected?.variant);
  const upload = async () => {
    if (!queue.length) return;
    setError(null);
    setUploading(true);
    try {
      for (const i of queue) await api.uploadCovers(episode.id, i.variant);
      reload();
    } catch (err) {
      setError(errorText(err));
    } finally {
      setUploading(false);
    }
  };

  const offline =
    view && !view.team
      ? 'Este episodio no está conectado al panel de administración.'
      : view?.error
        ? view.error
        : view && !view.storage
          ? 'El panel de administración todavía no tiene configurado el almacenamiento.'
          : null;

  const spinner = busyHere && (
    <div className="absolute inset-0 grid place-items-center bg-black/55">
      <Loader2 className="size-5 animate-spin text-white" />
    </div>
  );

  return (
    <Card className="@container p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <span
            className={cx(
              'grid size-7 shrink-0 place-items-center rounded-full text-[12px] font-semibold',
              done ? 'bg-ok/15 text-ok' : 'brand-gradient text-white',
            )}
            aria-hidden="true"
          >
            {done ? <CheckCircle2 className="size-4" /> : step}
          </span>
          <div className="min-w-0">
            <h3 className="text-[15px] font-semibold text-ink">Miniaturas</h3>
            <p className="text-[12px] text-mute">La portada del video en 9:16 y 4:5. El panel la pone sola en Instagram y Facebook.</p>
          </div>
        </div>
        {has && (
          <Button size="sm" variant="ghost" icon={<Sparkles className="size-3.5" />} disabled={working} onClick={() => void create()}>
            Crear de nuevo
          </Button>
        )}
      </div>

      {/* The three ways to make them. */}
      <div className="mt-4 inline-flex rounded-lg border border-line-2 p-0.5 text-[12px]" role="tablist" aria-label="Estilo de la miniatura">
        {COVER_STYLES.map((s) => {
          const Icon = STYLE_ICON[s];
          return (
          <button
            key={s}
            type="button"
            role="tab"
            aria-selected={style === s}
            className={cx('no-drag flex items-center gap-1.5 rounded-md px-3 py-1', style === s ? 'bg-panel-2 font-medium text-ink' : 'text-faint hover:text-ink')}
            onClick={() => setStyle(s)}
          >
            <Icon className="size-3.5" />
            {STYLE[s].label}
            {working && (state?.style ?? 'ilustrada') === s && style !== s && <span className="size-1.5 animate-pulse rounded-full bg-brand-2" />}
          </button>
          );
        })}
      </div>

      {!has ? (
        <div className="mt-4 flex flex-col items-center gap-3 rounded-xl border border-dashed border-line-2 px-6 py-8 text-center">
          <span className="grid size-10 place-items-center rounded-full bg-panel-2">
            {busyHere ? <Loader2 className="size-5 animate-spin text-brand" /> : <ImageIcon className="size-5 text-faint" />}
          </span>
          <p className="max-w-md text-[12.5px] leading-relaxed text-mute">{busyHere ? STYLE[style].working : STYLE[style].hint}</p>
          {/* A failed first attempt leaves nothing to show: the error has to be said here. */}
          {!working && state?.status === 'error' && state.error && (state.style ?? 'ilustrada') === style && (
            <p className="selectable max-w-xl rounded-lg border border-bad/30 bg-bad/10 px-3 py-2 text-left text-[12px] leading-snug text-bad" role="alert">
              No se pudieron crear: {state.error}
            </p>
          )}
          {!busyHere && (
            <Button variant="primary" icon={<StyleIcon className="size-4" />} disabled={Boolean(locked) || working} onClick={() => void create()}>
              Crear miniatura {COVER_VARIANT_LABEL[STYLE_VARIANT[style]].toLowerCase()}
            </Button>
          )}
          {working && !busyHere && (
            <p className="flex items-center gap-1.5 text-[12px] text-faint">
              <Loader2 className="size-3.5 shrink-0 animate-spin" /> Se está creando la miniatura {state?.style ?? 'ilustrada'}: espera a que termine.
            </p>
          )}
          {!busyHere && locked && (
            <p className="flex items-center gap-1.5 text-[12px] text-faint">
              <Lock className="size-3.5 shrink-0" /> {locked}
            </p>
          )}
        </div>
      ) : (
        <div className="mt-4 grid gap-5 @3xl:grid-cols-[auto_minmax(0,1fr)]">
          {/* The miniaturas of this style, each with its two formats: one is picked to send. */}
          <div className="flex flex-col gap-3" role="radiogroup" aria-label="Miniatura para enviar">
            {[STYLE_VARIANT[style], ...ofStyle.map((i) => i.variant).filter((v) => v !== STYLE_VARIANT[style])].map((v) => (
              <Miniatura
                key={v}
                episode={episode}
                variant={v}
                item={ofStyle.find((i) => i.variant === v)}
                selected={selected?.variant === v}
                onSelect={() => setPicked(v)}
                spinner={spinner}
                footer={
                  (v === 'ilustrada' || v === 'intermedia') && written
                    ? (format) => (
                        <Tooltip content="Codex la dibuja otra vez con el mismo texto">
                          <button
                            type="button"
                            className="no-drag inline-flex items-center gap-1 rounded px-1 py-0.5 text-faint hover:bg-panel-2 hover:text-ink disabled:opacity-40"
                            disabled={working}
                            onClick={() => void redraw(format)}
                            aria-label={`Volver a dibujar la ${FORMAT_LABEL[format]}`}
                          >
                            <RotateCcw className="size-3" /> Otra
                          </button>
                        </Tooltip>
                      )
                    : undefined
                }
              />
            ))}
          </div>

          <div className="min-w-0 space-y-4">
            {/* What the cover says, to check the spelling and the promise. */}
            {style === 'ilustrada' && plan && (
              <div className="space-y-2 rounded-xl border border-line bg-panel-2/50 p-3.5">
                <p className="text-[15px] font-semibold leading-snug text-ink">
                  <Hook text={plan.texto.gancho} marked={plan.texto.destacado} />
                </p>
                <ul className="space-y-1">
                  {plan.texto.beneficios.map((b) => (
                    <li key={b} className="flex items-center gap-1.5 text-[12.5px] text-mute">
                      <CheckCircle2 className="size-3.5 text-ok" /> {b}
                    </li>
                  ))}
                </ul>
                <p className="inline-block rounded-full bg-brand/15 px-2.5 py-0.5 text-[12px] font-medium text-ink">{plan.texto.cierre}</p>
              </div>
            )}
            {composed && (
              <div className="grid gap-2 rounded-xl border border-line bg-panel-2/50 p-3.5 text-[12.5px] @xl:grid-cols-2">
                <div>
                  <p className="text-[11px] text-faint">Gancho</p>
                  <p className="text-[14px] font-semibold leading-snug text-ink">
                    <Hook text={composed.gancho} marked={composed.destacado ? [composed.destacado] : []} />
                  </p>
                </div>
                <div>
                  <p className="text-[11px] text-faint">Cierre</p>
                  <p className="font-medium text-ink">{composed.cierre.replace(/\*/g, '')}</p>
                </div>
                {composed.subtitulo && (
                  <div>
                    <p className="text-[11px] text-faint">Línea gris</p>
                    <p className="text-mute">{composed.subtitulo}</p>
                  </div>
                )}
              </div>
            )}

            {state?.status === 'error' && state.error && (state.style ?? 'ilustrada') === style && (
              <p className="selectable text-[12px] leading-snug text-bad" role="alert">
                {state.error}
              </p>
            )}

            {/* Ask for a change. */}
            {written && (
              <div className="space-y-2">
                <label htmlFor={`cover-change-${episode.id}`} className="text-[12px] font-medium text-ink">
                  ¿Qué cambiarías?
                </label>
                <textarea
                  id={`cover-change-${episode.id}`}
                  className={cx(inputCls, 'min-h-[64px] resize-y')}
                  placeholder={
                    style !== 'minimalista'
                      ? 'Ej.: el gancho más corto, el personaje más grande, que la persona sonría…'
                      : 'Ej.: otra imagen de la persona, la pantalla más cerca, el gancho más corto…'
                  }
                  value={message}
                  disabled={working}
                  onChange={(e) => setMessage(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) change();
                  }}
                />
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex rounded-lg border border-line-2 p-0.5 text-[11.5px]" role="group" aria-label="A qué miniatura">
                    {(['both', ...COVER_FORMATS] as const).map((f) => (
                      <button
                        key={f}
                        type="button"
                        aria-pressed={target === f}
                        className={cx('no-drag rounded-md px-2 py-0.5', target === f ? 'bg-panel-2 text-ink' : 'text-faint hover:text-ink')}
                        onClick={() => setTarget(f)}
                      >
                        {f === 'both' ? 'Las dos' : FORMAT_LABEL[f]}
                      </button>
                    ))}
                  </div>
                  <Button size="sm" icon={<Wand2 className="size-3.5" />} disabled={working || !message.trim()} onClick={change}>
                    Pedir cambio
                  </Button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* The send bar, the same in the three sections: status on the left, «Enviar al panel» on the right. */}
      {sendsToPanel(episode) && (
        <SendBar
          className="mt-4 pt-4"
          status={
            offline ? (
              <span className="text-faint">{offline}</span>
            ) : error ? (
              <span className="selectable text-bad" role="alert">
                No se pudieron enviar las miniaturas: {error}
              </span>
            ) : !complete.length ? (
              <span className="text-faint">{locked ?? 'Crea las miniaturas para poder enviarlas.'}</span>
            ) : (
              <span className="flex flex-col gap-0.5">
                {pending.length ? (
                  <span className="text-ink">
                    Falta enviar: <b className="font-semibold">{pending.map((i) => COVER_VARIANT_LABEL[i.variant]).join(', ')}</b>.
                  </span>
                ) : (
                  <span className="flex items-start gap-1.5 text-ok">
                    <CheckCircle2 className="mt-px size-3.5 shrink-0" /> Todas las miniaturas están en el panel.
                  </span>
                )}
                <span className="text-faint">
                  {selected && queue.length > 0 && (
                    <>
                      Se envían {queue.length > 1 ? `las ${queue.length} pendientes` : 'la seleccionada'} (9:16 y 4:5); {COVER_VARIANT_LABEL[selected.variant]} va al final y queda como portada.{' '}
                    </>
                  )}
                  {state?.current
                    ? `La portada del panel es ${COVER_VARIANT_LABEL[state.current]}${state.uploaded ? ` (p${state.uploaded.version})` : ''}; la última que envíes pasa a serlo.`
                    : remoteCurrent
                      ? `El panel tiene la portada p${remoteCurrent.version}.`
                      : 'Aún no hay miniaturas en el panel.'}
                </span>
              </span>
            )
          }
        >
          <SendToPanelButton
            sent={!queue.length && Boolean(selected)}
            sending={uploading}
            disabled={working || !queue.length || Boolean(offline)}
            onClick={() => void upload()}
          />
        </SendBar>
      )}
    </Card>
  );
}
