// Episode library: every episode of the active source, grouped by the four team statuses.
// Select several pending ones to create them and write their scripts in one batch.
import { useCallback, useEffect, useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { CircleDashed, Eye, Layers, MonitorSmartphone, Play, RefreshCw, Search, Wand2 } from 'lucide-react';
import type { LibraryItem, TeamStatus } from '@shared/types';
import { TEAM_STATUSES, TEAM_STATUS_LABEL } from '@shared/progress';
import { api } from '../lib/api';
import { Button, cx, Empty, inputCls, Tag, TeamStatusPill } from '../components/ui';
import { WatchView } from './WatchView';

/** Groups spellings of the same business type ("Clínicas…" / "clinicas…  "). */
function businessKey(b?: string): string {
  return (b ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
}

type Tab = TeamStatus | 'todos';
const TABS: Tab[] = ['todos', ...TEAM_STATUSES];

/** Newest first: last change (or creation) when known; without dates, the newest in the source (higher id). */
function byRecent(a: LibraryItem, b: LibraryItem): number {
  const t = (i: LibraryItem) => Date.parse(i.updatedAt ?? i.createdAt ?? '') || 0;
  const n = (i: LibraryItem) => Number(/\d+$/.exec(i.id)?.[0] ?? 0);
  return t(b) - t(a) || n(b) - n(a) || (b.caseNumber ?? 0) - (a.caseNumber ?? 0);
}

const rtf = new Intl.RelativeTimeFormat('es', { numeric: 'auto' });
/** «hace 3 horas», «ayer»… */
function ago(iso: string): string {
  const s = (Date.parse(iso) - Date.now()) / 1000;
  for (const [unit, sec] of [['year', 31536000], ['month', 2592000], ['day', 86400], ['hour', 3600], ['minute', 60]] as const)
    if (Math.abs(s) >= sec) return rtf.format(Math.round(s / sec), unit);
  return 'ahora';
}

const TAB_LABEL: Record<Tab, string> = {
  todos: 'Todos',
  pendiente: 'Pendientes',
  en_produccion: 'En proceso',
  terminado: 'Terminados',
  publicado: 'Publicados',
};

export function LibraryView({ onOpen, onCreate }: { onOpen: (id: string) => void; onCreate: (sourceEpisodeId: string) => void }) {
  const [items, setItems] = useState<LibraryItem[]>();
  const [loadError, setLoadError] = useState('');
  const [refreshing, setRefreshing] = useState(false);
  /** Loads the library from the episode source (the admin may be slow or unreachable). */
  const reload = useCallback(async () => {
    setRefreshing(true);
    try {
      setItems(await api.library());
      setLoadError('');
    } catch (err) {
      setLoadError(String((err as Error)?.message ?? err).replace(/^Error invoking remote method '[^']+': (Error: )?/, ''));
      setItems((prev) => prev ?? []);
    } finally {
      setRefreshing(false);
    }
  }, []);
  // On open, and every time the window gets focus again (changes made in the admin show up).
  useEffect(() => {
    void reload();
    const onFocus = () => void reload();
    window.addEventListener('focus', onFocus);
    return () => window.removeEventListener('focus', onFocus);
  }, [reload]);
  const [tab, setTab] = useState<Tab>('todos');
  const [query, setQuery] = useState('');
  /** Normalized business type to filter by ('' = all). */
  const [business, setBusiness] = useState('');
  const [picked, setPicked] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [me, setMe] = useState<string>();
  useEffect(() => {
    api.getSettings().then((s) => setMe(s.episodeSource === 'produccion-redes' ? s.team?.userName : undefined));
  }, []);
  const takenByOther = (i: LibraryItem) => !i.episodeId && !!i.assignee && !!me && i.assignee !== me;
  /** Yours, already started (or finished) on another computer: it is only consulted here, never created. */
  const startedElsewhere = (i: LibraryItem) => !i.episodeId && !!me && i.status !== 'pendiente' && !takenByOther(i);
  /** An episode someone else is producing, open read-only (never claimed nor created here). */
  const [watching, setWatching] = useState<string>();
  const clean = (err: unknown) => String((err as Error)?.message ?? err).replace(/^Error invoking remote method '[^']+': (Error: )?/, '');
  const list = items ?? [];
  /** Business types present in the current tab (with how many episodes each), A→Z. */
  const businesses = useMemo(() => {
    const byKey = new Map<string, { label: string; count: number }>();
    for (const i of list) {
      if (tab !== 'todos' && i.status !== tab) continue;
      const key = businessKey(i.businessType);
      if (!key) continue;
      const b = byKey.get(key);
      if (b) b.count++;
      else byKey.set(key, { label: i.businessType.trim(), count: 1 });
    }
    return [...byKey.entries()].map(([key, b]) => ({ key, ...b })).sort((a, b) => a.label.localeCompare(b.label, 'es'));
  }, [list, tab]);
  const inBusiness = useCallback((i: LibraryItem) => !business || businessKey(i.businessType) === business, [business]);
  const counts = useMemo(
    () => Object.fromEntries(TABS.map((s) => [s, list.filter((i) => (s === 'todos' || i.status === s) && inBusiness(i)).length])) as Record<Tab, number>,
    [list, inBusiness],
  );
  const shown = useMemo(
    () =>
      list
        .filter((i) => (tab === 'todos' || i.status === tab) && inBusiness(i))
        .filter((i) => !query || `${i.title} ${i.businessType} ${i.solution} ${i.summary}`.toLowerCase().includes(query.toLowerCase()))
        .sort(byRecent),
    [list, tab, query, inBusiness],
  );

  const open = async (i: LibraryItem) => {
    setError('');
    // A pending episode goes to Crear: its Preparación is only a draft there and nothing is saved on
    // this computer until «Siguiente: Guion».
    if (!i.episodeId && i.status === 'pendiente') return onCreate(i.id);
    try {
      const e = await api.createEpisode(i.id);
      reload();
      onOpen(e.id);
    } catch (err) {
      setError(clean(err));
      reload();
    }
  };

  /** Creates the selected episodes and starts their scripts; the queue runs them in parallel. */
  const batch = async () => {
    setBusy(true);
    for (const id of picked) {
      const e = await api.createEpisode(id).catch((err) => {
        setError(clean(err));
        return null;
      });
      if (!e) continue;
      if (e.steps.prep.status !== 'approved') await api.act(e.id, { step: 'prep', type: 'approve' });
      if (e.steps.script.status !== 'review' && e.steps.script.status !== 'approved') await api.act(e.id, { step: 'script', type: 'generate' });
    }
    setPicked([]);
    setBusy(false);
    reload();
  };

  const watched = watching ? items?.find((i) => i.id === watching) : undefined;
  if (watched) return <WatchView item={watched} mine={!takenByOther(watched)} onBack={() => setWatching(undefined)} onRefresh={reload} />;

  return (
    <div className="mx-auto max-w-[1180px] px-8 py-8">
      <div className="mb-6 flex items-end justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Biblioteca de episodios</h1>
          <p className="mt-1 text-[13px] text-mute">Todos los episodios, organizados por estado.</p>
        </div>
        <div className="flex items-center gap-2">
          <Button icon={<RefreshCw className={cx('size-4', refreshing && 'animate-spin')} />} disabled={refreshing} onClick={() => void reload()}>
            Actualizar
          </Button>
        {picked.length > 0 && (
          <Button variant="primary" loading={busy} icon={<Layers className="size-4" />} onClick={batch}>
            Generar {picked.length} guion{picked.length > 1 ? 'es' : ''} en lote
          </Button>
        )}
        </div>
      </div>

      <div className="mb-4 flex items-center gap-3">
        <div className="flex gap-1 rounded-lg border border-line bg-panel p-1 text-[12.5px]">
          {TABS.map((s) => (
            <button key={s} className={cx('no-drag whitespace-nowrap rounded-md px-3 py-1.5 font-medium', tab === s ? 'bg-panel-2 text-ink' : 'text-mute hover:text-ink')} onClick={() => setTab(s)}>
              {TAB_LABEL[s]}{' '}
              {items ? <span className="ml-0.5 text-faint">{counts[s] ?? 0}</span> : <span className="shimmer ml-0.5 inline-block h-2.5 w-3 rounded-sm align-middle" aria-hidden="true" />}
            </button>
          ))}
        </div>
        <div className="relative flex-1">
          <Search className="absolute left-3 top-2.5 size-4 text-faint" />
          <input className={cx(inputCls, 'pl-9')} placeholder="Buscar por negocio, solución o título" value={query} onChange={(e) => setQuery(e.target.value)} />
        </div>
      </div>

      {(businesses.length > 1 || business) && (
        <div className="mb-4 flex flex-wrap items-center gap-1.5 text-[12px]">
          <span className="mr-1 text-faint">Negocio</span>
          {[{ key: '', label: 'Todos', count: undefined as number | undefined }, ...businesses].map((b) => (
            <button
              key={b.key || 'all'}
              className={cx(
                'no-drag rounded-md border px-2 py-1 font-medium transition-colors',
                business === b.key ? 'border-brand-2/40 bg-brand-2/10 text-brand-2' : 'border-line-2 text-mute hover:text-ink',
              )}
              onClick={() => setBusiness(b.key)}
            >
              {b.label}
              {b.count !== undefined && <span className="ml-1 text-faint">{b.count}</span>}
            </button>
          ))}
          {business && !businesses.some((b) => b.key === business) && (
            <span className="text-faint">· no hay episodios de este negocio en esta pestaña</span>
          )}
        </div>
      )}

      {loadError && <div className="selectable mb-4 rounded-xl border border-warn/30 bg-warn/5 px-4 py-3 text-[12.5px] text-warn">No se pudo cargar la fuente de episodios: {loadError}</div>}
      {error && <div className="selectable mb-4 rounded-xl border border-bad/30 bg-bad/5 px-4 py-3 text-[12.5px] text-bad">{error}</div>}

      {!items ? (
        <LibrarySkeleton />
      ) : !list.length ? (
        <Empty icon={<CircleDashed className="size-5" />} title="La fuente no tiene episodios" hint="Revisa la conexión y el playbook en Ajustes." />
      ) : !shown.length ? (
        <Empty icon={<CircleDashed className="size-5" />} title={tab === 'todos' ? 'Ningún episodio con estos filtros' : `Ningún episodio ${TEAM_STATUS_LABEL[tab].toLowerCase()}`} />
      ) : (
        <div className="space-y-2">
          {shown.map((i, idx) => {
            const sel = picked.includes(i.id);
            const selectable = i.status === 'pendiente' && !i.episodeId && !takenByOther(i);
            return (
              <motion.div
                key={i.id}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: Math.min(idx * 0.025, 0.3) }}
                className={cx('grid grid-cols-[28px_56px_minmax(0,1fr)_auto] items-center gap-4 rounded-2xl border bg-panel px-4 py-3.5 transition-colors', sel ? 'border-brand/50 bg-brand/5' : 'border-line hover:border-line-2')}
              >
                {selectable ? (
                  <input
                    type="checkbox"
                    className="no-drag size-4 accent-[#7c5cff]"
                    checked={sel}
                    onChange={() => setPicked((p) => (sel ? p.filter((k) => k !== i.id) : [...p, i.id]))}
                    aria-label={`Elegir ${i.title}`}
                  />
                ) : (
                  <span />
                )}
                <div className="grid size-12 place-items-center rounded-xl bg-panel-2 font-mono text-[13px] font-semibold text-mute">{i.caseNumber ? `#${i.caseNumber}` : '—'}</div>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="truncate text-[14px] font-semibold">«{i.title}»</p>
                    <TeamStatusPill progress={i.progress} status={i.status} extra={!i.progress && i.status === 'en_produccion' ? i.stepLabel : undefined} />
                    {i.businessType && (
                      <button className="no-drag" title="Filtrar por este negocio" onClick={() => setBusiness(businessKey(i.businessType))}>
                        <Tag tone="cyan">{i.businessType}</Tag>
                      </button>
                    )}
                    {i.assignee && <Tag>{i.assignee}</Tag>}
                    {i.publication && <Tag tone="ok">{[i.publication.network, i.publication.date].filter(Boolean).join(' · ')}</Tag>}
                  </div>
                  {i.solution && <p className="text-[12px] text-faint">{i.solution}</p>}
                  {(i.updatedAt ?? i.createdAt) && (
                    <p className="text-[11px] text-faint" title={new Date((i.updatedAt ?? i.createdAt)!).toLocaleString('es-PE')}>
                      {i.updatedAt ? 'Modificado' : 'Creado'} {ago(i.updatedAt ?? i.createdAt!)}
                    </p>
                  )}
                  {i.summary && <p className="mt-1 line-clamp-2 text-[12.5px] leading-relaxed text-mute">{i.summary}</p>}
                </div>
                {takenByOther(i) ? (
                  <Button size="sm" variant="ghost" icon={<Eye className="size-3.5" />} title={`Lo lleva ${i.assignee}: solo puedes ver en qué paso va`} onClick={() => setWatching(i.id)}>
                    Ver
                  </Button>
                ) : startedElsewhere(i) ? (
                  <Button size="sm" variant="ghost" icon={<MonitorSmartphone className="size-3.5" />} title="Empezó en otro dispositivo: aquí solo puedes consultar en qué paso va" onClick={() => setWatching(i.id)}>
                    Consultar
                  </Button>
                ) : (
                <Button size="sm" variant={i.episodeId ? 'secondary' : 'ghost'} icon={i.episodeId ? <Play className="size-3.5" /> : <Wand2 className="size-3.5" />} onClick={() => open(i)}>
                  {i.episodeId ? 'Abrir' : 'Preparar'}
                </Button>
                )}
              </motion.div>
            );
          })}
        </div>
      )}
    </div>
  );
}

/** Placeholder rows with the shape of the real ones while the source answers, so the list doesn't pop in. */
function LibrarySkeleton() {
  return (
    <div className="space-y-2" aria-busy="true" aria-label="Cargando episodios">
      {[0, 1, 2, 3].map((k) => (
        <div key={k} className="grid grid-cols-[28px_56px_minmax(0,1fr)_auto] items-center gap-4 rounded-2xl border border-line bg-panel px-4 py-3.5" style={{ opacity: 1 - k * 0.2 }}>
          <span className="shimmer size-4 rounded" />
          <span className="shimmer size-12 rounded-xl" />
          <div className="min-w-0 space-y-2">
            <div className="flex items-center gap-2">
              <span className="shimmer h-4 w-56 max-w-[50%] rounded" />
              <span className="shimmer h-5 w-20 rounded-full" />
              <span className="shimmer h-5 w-24 rounded-md" />
            </div>
            <span className="shimmer block h-3 w-full rounded" />
            <span className="shimmer block h-3 w-2/3 rounded" />
          </div>
          <span className="shimmer h-8 w-24 rounded-lg" />
        </div>
      ))}
    </div>
  );
}
