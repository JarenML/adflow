// The deliveries under way, outside Entrega: leaving the step (or the episode) loses neither the progress nor the
// error. In memory: a delivery cut by closing AdFlow just starts again.
import { useSyncExternalStore } from 'react';
import type { CoverVariant } from '@shared/covers';
import type { DeliveryPart, DeliveryProgress } from '@shared/finalVideo';
import { api } from './api';

export interface Delivery {
  busy: boolean;
  error: string | null;
  parts: Partial<Record<DeliveryPart, Pick<DeliveryProgress, 'state' | 'pct'>>>;
}

const NONE: Delivery = { busy: false, error: null, parts: {} };
const all = new Map<string, Delivery>();
const listeners = new Set<() => void>();
const set = (id: string, patch: Partial<Delivery>) => {
  all.set(id, { ...(all.get(id) ?? NONE), ...patch });
  listeners.forEach((l) => l());
};
let listening = false;

export function useDelivery(id: string): Delivery {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => all.get(id) ?? NONE,
  );
}

/** Forgets how the last one ended, before asking again. */
export const clearDelivery = (id: string) => set(id, NONE);

export async function sendDelivery(id: string, cover?: CoverVariant): Promise<void> {
  if (all.get(id)?.busy) return;
  // One listener for all, only of what is sent from here (automatic mode also reports its uploads).
  if (!listening) api.on('delivery', (p) => all.get(p.episodeId)?.busy && set(p.episodeId, { parts: { ...all.get(p.episodeId)!.parts, [p.part]: p } }));
  listening = true;
  set(id, { busy: true, error: null, parts: {} });
  try {
    await api.deliver(id, cover);
  } catch (err) {
    set(id, { error: String((err as Error).message ?? err).replace(/^.*?Error: /, '') });
  } finally {
    set(id, { busy: false });
  }
}
