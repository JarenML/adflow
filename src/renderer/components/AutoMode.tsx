// Modo automático: the setup that checks every choice before queueing, and the queue shown in the library.
import { useState } from 'react';
import { ArrowRight, Check, CircleAlert, Square, Zap } from 'lucide-react';
import type { EpisodeState, StepId } from '@shared/types';
import { STEPS } from '@shared/types';
import { autoChecklist, sendsToPanel, type AutoState } from '@shared/auto';
import { isClipScene } from '@shared/schemas';
import { CLIP_S, DEFAULT_VIDEO_MODEL, videoModelFor } from '@shared/videoModels';
import { api, useLive } from '../lib/api';
import { Button, cx, Modal } from './ui';

const stepLabel = (s?: StepId) => STEPS.find((x) => x.id === s)?.label ?? '';

/** Header button of an episode: queue it (after the checklist), or take it out / stop it. */
export function AutoButton({ episode, goTo }: { episode: EpisodeState; goTo: (s: StepId) => void }) {
  const [open, setOpen] = useState(false);
  const a = episode.auto;
  if (a?.state === 'queued' || a?.state === 'running')
    return (
      <Button size="sm" variant="secondary" icon={<Square className="size-3.5" />} title="Quitar de la cola / detener" onClick={() => api.act(episode.id, { step: episode.current, type: 'autoStop' })}>
        {a.state === 'queued' ? 'En cola' : `Automático · ${stepLabel(a.step)}`}
      </Button>
    );
  if (episode.steps.script.status !== 'approved' || episode.steps.publish.status === 'approved') return null;
  if (a?.state === 'review')
    return <span className="rounded-lg border border-ok/30 bg-ok/10 px-2.5 py-1 text-[12px] text-ok">{a.uploaded ? 'En el panel · falta entregar' : 'Listo para aprobar'}</span>;
  return (
    <>
      <Button size="sm" variant={a?.state === 'error' ? 'danger' : 'secondary'} icon={<Zap className="size-3.5" />} title={a?.error} onClick={() => setOpen(true)}>
        {a?.state === 'error' ? 'Reintentar automático' : 'Modo automático'}
      </Button>
      {open && <AutoSetup episode={episode} onClose={() => setOpen(false)} goTo={(s) => (setOpen(false), goTo(s))} />}
    </>
  );
}

const COVER_HINT = {
  ambas: 'Hace las tres; la ilustrada queda como portada.',
  ilustrada: 'Codex la dibuja (9:16 y 4:5).',
  intermedia: 'Codex dibuja la escena y AdFlow le pone los textos (9:16 y 4:5).',
  minimalista: 'AdFlow la compone con las imágenes del episodio (9:16 y 4:5).',
} as const;

function AutoSetup({ episode, onClose, goTo }: { episode: EpisodeState; onClose: () => void; goTo: (s: StepId) => void }) {
  const [script] = useLive(() => api.script(episode.id), [episode.id], episode.id);
  const [coverStyle, setCoverStyle] = useState<NonNullable<AutoState['coverStyle']>>(episode.auto?.coverStyle ?? 'ambas');
  const clipScenes = (script?.script?.escenas ?? []).filter((s) => isClipScene(s) && !!s.imagen).length;
  const checks = script ? autoChecklist(episode, clipScenes) : [];
  const ready = !!script && checks.every((c) => c.ok);
  const panel = sendsToPanel(episode);
  const queue = () => {
    void api.act(episode.id, { step: episode.current, type: 'autoQueue', coverStyle });
    onClose();
  };
  return (
    <Modal
      title="Modo automático"
      subtitle={`Sigue solo hasta Entrega${panel ? ' y lo sube al panel' : ''}. Nunca lo marca como entregado: eso lo haces tú.`}
      icon={<Zap className="size-4" />}
      maxWidth={560}
      onClose={onClose}
      footer={
        <div className="flex items-center justify-between gap-3">
          <span className="text-[12px] text-faint">{ready ? 'Todo listo. Se hará después de los que ya están en cola.' : 'Completa lo que falta para ponerlo en cola.'}</span>
          <Button variant="primary" disabled={!ready} icon={<Zap className="size-4" />} onClick={queue}>
            Poner en cola
          </Button>
        </div>
      }
    >
      {episode.auto?.state === 'error' && episode.auto.error && (
        <div className="selectable mb-4 rounded-xl border border-bad/30 bg-bad/5 px-4 py-3 text-[12.5px] text-bad">La última vez se detuvo: {episode.auto.error}</div>
      )}
      <ul className="space-y-2">
        {checks.map((c) => (
          <li key={c.id} className="flex items-center gap-3 rounded-xl border border-line bg-panel-2/40 px-3.5 py-2.5">
            <span className={cx('grid size-6 shrink-0 place-items-center rounded-full', c.ok ? 'bg-ok/15 text-ok' : 'bg-warn/15 text-warn')}>
              {c.ok ? <Check className="size-3.5" /> : <CircleAlert className="size-3.5" />}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-[13px] font-medium text-ink">{c.label}</span>
              <span className="block truncate text-[12px] text-mute">{c.detail}</span>
            </span>
            {c.id === 'clips' && !c.ok && (
              <Button size="sm" title={`${videoModelFor(episode.providers.video, DEFAULT_VIDEO_MODEL).label} · 1080p`} onClick={() => void saveDefaultClips(episode)}>
                Usar predeterminado
              </Button>
            )}
            {c.id === 'feed' && !c.ok ? (
              <Button size="sm" onClick={() => void api.patchEpisode(episode.id, { feed45: true })}>
                Activar
              </Button>
            ) : (
              c.step && (
                <Button size="sm" variant="ghost" icon={<ArrowRight className="size-3.5" />} onClick={() => goTo(c.step!)}>
                  {c.ok ? 'Cambiar' : 'Elegir'}
                </Button>
              )
            )}
          </li>
        ))}
        <li className="flex items-center gap-3 rounded-xl border border-line bg-panel-2/40 px-3.5 py-2.5">
          <span className="grid size-6 shrink-0 place-items-center rounded-full bg-ok/15 text-ok">
            <Check className="size-3.5" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-[13px] font-medium text-ink">Miniaturas</span>
            <span className="block text-[12px] text-mute">{COVER_HINT[coverStyle]}</span>
          </span>
          <div className="flex gap-1 rounded-lg border border-line bg-panel p-1 text-[12px]">
            {(['ambas', 'ilustrada', 'intermedia', 'minimalista'] as const).map((s) => (
              <button key={s} className={cx('no-drag rounded-md px-2.5 py-1 font-medium capitalize', coverStyle === s ? 'bg-panel-2 text-ink' : 'text-mute hover:text-ink')} onClick={() => setCoverStyle(s)}>
                {s === 'ambas' ? 'todas' : s}
              </button>
            ))}
          </div>
        </li>
      </ul>
    </Modal>
  );
}

/** Saves the model Videos shows by default, as if it had been picked there. */
const saveDefaultClips = (e: EpisodeState) =>
  api.patchEpisode(e.id, { videoConfig: { provider: e.providers.video, model: videoModelFor(e.providers.video, DEFAULT_VIDEO_MODEL).id, durationS: CLIP_S, resolution: '1080p' } });

const STATE_LABEL = { queued: 'En cola', running: 'Trabajando', review: 'Para aprobar', error: 'Detenido' } as const;
const STATE_TONE = { queued: 'text-mute', running: 'text-brand-2', review: 'text-ok', error: 'text-bad' } as const;

/** The modo automático queue, in the order it runs, plus the ones done or stopped. Nothing when empty. */
export function AutoQueue({ onOpen }: { onOpen: (id: string) => void }) {
  const [episodes] = useLive(() => api.episodes(), []);
  const order = { running: 0, queued: 1, error: 2, review: 3 } as const;
  const list = (episodes ?? [])
    .filter((e) => e.auto && e.steps.publish.status !== 'approved')
    .sort((a, b) => order[a.auto!.state] - order[b.auto!.state] || a.auto!.queuedAt.localeCompare(b.auto!.queuedAt));
  if (!list.length) return null;
  let place = 0;
  return (
    <section className="mb-6 rounded-2xl border border-line bg-panel/60 p-4">
      <h2 className="mb-3 flex items-center gap-2 text-[13px] font-semibold">
        <Zap className="size-4 text-brand-2" /> Cola del modo automático
        <span className="font-normal text-faint">· uno a la vez</span>
      </h2>
      <ul className="space-y-1.5">
        {list.map((e) => {
          const a = e.auto!;
          const n = a.state === 'queued' ? ++place : null;
          return (
            <li key={e.id} className="flex items-center gap-3 rounded-xl bg-panel-2/40 px-3 py-2">
              <span className="w-6 shrink-0 text-center font-mono text-[11px] text-faint">{n ?? ''}</span>
              <button className="no-drag min-w-0 flex-1 truncate text-left text-[13px] text-ink hover:underline" onClick={() => onOpen(e.id)} title={e.title}>
                {e.caseNumber ? `#${e.caseNumber} · ` : ''}
                {e.title}
              </button>
              <span className={cx('shrink-0 text-[12px]', STATE_TONE[a.state])} title={a.error}>
                {STATE_LABEL[a.state]}
                {a.state === 'running' && a.step ? ` · ${stepLabel(a.step)}` : ''}
                {a.state === 'review' && a.uploaded ? ' · en el panel' : ''}
              </span>
              {(a.state === 'queued' || a.state === 'running') && (
                <Button size="sm" variant="ghost" icon={<Square className="size-3.5" />} onClick={() => api.act(e.id, { step: e.current, type: 'autoStop' })}>
                  {a.state === 'queued' ? 'Quitar' : 'Detener'}
                </Button>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
