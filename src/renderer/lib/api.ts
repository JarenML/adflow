import { useCallback, useEffect, useState } from 'react';
import type { AdflowApi, ClaudeUsage, CodexUsage, TeamIdentity, TeamUser } from '@shared/api';
import type { ActivityEvent, EpisodeState, QueueSnapshot } from '@shared/types';

declare global {
  interface Window {
    adflow: AdflowApi;
  }
}

export const api = window.adflow;

/** Loads data and reloads it whenever the given episode changes (or any episode, without id). */
export function useLive<T>(load: () => Promise<T>, deps: unknown[], episodeId?: string): [T | undefined, () => void] {
  const [data, setData] = useState<T>();
  const reload = useCallback(() => {
    load().then(setData).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  useEffect(() => {
    reload();
    return api.on('episode', (e: EpisodeState) => {
      if (!episodeId || e.id === episodeId) reload();
    });
  }, [reload, episodeId]);
  return [data, reload];
}

export function useEpisode(id: string): EpisodeState | undefined {
  const [ep] = useLive(() => api.episode(id), [id], id);
  return ep;
}

export function useActivity(id: string): ActivityEvent[] {
  const [items, setItems] = useState<ActivityEvent[]>([]);
  useEffect(() => {
    api.activity(id).then(setItems);
    return api.on('activity', (a: ActivityEvent) => {
      if (a.episodeId === id) setItems((prev) => [...prev.slice(-300), a]);
    });
  }, [id]);
  return items;
}

/** The default Claude account's usage limits, updated every time AdFlow runs Claude (or on request). */
export function useClaudeUsage(): ClaudeUsage | undefined {
  const [u, setU] = useState<ClaudeUsage>();
  useEffect(() => {
    api.claudeUsage().then(setU);
    return api.on('claudeUsage', setU);
  }, []);
  return u;
}

/** Something of the connected panel, read now, every 10 minutes, on focus and when the connection changes. */
function useFromPanel<T>(load: () => Promise<T>): T | undefined {
  const [data, setData] = useState<T>();
  useEffect(() => {
    let asked = 0;
    let shown = 0;
    const read = () => {
      // An answer never replaces that of a later question: a slow one could be about the previous token.
      const mine = ++asked;
      load().then((x) => { if (mine > shown) { shown = mine; setData(x); } }).catch(() => {});
    };
    read();
    const timer = setInterval(read, 10 * 60_000);
    window.addEventListener('focus', read);
    const off = api.on('teamConnection', read);
    return () => {
      shown = Infinity;
      clearInterval(timer);
      window.removeEventListener('focus', read);
      off();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return data;
}

/** The team of the connected panel (name and logo). */
export const useTeamIdentity = (): TeamIdentity | null | undefined => useFromPanel(() => api.teamIdentity());

/** The person the saved token belongs to (null without a token). */
export const useTeamUser = (): TeamUser | null | undefined => useFromPanel(() => api.teamUser());

/** The Codex account's limits, read every minute while shown (Codex writes them as it runs). */
export function useCodexUsage(): CodexUsage | undefined {
  const [u, setU] = useState<CodexUsage>();
  useEffect(() => {
    const read = () => void api.codexUsage().then(setU).catch(() => {});
    read();
    const timer = setInterval(read, 60_000);
    return () => clearInterval(timer);
  }, []);
  return u;
}

export function useQueue(): QueueSnapshot | undefined {
  const [q, setQ] = useState<QueueSnapshot>();
  useEffect(() => {
    api.queue().then(setQ);
    return api.on('queue', setQ);
  }, []);
  return q;
}
