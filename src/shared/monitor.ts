// Monitoreo: one log for the whole app (errors of every episode, of the IPC calls, of the main process and the
// window, plus the important milestones), to find where something failed.

export type MonitorLevel = 'error' | 'warn' | 'info';

/** Where it happened. */
export type MonitorArea = 'paso' | 'automático' | 'panel' | 'ipc' | 'proceso' | 'ventana' | 'actualizador';

export interface MonitorEntry {
  at: string;
  level: MonitorLevel;
  area: MonitorArea;
  message: string;
  episodeId?: string;
  episodeTitle?: string;
  step?: import('./types').StepId;
  /** Stack, arguments, state: what helps to find the cause. */
  detail?: string;
}

export const MONITOR_AREA_LABEL: Record<MonitorArea, string> = {
  paso: 'Paso',
  automático: 'Modo automático',
  panel: 'Panel',
  ipc: 'Llamada interna',
  proceso: 'Proceso principal',
  ventana: 'Ventana',
  actualizador: 'Actualizador',
};

/** Pure: the entries that match the filters, newest first. */
export function filterMonitor(list: MonitorEntry[], f: { level?: MonitorLevel | 'all'; query?: string; episodeId?: string }): MonitorEntry[] {
  const q = f.query?.trim().toLowerCase();
  return list
    .filter((e) => (!f.level || f.level === 'all' || e.level === f.level) && (!f.episodeId || e.episodeId === f.episodeId))
    .filter((e) => !q || [e.message, e.detail, e.episodeTitle, e.area, e.step].some((x) => x?.toLowerCase().includes(q)))
    .reverse();
}

/** Pure: one entry as plain text, to paste it in a message to whoever fixes it. */
export function monitorText(e: MonitorEntry): string {
  const where = [MONITOR_AREA_LABEL[e.area], e.episodeTitle, e.step].filter(Boolean).join(' · ');
  return `[${e.at}] ${e.level.toUpperCase()} ${where}\n${e.message}${e.detail ? `\n${e.detail}` : ''}`;
}

/** Pure: the lines to keep when the log grows past `max` lines: the newest half. */
export const trimLines = (lines: string[], max: number) => (lines.length > max ? lines.slice(-Math.floor(max / 2)) : lines);
