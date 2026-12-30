// «Regenerar»: make the video again, choosing what stays.
import { useState } from 'react';
import { Check, RefreshCw, TriangleAlert } from 'lucide-react';
import type { EpisodeState, StepId } from '@shared/types';
import { isMade, REGEN_PIECES, remadePieces, toggleKeep, type RegenPiece } from '@shared/regenerate';
import { api } from '../lib/api';
import { Button, cx, Modal } from './ui';

export function RegenerateButton({ episode, goTo }: { episode: EpisodeState; goTo: (s: StepId) => void }) {
  const [open, setOpen] = useState(false);
  if (!isMade(episode.steps, 'script')) return null;
  return (
    <>
      <Button size="sm" variant="secondary" icon={<RefreshCw className="size-3.5" />} title="Hacer el video de nuevo, eligiendo qué conservar" onClick={() => setOpen(true)}>
        Regenerar
      </Button>
      {open && <RegenerateModal episode={episode} onClose={() => setOpen(false)} goTo={goTo} />}
    </>
  );
}

export function RegenerateModal({ episode, onClose, goTo, initialKeep = ['script'] }: { episode: EpisodeState; initialKeep?: RegenPiece[]; onClose: () => void; goTo: (s: StepId) => void }) {
  const { steps } = episode;
  const [keep, setKeep] = useState<RegenPiece[]>(initialKeep);
  const [fromPrep, setFromPrep] = useState(false);
  const [auto, setAuto] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const pieces = REGEN_PIECES.filter((p) => !steps[p.id].skipped);
  const remade = remadePieces(steps, keep);
  const label = (id: RegenPiece) => REGEN_PIECES.find((p) => p.id === id)!.label;
  const all = keep.length === 0;
  const prep = all && fromPrep;

  const run = async () => {
    setBusy(true);
    setError('');
    try {
      const e = await api.regenerate(episode.id, { keep, fromPrep: prep, auto: auto && !prep });
      onClose();
      goTo(e.current);
    } catch (err) {
      setError(String((err as Error)?.message ?? err).replace(/^Error invoking remote method '[^']+': (Error: )?/, ''));
      setBusy(false);
    }
  };

  return (
    <Modal
      title="Regenerar el video"
      subtitle="La idea, la voz elegida y los modelos se mantienen. Marca lo que quieres conservar; lo demás se hace de nuevo."
      icon={<RefreshCw className="size-4" />}
      maxWidth={560}
      onClose={onClose}
      footer={
        <div className="flex items-center justify-between gap-3">
          <span className="text-[12px] text-faint">{remade.length ? `Se hará de nuevo: ${remade.map(label).join(', ')}.` : 'Desmarca algo para hacerlo de nuevo.'}</span>
          <Button variant="primary" loading={busy} disabled={!remade.length} icon={<RefreshCw className="size-4" />} onClick={() => void run()}>
            {all ? 'Regenerar todo' : 'Regenerar'}
          </Button>
        </div>
      }
    >
      <button
        className={cx('no-drag mb-3 w-full rounded-xl border px-3.5 py-2.5 text-left text-[13px] font-medium', all ? 'border-brand/60 bg-brand/10 text-ink' : 'border-line bg-panel-2/40 text-mute hover:text-ink')}
        aria-pressed={all}
        onClick={() => setKeep([])}
      >
        Regenerar todo, sin conservar nada
      </button>
      <p className="mb-2 text-[12px] font-medium text-mute">O conserva:</p>
      <ul className="space-y-2">
        {pieces.map((p) => {
          const made = isMade(steps, p.id);
          const on = keep.includes(p.id);
          return (
            <li key={p.id}>
              <label className={cx('flex items-center gap-3 rounded-xl border px-3.5 py-2.5', on ? 'border-ok/40 bg-ok/5' : 'border-line bg-panel-2/40', made ? 'cursor-pointer' : 'opacity-50')}>
                <input type="checkbox" className="size-4 accent-[#7c5cff]" checked={on} disabled={!made} onChange={() => setKeep(toggleKeep(steps, keep, p.id))} />
                <span className="min-w-0 flex-1">
                  <span className="block text-[13px] font-medium text-ink">{p.label}</span>
                  <span className="block text-[12px] text-mute">{p.hint}</span>
                </span>
                <span className={cx('flex shrink-0 items-center gap-1 text-[12px]', on ? 'text-ok' : 'text-faint')}>
                  {on && <Check className="size-3.5" />}
                  {!made ? 'Aún no está hecho' : on ? 'Se conserva' : 'De nuevo'}
                </span>
              </label>
            </li>
          );
        })}
      </ul>
      <div className="mt-4 space-y-2 text-[12.5px] text-mute">
        {all && (
          <label className="flex cursor-pointer items-center gap-2">
            <input type="checkbox" className="size-4 accent-[#7c5cff]" checked={fromPrep} onChange={(e) => setFromPrep(e.target.checked)} />
            Volver primero a Preparación, para cambiar el estilo o las opciones
          </label>
        )}
        {!prep && (
          <label className="flex cursor-pointer items-center gap-2">
            <input type="checkbox" className="size-4 accent-[#7c5cff]" checked={auto} onChange={(e) => setAuto(e.target.checked)} />
            Hacerlo todo solo, en modo automático (gasta créditos sin volver a preguntar)
          </label>
        )}
      </div>
      <div className="mt-4 flex items-start gap-2 rounded-xl border border-warn/25 bg-warn/5 p-3 text-[12px] text-warn">
        <TriangleAlert className="mt-0.5 size-4 shrink-0" />
        <span>
          Lo que se rehace vuelve a gastar tokens y créditos. Lo anterior no se borra: queda en la carpeta del episodio (.adflow/versions).
          {(episode.delivered || episode.publication) && ' Este video ya se entregó: el panel sigue con la versión anterior, y puede publicarla, hasta que entregues la nueva.'}
        </span>
      </div>
      {error && <p className="selectable mt-3 text-[12.5px] text-bad">{error}</p>}
    </Modal>
  );
}
