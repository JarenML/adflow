// «Uso»: every provider AdFlow works with, whether it is connected and how much of its quota is left.
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { motion } from 'framer-motion';
import { AudioLines, Bot, Clapperboard, ImageIcon, KeyRound, Mic, RefreshCw, Users } from 'lucide-react';
import type { LimitWindow, McpBalances, McpServer, ProviderUsageReport } from '@shared/api';
import type { DiagnosticItem, EpisodeState } from '@shared/types';
import { api, useClaudeUsage, useCodexUsage, useTeamIdentity } from '../lib/api';
import { Button, Card, cx } from '../components/ui';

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

/** A ring that fills with the used share; the centre says what is left. */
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
            <p className="text-[19px] font-semibold tabular-nums leading-none text-ink">{Math.round(100 - p)}%</p>
            <p className="mt-1 text-[10px] text-faint">restante</p>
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
      {action && <div className="mt-4 flex flex-wrap justify-end gap-2 border-t border-line pt-3">{action}</div>}
    </Card>
  );
}

const Note = ({ children }: { children: ReactNode }) => <p className="text-center text-[12px] leading-relaxed text-faint">{children}</p>;

const PROVIDER_GROUPS = [
  { id: 'claude', label: 'Claude', color: '#7c5cff' },
  { id: 'codex', label: 'Codex', color: '#22d3ee' },
  { id: 'elevenlabs', label: 'ElevenLabs', color: '#f5b544' },
  { id: 'heygen', label: 'HeyGen', color: '#3ecf8e' },
  { id: 'other', label: 'Otros', color: '#5b6477' },
] as const;
const groupOf = (provider: string) => PROVIDER_GROUPS.find((g) => g.id !== 'other' && provider.startsWith(g.id))?.id ?? 'other';

/** What AdFlow itself ran, per day and provider: from every episode's cost log. */
function ActivityChart({ episodes }: { episodes: EpisodeState[] }) {
  const DAYS = 14;
  const { days, max, totals, claudeUsd } = useMemo(() => {
    const start = new Date();
    start.setHours(0, 0, 0, 0);
    start.setDate(start.getDate() - (DAYS - 1));
    const days = Array.from({ length: DAYS }, (_, i) => ({ at: start.getTime() + i * 86_400_000, by: {} as Record<string, number> }));
    const totals: Record<string, number> = {};
    let claudeUsd = 0;
    for (const e of episodes)
      for (const c of e.costs ?? []) {
        const i = Math.floor((Date.parse(c.at) - start.getTime()) / 86_400_000);
        if (i < 0 || i >= DAYS) continue;
        const g = groupOf(c.provider);
        days[i].by[g] = (days[i].by[g] ?? 0) + 1;
        totals[g] = (totals[g] ?? 0) + 1;
        if (g === 'claude') claudeUsd += c.usd ?? 0;
      }
    const max = Math.max(1, ...days.map((d) => Object.values(d.by).reduce((a, b) => a + b, 0)));
    return { days, max, totals, claudeUsd };
  }, [episodes]);
  const any = Object.keys(totals).length > 0;
  return (
    <Card className="p-5">
      <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <p className="text-[14px] font-semibold text-ink">Actividad de AdFlow</p>
          <p className="text-[11.5px] text-faint">Tareas enviadas a cada proveedor en los últimos {DAYS} días, en todos los episodios.</p>
        </div>
        {claudeUsd > 0 && <p className="text-[12px] text-mute">Claude: ≈ US$ {claudeUsd.toFixed(2)} equivalentes (cubiertos por la suscripción)</p>}
      </div>
      {any ? (
        <>
          <div className="flex h-40 items-end gap-1.5">
            {days.map((d) => {
              const total = Object.values(d.by).reduce((a, b) => a + b, 0);
              return (
                <div key={d.at} className="group relative flex h-full min-w-0 flex-1 flex-col justify-end" title={`${day(d.at)} · ${total} tarea${total === 1 ? '' : 's'}`}>
                  <motion.div
                    className="flex flex-col-reverse overflow-hidden rounded-md bg-panel-2/40"
                    initial={{ height: 0 }}
                    animate={{ height: `${(total / max) * 100}%` }}
                    transition={{ duration: 0.6, ease: 'easeOut' }}
                  >
                    {PROVIDER_GROUPS.map((g) => (d.by[g.id] ? <div key={g.id} style={{ flexGrow: d.by[g.id], background: g.color }} className="min-h-[2px] opacity-85 group-hover:opacity-100" /> : null))}
                  </motion.div>
                </div>
              );
            })}
          </div>
          <div className="mt-1.5 flex gap-1.5">
            {days.map((d, i) => (
              <span key={d.at} className="min-w-0 flex-1 truncate text-center text-[10px] text-faint">
                {i % 2 === 0 || i === DAYS - 1 ? new Date(d.at).getDate() : ''}
              </span>
            ))}
          </div>
          <div className="mt-4 flex flex-wrap gap-x-5 gap-y-2 border-t border-line pt-3">
            {PROVIDER_GROUPS.filter((g) => totals[g.id]).map((g) => (
              <span key={g.id} className="flex items-center gap-2 text-[12px] text-mute">
                <span className="size-2.5 rounded-sm" style={{ background: g.color }} />
                {g.label} <span className="tabular-nums text-ink">{totals[g.id]}</span>
              </span>
            ))}
          </div>
        </>
      ) : (
        <p className="py-10 text-center text-[12.5px] text-faint">Sin actividad en los últimos {DAYS} días.</p>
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

const MCP_LABEL: Record<McpServer['status'], string> = { connected: 'Conectado', auth: 'Requiere iniciar sesión', failed: 'No conecta', unknown: 'Estado desconocido' };
const MCP_DOT: Record<McpServer['status'], string> = { connected: 'bg-ok', auth: 'bg-warn', failed: 'bg-bad', unknown: 'bg-line-2' };

type Row = { label: string; state: Status; detail: string };
function mcpRow(server: McpServer | undefined, all: McpServer[] | null | undefined, use: string): Row {
  return {
    label: 'MCP (Claude Code)',
    state: all === undefined ? 'pending' : server?.status === 'connected' ? 'ok' : server ? 'error' : 'off',
    detail: all === undefined ? 'Comprobando…' : server ? (server.status === 'connected' ? use : MCP_LABEL[server.status]) : 'No configurado',
  };
}

/** How the provider is reached (API key, MCP) and whether each way works. */
function Channels({ rows }: { rows: Row[] }) {
  return (
    <ul className="mb-4 space-y-1.5">
      {rows.map((r) => (
        <li key={r.label} className="flex items-center gap-2 rounded-lg bg-panel-2/40 px-2.5 py-1.5 text-[11.5px]">
          <span className={cx('size-1.5 shrink-0 rounded-full', r.state === 'ok' ? 'bg-ok' : r.state === 'error' ? 'bg-warn' : r.state === 'pending' ? 'animate-pulse bg-faint' : 'bg-line-2')} />
          <span className="text-mute">{r.label}</span>
          <span className={cx('ml-auto truncate', r.state === 'ok' ? 'text-ink' : 'text-faint')}>{r.detail}</span>
        </li>
      ))}
    </ul>
  );
}

function McpReadButton({ reading, onClick }: { reading: boolean; onClick: () => void }) {
  return (
    <Button size="sm" variant="ghost" icon={<RefreshCw className={cx('size-3.5', reading && 'animate-spin')} />} disabled={reading} onClick={onClick} title="Claude lee el saldo con el MCP (solo lectura; usa un poco de tu límite de Claude)">
      {reading ? 'Leyendo…' : 'Leer saldo por MCP'}
    </Button>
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
  const [mcp, setMcp] = useState<McpServer[] | null>();
  const [mcpError, setMcpError] = useState('');
  const [mcpBal, setMcpBal] = useState<McpBalances | null>(null);
  const [reading, setReading] = useState(false);
  const [readError, setReadError] = useState('');
  const loadMcp = () => {
    setMcp(undefined);
    setMcpError('');
    api.mcpServers().then(setMcp, (e: Error) => {
      setMcp(null);
      setMcpError(e.message);
    });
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
      api.episodes().then(setEpisodes),
    ]).finally(() => setLoading(false));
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
  const elevenMcp = mcp?.find((m) => /^claude\.ai ElevenLabs$/i.test(m.name)) ?? mcp?.find((m) => /elevenlabs/i.test(m.name));
  // The HeyGen connector of the Claude account first; the local «heygen» server is the fallback.
  const heygenMcp = mcp?.find((m) => /^claude\.ai HeyGen$/i.test(m.name) && m.status === 'connected') ?? mcp?.find((m) => /^heygen$/i.test(m.name)) ?? mcp?.find((m) => /^claude\.ai HeyGen$/i.test(m.name));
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
    heygenMcp?.status === 'connected' ? 'ok' : mcp === undefined ? 'pending' : heygenMcp ? 'error' : 'off',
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
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Uso</h1>
          <p className="mt-1 text-[13px] text-mute">Los proveedores que usa AdFlow, por clave de API o por MCP de Claude Code: si están conectados y cuánto les queda. Consultarlos no consume uso, salvo «Leer saldo por MCP», que usa un poco de Claude.</p>
        </div>
        <Button icon={<RefreshCw className={cx('size-4', loading && 'animate-spin')} />} disabled={loading} onClick={refreshAll}>
          Actualizar todo
        </Button>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto px-4 py-5 @min-[64rem]:px-8 @min-[64rem]:py-6">

      <div className="mb-5 grid grid-cols-[repeat(auto-fit,minmax(min(100%,190px),1fr))] gap-4">
        <Kpi label="Proveedores conectados" value={`${connected} de ${statuses.length}`} sub={connected < statuses.length ? 'Revisa los no conectados abajo' : 'Todo conectado'} tone={connected < 3 ? 'warn' : undefined} />
        <Kpi label="Claude · límite de 5 h" value={claude?.fiveHour ? `${Math.round(fiveH(claude.fiveHour))}%` : '—'} sub="usado" tone={claude?.fiveHour ? tone(fiveH(claude.fiveHour)) : undefined} />
        <Kpi label="Codex · límite de 5 h" value={codex?.fiveHour ? `${Math.round(fiveH(codex.fiveHour))}%` : '—'} sub="usado" tone={codex?.fiveHour ? tone(fiveH(codex.fiveHour)) : undefined} />
        <Kpi
          label="ElevenLabs · créditos restantes"
          value={eleven?.limit ? fmt(eleven.limit - (eleven.used ?? 0)) : '—'}
          sub={eleven?.limit ? `de ${fmt(eleven.limit)} · vía ${eleven.via}` : 'Sin datos todavía'}
          tone={eleven?.limit ? tone(elevenPct) : undefined}
        />
      </div>

      <div className="mb-5 grid grid-cols-[repeat(auto-fill,minmax(min(100%,300px),1fr))] gap-4">
        <ProviderCard name="Claude Code" role={`Agente: guion, prompts, montaje${claude?.account ? ` · ${claude.account}` : ''}`} icon={<Bot className="size-5" />} status={statuses[0]}>
          {claude?.fiveHour || claude?.sevenDay ? (
            <div className="flex justify-around gap-3">
              {windowGauge(claude.fiveHour, 'Últimas 5 h', false)}
              {windowGauge(claude.sevenDay, 'Semana', true)}
            </div>
          ) : (
            <Note>{statuses[0] === 'off' ? 'Instala Claude Code e inicia sesión.' : claude?.refreshing ? 'Consultando el uso…' : 'Sin datos de uso todavía. Pulsa «Actualizar todo».'}</Note>
          )}
        </ProviderCard>

        <ProviderCard
          name="Codex"
          role={`Imágenes de las escenas${codex?.plan ? ` · plan ${codex.plan}` : ''}`}
          icon={<ImageIcon className="size-5" />}
          status={statuses[1]}
          action={
            statuses[1] === 'ok' && (
              <Button size="sm" variant="ghost" icon={<RefreshCw className={cx('size-3.5', codexRefreshing && 'animate-spin')} />} disabled={codexRefreshing} onClick={() => { setCodexRefreshing(true); void api.refreshCodexUsage().finally(() => setCodexRefreshing(false)); }}>
                {codexRefreshing ? 'Consultando…' : 'Consultar ahora'}
              </Button>
            )
          }
        >
          {codex?.fiveHour || codex?.sevenDay ? (
            <div className="flex justify-around gap-3">
              {windowGauge(codex.fiveHour, 'Últimas 5 h', false)}
              {windowGauge(codex.sevenDay, 'Semana', true)}
            </div>
          ) : (
            <Note>{statuses[1] === 'off' ? 'Instala Codex CLI e inicia sesión.' : 'Sin datos de uso todavía.'}</Note>
          )}
        </ProviderCard>

        <ProviderCard
          name="ElevenLabs"
          role={`Voz, clips y música${eleven?.tier ? ` · plan ${eleven.tier}` : ''}`}
          icon={<AudioLines className="size-5" />}
          status={statuses[2]}
          action={
            <>
              {!apiEleven?.connected && (
                <Button size="sm" variant="ghost" icon={<KeyRound className="size-3.5" />} onClick={() => goSettings()}>
                  Agregar clave
                </Button>
              )}
              {elevenMcp?.status === 'connected' && <McpReadButton reading={reading} onClick={readBalances} />}
            </>
          }
        >
          <Channels
            rows={[
              { label: 'Clave de API', state: !report ? 'pending' : apiEleven?.error ? 'error' : apiEleven?.connected ? 'ok' : 'off', detail: apiEleven?.error ?? (apiEleven?.connected ? 'Voz y música' : 'Sin clave') },
              mcpRow(elevenMcp, mcp, 'Clips de video'),
            ]}
          />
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
                : 'Sin datos de créditos: agrega la clave de API o conecta ElevenLabs en Claude Code.'}
            </Note>
          )}
          {readError && <p className="mt-2 text-center text-[11.5px] text-warn">{readError}</p>}
        </ProviderCard>

        <ProviderCard
          name="HeyGen"
          role="Voz del narrador (a través de Claude Code)"
          icon={<Mic className="size-5" />}
          status={statuses[3]}
          action={heygenMcp?.status === 'connected' ? <McpReadButton reading={reading} onClick={readBalances} /> : undefined}
        >
          <Channels rows={[mcpRow(heygenMcp, mcp, 'Voz del narrador')]} />
          {heygen ? (
            <div className="text-center">
              <p className="text-[34px] font-semibold tabular-nums leading-none text-ink">{fmt(heygen.remaining)}</p>
              <p className="mt-1.5 text-[12px] text-mute">créditos premium restantes{mcpBal?.heygen?.plan && hgMcpAt > hgApiAt ? ` · plan ${mcpBal.heygen.plan}` : ''}</p>
              <p className="mt-1 text-[11px] text-faint">
                {heygen.from} · {day(heygen.at)} {clock(heygen.at)}
              </p>
            </div>
          ) : (
            <Note>{heygenMcp?.status === 'connected' ? 'Pulsa «Leer saldo por MCP» para ver los créditos premium.' : 'Conecta el MCP de HeyGen en Claude Code para usar sus voces.'}</Note>
          )}
        </ProviderCard>

        <ProviderCard name="Edge TTS" role="Voz gratuita para escuchar la narración del guion" icon={<Clapperboard className="size-5" />} status={statuses[4]} statusLabel={statuses[4] === 'ok' ? 'Instalado' : statuses[4] === 'off' ? 'No instalado' : undefined}>
          <Note>{statuses[4] === 'ok' ? 'Gratis y sin límite de uso.' : 'Opcional. Instálalo desde Ajustes → Diagnóstico.'}</Note>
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

      <Card className="mb-5 p-5">
        <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <p className="text-[14px] font-semibold text-ink">Conexiones MCP de Claude Code</p>
            <p className="text-[11.5px] text-faint">Integraciones que Claude puede usar en esta computadora. AdFlow usa ElevenLabs (clips) y HeyGen (voz).</p>
          </div>
          <Button size="sm" variant="ghost" icon={<RefreshCw className={cx('size-3.5', mcp === undefined && 'animate-spin')} />} disabled={mcp === undefined} onClick={loadMcp}>
            {mcp === undefined ? 'Comprobando… (tarda unos segundos)' : 'Comprobar'}
          </Button>
        </div>
        {mcp ? (
          <ul className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,260px),1fr))] gap-2">
            {mcp.map((m) => {
              const used = m === elevenMcp || m === heygenMcp;
              return (
                <li key={m.name} className={cx('flex items-center gap-2.5 rounded-xl border px-3 py-2', used ? 'border-brand/40 bg-brand/5' : 'border-line bg-panel-2/40')}>
                  <span className={cx('size-2 shrink-0 rounded-full', MCP_DOT[m.status])} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[12.5px] text-ink" title={m.target}>
                      {m.name.replace(/^claude\.ai /, '')}
                    </p>
                    <p className="text-[11px] text-faint">{MCP_LABEL[m.status]}{m.name.startsWith('claude.ai ') ? ' · conector de la cuenta' : ''}</p>
                  </div>
                  {used && <span className="shrink-0 rounded-md bg-brand/15 px-1.5 py-0.5 text-[10.5px] text-brand-2">AdFlow</span>}
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="py-4 text-center text-[12px] text-faint">{mcp === undefined ? 'Comprobando las conexiones de Claude Code…' : mcpError || 'Sin datos.'}</p>
        )}
      </Card>

      <ActivityChart episodes={episodes} />
      </div>
    </div>
  );
}
