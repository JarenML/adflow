// Monitoreo: the app-wide log (monitor.jsonl in the data folder). Never throws: logging must not break anything.
import fs from 'node:fs';
import path from 'node:path';
import type { MonitorEntry } from '@shared/monitor';
import { trimLines } from '@shared/monitor';
import { getDataDir } from './store';

/** ponytail: kept to the newest 5,000 lines (halved when it passes 10,000); a real log rotation if that falls short. */
const MAX_LINES = 10_000;

let listener: (e: MonitorEntry) => void = () => {};
let last = '';
let written = 0;

export const onMonitor = (fn: (e: MonitorEntry) => void) => (listener = fn);

const file = () => path.join(getDataDir(), 'monitor.jsonl');
export const monitorFile = file;

export function monitor(entry: Omit<MonitorEntry, 'at'>): void {
  try {
    // The same error told twice in a row (the step's status and its activity) is kept once.
    const key = `${entry.level}|${entry.episodeId}|${entry.message}`;
    if (key === last) return;
    last = key;
    const e: MonitorEntry = { at: new Date().toISOString(), ...entry };
    if (!getDataDir()) return;
    fs.appendFileSync(file(), `${JSON.stringify(e)}\n`);
    if (++written % 500 === 0) trim();
    listener(e);
  } catch {
    /* the log never breaks the app */
  }
}

function trim() {
  const lines = fs.readFileSync(file(), 'utf8').trim().split('\n');
  const kept = trimLines(lines, MAX_LINES);
  if (kept.length !== lines.length) fs.writeFileSync(file(), `${kept.join('\n')}\n`);
}

export function readMonitor(limit = 2000): MonitorEntry[] {
  try {
    if (!fs.existsSync(file())) return [];
    return fs
      .readFileSync(file(), 'utf8')
      .trim()
      .split('\n')
      .slice(-limit)
      .flatMap((l) => {
        try {
          return [JSON.parse(l) as MonitorEntry];
        } catch {
          return [];
        }
      });
  } catch {
    return [];
  }
}

export function clearMonitor(): void {
  try {
    fs.writeFileSync(file(), '');
    last = '';
  } catch {
    /* nothing to clear */
  }
}

/** An Error as text with its stack, for `detail`. */
export const errorDetail = (err: unknown) => (err instanceof Error ? (err.stack ?? err.message) : String(err));
