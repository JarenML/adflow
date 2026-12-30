// Ajustes → Proveedores, «Conexiones»: one card per provider with every way AdFlow can reach it (the
// subscription on this computer, an API key, a local MCP server of Claude Code, a connector of the
// Claude account), whether each works, what AdFlow uses it for and, with several, which goes first.
// Owner's decision (Dec 2026): everything about connecting providers lives here; Uso only shows usage.
import { useEffect, useState, type ReactNode } from 'react';
import { AudioLines, Bot, ChevronDown, Cloud, ExternalLink, ImageIcon, KeyRound, Mic, Monitor, RefreshCw, Server, Sparkles, Volume2 } from 'lucide-react';
import type { McpServer, ProviderUsageReport } from '@shared/api';
import { CODEX_EFFORTS, CODEX_MODELS } from '@shared/types';
import type { CodexEffort, CodexModel, DiagnosticItem, Settings } from '@shared/types';
import { api } from '../lib/api';
import { CONNECTORS_URL, MCP_DOT, MCP_LABEL, elevenConnector, isAccountConnector } from '../lib/mcp';
import { heygenConnector, heygenInUse, heygenLocal, type HeygenWay } from '@shared/heygen';
import { Button, Card, cx, Field, inputCls, SectionTitle, Select, Updated } from './ui';

const CODEX_MODEL_LABEL: Record<CodexModel, string> = { 'gpt-6.2-sol': 'GPT 6.2 Sol' };
const CODEX_EFFORT_LABEL: Record<CodexEffort, string> = { medium: 'Medio', high: 'Alto' };

type State = 'ok' | 'off' | 'error' | 'pending';
const STATE_DOT: Record<State, string> = { ok: 'bg-ok', off: 'bg-line-2', error: 'bg-warn', pending: 'animate-pulse bg-faint' };
const STATE_PILL: Record<State, { label: string; cls: string }> = {
  ok: { label: 'Conectado', cls: 'border-ok/30 bg-ok/10 text-ok' },
  off: { label: 'Sin conectar', cls: 'border-line-2 bg-white/[0.03] text-faint' },
  error: { label: 'Revisar', cls: 'border-warn/30 bg-warn/10 text-warn' },
  pending: { label: 'Comprobando…', cls: 'border-line-2 bg-white/[0.03] text-faint' },
};

const WAY: Record<'cli' | 'api' | 'mcp' | 'connector' | 'local', { label: string; icon: typeof Monitor }> = {
  cli: { label: 'Suscripción en esta computadora', icon: Monitor },
  api: { label: 'Clave de API', icon: KeyRound },
  mcp: { label: 'MCP local de Claude Code', icon: Server },
  connector: { label: 'Conector de tu cuenta de Claude', icon: Cloud },
  local: { label: 'Instalado en esta computadora', icon: Monitor },
};

const HEYGEN_NAME: Record<HeygenWay, string> = { connector: 'el conector de tu cuenta de Claude', mcp: 'el MCP local', api: 'tu clave de API' };

const mcpState = (m: McpServer | undefined, all: McpServer[] | null | undefined): State =>
  all === undefined ? 'pending' : m?.status === 'connected' ? 'ok' : m && m.status !== 'unknown' ? 'error' : 'off';
const mcpText = (m: McpServer | undefined, all: McpServer[] | null | undefined) =>
  all === undefined ? 'Comprobando…' : all === null ? 'No se pudo consultar a Claude Code' : m ? MCP_LABEL[m.status] : 'No configurado';
/** The best of the ways a provider is reached. */
const best = (states: State[]): State => (states.includes('ok') ? 'ok' : states.includes('pending') ? 'pending' : states.includes('error') ? 'error' : 'off');

/** One way to reach a provider: what it is, whether it works, what AdFlow does with it, and its controls. */
function Way({ way, title, state, status, use, unused, children }: { way: keyof typeof WAY; title?: string; state: State; status: string; use: string; unused?: boolean; children?: ReactNode }) {
  const { icon: Icon } = WAY[way];
  const label = title ?? WAY[way].label;
  return (
    <li className={cx('rounded-xl border border-line px-3.5 py-3', unused ? 'bg-transparent' : 'bg-panel-2/30')}>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <Icon className="size-4 shrink-0 text-faint" aria-hidden="true" />
        <p className="text-[12.5px] font-medium text-ink">{label}</p>
        <span className="ml-auto flex items-center gap-1.5 text-[11.5px] text-mute">
          <span className={cx('size-1.5 shrink-0 rounded-full', STATE_DOT[state])} />
          {status}
        </span>
      </div>
      <p className="mt-1 pl-7 text-[11.5px] leading-relaxed text-faint">{use}</p>
      {children && <div className="mt-2.5 pl-7">{children}</div>}
    </li>
  );
}

function ProviderBox({ name, role, icon, state, stateLabel, order, children, right }: { name: string; role: string; icon: ReactNode; state: State; stateLabel?: string; order?: string; children: ReactNode; right?: ReactNode }) {
  return (
    <Card className="flex min-w-0 flex-col p-5">
      <div className="mb-4 flex items-start gap-3">
        <span className={cx('grid size-10 shrink-0 place-items-center rounded-xl', state === 'ok' ? 'brand-gradient text-white' : 'bg-panel-2 text-faint')}>{icon}</span>
        <div className="min-w-0 flex-1">
          <p className="text-[14px] font-semibold text-ink">{name}</p>
          <p className="text-[11.5px] text-faint">{role}</p>
        </div>
        <span className={cx('inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium', STATE_PILL[state].cls)}>
          <span className={cx('size-1.5 rounded-full bg-current', state === 'pending' && 'animate-pulse')} />
          {stateLabel ?? STATE_PILL[state].label}
        </span>
      </div>
      <ul className="space-y-2">{children}</ul>
      {(order || right) && (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
          {order && <p className="text-[11.5px] leading-relaxed text-mute">{order}</p>}
          {right}
        </div>
      )}
    </Card>
  );
}

/** An API key: stored encrypted in the system's credential store; never shown again. */
export function SecretRow({ name, isSet, onSaved, label }: { name: string; isSet: boolean; onSaved: (s: Record<string, boolean>) => void; label?: string }) {
  const [value, setValue] = useState('');
  return (
    <div className="flex flex-wrap items-center gap-2">
      {label && <span className="w-40 shrink-0 text-[12px] text-mute">{label}</span>}
      <input className={cx(inputCls, 'min-w-[12rem] flex-1')} type="password" aria-label={label ?? 'Clave de API'} placeholder={isSet ? '•••••••• (guardada)' : 'Pegar clave'} value={value} onChange={(e) => setValue(e.target.value)} />
      <Button size="sm" disabled={!value} onClick={async () => { onSaved(await api.setSecret(name, value)); setValue(''); }}>
        Guardar
      </Button>
      {isSet && (
        <Button size="sm" variant="ghost" onClick={async () => onSaved(await api.setSecret(name, ''))}>
          Quitar
        </Button>
      )}
    </div>
  );
}

const ConnectorLink = ({ text = 'Autorizar en claude.ai' }: { text?: string }) => (
  <Button size="sm" variant="ghost" icon={<ExternalLink className="size-3.5" />} onClick={() => void api.openPath(CONNECTORS_URL)}>
    {text}
  </Button>
);

export function ProviderConnections({
  s,
  save,
  secrets,
  setSecrets,
  onManageAccounts,
}: {
  s: Settings;
  save: (next: Settings) => Promise<void>;
  secrets: Record<string, boolean>;
  setSecrets: (x: Record<string, boolean>) => void;
  onManageAccounts: () => void;
}) {
  const [diag, setDiag] = useState<DiagnosticItem[]>();
  const [usage, setUsage] = useState<ProviderUsageReport>();
  const [mcp, setMcp] = useState<McpServer[] | null>();
  const [mcpError, setMcpError] = useState('');
  const [showOthers, setShowOthers] = useState(false);
  const [showSoon, setShowSoon] = useState(false);

  const [at, setAt] = useState<number>();
  const loadMcp = () => {
    setMcp(undefined);
    setMcpError('');
    return api.mcpServers().then(setMcp, (e: Error) => {
      setMcp(null);
      setMcpError(e.message);
    });
  };
  const loadAll = () => {
    setDiag(undefined);
    setUsage(undefined);
    void Promise.all([api.diagnostics().then(setDiag), api.providerUsage().then(setUsage), loadMcp()]).then(() => setAt(Date.now()));
  };
  useEffect(loadAll, []);
  // A key saved or removed changes what the API answers.
  useEffect(() => {
    api.providerUsage().then(setUsage);
  }, [secrets.elevenlabs, secrets.heygen, s.heygenFirst]);

  const d = (id: string) => diag?.find((x) => x.id === id);
  const cliState = (id: string): State => (!diag ? 'pending' : d(id)?.ok ? 'ok' : 'off');
  const cliText = (id: string) => (!diag ? 'Comprobando…' : d(id)?.ok ? (d(id)?.detail.split(' · ')[0] ?? 'Instalado') : 'No instalado');

  const el = usage?.elevenlabs;
  const elApi: State = !usage ? 'pending' : el?.error ? 'error' : el?.connected ? 'ok' : 'off';
  const elConn = elevenConnector(mcp);
  const hgConn = heygenConnector(mcp);
  const hgLocal = heygenLocal(mcp);
  const hgUse = heygenInUse(s.heygenFirst, mcp, !!secrets.heygen);
  // The key only counts as a connection when it goes first; it is checked by reading its balance.
  const hgApi: State = !secrets.heygen ? 'off' : s.heygenFirst !== 'api' ? 'ok' : !usage ? 'pending' : usage.heygenApi?.error ? 'error' : 'ok';
  const hgState = s.heygenFirst === 'api' && secrets.heygen ? hgApi : best([mcpState(hgConn, mcp), mcpState(hgLocal, mcp)]);
  const ours = new Set([elConn, hgConn, hgLocal].filter(Boolean));
  const others = (mcp ?? []).filter((m) => !ours.has(m));

  return (
    <div className="space-y-4">
      <SectionTitle
        title="Conexiones"
        hint="Cada proveedor con todas las formas en que AdFlow puede usarlo: tu suscripción en esta computadora, una clave de API, un MCP de Claude Code en esta computadora o un conector de tu cuenta de Claude. El uso y los saldos están en la vista Uso."
        right={
          <>
          <Updated at={at} />
          <Button size="sm" variant="ghost" icon={<RefreshCw className={cx('size-3.5', (mcp === undefined || !diag) && 'animate-spin')} />} disabled={mcp === undefined || !diag} onClick={loadAll}>
            {mcp === undefined || !diag ? 'Comprobando… (tarda unos segundos)' : 'Comprobar todo'}
          </Button>
          </>
        }
      />

      <div className="grid items-start gap-4 @min-[60rem]:grid-cols-2">
        <ProviderBox name="Claude" role="El agente: guion, prompts, montaje y revisiones" icon={<Bot className="size-5" />} state={cliState('claude')}>
          <Way way="cli" state={cliState('claude')} status={cliText('claude')} use="Claude Code con tu suscripción. Hace todo el trabajo del agente; AdFlow no usa la API de Anthropic.">
            <div className="grid grid-cols-2 items-end gap-3">
              <Field label="Modelo">
                <Select value={s.claude.model} onChange={(v) => save({ ...s, claude: { ...s.claude, model: v } })} options={[{ value: 'opus', label: 'Opus' }, { value: 'sonnet', label: 'Sonnet' }]} />
              </Field>
              <Field label="Esfuerzo">
                <Select
                  value={s.claude.effort}
                  onChange={(v) => save({ ...s, claude: { ...s.claude, effort: v as Settings['claude']['effort'] } })}
                  options={[{ value: 'low', label: 'Bajo' }, { value: 'medium', label: 'Medio' }, { value: 'high', label: 'Alto' }]}
                />
              </Field>
              <div className="col-span-2">
              <Field label="Cuenta">
                <div className="flex items-center gap-2">
                  <div className="min-w-0 flex-1">
                    <Select value={s.claude.defaultAccount} onChange={(v) => save({ ...s, claude: { ...s.claude, defaultAccount: v } })} options={s.claude.accounts.map((a) => ({ value: a.id, label: a.label }))} />
                  </div>
                  <Button size="sm" variant="ghost" onClick={onManageAccounts}>
                    Gestionar
                  </Button>
                </div>
              </Field>
              </div>
            </div>
            {diag && !d('claude')?.ok && <p className="mt-2 text-[11.5px] text-warn">{d('claude')?.detail}</p>}
          </Way>
        </ProviderBox>

        <ProviderBox name="Codex" role="Las imágenes de las escenas y las miniaturas ilustradas" icon={<ImageIcon className="size-5" />} state={cliState('codex')}>
          <Way way="cli" state={cliState('codex')} status={cliText('codex')} use="Codex CLI con tu suscripción de ChatGPT. Dibuja con su herramienta de imágenes, sin gastar créditos de API.">
            <div className="grid grid-cols-2 items-end gap-3">
              <Field label="Modelo">
                <Select value={s.codex.model} onChange={(v) => save({ ...s, codex: { ...s.codex, model: v as CodexModel } })} options={CODEX_MODELS.map((m) => ({ value: m, label: CODEX_MODEL_LABEL[m] }))} />
              </Field>
              <Field label="Esfuerzo">
                <Select value={s.codex.effort} onChange={(v) => save({ ...s, codex: { ...s.codex, effort: v as CodexEffort } })} options={CODEX_EFFORTS.map((e) => ({ value: e, label: CODEX_EFFORT_LABEL[e] }))} />
              </Field>
            </div>
            <p className="mt-2 text-[11px] leading-relaxed text-faint">Medio basta y gasta menos de tu límite; Alto no cambia el dibujo.</p>
            {diag && !d('codex')?.ok && <p className="mt-1 text-[11.5px] text-warn">{d('codex')?.detail}</p>}
          </Way>
        </ProviderBox>

        <ProviderBox
          name="ElevenLabs"
          role="Voz del narrador, música y clips de video"
          icon={<AudioLines className="size-5" />}
          state={best([elApi, mcpState(elConn, mcp)])}
          order="Cada paso usa la vía del proveedor que elijas arriba: «ElevenLabs API» usa la clave y «ElevenLabs MCP» usa el conector."
        >
          <Way way="api" state={elApi} status={!usage ? 'Comprobando…' : el?.error ? 'La clave no funciona' : el?.connected ? `Funciona${el.tier ? ` · plan ${el.tier}` : ''}` : 'Sin clave'} use="Voz del narrador, música y clips (proveedor «ElevenLabs API»). Gasta créditos de tu plan.">
            <SecretRow name="elevenlabs" isSet={!!secrets.elevenlabs} onSaved={setSecrets} />
            {el?.error && <p className="mt-1.5 text-[11.5px] text-warn">{el.error}</p>}
          </Way>
          <Way way="connector" state={mcpState(elConn, mcp)} status={mcpText(elConn, mcp)} use="Clips de video (proveedor «ElevenLabs MCP») y leer el saldo en Uso, a través de Claude Code.">
            {mcp !== undefined && elConn?.status !== 'connected' && <ConnectorLink text={elConn ? 'Volver a autorizar en claude.ai' : 'Agregar el conector en claude.ai'} />}
          </Way>
        </ProviderBox>

        <ProviderBox
          name="HeyGen"
          role="Voz del narrador"
          icon={<Mic className="size-5" />}
          state={hgState}
          order={`${hgUse ? `Ahora AdFlow usa ${HEYGEN_NAME[hgUse]}. ` : ''}${s.heygenFirst === 'api' ? (secrets.heygen ? 'Si la clave falla, AdFlow te avisa y no gasta por otra conexión.' : 'Falta la clave: mientras tanto usa el conector o el MCP local.') : `${s.heygenFirst === 'mcp' ? 'Si el MCP local no está conectado, usa el conector' : 'Si el conector no está conectado, usa el MCP local'}. La clave de API gasta otro saldo: solo se usa si la pones primero.`}`}
        >
          <li className="pb-1">
            <Field label="Cuál va primero">
              <Select value={s.heygenFirst} onChange={(v) => save({ ...s, heygenFirst: v as HeygenWay })} options={(['connector', 'mcp', 'api'] as const).map((w) => ({ value: w, label: WAY[w].label }))} />
            </Field>
          </li>
          <Way way="connector" state={mcpState(hgConn, mcp)} status={mcpText(hgConn, mcp)} use="Voz del narrador con tus voces de HeyGen. Gasta créditos premium de tu plan." unused={hgUse !== 'connector'}>
            {mcp !== undefined && hgConn?.status !== 'connected' && <ConnectorLink text={hgConn ? 'Volver a autorizar en claude.ai' : 'Agregar el conector en claude.ai'} />}
          </Way>
          <Way way="mcp" state={mcpState(hgLocal, mcp)} status={mcpText(hgLocal, mcp)} use="El servidor «heygen» configurado en Claude Code en esta computadora (claude mcp add). Mismo uso y mismos créditos que el conector." unused={hgUse !== 'mcp'} />
          <Way way="api" state={hgApi} status={!secrets.heygen ? 'Sin clave' : s.heygenFirst !== 'api' ? 'Guardada' : !usage ? 'Comprobando…' : usage.heygenApi?.error ? 'La clave no funciona' : 'Funciona'} use="Voz del narrador sin pasar por Claude. Gasta el saldo de la API de HeyGen (platform.heygen.com), aparte de los créditos premium de tu plan." unused={hgUse !== 'api'}>
            <SecretRow name="heygen" isSet={!!secrets.heygen} onSaved={setSecrets} />
            {s.heygenFirst === 'api' && usage?.heygenApi?.error && <p className="mt-1.5 text-[11.5px] text-warn">{usage.heygenApi.error}</p>}
          </Way>
        </ProviderBox>

        <ProviderBox
          name="Groq"
          role="Dictado por voz en el chat de Claude"
          icon={<Mic className="size-5" />}
          state={secrets.groq ? 'ok' : 'off'}
          stateLabel={secrets.groq ? 'Clave guardada' : undefined}
          order="Con la clave, el chat muestra un micrófono: lo que dices se transcribe con Whisper y queda escrito para revisarlo antes de enviarlo."
        >
          <Way way="api" state={secrets.groq ? 'ok' : 'off'} status={secrets.groq ? 'Guardada' : 'Sin clave'} use="Transcribe tu voz con Whisper (whisper-large-v3-turbo). Groq tiene un plan gratuito con límites por minuto y por día.">
            <SecretRow name="groq" isSet={!!secrets.groq} onSaved={setSecrets} />
            <Button size="sm" variant="ghost" className="mt-1.5" icon={<ExternalLink className="size-3.5" />} onClick={() => void api.openPath('https://console.groq.com/keys')}>
              Crear una clave en console.groq.com
            </Button>
          </Way>
        </ProviderBox>

        <ProviderBox name="Voces gratis" role="Para escuchar la narración del guion antes de gastar créditos" icon={<Volume2 className="size-5" />} state="ok" stateLabel="Disponible">
          <Way way="local" title="Edge TTS" state={cliState('edge')} status={!diag ? 'Comprobando…' : d('edge')?.ok ? 'Instalado' : 'No instalado'} use="Voces naturales, gratis y sin límite. Opcional: se instala con Python.">
            {diag && !d('edge')?.ok && (
              <Button size="sm" variant="ghost" onClick={() => (window.location.hash = 'settings:diagnostics')}>
                Instalar desde Diagnóstico
              </Button>
            )}
          </Way>
          <Way way="local" title="Voces de Windows" state="ok" status="Incluidas en Windows" use="Siempre disponibles, sin instalar nada; suenan más robóticas." />
        </ProviderBox>

        <Card className="min-w-0 p-5">
          <button className="no-drag flex w-full items-center gap-3 text-left" onClick={() => setShowSoon((x) => !x)} aria-expanded={showSoon}>
            <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-panel-2 text-faint">
              <Sparkles className="size-5" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-[14px] font-semibold text-ink">Próximamente</p>
              <p className="text-[11.5px] text-faint">OpenAI, Higgsfield y Adobe Firefly: puedes dejar sus claves listas; AdFlow todavía no los usa.</p>
            </div>
            <ChevronDown className={cx('size-4 shrink-0 text-mute transition-transform', showSoon && 'rotate-180')} />
          </button>
          {showSoon && (
            <div className="mt-4 space-y-2.5">
              <SecretRow label="OpenAI (imágenes y voz)" name="openai" isSet={!!secrets.openai} onSaved={setSecrets} />
              <SecretRow label="Higgsfield (clips)" name="higgsfield" isSet={!!secrets.higgsfield} onSaved={setSecrets} />
              <p className="text-[11.5px] text-faint">Adobe Firefly (imágenes y Veo 3.1 Fast): sin conexión todavía.</p>
            </div>
          )}
        </Card>
      </div>

      <Card className="p-5">
        <button className="no-drag flex w-full items-center justify-between gap-3 text-left" onClick={() => setShowOthers((x) => !x)} aria-expanded={showOthers}>
          <div>
            <p className="text-[14px] font-semibold text-ink">Otros MCP de Claude Code</p>
            <p className="mt-0.5 text-[11.5px] text-faint">
              {mcp === undefined ? 'Comprobando…' : mcp === null ? mcpError || 'No se pudo consultar a Claude Code.' : `${others.length} que AdFlow no usa. Solo informativo.`}
            </p>
          </div>
          <ChevronDown className={cx('size-4 shrink-0 text-mute transition-transform', showOthers && 'rotate-180')} />
        </button>
        {showOthers && mcp && (
          <ul className="mt-4 grid grid-cols-[repeat(auto-fill,minmax(min(100%,240px),1fr))] gap-2">
            {others.map((m) => (
              <li key={m.name} className="flex items-center gap-2.5 rounded-xl border border-line bg-panel-2/40 px-3 py-2">
                <span className={cx('size-2 shrink-0 rounded-full', MCP_DOT[m.status])} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[12.5px] text-ink" title={m.target}>
                    {m.name.replace(/^claude\.ai /, '')}
                  </p>
                  <p className="text-[11px] text-faint">
                    {MCP_LABEL[m.status]} · {isAccountConnector(m) ? 'conector de la cuenta' : 'local'}
                  </p>
                </div>
              </li>
            ))}
            {!others.length && <li className="text-[12px] text-faint">Ninguno.</li>}
          </ul>
        )}
      </Card>
    </div>
  );
}
