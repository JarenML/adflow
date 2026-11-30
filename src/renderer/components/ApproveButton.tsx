import { createContext, useContext, useState } from 'react';
import { ArrowRight } from 'lucide-react';
import { STEP_IDS, type EpisodeState, type StepId } from '@shared/types';
import { api } from '../lib/api';
import { Button } from './ui';

/** Lets a step's panel move the episode view to another step (set by EpisodeView). */
export const StepNavContext = createContext<(step: StepId) => void>(() => {});

/**
 * «Aprobar y seguir»: approves the step (if it isn't yet) and opens the next one.
 * On an already approved step it only moves on, so it never turns into a dead button.
 */
export function ApproveButton({ episode, step, disabled }: { episode: EpisodeState; step: StepId; disabled?: boolean }) {
  const goTo = useContext(StepNavContext);
  const [busy, setBusy] = useState(false);
  const approved = episode.steps[step].status === 'approved';
  const next = STEP_IDS[STEP_IDS.indexOf(step) + 1];

  const onClick = async () => {
    setBusy(true);
    try {
      if (!approved) await api.act(episode.id, { step, type: 'approve' });
      if (next) goTo(next);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Button size="sm" variant="primary" icon={<ArrowRight className="size-3.5" />} disabled={busy || (!approved && disabled)} onClick={onClick}>
      Aprobar y seguir
    </Button>
  );
}
