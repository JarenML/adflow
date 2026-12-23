import { createContext, useContext, useEffect, useRef, useState, type MouseEvent } from 'react';
import { ArrowRight } from 'lucide-react';
import { stepAfterApproval, type EpisodeState, type StepId } from '@shared/types';
import { api } from '../lib/api';
import { Button } from './ui';

/** Lets a step's panel move the episode view to another step (set by EpisodeView). */
export const StepNavContext = createContext<(step: StepId) => void>(() => {});

/** Clicks this soon after the button appears are ignored (see below). */
const ARRIVAL_GUARD_MS = 600;

/**
 * «Aprobar y seguir»: approves the step (if it isn't yet) and opens the next step still to do, skipping
 * the ones already approved (e.g. Voz after a narrator line changed, past Imágenes and Videos).
 * On an already approved step it only moves on, so it never turns into a dead button.
 */
export function ApproveButton({
  episode,
  step,
  disabled,
  variant = 'primary',
}: {
  episode: EpisodeState;
  step: StepId;
  disabled?: boolean;
  /** Secondary when another action comes first on the step (e.g. render the pending changes). */
  variant?: 'primary' | 'secondary';
}) {
  const goTo = useContext(StepNavContext);
  const [busy, setBusy] = useState(false);
  const approved = episode.steps[step].status === 'approved';
  const shownAt = useRef(0);
  // Every step has this button in the same corner: a double click on one step's button would land its
  // second click on the next step's button and skip a step. A click right after arriving is that.
  useEffect(() => {
    shownAt.current = Date.now();
  }, []);

  const onClick = async (ev: MouseEvent) => {
    if (ev.detail > 1 || Date.now() - shownAt.current < ARRIVAL_GUARD_MS) return;
    // Decided before approving, from the statuses the later steps already have.
    const next = stepAfterApproval(episode.steps, step);
    setBusy(true);
    try {
      if (!approved) await api.act(episode.id, { step, type: 'approve' });
      if (next) goTo(next);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Button size="sm" variant={variant} icon={<ArrowRight className="size-3.5" />} disabled={busy || (!approved && (disabled || !!episode.steps[step].pending?.length))} onClick={(ev) => void onClick(ev)}>
      Aprobar y seguir
    </Button>
  );
}
