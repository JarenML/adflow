// «Uso»: every provider AdFlow works with, whether it is connected and how much of its quota is used.
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { motion } from 'framer-motion';
import { AudioLines, Bot, Clapperboard, ImageIcon, Mic, RefreshCw, Settings2, Users } from 'lucide-react';
import type { LimitWindow, McpBalances, McpServer, ProviderUsageReport } from '@shared/api';
import type { DiagnosticItem, EpisodeState } from '@shared/types';
import { api, useClaudeUsage, useCodexUsage, useTeamIdentity } from '../lib/api';
import { Button, Card, cx, Updated } from '../components/ui';
import { elevenConnector } from '../lib/mcp';
import { heygenConnector, heygenLocal } from '@shared/heygen';

const clock = (ms: number) => new Date(ms).toLocaleTimeString('es-PE', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
const day = (ms: number) => new Date(ms).toLocaleDateString('es-PE', { weekday: 'short', day: 'numeric', month: 'short' });
const fmt = (n: number) => Math.round(n).toLocaleString('es-PE');
const tone = (pct: number) => (pct >= 90 ? 'bad' : pct >= 70 ? 'warn' : 'ok');
const TONE_STROKE = { ok: '#22d3ee', warn: '#f5b544', bad: '#f0596b' } as const;

type Status = 'ok' | 'off' | 'error' | 'pending';
const STATUS: Record<Status, { label: string; cls: string }> = {
  ok: { label: 'Conectado', cls: 'border-ok/30 bg-ok/10 text-ok' },
  off: { label: 'No conectado', cls: 'border-line-2 bg-panel-2 text-faint' },
  error: { label: 'Con error', cls: 'border-bad/30 bg-bad/10 text-bad' },
  pending: { label: 'Comprobando…', cls: 'border-line-2 bg-panel-2 text-faint' },
};

/** A ring that fills with the used share (the fuller, the closer to the limit); the centre says how much is used. */
function Gauge({ pct, label, sub, size = 108 }: { pct: number; label: string; sub?: string; size?: number }) {
  const r = 42;
  const c = 2 * Math.PI * r;
  const p = Math.max(0, Math.min(100, pct));
  return (
    <div className="flex flex-col items-center gap-1.5">
      <div className="relative" style={{ width: size, height: size }}>
        <svg viewBox="0 0 100 100" className="size-full -rotate-90">
          <circle cx="50" cy="50" r={r} fill="none" stroke="currentColor" strokeWidth="9" className="text-panel-2" />
          <motion.circle
            cx="50"
            cy="50"
            r={r}
            fill="none"
            stroke={TONE_STROKE[tone(p)]}
            strokeWidth="9"
            strokeLinecap="round"
            strokeDasharray={c}
            initial={{ strokeDashoffset: c }}
            animate={{ strokeDashoffset: c * (1 - p / 100) }}
            transition={{ duration: 0.9, ease: 'easeOut' }}
          />
        </svg>
        <div className="absolute inset-0 grid place-items-center text-center">
          <div>
            <p className="text-[19px] font-semibold tabular-nums leading-none text-ink">{Math.round(p)}%</p>
            <p className="mt-1 text-[10px] text-faint">usado</p>
          </div>
        </div>
      </div>
      <p className="text-[12px] font-medium text-mute">{label}</p>
      {sub && <p className="-mt-1 text-[10.5px] text-faint">{sub}</p>}
    </div>
  );
}

function windowGauge(w: LimitWindow | undefined, label: string, weekly: boolean) {
  if (!w) return null;
  const reset = w.resetsAt < Date.now();
  return <Gauge key={label} pct={reset ? 0 : w.pct} label={label} sub={reset ? 'Restablecido' : weekly ? `Vuelve el ${day(w.resetsAt)}` : `Vuelve a las ${clock(w.resetsAt)}`} />;
}

function ProviderCard({
  name,
  role,
  icon,
  status,
  statusLabel,
  action,
  children,
}: {
  name: string;
  role: string;
  icon: ReactNode;
  status: Status;
  statusLabel?: string;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <Card className="flex flex-col p-5">
      <div className="flex items-start gap-3">
        <span className={cx('grid size-10 shrink-0 place-items-center rounded-xl', status === 'ok' ? 'brand-gradient text-white' : 'bg-panel-2 text-faint')}>{icon}</span>
        <div className="min-w-0 flex-1">
          <p className="text-[14px] font-semibold text-ink">{name}</p>
          <p className="truncate text-[11.5px] text-faint">{role}</p>
        </div>
        <span className={cx('inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium', STATUS[status].cls)}>
          <span className={cx('size-1.5 rounded-full bg-current', status === 'pending' && 'animate-pulse')} />
          {statusLabel ?? STATUS[status].label}
        </span>
      </div>
      <div className="mt-5 flex flex-1 flex-col justify-center">{children}</div>
      {action && <div className="mt-4 flex flex-wrap items-center justify-end gap-2 border-t border-line pt-3">{action}</div>}
    </Card>
  );
}

const Note = ({ children }: { children: ReactNode }) => <p className="text-center text-[12px] leading-relaxed text-faint">{children}</p>;

// Validated as a set on the dark panel (dataviz validate_palette: lightness band, CVD and normal-vision
// separation on every pair, 3:1 contrast). Each provider keeps its color wherever it shows.
const PROVIDER_GROUPS = [
  { id: 'claude', label: 'Claude', color: '#7c5cff' },
  { id: 'codex', label: 'Codex', color: '#0b98b8' },
  { id: 'elevenlabs', label: 'ElevenLabs', color: '#d28e05' },
  { id: 'heygen', label: 'HeyGen', color: '#e24d8b' },
  { id: 'other', label: 'Otros', color: '#5b6477' },
] as const;
const groupOf = (provider: string) => PROVIDER_GROUPS.find((g) => g.id !== 'other' && provider.startsWith(g.id))?.id ?? 'other';

const weekday = (ms: number) => new Date(ms).toLocaleDateString('es-PE', { weekday: 'short' }).replace('.', '');
const month = (ms: number) => new Date(ms).toLocaleDateString('es-PE', { month: 'short' }).replace('.', '');
const longDay = (ms: number) => new Date(ms).toLocaleDateString('es-PE', { weekday: 'long', day: 'numeric', month: 'long' });
const plural = (n: number) => `${n} tarea${n === 1 ? '' : 's'}`;

/** Clean ticks from 0: steps of 1, 2 or 5 × 10ⁿ, about three of them. */
function ticksFor(max: number): number[] {
  const raw = Math.max(1, max) / 3;
  const pow = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 5, 10].map((m) => m * pow).find((s) => s >= raw) ?? pow * 10;
  const top = Math.max(step, Math.ceil(max / step) * step);
  return Array.from({ length: Math.round(top / step) + 1 }, (_, i) => i * step);
}

/** What AdFlow itself ran, per day and provider: from every episode's cost log. */
function ActivityChart({ episodes }: { episodes: EpisodeState[] }) {
  const DAYS = 14;
  const PLOT_H = 168;
  const [hover, setHover] = useState<number | null>(null);
  const [asTable, setAsTable] = useState(false);
  const { days, totals, total, claudeUsd, busiest } = useMemo(() => {
    const start = new Date();
    start.setHours(0, 0, 0, 0);
    start.setDate(start.getDate() - (DAYS - 1));
    const days = Array.from({ length: DAYS }, (_, i) => ({ at: start.getTime() + i * 86_400_000, by: {} as Record<string, number>, total: 0 }));
    const totals: Record<string, number> = {};
    let claudeUsd = 0;
    for (const e of episodes)
      for (const c of e.costs ?? []) {
        const i = Math.floor((Date.parse(c.at) - start.getTime()) / 86_400_000);
        if (i < 0 || i >= DAYS) continue;
        const g = groupOf(c.provider);
        days[i].by[g] = (days[i].by[g] ?? 0) + 1;
        days[i].total += 1;
        totals[g] = (totals[g] ?? 0) + 1;
        if (g === 'claude') claudeUsd += c.usd ?? 0;
      }
    const total = days.reduce((n, d) => n + d.total, 0);
    const busiest = days.reduce((best, d, i) => (d.total > days[best].total ? i : best), 0);
    return { days, totals, total, claudeUsd, busiest };
  }, [episodes]);
  const groups = PROVIDER_GROUPS.filter((g) => totals[g.id]);
  const ticks = ticksFor(days[busiest]?.total ?? 0);
  const top = ticks[ticks.length - 1];
  const shown = hover ?? null;

  return (
    <Card className="p-5">
      <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
        <div className="min-w-0 max-w-2xl">
          <p className="text-[14px] font-semibold text-ink">Tareas por día y proveedor</p>
          <p className="mt-0.5 text-[11.5px] leading-relaxed text-faint">
            Últimos {DAYS} días, en todos los episodios. Una tarea es un trabajo que AdFlow le encarga a un proveedor: un paso de Claude, una imagen de Codex, una voz o un clip.
          </p>
        </div>
        {total > 0 && (
          <div className="text-right">
            <p className="text-[26px] font-semibold leading-none text-ink">{total}</p>
            <p className="mt-1 text-[11.5px] text-faint">tareas en {DAYS} días</p>
          </div>
        )}
      </div>

      {total === 0 ? (
        <p className="py-10 text-center text-[12.5px] text-faint">Sin actividad en los últimos {DAYS} días.</p>
      ) : (
        <>
          {/* Legend first: who each color is, and how many tasks each got. */}
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
            <ul className="flex flex-wrap gap-x-5 gap-y-2" aria-label="Proveedores">
              {groups.map((g) => (
                <li key={g.id} className="flex items-center gap-2 text-[12px] text-mute">
                  <span className="size-2.5 rounded-[3px]" style={{ background: g.color }} aria-hidden="true" />
                  {g.label}
                  <span className="font-semibold tabular-nums text-ink">{totals[g.id]}</span>
                </li>
              ))}
            </ul>
            <button type="button" className="no-drag text-[11.5px] text-faint underline-offset-2 hover:text-ink hover:underline" onClick={() => setAsTable((v) => !v)} aria-pressed={asTable}>
              {asTable ? 'Ver como gráfico' : 'Ver como tabla'}
            </button>
          </div>

          {asTable ? (
            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-[12px]">
                <thead>
                  <tr className="border-b border-line text-left text-faint">
                    <th className="py-1.5 pr-4 font-medium">Día</th>
                    {groups.map((g) => (
                      <th key={g.id} className="py-1.5 pr-4 text-right font-medium">{g.label}</th>
                    ))}
                    <th className="py-1.5 text-right font-medium">Total</th>
                  </tr>
                </thead>
                <tbody>
                  {[...days].reverse().map((d) => (
                    <tr key={d.at} className="border-b border-line/60 text-mute">
                      <td className="py-1.5 pr-4 capitalize">{day(d.at)}</td>
                      {groups.map((g) => (
                        <td key={g.id} className="py-1.5 pr-4 text-right tabular-nums">{d.by[g.id] ?? '—'}</td>
                      ))}
                      <td className="py-1.5 text-right font-semibold tabular-nums text-ink">{d.total || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="mt-5 flex gap-3">
              {/* Y axis: clean counts, aligned with the gridlines. */}
              <div className="relative w-6 shrink-0 text-right text-[10.5px] tabular-nums text-faint" style={{ height: PLOT_H }} aria-hidden="true">
                {ticks.map((t) => (
                  <span key={t} className="absolute right-0 -translate-y-1/2" style={{ top: PLOT_H - (t / top) * PLOT_H }}>
                    {t}
                  </span>
                ))}
              </div>
              <div className="min-w-0 flex-1">
                <div className="relative" style={{ height: PLOT_H }}>
                  {ticks.map((t) => (
                    <div key={t} className={cx('absolute inset-x-0 h-px', t === 0 ? 'bg-line-2' : 'bg-line')} style={{ top: PLOT_H - (t / top) * PLOT_H }} aria-hidden="true" />
                  ))}
                  <div className="absolute inset-0 flex">
                    {days.map((d, i) => {
                      const h = (d.total / top) * PLOT_H;
                      const on = shown === i;
                      return (
                        <button
                          key={d.at}
                          type="button"
                          className="no-drag group relative flex h-full min-w-0 flex-1 flex-col items-center justify-end outline-none"
                          onPointerEnter={() => setHover(i)}
                          onPointerLeave={() => setHover((v) => (v === i ? null : v))}
                          onFocus={() => setHover(i)}
                          onBlur={() => setHover((v) => (v === i ? null : v))}
                          aria-label={`${longDay(d.at)}: ${plural(d.total)}${groups.filter((g) => d.by[g.id]).map((g) => `, ${g.label} ${d.by[g.id]}`).join('')}`}
                        >
                          {/* Hover band: the whole day is the target, not only the painted bar. */}
                          <span className={cx('absolute inset-x-0.5 inset-y-0 rounded-md transition-colors', on ? 'bg-white/[0.04]' : 'group-focus-visible:bg-white/[0.04]')} aria-hidden="true" />
                          {i === busiest && d.total > 0 && (
                            <span className="relative mb-1 text-[11px] font-semibold tabular-nums text-ink" aria-hidden="true">
                              {d.total}
                            </span>
                          )}
                          {d.total > 0 && (
                            <span className="relative flex w-full max-w-[24px] flex-col-reverse gap-[2px] transition-[height] duration-500 ease-out" style={{ height: h }} aria-hidden="true">
                              {groups.map((g, k) =>
                                d.by[g.id] ? (
                                  <span
                                    key={g.id}
                                    // Bottom to top; only the topmost segment gets the rounded data-end.
                                    className={cx('min-h-[3px]', groups.slice(k + 1).every((x) => !d.by[x.id]) && 'rounded-t-[4px]')}
                                    style={{ flexGrow: d.by[g.id], background: g.color, filter: shown !== null && !on ? 'saturate(0.55) brightness(0.8)' : undefined }}
                                  />
                                ) : null,
                              )}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>

                  {/* One tooltip: the day, its total and every provider that day (values lead). */}
                  {shown !== null && (
                    <div
                      className="pointer-events-none absolute z-10 w-max min-w-[150px] -translate-x-1/2 rounded-lg border border-line-2 bg-[#161a23] px-3 py-2 shadow-xl"
                      style={{ left: `${((shown + 0.5) / DAYS) * 100}%`, bottom: Math.min(PLOT_H - 8, (days[shown].total / top) * PLOT_H + 12) }}
                      role="tooltip"
                    >
                      <p className="text-[11px] capitalize text-faint">{longDay(days[shown].at)}</p>
                      <p className="mt-0.5 text-[13px] font-semibold text-ink">{days[shown].total ? plural(days[shown].total) : 'Sin tareas'}</p>
                      {days[shown].total > 0 && (
                        <ul className="mt-1.5 space-y-1">
                          {groups.filter((g) => days[shown].by[g.id]).map((g) => (
                            <li key={g.id} className="flex items-center gap-2 text-[11.5px]">
                              <span className="h-0.5 w-3 rounded-full" style={{ background: g.color }} aria-hidden="true" />
                              <span className="font-semibold tabular-nums text-ink">{days[shown].by[g.id]}</span>
                              <span className="text-mute">{g.label}</span>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  )}
                </div>

                {/* X axis: the day number, its weekday, the month when it changes, and «Hoy». */}
                <div className="mt-2 flex" aria-hidden="true">
                  {days.map((d, i) => {
                    const date = new Date(d.at);
                    const today = i === DAYS - 1;
                    const newMonth = i === 0 || date.getDate() === 1;
                    return (
                      <div key={d.at} className={cx('min-w-0 flex-1 text-center leading-tight', shown === i ? 'text-ink' : 'text-faint')}>
                        <p className={cx('text-[11px] tabular-nums', today && 'font-semibold text-ink')}>{today ? 'Hoy' : date.getDate()}</p>
                        <p className="truncate text-[10px]">{newMonth && !today ? `${weekday(d.at)} · ${month(d.at)}` : weekday(d.at)}</p>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {claudeUsd > 0 && (
            <p className="mt-4 border-t border-line pt-3 text-[11.5px] text-faint">
              Claude: estas tareas equivalen a unos <span className="text-mute">US$ {claudeUsd.toFixed(2)}</span> de uso, incluidos en la suscripción (no se cobran aparte).
            </p>
          )}
        </>
      )}
    </Card>
  );
}

function Kpi({ label, value, sub, tone: t }: { label: string; value: string; sub?: string; tone?: 'ok' | 'warn' | 'bad' }) {
  return (
    <Card className="p-4">
      <p className="text-[11.5px] text-faint">{label}</p>
      <p className={cx('mt-1 text-[24px] font-semibold tabular-nums leading-tight', t === 'bad' ? 'text-bad' : t === 'warn' ? 'text-warn' : 'text-ink')}>{value}</p>
      {sub && <p className="mt-0.5 truncate text-[11.5px] text-faint">{sub}</p>}
    </Card>
  );
}

/** Connecting a provider happens in Ajustes → Proveedores; Uso only links there. */
function SettingsLink({ onClick }: { onClick: () => void }) {
  return (
    <Button size="sm" variant="ghost" icon={<Settings2 className="size-3.5" />} onClick={onClick}>
      Conectar en Ajustes
    </Button>
  );
}

function McpReadButton({ reading, at, onClick }: { reading: boolean; at?: string; onClick: () => void }) {
  return (
    <>
    <Updated at={at} />
    <Button size="sm" variant="ghost" icon={<RefreshCw className={cx('size-3.5', reading && 'animate-spin')} />} disabled={reading} onClick={onClick} title="Claude lee el saldo con el MCP (solo lectura; usa un poco de tu límite de Claude)">
      {reading ? 'Leyendo…' : 'Leer saldo por MCP'}
    </Button>
    </>
  );
}

export function UsageView() {
  const claude = useClaudeUsage();
  const codex = useCodexUsage();
  const team = useTeamIdentity();
  const [diag, setDiag] = useState<DiagnosticItem[]>();
  const [report, setReport] = useState<ProviderUsageReport>();
  const [episodes, setEpisodes] = useState<EpisodeState[]>([]);
  const [codexRefreshing, setCodexRefreshing] = useState(false);
  const [loading, setLoading] = useState(false);
  const [at, setAt] = useState<number>();
  const [mcp, setMcp] = useState<McpServer[] | null>();
  const [mcpBal, setMcpBal] = useState<McpBalances | null>(null);
  const [reading, setReading] = useState(false);
  const [readError, setReadError] = useState('');
  const loadMcp = () => {
    setMcp(undefined);
    api.mcpServers().then(setMcp, () => setMcp(null));
  };
  useEffect(() => {
    loadMcp();
    void api.mcpBalances().then(setMcpBal);
  }, []);
  const readBalances = () => {
    setReading(true);
    setReadError('');
    api
      .refreshMcpBalances()
      .then(setMcpBal, (e: Error) => setReadError(e.message.replace(/^.*?Error: /, '')))
      .finally(() => setReading(false));
  };

  const load = () => {
    setLoading(true);
    void Promise.all([
      api.diagnostics().then(setDiag),
      api.providerUsage().then(setReport),
      // What was spent on a deleted episode was spent all the same.
      Promise.all([api.episodes(), api.deletedEpisodes()]).then((l) => setEpisodes(l.flat())),
    ]).then(() => setAt(Date.now())).finally(() => setLoading(false));
  };
  useEffect(load, []);
  const refreshAll = () => {
    load();
    loadMcp();
    void api.refreshClaudeUsage();
    setCodexRefreshing(true);
    void api.refreshCodexUsage().finally(() => setCodexRefreshing(false));
  };

  const ok = (id: string) => diag?.find((d) => d.id === id)?.ok;
  // The MCP servers AdFlow calls: the ElevenLabs connector of the Claude account and the «heygen» server.
  const elevenMcp = elevenConnector(mcp);
  const hgServers = [heygenConnector(mcp), heygenLocal(mcp)];
  const heygenMcp = hgServers.find((m) => m?.status === 'connected') ?? hgServers.find(Boolean);
  // Only there when the API key goes first (Ajustes → Proveedores).
  const hgApi = report?.heygenApi;
  const apiEleven = report?.elevenlabs;
  // The balance: from the API key when there is one, otherwise the last one read through MCP.
  const eleven = apiEleven?.limit ? { ...apiEleven, via: 'API' } : mcpBal?.elevenlabs?.limit ? { ...mcpBal.elevenlabs, via: 'MCP' } : undefined;
  const elevenPct = eleven?.limit ? ((eleven.used ?? 0) / eleven.limit) * 100 : 0;
  const hgApiAt = report?.heygen.at ? Date.parse(report.heygen.at) : 0;
  const hgMcpAt = mcpBal?.heygen?.remaining != null ? Date.parse(mcpBal.at) : 0;
  const heygen = hgMcpAt > hgApiAt ? { remaining: mcpBal!.heygen!.remaining!, at: hgMcpAt, from: 'Leído por MCP' } : report?.heygen.remaining != null ? { remaining: report.heygen.remaining, at: hgApiAt, from: 'Leído al terminar la última voz' } : undefined;
  const statuses: Status[] = [
    !diag ? 'pending' : ok('claude') ? 'ok' : 'off',
    !diag ? 'pending' : ok('codex') ? 'ok' : 'off',
    (apiEleven?.connected && !apiEleven.error) || elevenMcp?.status === 'connected' ? 'ok' : !report || mcp === undefined ? 'pending' : apiEleven?.error ? 'error' : 'off',
    hgApi ? (hgApi.error ? 'error' : 'ok') : heygenMcp?.status === 'connected' ? 'ok' : mcp === undefined ? 'pending' : heygenMcp ? 'error' : 'off',
    !diag ? 'pending' : ok('edge') ? 'ok' : 'off',
    team === undefined ? 'pending' : team ? 'ok' : 'off',
  ];
  const connected = statuses.filter((s) => s === 'ok').length;
  const goSettings = (tab = 'providers') => (window.location.hash = `settings:${tab}`);
  const fiveH = (w?: LimitWindow) => (w && w.resetsAt > Date.now() ? w.pct : 0);

  return (
    <div className="@container flex min-h-0 flex-1 flex-col">
      {/* Title stays put; the dashboard scrolls under it. */}
      <div className="flex shrink-0 flex-wrap items-end justify-between gap-3 border-b border-line px-4 py-5 @min-[64rem]:px-8 @min-[64rem]:pt-8">
        <div className="min-w-[20rem] flex-1">
          <h1 className="text-2xl font-semibold tracking-tight">Uso</h1>
          <p className="mt-1 text-[13px] text-mute">Cuánto de su límite llevan usado los proveedores de AdFlow y la actividad de los episodios. Las conexiones se configuran en Ajustes → Proveedores. Consultar no consume uso, salvo «Leer saldo por MCP», que usa un poco de Claude.</p>
        </div>
        <span className="flex items-center gap-2">
        <Updated at={at} />
        <Button icon={<RefreshCw className={cx('size-4', loading && 'animate-spin')} />} disabled={loading} onClick={refreshAll}>
          Actualizar todo
        </Button>
        </span>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto px-4 py-5 @min-[64rem]:px-8 @min-[64rem]:py-6">

      <div className="mb-5 grid grid-cols-[repeat(auto-fit,minmax(min(100%,190px),1fr))] gap-4">
        <Kpi label="Proveedores conectados" value={`${connected} de ${statuses.length}`} sub={connected < statuses.length ? 'Revisa los no conectados abajo' : 'Todo conectado'} tone={connected < 3 ? 'warn' : undefined} />
        <Kpi label="Claude · límite de 5 h" value={claude?.fiveHour ? `${Math.round(fiveH(claude.fiveHour))}%` : '—'} sub="usado" tone={claude?.fiveHour ? tone(fiveH(claude.fiveHour)) : undefined} />
        <Kpi label="Codex · límite de 5 h" value={codex?.fiveHour ? `${Math.round(fiveH(codex.fiveHour))}%` : '—'} sub="usado" tone={codex?.fiveHour ? tone(fiveH(codex.fiveHour)) : undefined} />
        <Kpi
          label="ElevenLabs · créditos del período"
          value={eleven?.limit ? `${Math.round(elevenPct)}%` : '—'}
          sub={eleven?.limit ? `usado · ${fmt(eleven.used ?? 0)} de ${fmt(eleven.limit)}` : 'Sin datos todavía'}
          tone={eleven?.limit ? tone(elevenPct) : undefined}
        />
      </div>

      <div className="mb-5 grid grid-cols-[repeat(auto-fill,minmax(min(100%,300px),1fr))] gap-4">
        <ProviderCard
          name="Claude Code"
          role={`Agente: guion, prompts, montaje${claude?.account ? ` · ${claude.account}` : ''}`}
          icon={<Bot className="size-5" />}
          status={statuses[0]}
          action={
            statuses[0] === 'ok' && (
              <><Updated at={claude?.at} />
              <Button size="sm" variant="ghost" icon={<RefreshCw className={cx('size-3.5', claude?.refreshing && 'animate-spin')} />} disabled={claude?.refreshing} onClick={() => void api.refreshClaudeUsage()}>
                {claude?.refreshing ? 'Consultando…' : 'Consultar ahora'}
              </Button></>
            )
          }
        >
          {claude?.fiveHour || claude?.sevenDay ? (
            <div className="flex justify-around gap-3">
              {windowGauge(claude.fiveHour, 'Últimas 5 h', false)}
              {windowGauge(claude.sevenDay, 'Semana', true)}
            </div>
          ) : (
            <Note>{statuses[0] === 'off' ? 'No está instalado. Revísalo en Ajustes → Proveedores.' : claude?.refreshing ? 'Consultando el uso…' : 'Sin datos de uso todavía. Pulsa «Actualizar todo».'}</Note>
          )}
        </ProviderCard>

        <ProviderCard
          name="Codex"
          role={`Imágenes de las escenas${codex?.plan ? ` · plan ${codex.plan}` : ''}`}
          icon={<ImageIcon className="size-5" />}
          status={statuses[1]}
          action={
            statuses[1] === 'ok' && (
              <><Updated at={codex?.at} />
              <Button size="sm" variant="ghost" icon={<RefreshCw className={cx('size-3.5', codexRefreshing && 'animate-spin')} />} disabled={codexRefreshing} onClick={() => { setCodexRefreshing(true); void api.refreshCodexUsage().finally(() => setCodexRefreshing(false)); }}>
                {codexRefreshing ? 'Consultando…' : 'Consultar ahora'}
              </Button></>
            )
          }
        >
          {codex?.fiveHour || codex?.sevenDay ? (
            <div className="flex justify-around gap-3">
              {windowGauge(codex.fiveHour, 'Últimas 5 h', false)}
              {windowGauge(codex.sevenDay, 'Semana', true)}
            </div>
          ) : (
            <Note>{statuses[1] === 'off' ? 'No está instalado. Revísalo en Ajustes → Proveedores.' : 'Sin datos de uso todavía.'}</Note>
          )}
        </ProviderCard>

        <ProviderCard
          name="ElevenLabs"
          role={`Voz, clips y música${eleven?.tier ? ` · plan ${eleven.tier}` : ''}`}
          icon={<AudioLines className="size-5" />}
          status={statuses[2]}
          action={
            <>
              {statuses[2] !== 'ok' && statuses[2] !== 'pending' && <SettingsLink onClick={() => goSettings()} />}
              {elevenMcp?.status === 'connected' && <McpReadButton at={mcpBal?.at} reading={reading} onClick={readBalances} />}
            </>
          }
        >
          {eleven?.limit ? (
            <div className="flex items-center justify-around gap-4">
              <Gauge pct={elevenPct} label="Créditos del período" sub={eleven.resetsAt ? `Se renuevan el ${day(eleven.resetsAt)}` : `vía ${eleven.via}`} />
              <dl className="space-y-2 text-[12px]">
                <div>
                  <dt className="text-faint">Usados</dt>
                  <dd className="font-semibold tabular-nums text-ink">{fmt(eleven.used ?? 0)}</dd>
                </div>
                <div>
                  <dt className="text-faint">Restantes</dt>
                  <dd className="font-semibold tabular-nums text-ink">{fmt(eleven.limit - (eleven.used ?? 0))}</dd>
                </div>
                <div>
                  <dt className="text-faint">Total</dt>
                  <dd className="tabular-nums text-mute">{fmt(eleven.limit)}</dd>
                </div>
              </dl>
            </div>
          ) : (
            <Note>
              {elevenMcp?.status === 'connected'
                ? 'Conectado por MCP. Pulsa «Leer saldo por MCP» para ver los créditos.'
                : statuses[2] === 'pending'
                  ? 'Comprobando la conexión…'
                  : apiEleven?.error
                  ? `La clave de API no funciona: ${apiEleven.error}`
                  : 'Sin conexión. Conéctalo en Ajustes → Proveedores.'}
            </Note>
          )}
          {readError && <p className="mt-2 text-center text-[11.5px] text-warn">{readError}</p>}
        </ProviderCard>

        <ProviderCard
          name="HeyGen"
          role={`Voz del narrador (${hgApi ? 'con tu clave de API' : 'a través de Claude Code'})`}
          icon={<Mic className="size-5" />}
          status={statuses[3]}
          action={hgApi ? (hgApi.error ? <SettingsLink onClick={() => goSettings()} /> : undefined) : heygenMcp?.status === 'connected' ? <McpReadButton at={mcpBal?.at} reading={reading} onClick={readBalances} /> : statuses[3] !== 'pending' ? <SettingsLink onClick={() => goSettings()} /> : undefined}
        >
          {hgApi ? (
            hgApi.remaining != null ? (
              <div className="text-center">
                <p className="text-[34px] font-semibold tabular-nums leading-none text-ink">{fmt(hgApi.remaining)}</p>
                <p className="mt-1.5 text-[12px] text-mute">{hgApi.unit} de saldo en la API de HeyGen</p>
              </div>
            ) : (
              <Note>{hgApi.error ?? 'Tu cuenta de API paga por uso, sin saldo que mostrar.'}</Note>
            )
          ) : heygen ? (
            <div className="text-center">
              <p className="text-[34px] font-semibold tabular-nums leading-none text-ink">{fmt(heygen.remaining)}</p>
              <p className="mt-1.5 text-[12px] text-mute">créditos premium restantes{mcpBal?.heygen?.plan && hgMcpAt > hgApiAt ? ` · plan ${mcpBal.heygen.plan}` : ''}</p>
              <p className="mt-1 text-[11px] text-faint">
                {heygen.from} · {day(heygen.at)} {clock(heygen.at)}
              </p>
            </div>
          ) : (
            <Note>{heygenMcp?.status === 'connected' ? 'Pulsa «Leer saldo por MCP» para ver los créditos premium.' : mcp === undefined ? 'Comprobando la conexión…' : 'Sin conexión. Conéctalo en Ajustes → Proveedores.'}</Note>
          )}
        </ProviderCard>

        <ProviderCard name="Edge TTS" role="Voz gratuita para escuchar la narración del guion" icon={<Clapperboard className="size-5" />} status={statuses[4]} statusLabel={statuses[4] === 'ok' ? 'Instalado' : statuses[4] === 'off' ? 'No instalado' : undefined}>
          <Note>{statuses[4] === 'ok' ? 'Gratis y sin límite de uso.' : 'Opcional. Se instala desde Ajustes → Diagnóstico.'}</Note>
        </ProviderCard>

        <ProviderCard name="Panel del equipo" role="Episodios, entregas y playbook" icon={<Users className="size-5" />} status={statuses[5]} action={team === null ? <Button size="sm" variant="ghost" onClick={() => goSettings('playbook')}>Conectar en Ajustes</Button> : undefined}>
          {team ? (
            <div className="flex items-center justify-center gap-3">
              {team.logo && <img src={team.logo} alt="" className="size-10 rounded-lg object-contain" />}
              <div>
                <p className="text-[15px] font-semibold text-ink">{team.name}</p>
                <p className="text-[11.5px] text-faint">Sin límite de uso</p>
              </div>
            </div>
          ) : (
            <Note>{team === undefined ? 'Comprobando…' : 'No estás trabajando con un panel de equipo.'}</Note>
          )}
        </ProviderCard>
      </div>

      <ActivityChart episodes={episodes} />
      </div>
    </div>
  );
}
