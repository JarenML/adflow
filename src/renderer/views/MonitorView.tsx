// Monitoreo: the app-wide log, newest first: errors of every episode and of the app, plus the milestones, to
// find where something failed. Each line opens its detail (stack, arguments) and can be copied.
import { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, ChevronRight, CircleAlert, Copy, FileText, Info, Trash2 } from 'lucide-react';
import type { StepId } from '@shared/types';
import { STEPS } from '@shared/types';
import { filterMonitor, MONITOR_AREA_LABEL, monitorText, type MonitorEntry, type MonitorLevel } from '@shared/monitor';
import { api } from '../lib/api';
import { Button, cx, Empty, inputCls } from '../components/ui';

const SEEN_KEY = 'adflow.monitorSeen';
const LEVELS: { id: MonitorLevel | 'all'; label: string }[] = [
  { id: 'all', label: 'Todo' },
  { id: 'error', label: 'Errores' },
  { id: 'warn', label: 'Avisos' },
  { id: 'info', label: 'Eventos' },
];
const ICON = { error: CircleAlert, warn: AlertTriangle, info: Info } as const;
const TONE = { error: 'text-bad', warn: 'text-warn', info: 'text-mute' } as const;

/** Every entry, kept live. */
export function useMonitor(): MonitorEntry[] {
  const [list, setList] = useState<MonitorEntry[]>([]);
  useEffect(() => {
    api.monitorEntries().then(setList);
    return api.on('monitor', (e) => setList((prev) => [...prev.slice(-1999), e]));
  }, []);
  return list;
}

/** Errors since the last visit to Monitoreo, for the sidebar's badge. */
export function unseenErrors(list: MonitorEntry[]): number {
  const seen = localStorage.getItem(SEEN_KEY) ?? '';
  return list.filter((e) => e.level === 'error' && e.at > seen).length;
}

const time = (iso: string) => new Date(iso).toLocaleString('es-PE', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false });
const stepLabel = (s?: StepId) => STEPS.find((x) => x.id === s)?.label;

export function MonitorView({ entries, onOpen }: { entries: MonitorEntry[]; onOpen: (id: string, step?: StepId) => void }) {
  const [level, setLevel] = useState<MonitorLevel | 'all'>('error');
  const [query, setQuery] = useState('');
  const [episodeId, setEpisodeId] = useState('');
  const [open, setOpen] = useState<string | null>(null);
  const [cleared, setCleared] = useState('');
  // Opening Monitoreo marks what is here as seen.
  useEffect(() => {
    const last = entries.at(-1)?.at;
    if (last) localStorage.setItem(SEEN_KEY, last);
  }, [entries]);

  const live = entries.filter((e) => e.at > cleared);
  const shown = useMemo(() => filterMonitor(live, { level, query, episodeId: episodeId || undefined }), [live, level, query, episodeId]);
  const counts = { all: live.length, error: 0, warn: 0, info: 0 } as Record<MonitorLevel | 'all', number>;
  for (const e of live) counts[e.level]++;
  const episodes = [...new Map(live.filter((e) => e.episodeId).map((e) => [e.episodeId!, e.episodeTitle ?? e.episodeId!])).entries()];

  const copy = (text: string) => void navigator.clipboard.writeText(text);
  const clear = async () => {
    if (!confirm('¿Borrar todo el registro de Monitoreo?')) return;
    await api.monitorClear();
    setCleared(new Date().toISOString());
  };

  return (
    <div className="@container flex min-h-0 flex-1 flex-col">
      <header className="shrink-0 px-4 pt-5 @min-[64rem]:px-8 @min-[64rem]:pt-8">
        <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight">Monitoreo</h1>
            <p className="mt-1 text-[13px] text-mute">Errores y eventos importantes de todos los episodios y de AdFlow, para saber dónde falló algo.</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button icon={<Copy className="size-4" />} disabled={!shown.length} onClick={() => copy(shown.map(monitorText).join('\n\n'))}>
              Copiar lo visible
            </Button>
            <Button icon={<FileText className="size-4" />} onClick={() => void api.monitorFile().then((f) => api.openPath(f))}>
              Abrir archivo
            </Button>
            <Button variant="danger" icon={<Trash2 className="size-4" />} disabled={!live.length} onClick={() => void clear()}>
              Limpiar
            </Button>
          </div>
        </div>
        <div className="mb-4 flex flex-wrap items-center gap-3">
          <div className="flex gap-1 rounded-lg border border-line bg-panel p-1 text-[12.5px]">
            {LEVELS.map((l) => (
              <button key={l.id} className={cx('no-drag rounded-md px-3 py-1.5 font-medium', level === l.id ? 'bg-panel-2 text-ink' : 'text-mute hover:text-ink')} onClick={() => setLevel(l.id)}>
                {l.label} <span className="ml-0.5 text-faint">{counts[l.id]}</span>
              </button>
            ))}
          </div>
          <select className={cx(inputCls, 'w-auto max-w-[18rem]')} value={episodeId} onChange={(e) => setEpisodeId(e.target.value)} aria-label="Episodio">
            <option value="">Todos los episodios</option>
            {episodes.map(([id, title]) => (
              <option key={id} value={id}>
                {title}
              </option>
            ))}
          </select>
          <input className={cx(inputCls, 'min-w-0 flex-[1_1_14rem]')} placeholder="Buscar en mensajes y detalles" value={query} onChange={(e) => setQuery(e.target.value)} />
        </div>
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-8 @min-[64rem]:px-8">
        {!shown.length ? (
          <Empty icon={<Info className="size-5" />} title={level === 'error' ? 'Sin errores registrados' : 'Nada con estos filtros'} hint="Aquí aparece cada fallo con el episodio, el paso y su detalle." />
        ) : (
          <ul className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-panel">
            {shown.map((e, i) => {
              const key = `${e.at}-${i}`;
              const Icon = ICON[e.level];
              const isOpen = open === key;
              return (
                <li key={key} className="text-[12.5px]">
                  <button className="no-drag flex w-full items-start gap-3 px-4 py-2.5 text-left hover:bg-panel-2/50" onClick={() => setOpen(isOpen ? null : key)} aria-expanded={isOpen}>
                    <Icon className={cx('mt-0.5 size-4 shrink-0', TONE[e.level])} />
                    <span className="w-32 shrink-0 font-mono text-[11.5px] text-faint">{time(e.at)}</span>
                    <span className="min-w-0 flex-1">
                      <span className={cx('block break-words', e.level === 'info' ? 'text-mute' : 'text-ink')}>{e.message}</span>
                      <span className="mt-0.5 block truncate text-[11.5px] text-faint">
                        {[MONITOR_AREA_LABEL[e.area], e.episodeTitle, stepLabel(e.step)].filter(Boolean).join(' · ')}
                      </span>
                    </span>
                    <ChevronRight className={cx('mt-0.5 size-4 shrink-0 text-faint transition-transform', isOpen && 'rotate-90')} />
                  </button>
                  {isOpen && (
                    <div className="space-y-2 bg-[#0a0c11] px-4 pb-3 pl-11 pt-1">
                      {e.detail && <pre className="selectable max-h-72 overflow-auto whitespace-pre-wrap break-words rounded-lg border border-line bg-panel p-3 font-mono text-[11.5px] text-mute">{e.detail}</pre>}
                      <div className="flex flex-wrap gap-2">
                        <Button size="sm" icon={<Copy className="size-3.5" />} onClick={() => copy(monitorText(e))}>
                          Copiar
                        </Button>
                        {e.episodeId && (
                          <Button size="sm" variant="ghost" onClick={() => onOpen(e.episodeId!, e.step)}>
                            Abrir episodio{e.step ? ` en ${stepLabel(e.step)}` : ''}
                          </Button>
                        )}
                      </div>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}
