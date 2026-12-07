// What an episode used per step and provider (tokens for Claude and Codex, credits for ElevenLabs and
// HeyGen; no money: the subscriptions are not billed per call), and the accounts' usage limits.
import { useState, type ReactNode } from 'react';
import { Clapperboard, Gauge, ImageIcon, Info, Mic, RefreshCw, Sparkles } from 'lucide-react';
import type { ClaudeUsage, CodexUsage, LimitWindow } from '@shared/api';
import type { EpisodeState } from '@shared/types';
import { episodeUsage, freshTokens, type UsageProvider, type UsageRow } from '@shared/usage';
import { api } from '../lib/api';
import { cx, Modal } from './ui';

const num = (n: number) => (n >= 1e6 ? `${(n / 1e6).toFixed(1)} M` : n >= 1e4 ? `${Math.round(n / 1e3)} k` : n >= 1e3 ? `${(n / 1e3).toFixed(1)} k` : String(Math.round(n)));
const clock = (ms: number) => new Date(ms).toLocaleTimeString('es-PE', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
const day = (ms: number) => new Date(ms).toLocaleDateString('es-PE', { weekday: 'short', day: 'numeric' });

/** One line for an episode card: «Claude 1.2 M · Codex 85 k tokens». */
export function ClaudeCardLine({ episode }: { episode: EpisodeState }) {
  const { totals } = episodeUsage(episode);
  const parts = totals.filter((r) => r.t.tokens).map((r) => `${r.name} ${num(freshTokens(r.t.tokens))}`);
  if (!parts.length) return null;
  return (
    <span className="text-[11px] text-faint" title="Tokens nuevos usados en este episodio (entrada + salida, sin lecturas de caché)">
      {parts.join(' · ')} tokens
    </span>
  );
}

function Bar({ label, w, sub, hint }: { label: string; w: LimitWindow; sub: string; hint: string }) {
  const high = w.pct >= 80;
  return (
    <div title={hint}>
      <div className="flex items-baseline justify-between gap-2 text-[11px]">
        <span className="truncate text-mute">{label}</span>
        <span className={cx('shrink-0 whitespace-nowrap font-mono', high ? 'text-warn' : 'text-ink')}>{Math.round(w.pct)} %</span>
      </div>
      <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-line">
        <div className={cx('h-full rounded-full', high ? 'bg-warn' : 'bg-brand')} style={{ width: `${Math.min(100, Math.max(2, w.pct))}%` }} />
      </div>
      <p className="mt-1 text-[10.5px] text-faint">{sub}</p>
    </div>
  );
}

/** The default account's 5-hour and weekly limits, as Anthropic last reported them. */
export function LimitBars({ usage }: { usage?: ClaudeUsage }) {
  if (!usage?.fiveHour && !usage?.refreshing) return null;
  const { fiveHour, sevenDay, refreshing } = usage;
  const expired = fiveHour && fiveHour.resetsAt < Date.now();
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2 text-[10.5px] text-faint">
        <span className="truncate" title={usage.account ? `Cuenta de Claude: ${usage.account}` : undefined}>
          {usage.account ?? 'Cuenta de Claude'}
        </span>
        <button
          onClick={() => void api.refreshClaudeUsage()}
          disabled={refreshing}
          className="no-drag flex shrink-0 items-center gap-1 rounded px-1 transition-colors hover:text-ink disabled:cursor-default disabled:hover:text-faint"
          title="Consultar ahora el uso de esta cuenta en Anthropic (no consume uso)"
        >
          <RefreshCw className={cx('size-3', refreshing && 'animate-spin')} />
          {refreshing ? 'Consultando' : usage.at ? clock(Date.parse(usage.at)) : ''}
        </button>
      </div>
      {fiveHour && (
        <Bar
          label="Claude · 5 h"
          w={expired ? { ...fiveHour, pct: 0 } : fiveHour}
          sub={expired ? 'Restablecido' : `Se restablece a las ${clock(fiveHour.resetsAt)}`}
          hint="Uso del límite de 5 horas de tu cuenta de Claude, incluido el uso fuera de AdFlow. Es el mismo dato que muestran claude.ai y /usage; se actualiza cada minuto."
        />
      )}
      {sevenDay && (
        <Bar
          label="Claude · semana"
          w={sevenDay.resetsAt < Date.now() ? { ...sevenDay, pct: 0 } : sevenDay}
          sub={sevenDay.resetsAt < Date.now() ? 'Restablecido' : `Se restablece el ${day(sevenDay.resetsAt)}`}
          hint="Uso del límite semanal de tu cuenta de Claude."
        />
      )}
    </div>
  );
}

/** The Codex account's 5-hour and weekly limits: asked to Codex now, or from its last session here. */
export function CodexBars({ usage, refreshing, error, onRefresh }: { usage?: CodexUsage; refreshing: boolean; error?: string; onRefresh: () => void }) {
  const now = Date.now();
  const at = usage?.at ? Date.parse(usage.at) : NaN;
  const when = Number.isNaN(at) ? '' : at > now - 20 * 3600_000 ? clock(at) : `${day(at)} ${clock(at)}`;
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2 text-[10.5px] text-faint">
        <span
          className="truncate"
          title={usage?.source === 'log' ? 'Codex guarda su uso en esta computadora cada vez que se usa. Pulsa Actualizar para pedirle el uso actual.' : 'Uso consultado a Codex con la sesión de esta computadora (no consume uso).'}
        >
          {!usage?.found ? 'Sin datos de Codex todavía' : usage.source === 'live' ? `Uso actual${usage.plan ? ` · plan ${usage.plan}` : ''}` : 'Según la última sesión de Codex'}
        </span>
        <button
          onClick={onRefresh}
          disabled={refreshing}
          className="no-drag flex shrink-0 items-center gap-1 rounded px-1 transition-colors hover:text-ink disabled:cursor-default disabled:hover:text-faint"
          title="Consultar ahora el uso real de tu cuenta de Codex (no consume uso)"
        >
          <RefreshCw className={cx('size-3', refreshing && 'animate-spin')} />
          {refreshing ? 'Consultando' : when || 'Actualizar'}
        </button>
      </div>
      {error && <p className="text-[11px] text-warn">{error}</p>}
      {usage?.fiveHour && (
        <Bar
          label="Codex · 5 h"
          w={usage.fiveHour.resetsAt < now ? { ...usage.fiveHour, pct: 0 } : usage.fiveHour}
          sub={usage.fiveHour.resetsAt < now ? 'Restablecido' : `Se restablece a las ${clock(usage.fiveHour.resetsAt)}`}
          hint="Uso del límite de 5 horas de tu cuenta de Codex, incluido el uso fuera de AdFlow (el mismo dato que /status en Codex)."
        />
      )}
      {usage?.sevenDay && (
        <Bar
          label="Codex · semana"
          w={usage.sevenDay.resetsAt < now ? { ...usage.sevenDay, pct: 0 } : usage.sevenDay}
          sub={usage.sevenDay.resetsAt < now ? 'Restablecido' : `Se restablece el ${day(usage.sevenDay.resetsAt)}`}
          hint="Uso del límite semanal de tu cuenta de Codex."
        />
      )}
    </div>
  );
}

/** How each provider is shown: its color, icon and the unit it counts in. */
const LOOK: Record<UsageProvider, { color: string; icon: ReactNode; unit: 'tokens' | 'credits'; creditName?: string }> = {
  claude: { color: '#d97757', icon: <Sparkles className="size-4" />, unit: 'tokens' },
  codex: { color: '#34d399', icon: <ImageIcon className="size-4" />, unit: 'tokens' },
  elevenlabs: { color: '#a48bff', icon: <Clapperboard className="size-4" />, unit: 'credits', creditName: 'créditos' },
  heygen: { color: '#22d3ee', icon: <Mic className="size-4" />, unit: 'credits', creditName: 'créditos premium' },
  other: { color: '#8b91a1', icon: <Gauge className="size-4" />, unit: 'credits', creditName: 'créditos' },
};

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** What one use is, in words: «3 sesiones», «5 imágenes», «1 clip». */
function uses(p: UsageProvider, step: string | undefined, n: number): string {
  if (p === 'claude') return plural(n, 'sesión', 'sesiones');
  if (p === 'codex') return step === 'publish' ? plural(n, 'miniatura', 'miniaturas') : plural(n, 'imagen', 'imágenes');
  if (step === 'videos') return plural(n, 'clip', 'clips');
  if (step === 'render') return plural(n, 'pista de música', 'pistas de música');
  if (step === 'voice') return plural(n, 'generación de voz', 'generaciones de voz');
  return plural(n, 'uso', 'usos');
}

/** A provider's uses over the episode, by kind: «5 imágenes · 2 miniaturas», «1 clip». */
function usesOverall(p: UsageProvider, bySteps: { step: string; rows: UsageRow[] }[]): string {
  const kinds = new Map<string, { step: string; n: number }>();
  for (const st of bySteps) {
    const r = st.rows.find((x) => x.provider === p);
    if (!r) continue;
    const kind = uses(p, st.step, 2); // the plural names the kind
    const k = kinds.get(kind);
    if (k) k.n += r.t.calls;
    else kinds.set(kind, { step: st.step, n: r.t.calls });
  }
  return [...kinds.values()].map((k) => uses(p, k.step, k.n)).join(' · ');
}

/** The main figure of a row: new tokens, or credits. Null when nothing was recorded. */
const amount = (r: UsageRow) => (LOOK[r.provider].unit === 'tokens' ? (r.t.tokens ? freshTokens(r.t.tokens) : null) : r.t.credits);

function Figure({ r, big }: { r: UsageRow; big?: boolean }) {
  const look = LOOK[r.provider];
  const v = amount(r);
  if (v === null)
    return (
      <span className={cx('text-faint', big ? 'block text-[15px]' : 'text-[12.5px]')} title="Estas ejecuciones se hicieron antes de que AdFlow registrara tokens">
        Sin registro
        <span className={cx('text-[11px]', big ? 'block' : 'ml-1')}>{big ? 'Ejecuciones de una versión anterior' : '· versión anterior'}</span>
      </span>
    );
  return (
    <span className={cx(big ? 'block' : 'whitespace-nowrap')}>
      <span className={cx('font-semibold tabular-nums text-ink', big ? 'block text-[26px] leading-tight' : 'text-[14px]')}>
        {look.unit === 'credits' && r.t.estimated ? '≈ ' : ''}
        {look.unit === 'tokens' ? num(v) : Math.round(v).toLocaleString('es-PE')}
      </span>
      <span className={cx('text-mute', big ? 'block text-[12px]' : 'ml-1 text-[11.5px]')}>{look.unit === 'tokens' ? 'tokens nuevos' : look.creditName}</span>
    </span>
  );
}

function Chip({ label, value, tone }: { label: string; value: string; tone?: 'warn' }) {
  return (
    <span
      className={cx(
        'inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[10.5px] tabular-nums',
        tone === 'warn' ? 'border-warn/30 bg-warn/10 text-warn' : 'border-line-2 bg-white/[0.03] text-mute',
      )}
    >
      {label && <span className={tone === 'warn' ? '' : 'text-faint'}>{label}</span>}
      {value}
    </span>
  );
}

/** The breakdown under a figure, as small chips: input, output, cache, records missing, estimates. */
function Detail({ r, align = 'start' }: { r: UsageRow; align?: 'start' | 'end' }) {
  const tk = r.t.tokens;
  const missing = LOOK[r.provider].unit === 'tokens' && tk && r.t.withTokens < r.t.calls ? r.t.calls - r.t.withTokens : 0;
  if (!tk && !r.t.estimated) return null;
  return (
    <div className={cx('mt-1.5 flex flex-wrap gap-1', align === 'end' && 'justify-end')}>
      {tk && <Chip label="Entrada" value={num(tk.input + tk.cacheWrite)} />}
      {tk && <Chip label="Salida" value={num(tk.output)} />}
      {tk && tk.cacheRead > 0 && <Chip label="Caché" value={num(tk.cacheRead)} />}
      {missing > 0 && <Chip label="" value={`${missing} de ${r.t.calls} sin registro`} tone="warn" />}
      {r.t.estimated && <Chip label="" value="estimado por AdFlow" tone="warn" />}
    </div>
  );
}

function ProviderDot({ p }: { p: UsageProvider }) {
  return (
    <span className="grid size-7 shrink-0 place-items-center rounded-lg" style={{ color: LOOK[p].color, background: `${LOOK[p].color}1f` }}>
      {LOOK[p].icon}
    </span>
  );
}

/** Header button of an episode; opens what it used, per provider and per step. */
export function EpisodeClaudeUsage({ episode }: { episode: EpisodeState }) {
  const [open, setOpen] = useState(false);
  const { bySteps, totals } = episodeUsage(episode);
  if (!totals.length) return null;
  const fresh = totals.reduce((a, r) => a + freshTokens(r.t.tokens), 0);
  const missing = totals.some((r) => LOOK[r.provider].unit === 'tokens' && r.t.withTokens < r.t.calls);
  const totalOf = (p: UsageProvider) => {
    const r = totals.find((x) => x.provider === p);
    return r ? amount(r) : null;
  };

  return (
    <>
      <button
        onClick={() => setOpen(true)}
        className="no-drag flex items-center gap-1.5 rounded-lg border border-line px-2.5 py-1.5 text-[12px] text-mute transition-colors hover:border-line-2 hover:text-ink"
        title="Ver el uso de este episodio"
      >
        <Gauge className="size-3.5" />
        {fresh > 0 ? `${num(fresh)} tokens` : 'Uso del episodio'}
      </button>
      {open && (
        <Modal
          title="Uso del episodio"
          subtitle="Cuánto usó cada paso, en la unidad que cuenta cada proveedor: tokens en Claude y Codex, créditos en ElevenLabs y HeyGen."
          icon={<Gauge className="size-4" />}
          onClose={() => setOpen(false)}
          maxWidth={900}
        >
          {/* 1. One card per provider: the whole episode at a glance. */}
          <div className="grid gap-3" style={{ gridTemplateColumns: `repeat(${Math.min(totals.length, 4)}, minmax(0, 1fr))` }}>
            {totals.map((r) => (
              <div key={r.provider} className="rounded-xl border border-line bg-panel-2 p-3.5">
                <div className="flex items-center gap-2">
                  <ProviderDot p={r.provider} />
                  <div className="min-w-0">
                    <p className="text-[13px] font-semibold text-ink">{r.name}</p>
                    <p className="text-[11px] text-faint">{usesOverall(r.provider, bySteps)}</p>
                  </div>
                </div>
                <div className="mt-3">
                  <Figure r={r} big />
                  <Detail r={r} />
                </div>
              </div>
            ))}
          </div>

          {/* 2. Every step, with the share of each provider's total it took. */}
          <h4 className="mt-6 text-[13px] font-semibold text-ink">Por paso</h4>
          <p className="mt-0.5 text-[12px] text-mute">La barra muestra qué parte del total de cada proveedor se fue en ese paso.</p>
          <div className="mt-3 space-y-2.5">
            {bySteps.map((s) => (
              <div key={s.step} className="rounded-xl border border-line px-4 py-3">
                <p className="text-[13px] font-semibold text-ink">{s.label}</p>
                <div className="mt-2 space-y-2.5">
                  {s.rows.map((r) => {
                    const v = amount(r);
                    const all = totalOf(r.provider);
                    const share = v !== null && all ? Math.round((v / all) * 100) : null;
                    return (
                      <div key={r.provider} className="grid items-center gap-3" style={{ gridTemplateColumns: '150px minmax(0, 1fr) 250px' }}>
                        <div className="flex min-w-0 items-center gap-2">
                          <ProviderDot p={r.provider} />
                          <div className="min-w-0">
                            <p className="truncate text-[12.5px] text-ink">{r.name}</p>
                            <p className="truncate text-[11px] text-faint">{uses(r.provider, s.step, r.t.calls)}</p>
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          <div className="h-2 flex-1 overflow-hidden rounded-full bg-line">
                            {share !== null && <div className="h-full rounded-full" style={{ width: `${Math.max(2, share)}%`, background: LOOK[r.provider].color }} />}
                          </div>
                          <span className="w-9 shrink-0 text-right text-[11px] tabular-nums text-mute">{share !== null ? `${share} %` : '—'}</span>
                        </div>
                        <div className="min-w-0 text-right">
                          <Figure r={r} />
                          <Detail r={r} align="end" />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>

          {/* 3. How to read it. */}
          <div className="mt-6 grid gap-3 rounded-xl bg-panel-2 p-4 text-[12px] leading-relaxed text-mute sm:grid-cols-3">
            <div>
              <p className="font-semibold text-ink">Tokens nuevos</p>
              <p>Lo que Claude o Codex leyeron y escribieron por primera vez (entrada + salida, razonamiento incluido). Es lo que más pesa en tu límite de uso.</p>
            </div>
            <div>
              <p className="font-semibold text-ink">Reutilizados de caché</p>
              <p>Texto que ya habían leído antes en la misma sesión (instrucciones, guion). Se cuentan aparte porque pesan mucho menos en el límite.</p>
            </div>
            <div>
              <p className="font-semibold text-ink">Créditos</p>
              <p>Los que descuentan ElevenLabs y HeyGen (créditos premium) de tu plan. «≈» marca una estimación de AdFlow cuando el proveedor no informó el gasto.</p>
            </div>
          </div>
          {missing && (
            <p className="mt-3 flex items-start gap-1.5 text-[11.5px] text-faint">
              <Info className="mt-0.5 size-3.5 shrink-0" />
              Algunas ejecuciones se hicieron antes de que AdFlow registrara tokens («sin registro»): el uso real de este episodio es mayor que el que se ve.
            </p>
          )}
        </Modal>
      )}
    </>
  );
}
