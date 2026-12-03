// Entrega, step 3 (after the final video and the texts): the miniaturas (covers). Claude writes the copy and one image prompt per format,
// Codex draws the 9:16 and the 4:5, the person reviews them (asks for a change or a new drawing) and
// uploads them to the team's panel, which uses the current one as the post's cover on Instagram and
// Facebook (LinkedIn and TikTok take it by hand).
import { useState } from 'react';
import { CheckCircle2, CloudUpload, ImageIcon, Loader2, Lock, RotateCcw, Sparkles, Wand2 } from 'lucide-react';
import type { EpisodeState } from '@shared/types';
import { FORMAT_LABEL, type VideoFormat } from '@shared/finalVideo';
import { COVER_FORMATS, coversPending, type CoversView } from '@shared/covers';
import { api, useLive } from '../lib/api';
import { Button, Card, cx, inputCls, Tooltip } from '../components/ui';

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

export function CoversCard({ episode, step, locked = null }: { episode: EpisodeState; step: number; locked?: string | null }) {
  const [view, reload] = useLive<CoversView>(() => api.coversView(episode.id), [episode.id], episode.id);
  const [message, setMessage] = useState('');
  const [target, setTarget] = useState<'both' | VideoFormat>('both');
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const state = episode.covers;
  const working = state?.status === 'working';
  const plan = view?.plan ?? null;
  const local = view?.local ?? [];
  const pending = coversPending(local, state);
  const current = (view?.remote ?? []).filter((c) => c.isCurrent);

  const create = () => api.act(episode.id, { step: 'publish', type: 'covers' });
  const redraw = (format?: VideoFormat) => api.act(episode.id, { step: 'publish', type: 'coversRedraw', format });
  const change = () => {
    if (!message.trim()) return;
    void api.act(episode.id, { step: 'publish', type: 'coversFeedback', message: message.trim(), format: target === 'both' ? undefined : target });
    setMessage('');
  };
  const upload = async () => {
    setError(null);
    setUploading(true);
    try {
      await api.uploadCovers(episode.id);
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

  return (
    <Card className="@container p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <span
            className={cx(
              'grid size-7 shrink-0 place-items-center rounded-full text-[12px] font-semibold',
              state?.uploaded && !pending ? 'bg-ok/15 text-ok' : 'brand-gradient text-white',
            )}
            aria-hidden="true"
          >
            {state?.uploaded && !pending ? <CheckCircle2 className="size-4" /> : step}
          </span>
          <div className="min-w-0">
            <h3 className="text-[15px] font-semibold text-ink">Miniaturas</h3>
            <p className="text-[12px] text-mute">La portada del video en 9:16 y 4:5. El panel la pone sola en Instagram y Facebook.</p>
          </div>
        </div>
        {plan && (
          <Button size="sm" variant="ghost" icon={<Sparkles className="size-3.5" />} disabled={working} onClick={() => void create()}>
            Crear de nuevo
          </Button>
        )}
      </div>

      {!plan && !local.length ? (
        <div className="mt-4 flex flex-col items-center gap-3 rounded-xl border border-dashed border-line-2 px-6 py-8 text-center">
          <span className="grid size-10 place-items-center rounded-full bg-panel-2">
            {working ? <Loader2 className="size-5 animate-spin text-brand" /> : <ImageIcon className="size-5 text-faint" />}
          </span>
          <p className="max-w-md text-[12.5px] leading-relaxed text-mute">
            {working
              ? 'Claude escribe el texto de la miniatura y Codex la dibuja en los dos formatos…'
              : 'Claude escribe un gancho corto, tres beneficios y el cierre a partir del guion; Codex dibuja la persona del episodio con Robly y el logo de Robles.AI.'}
          </p>
          {!working && (
            <Button variant="primary" icon={<Wand2 className="size-4" />} disabled={Boolean(locked)} onClick={() => void create()}>
              Crear miniaturas
            </Button>
          )}
          {!working && locked && (
            <p className="flex items-center gap-1.5 text-[12px] text-faint">
              <Lock className="size-3.5 shrink-0" /> {locked}
            </p>
          )}
        </div>
      ) : (
        <div className="mt-4 grid gap-5 @3xl:grid-cols-[auto_minmax(0,1fr)]">
          {/* The two covers, at their real shape. */}
          <div className="flex items-end justify-center gap-3 rounded-xl bg-[#0a0c11] p-3">
            {COVER_FORMATS.map((format) => {
              const img = local.find((c) => c.format === format);
              return (
                <figure key={format} className="space-y-1.5" style={{ width: format === '9x16' ? 150 : 210 }}>
                  <div className="relative overflow-hidden rounded-md bg-black" style={{ aspectRatio: format === '9x16' ? '9 / 16' : '4 / 5' }}>
                    {img ? (
                      <button type="button" className="no-drag block size-full" onClick={() => api.openPath(`${episode.dir}/${img.file}`)} aria-label={`Abrir la miniatura ${FORMAT_LABEL[format]}`}>
                        <img src={img.url} alt={`Miniatura ${FORMAT_LABEL[format]}`} className="size-full object-cover" />
                      </button>
                    ) : (
                      <div className="grid size-full place-items-center text-[11px] text-faint">Sin imagen</div>
                    )}
                    {working && (
                      <div className="absolute inset-0 grid place-items-center bg-black/55">
                        <Loader2 className="size-5 animate-spin text-white" />
                      </div>
                    )}
                  </div>
                  <figcaption className="flex items-center justify-between gap-1 text-[11px] text-mute">
                    <span>{FORMAT_LABEL[format]}</span>
                    {plan && (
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
                    )}
                  </figcaption>
                </figure>
              );
            })}
          </div>

          <div className="min-w-0 space-y-4">
            {/* What the cover says, to check the spelling and the promise. */}
            {plan && (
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

            {state?.status === 'error' && state.error && (
              <p className="selectable text-[12px] leading-snug text-bad" role="alert">
                {state.error}
              </p>
            )}

            {/* Ask for a change. */}
            {plan && (
              <div className="space-y-2">
                <label htmlFor={`cover-change-${episode.id}`} className="text-[12px] font-medium text-ink">
                  ¿Qué cambiarías?
                </label>
                <textarea
                  id={`cover-change-${episode.id}`}
                  className={cx(inputCls, 'min-h-[64px] resize-y')}
                  placeholder="Ej.: el gancho más corto, Robly más grande, que la persona sonría…"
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

            {/* Upload to the panel. */}
            {episode.source && (
              <div className="space-y-2 border-t border-line pt-4">
                <Button
                  className="w-full"
                  variant={pending ? 'primary' : 'secondary'}
                  icon={<CloudUpload className="size-4" />}
                  loading={uploading}
                  disabled={working || !local.length || Boolean(offline)}
                  onClick={() => void upload()}
                >
                  {state?.uploaded ? 'Subir de nuevo' : 'Subir miniaturas'}
                </Button>
                {offline ? (
                  <p className="text-[12px] leading-snug text-faint">{offline}</p>
                ) : error ? (
                  <p className="selectable text-[12px] leading-snug text-bad" role="alert">
                    No se pudieron subir las miniaturas: {error}
                  </p>
                ) : state?.uploaded && !pending ? (
                  <p className="flex items-start gap-1.5 text-[12px] leading-snug text-ok">
                    <CheckCircle2 className="mt-px size-3.5 shrink-0" /> En el panel como portada p{state.uploaded.version}. Se usa al publicar.
                  </p>
                ) : (
                  <p className="text-[12px] leading-snug text-faint">
                    {state?.uploaded
                      ? 'Cambiaste las miniaturas después de subirlas: súbelas de nuevo para que el panel use estas.'
                      : current.length
                        ? `El panel tiene la portada p${current[0].version}.`
                        : 'Aún no hay miniaturas en el panel.'}
                  </p>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </Card>
  );
}
