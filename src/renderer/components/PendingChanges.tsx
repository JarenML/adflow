// Changes agreed in the chat for this step, asked from another one or together with others: they wait here
// until the person applies them.
import { useContext } from 'react';
import { Check, PencilLine, X } from 'lucide-react';
import { firstPending, STEPS, type EpisodeState, type StepId } from '@shared/types';
import { api } from '../lib/api';
import { StepNavContext } from './ApproveButton';
import { Button } from './ui';

export function PendingChanges({ episode, step }: { episode: EpisodeState; step: StepId }) {
  const goTo = useContext(StepNavContext);
  const list = episode.steps[step].pending;
  if (!list?.length) return null;
  const working = episode.steps[step].status === 'working';
  const first = firstPending(episode.steps)!;
  const label = (s: StepId) => STEPS.find((x) => x.id === s)!.label;
  const discard = (at?: string) => void api.act(episode.id, { step, type: 'discardPending', at });
  return (
    <div className="mb-5 rounded-xl border border-warn/40 bg-warn/5 px-4 py-3" role="status">
      <p className="flex items-center gap-2 text-[13px] font-semibold text-warn">
        <PencilLine className="size-4" /> {list.length === 1 ? 'Cambio pendiente del chat' : `${list.length} cambios pendientes del chat`}
      </p>
      <ul className="mt-2 space-y-1.5">
        {list.map((c) => (
          <li key={c.at} className="flex items-start gap-2 text-[13px] text-ink">
            <span className="selectable min-w-0 flex-1 whitespace-pre-wrap break-words">{c.summary}</span>
            {step !== 'voice' && (
              <button className="no-drag grid size-6 shrink-0 place-items-center rounded-md text-faint hover:bg-panel-2 hover:text-ink disabled:opacity-40" disabled={working} title="Descartar este cambio" aria-label="Descartar este cambio" onClick={() => discard(c.at)}>
                <X className="size-3.5" />
              </button>
            )}
          </li>
        ))}
      </ul>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        {step === 'voice' ? (
          <Button size="sm" variant="primary" icon={<Check className="size-3.5" />} disabled={working} onClick={() => discard()}>
            Listo, ya lo hice
          </Button>
        ) : first !== step ? (
          <>
            <Button size="sm" onClick={() => goTo(first)}>
              Ir a {label(first)}
            </Button>
            <span className="text-[12px] text-mute">Aplica antes los cambios de {label(first)}: este paso depende de él.</span>
          </>
        ) : (
          <Button size="sm" variant="primary" icon={<PencilLine className="size-3.5" />} loading={working} onClick={() => void api.act(episode.id, { step, type: 'applyPending' })}>
            {working ? 'Trabajando…' : list.length === 1 ? 'Corregir con este cambio' : 'Corregir con estos cambios'}
          </Button>
        )}
      </div>
    </div>
  );
}
