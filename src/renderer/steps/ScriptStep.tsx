import { useContext, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { CircleAlert, CircleCheck, Clapperboard, Clock, FileText, Headphones, Info, MessageSquare, Mic, Play, RefreshCw, Sparkles, Square, Stethoscope, Volume2, Wand2, X } from 'lucide-react';
import type { ChatTarget } from '../components/BrainPanel';
import { isPreviewVoice, PREVIEW_VOICES, type PreviewVoiceId } from '@shared/narrationPreview';
import type { EpisodeState } from '@shared/types';
import { isClipScene, sceneDuration, sceneKind, sceneNarration, screenTexts, type Scene, type SceneKind } from '@shared/schemas';
import { api, useLive } from '../lib/api';
import { Button, Card, cx, Empty, SectionTitle, Tag } from '../components/ui';
import { ApproveButton, StepNavContext } from '../components/ApproveButton';
import { RegenerateModal } from '../components/RegenerateButton';
import { isMade, REGEN_PIECES } from '@shared/regenerate';

export const KIND_STYLE: Record<SceneKind, { label: string; bar: string; tag: 'cyan' | 'brand' | 'warn' | 'ok' | 'default' }> = {
  real: { label: 'Real', bar: 'bg-brand-2', tag: 'cyan' },
  '2d': { label: '2D', bar: 'bg-brand', tag: 'brand' },
  logo: { label: 'Logo', bar: 'bg-warn', tag: 'warn' },
  final: { label: 'Final', bar: 'bg-ok', tag: 'ok' },
  other: { label: 'Otro', bar: 'bg-faint', tag: 'default' },
};

function fmt(s?: number) {
  return typeof s === 'number' ? `${s.toFixed(1)} s` : '';
}

function DurationBar({ scenes }: { scenes: Scene[] }) {
  const total = scenes.reduce((a, s) => a + sceneDuration(s), 0);
  const max = Math.max(52, total);
  return (
    <div>
      <div className="relative h-9 overflow-hidden rounded-lg border border-line bg-[#0a0c11]">
        <div className="absolute inset-y-0 bg-ok/5" style={{ left: `${(40 / max) * 100}%`, width: `${(10 / max) * 100}%` }} />
        <div className="relative flex h-full">
          {scenes.map((s, i) => {
            const k = sceneKind(s.tipo);
            return (
              <motion.div
                key={s.id}
                title={`${s.id} · ${fmt(sceneDuration(s))}`}
                className={cx('group relative h-full border-r border-bg/80', KIND_STYLE[k].bar)}
                style={{ width: `${(sceneDuration(s) / max) * 100}%`, opacity: 0.85 }}
                initial={{ scaleX: 0 }}
                animate={{ scaleX: 1 }}
                transition={{ delay: i * 0.04, duration: 0.35 }}
              >
                <span className="absolute inset-0 grid place-items-center text-[10px] font-semibold text-bg/90">{sceneDuration(s) > 2 ? s.id : ''}</span>
              </motion.div>
            );
          })}
        </div>
      </div>
      <div className="mt-1.5 flex justify-between text-[11px] text-faint">
        <span>0 s</span>
        <span className={cx(total >= 40 && total <= 50 ? 'text-ok' : 'text-warn')}>
          {total.toFixed(1)} s · meta 40–50 s
        </span>
        <span>{max.toFixed(0)} s</span>
      </div>
    </div>
  );
}

/** A free-form field of the scene (string, list or object) as plain text, or null when empty. */
function asText(v: unknown): string | null {
  if (v == null) return null;
  if (typeof v === 'string') return v.trim() || null;
  if (typeof v === 'number' || typeof v === 'boolean') return String(v);
  if (Array.isArray(v)) {
    const parts = v.map(asText).filter((x): x is string => !!x);
    return parts.length ? parts.join(' · ') : null;
  }
  if (typeof v === 'object') {
    const o = v as Record<string, unknown>;
    if (typeof o.texto === 'string') return [asText(o.quien), o.texto].filter(Boolean).join(': ') || null;
    const parts = Object.entries(o)
      .map(([key, val]) => {
        const t = asText(val);
        return t ? `${key}: ${t}` : null;
      })
      .filter((x): x is string => !!x);
    return parts.length ? parts.join(' · ') : null;
  }
  return null;
}

/** Everything about a scene except what is seen and what the narrator says (those stay on the card). */
function sceneDetails(s: Scene): { label: string; value: string }[] {
  const extra = s as Record<string, unknown>;
  const rows: [string, unknown][] = [
    ['Texto en pantalla', screenTexts(s)],
    ['Diálogo', extra.dialogo],
    ['Momento', extra.momento],
    ['Cambios', extra.cambios],
    ['Transición de salida', s.transicion_salida],
    ['Motor', s.motor],
    ['Motivo', s.motivo],
    ['Prompt de imagen', s.prompt_imagen],
  ];
  return rows.map(([label, v]) => ({ label, value: asText(v) })).filter((r): r is { label: string; value: string } => !!r.value);
}

function SceneDetailsModal({ s, onClose }: { s: Scene; onClose: () => void }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  const k = sceneKind(s.tipo);
  const rows = sceneDetails(s);
  return createPortal(
    <div className="no-drag fixed inset-0 z-50 grid place-items-center bg-black/70 p-8 backdrop-blur-sm" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`Detalles de ${s.id}`}
        className="flex max-h-[min(calc(100vh-4rem),640px)] w-full max-w-[640px] flex-col overflow-hidden rounded-2xl border border-line-2 bg-panel shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-2 border-b border-line px-5 py-3.5">
          <span className="font-mono text-[13px] font-semibold text-ink">{s.id}</span>
          <Tag tone={KIND_STYLE[k].tag}>{KIND_STYLE[k].label}</Tag>
          <span className="font-mono text-[11px] text-faint">
            {typeof s.inicio === 'number' ? `${s.inicio.toFixed(1)}–${(s.fin ?? 0).toFixed(1)} s` : fmt(sceneDuration(s))}
          </span>
          <button className="ml-auto rounded-md p-1 text-faint hover:bg-panel-2 hover:text-ink" onClick={onClose} aria-label="Cerrar">
            <X className="size-4" />
          </button>
        </div>
        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-5 py-4">
          {rows.length ? (
            rows.map((r) => (
              <div key={r.label}>
                <p className="text-[11px] font-semibold uppercase tracking-wide text-faint">{r.label}</p>
                <p className="selectable mt-1 whitespace-pre-wrap break-words text-[13px] leading-relaxed text-ink">{r.value}</p>
              </div>
            ))
          ) : (
            <p className="text-[12.5px] text-faint">Esta escena no tiene más detalles en el guion.</p>
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
}

const PREVIEW_VOICE_KEY = 'adflow_preview_voice';
const PREVIEW_SPEED_KEY = 'adflow_preview_speed';
/** Playback speeds of the test. Applied when playing (pitch kept), so the cached audio is reused as is. */
const PREVIEW_SPEEDS = [1, 1.25, 1.5, 1.75, 2] as const;
const DEFAULT_PREVIEW_SPEED = 1.25;

function savedPreviewSpeed(): number {
  try {
    const v = Number(localStorage.getItem(PREVIEW_SPEED_KEY));
    if ((PREVIEW_SPEEDS as readonly number[]).includes(v)) return v;
  } catch {
    // No storage: the default speed.
  }
  return DEFAULT_PREVIEW_SPEED;
}

function savedPreviewVoice(): PreviewVoiceId {
  try {
    const v = localStorage.getItem(PREVIEW_VOICE_KEY);
    if (isPreviewVoice(v)) return v;
  } catch {
    // No storage: the default voice.
  }
  return PREVIEW_VOICES[0].id;
}

/**
 * «Escuchar la narración»: the whole narration with a free Edge TTS voice, line after line, as a test of
 * how the script sounds before choosing the real voice in Voz. Nothing of it reaches the video.
 */
function NarrationPreview({ episode, disabled, onPlaying }: { episode: EpisodeState; disabled: boolean; onPlaying: (sceneId?: string) => void }) {
  const [voiceId, setVoiceId] = useState<PreviewVoiceId>(savedPreviewVoice);
  const [speed, setSpeed] = useState<number>(savedPreviewSpeed);
  // Read by the playback loop, so a change applies to the line that is sounding and to the next ones.
  const speedRef = useRef(speed);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string>();
  const [missingEdge, setMissingEdge] = useState(false);
  const [playing, setPlaying] = useState<{ index: number; total: number; sceneId: string }>();
  const audio = useRef<HTMLAudioElement | null>(null);
  const run = useRef(0);

  const stop = () => {
    run.current++;
    audio.current?.pause();
    audio.current = null;
    setPlaying(undefined);
    onPlaying(undefined);
  };
  // Stops when leaving the step or the episode.
  useEffect(() => stop, []);

  const listen = async () => {
    stop();
    const mine = run.current;
    setLoading(true);
    setError(undefined);
    setMissingEdge(false);
    let r: Awaited<ReturnType<typeof api.previewNarration>>;
    try {
      r = await api.previewNarration(episode.id, voiceId);
    } catch (err) {
      // E.g. an AdFlow window older than this button: say so instead of «Preparando…» forever.
      if (mine === run.current) setError(`No se pudo preparar la prueba (${err instanceof Error ? err.message : String(err)}). Si acabas de actualizar AdFlow, ciérralo y ábrelo de nuevo.`);
      return;
    } finally {
      setLoading(false);
    }
    if (mine !== run.current) return;
    const lines = r.lines.filter((l) => l.url);
    const missing = r.lines.length - lines.length;
    if (r.missingEdge) setMissingEdge(true);
    if (r.error || !lines.length) return setError(r.error ?? 'No se pudo generar la prueba.');
    if (missing) setError(`${missing} frase(s) no se pudieron generar y se saltan.`);
    const play = (i: number) => {
      if (mine !== run.current) return;
      if (i >= lines.length) return stop();
      setPlaying({ index: i, total: lines.length, sceneId: lines[i].sceneId });
      onPlaying(lines[i].sceneId);
      const a = new Audio(lines[i].url);
      a.preservesPitch = true;
      a.playbackRate = speedRef.current;
      audio.current = a;
      // A short pause between lines, like a narrator breathing between scenes (shorter when sped up).
      a.onended = () => setTimeout(() => play(i + 1), Math.round(250 / speedRef.current));
      a.onerror = () => play(i + 1);
      void a.play();
    };
    play(0);
  };

  return (
    <div className="flex flex-wrap items-center gap-3 rounded-xl border border-line bg-panel-2/40 px-4 py-3">
      <div className="grid size-8 place-items-center rounded-lg bg-brand-2/10 text-brand-2">
        <Headphones className="size-4" />
      </div>
      <div className="min-w-0 flex-1">
        <p className="text-[13px] font-semibold text-ink">Escuchar la narración</p>
        <p className="text-[11.5px] leading-snug text-faint">
          {playing
            ? `Sonando ${playing.sceneId} (${playing.index + 1} de ${playing.total})`
            : 'Prueba gratis con una voz de Edge TTS: no gasta créditos y no se usa en el video. La voz real la eliges en el paso Voz.'}
        </p>
        {error && <p className="mt-0.5 text-[11.5px] text-warn">{error}</p>}
        {missingEdge && (
          <button
            className="no-drag mt-1 inline-flex items-center gap-1 rounded-md bg-warn/10 px-2 py-1 text-[11.5px] font-semibold text-warn hover:bg-warn/20"
            onClick={() => {
              stop();
              // Opens Ajustes → Diagnóstico, where Edge TTS has its «Instalar» button. The event is sent
              // by hand too, for when the hash already points there.
              location.hash = 'settings:diagnostics';
              window.dispatchEvent(new HashChangeEvent('hashchange'));
            }}
          >
            <Stethoscope className="size-3.5" /> Ir a Diagnóstico para instalarlo
          </button>
        )}
      </div>
      <select
        className="no-drag rounded-md border border-line bg-panel px-2 py-1.5 text-[12px] text-ink"
        value={voiceId}
        aria-label="Voz de prueba"
        onChange={(e) => {
          const v = e.target.value;
          if (!isPreviewVoice(v)) return;
          setVoiceId(v);
          try {
            localStorage.setItem(PREVIEW_VOICE_KEY, v);
          } catch {
            // Only a convenience.
          }
        }}
      >
        {PREVIEW_VOICES.map((v) => (
          <option key={v.id} value={v.id}>
            {v.label}
          </option>
        ))}
      </select>
      <select
        className="no-drag rounded-md border border-line bg-panel px-2 py-1.5 text-[12px] text-ink"
        value={speed}
        aria-label="Velocidad de la prueba"
        title="Velocidad de reproducción (no regenera el audio)"
        onChange={(e) => {
          const v = Number(e.target.value);
          setSpeed(v);
          speedRef.current = v;
          if (audio.current) audio.current.playbackRate = v;
          try {
            localStorage.setItem(PREVIEW_SPEED_KEY, String(v));
          } catch {
            // Only a convenience.
          }
        }}
      >
        {PREVIEW_SPEEDS.map((s) => (
          <option key={s} value={s}>
            {`${s}×`}
          </option>
        ))}
      </select>
      {playing ? (
        <Button size="sm" icon={<Square className="size-3.5" />} onClick={stop}>
          Detener
        </Button>
      ) : (
        <Button size="sm" variant="primary" icon={<Play className="size-3.5" />} loading={loading} disabled={disabled} onClick={() => void listen()}>
          {loading ? 'Preparando…' : 'Escuchar'}
        </Button>
      )}
    </div>
  );
}

function SceneCard({ s, i, active, playing, onSelect }: { s: Scene; i: number; active: boolean; playing?: boolean; onSelect?: () => void }) {
  const k = sceneKind(s.tipo);
  const n = sceneNarration(s);
  const [open, setOpen] = useState(false);
  const hasDetails = sceneDetails(s).length > 0;
  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: Math.min(i * 0.04, 0.4) }}
      // Clicking the card picks the scene for Claude's chat (again, to let it go). Not when the click
      // ends a text selection, nor from the details modal (it is a portal: React still bubbles it here).
      onClick={(e) => {
        if (!onSelect || !e.currentTarget.contains(e.target as Node)) return;
        if (window.getSelection()?.toString()) return;
        onSelect();
      }}
      title={onSelect ? (active ? 'Escena elegida para el chat de Claude (clic para quitarla)' : 'Clic para pedirle a Claude un cambio en esta escena') : undefined}
      className={cx(
        'relative grid grid-cols-[84px_minmax(0,1fr)] gap-4 rounded-xl border bg-panel-2/40 p-4 transition-colors',
        onSelect && 'cursor-pointer hover:border-line-2',
        active ? 'border-brand/60 glow' : 'border-line',
      )}
    >
      <div className="flex flex-col items-start gap-2">
        <span className="font-mono text-[13px] font-semibold text-ink">{s.id}</span>
        <Tag tone={KIND_STYLE[k].tag}>{KIND_STYLE[k].label}</Tag>
        {/* Decided here, in the script: Videos generates exactly these scenes. */}
        {isClipScene(s) && (
          <span title="Escena con clip de video de IA (se genera en el paso Videos)">
            <Tag tone="warn">
              <Clapperboard className="size-3" /> Clip
            </Tag>
          </span>
        )}
        <span className="flex items-center gap-1 font-mono text-[11px] text-faint">
          <Clock className="size-3" />
          {typeof s.inicio === 'number' ? `${s.inicio.toFixed(1)}–${(s.fin ?? 0).toFixed(1)}` : fmt(sceneDuration(s))}
        </span>
      </div>
      <div className="min-w-0 space-y-2.5">
        {s.descripcion && <p className="selectable text-[13px] leading-relaxed text-ink">{s.descripcion}</p>}
        {n && (
          <div className={cx('flex gap-2.5 rounded-lg bg-[#0a0c11] px-3 py-2.5', playing && 'ring-1 ring-brand-2/60')}>
            {playing ? <Volume2 className="mt-0.5 size-3.5 shrink-0 animate-pulse text-brand-2" /> : <Mic className="mt-0.5 size-3.5 shrink-0 text-brand-2" />}
            <div className="selectable text-[13px] leading-relaxed">
              <span className="mr-1.5 text-[11px] font-semibold uppercase tracking-wide text-mute">{n.who}</span>
              {n.tone && <span className="mr-1.5 font-mono text-[11px] text-[#b6a5ff]">{n.tone}</span>}
              <span className="text-ink">{n.text}</span>
            </div>
          </div>
        )}
        {(hasDetails || active) && (
          <div className="flex items-center justify-end gap-2">
            {active && (
              <span className="mr-auto inline-flex items-center gap-1 text-[11.5px] text-[#b6a5ff]">
                <MessageSquare className="size-3.5" /> Escribe en el chat de Claude qué cambiar en esta escena
              </span>
            )}
            {hasDetails && (
              <button
                className="no-drag inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11.5px] text-mute hover:bg-panel-2 hover:text-ink"
                onClick={(e) => {
                  e.stopPropagation();
                  setOpen(true);
                }}
              >
                <Info className="size-3.5" /> Detalles
              </button>
            )}
          </div>
        )}
      </div>
      {open && <SceneDetailsModal s={s} onClose={() => setOpen(false)} />}
    </motion.div>
  );
}

const SCRIPT_PHASES = [
  'Leyendo el playbook de la serie',
  'Revisando episodios anteriores',
  'Buscando el gancho de los primeros segundos',
  'Definiendo el arco de la historia',
  'Dividiendo la historia en escenas',
  'Escribiendo la locución del narrador',
  'Ajustando el tono de cada voz',
  'Eligiendo qué escenas llevan clip de video',
  'Diseñando las transiciones',
  'Afinando los textos en pantalla',
  'Cuadrando la duración a 40–50 segundos',
  'Puliendo el cierre y la frase final',
  'Planeando la música',
  'Revisando el ritmo escena por escena',
  'Repasando que todo siga el playbook',
];

/** Fake-but-honest progress: eases toward 95 % and only completes when the script lands. */
function progressAt(elapsedS: number) {
  return 95 * (1 - Math.exp(-elapsedS / 70));
}

function ScriptProgress({ startedAt }: { startedAt?: string }) {
  const [start] = useState(() => {
    const t = startedAt ? Date.parse(startedAt) : NaN;
    return Number.isFinite(t) && t <= Date.now() ? t : Date.now();
  });
  const [now, setNow] = useState(() => Date.now());
  const [order] = useState(() => {
    const rest = SCRIPT_PHASES.slice(1).sort(() => Math.random() - 0.5);
    return [SCRIPT_PHASES[0], ...rest];
  });
  const [phase, setPhase] = useState(0);

  useEffect(() => {
    const tick = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(tick);
  }, []);
  useEffect(() => {
    // Irregular pacing so the copy feels alive instead of metronomic.
    const t = setTimeout(() => setPhase((p) => (p + 1) % order.length), 2200 + Math.random() * 1800);
    return () => clearTimeout(t);
  }, [phase, order.length]);

  const pct = progressAt((now - start) / 1000);
  return (
    <div className="overflow-hidden rounded-xl border border-brand-2/20 bg-brand-2/5 px-4 py-3.5">
      <div className="flex items-center gap-3 text-[13px]">
        <Sparkles className="size-4 shrink-0 animate-pulse text-brand-2" />
        <div className="relative h-5 min-w-0 flex-1 overflow-hidden">
          <AnimatePresence mode="wait" initial={false}>
            <motion.span
              key={phase}
              className="absolute inset-0 truncate text-brand-2"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.25 }}
            >
              {order[phase]}…
            </motion.span>
          </AnimatePresence>
        </div>
        <span className="shrink-0 font-mono text-[12px] tabular-nums text-brand-2/80">{Math.floor(pct)}%</span>
      </div>
      <div className="relative mt-3 h-1.5 overflow-hidden rounded-full bg-brand-2/10">
        <motion.div
          className="absolute inset-y-0 left-0 rounded-full bg-gradient-to-r from-brand to-brand-2"
          animate={{ width: `${pct}%` }}
          transition={{ duration: 0.5, ease: 'linear' }}
        />
        <motion.div
          className="absolute inset-y-0 w-1/4 bg-gradient-to-r from-transparent via-white/25 to-transparent"
          animate={{ left: ['-25%', '100%'] }}
          transition={{ duration: 1.6, repeat: Infinity, ease: 'easeInOut' }}
        />
      </div>
      <p className="mt-2 text-[11.5px] text-faint">Claude está escribiendo el guion y las escenas siguiendo el playbook. Suele tardar un par de minutos.</p>
    </div>
  );
}

export function ScriptStep({ episode, target, onTarget }: { episode: EpisodeState; target?: ChatTarget; onTarget?: (t?: ChatTarget) => void }) {
  const [data] = useLive(() => api.script(episode.id), [episode.id, episode.updatedAt], episode.id);
  const [tab, setTab] = useState<'scenes' | 'md'>('scenes');
  const [playingScene, setPlayingScene] = useState<string>();
  const st = episode.steps.script.status;
  const script = data?.script;
  const goTo = useContext(StepNavContext);
  // With later steps made, another script leaves them telling the old story: they are made again too.
  const [remaking, setRemaking] = useState(false);
  const laterMade = REGEN_PIECES.some((p) => p.id !== 'script' && !episode.steps[p.id].skipped && isMade(episode.steps, p.id));

  if (!script && st === 'working') {
    return (
      <div className="space-y-3">
        <ScriptProgress startedAt={episode.steps.script.updatedAt} />
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="shimmer h-28 rounded-xl" />
        ))}
      </div>
    );
  }
  // The script is written once the episode is taken in Preparación: until then, why it is not.
  if (!script && episode.steps.prep.status !== 'approved')
    return (
      <Empty
        icon={<FileText className="size-5" />}
        title={episode.steps.prep.error ? 'No se pudo empezar el guion' : 'Falta aprobar Preparación'}
        hint={episode.steps.prep.error ?? 'El guion empieza cuando el episodio queda a tu nombre.'}
        action={
          <Button variant="primary" onClick={() => goTo('prep')}>
            Ir a Preparación
          </Button>
        }
      />
    );
  if (!script) {
    return (
      <Empty
        icon={<FileText className="size-5" />}
        title={st === 'error' ? 'El guion no se pudo generar' : 'Todavía no hay guion'}
        hint={episode.steps.script.error ?? data?.error ?? 'Claude escribirá el guion y las escenas con el formato del playbook.'}
        action={
          <Button variant="primary" icon={<Wand2 className="size-4" />} onClick={() => api.act(episode.id, { step: 'script', type: 'generate' })}>
            Generar guion
          </Button>
        }
      />
    );
  }

  const pend = (script.pendientes ?? []) as string[];
  const checks = data?.checks ?? [];
  return (
    <div className="space-y-5">
      <Card className="p-5">
        <div className="mb-4 flex items-start justify-between gap-4">
          <div>
            <p className="text-[11px] uppercase tracking-wide text-faint">{String(script.serie ?? episode.serie)}</p>
            <h2 className="mt-0.5 text-lg font-semibold">{String(script.titulo ?? episode.title)}</h2>
            {typeof (script as Record<string, unknown>).frase === 'string' && (
              <p className="mt-1 text-[13px] italic text-mute">«{String((script as Record<string, unknown>).frase)}»</p>
            )}
          </div>
          <div className="flex gap-2">
            <Button size="sm" icon={<RefreshCw className="size-3.5" />} disabled={st === 'working'} onClick={() => (laterMade ? setRemaking(true) : void api.act(episode.id, { step: 'script', type: 'regenerate' }))}>
              Otra versión
            </Button>
            <ApproveButton episode={episode} step="script" disabled={st === 'working'} />
          </div>
        </div>
        {remaking && <RegenerateModal episode={episode} initialKeep={[]} onClose={() => setRemaking(false)} goTo={goTo} />}
        <DurationBar scenes={script.escenas} />
        {(() => {
          // The clips are decided here: Videos generates exactly these scenes.
          const clipIds = script.escenas.filter(isClipScene).map((s) => s.id);
          return (
            <p className="mt-3 flex items-center gap-1.5 text-[12.5px] text-mute">
              <Clapperboard className="size-3.5 text-warn" />
              {clipIds.length
                ? `Clips de video: ${clipIds.join(', ')} (${clipIds.length} · ≈ ${(clipIds.length * 3640).toLocaleString('es-PE')} créditos de ElevenLabs a 4 s). Las demás escenas se mostrarán como imagen con movimiento.`
                : 'Sin clips de video: todas las escenas se mostrarán como imagen con movimiento.'}
            </p>
          );
        })()}
        <div className="mt-4 flex flex-wrap gap-1.5">
          {checks.map((c) => (
            <span
              key={c.id}
              title={c.detail}
              className={cx('inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11.5px]', c.ok ? 'border-ok/25 bg-ok/5 text-ok' : 'border-warn/30 bg-warn/5 text-warn')}
            >
              {c.ok ? <CircleCheck className="size-3.5" /> : <CircleAlert className="size-3.5" />}
              {c.label}
              {!c.ok && <span className="text-[10.5px] opacity-80">· {c.detail}</span>}
            </span>
          ))}
        </div>
        {pend.length > 0 && (
          <div className="mt-4 rounded-xl border border-warn/25 bg-warn/5 px-4 py-3">
            <p className="text-[12px] font-semibold text-warn">Claude propuso estos datos: confírmalos o corrígelos en el chat</p>
            <ul className="mt-1.5 list-disc space-y-0.5 pl-5 text-[12.5px] text-mute">
              {pend.map((p) => (
                <li key={p} className="selectable">
                  {p}
                </li>
              ))}
            </ul>
          </div>
        )}
      </Card>

      <div className="flex gap-1 rounded-lg border border-line bg-panel p-1 text-[12.5px] w-fit">
        {(
          [
            ['scenes', `Escenas (${script.escenas.length})`],
            ['md', 'guion.md'],
          ] as const
        ).map(([id, label]) => (
          <button key={id} className={cx('no-drag rounded-md px-3 py-1.5 font-medium', tab === id ? 'bg-panel-2 text-ink' : 'text-mute hover:text-ink')} onClick={() => setTab(id)}>
            {label}
          </button>
        ))}
      </div>

      {tab === 'scenes' ? (
        <div className="space-y-2.5">
          <NarrationPreview episode={episode} disabled={st === 'working'} onPlaying={setPlayingScene} />
          {script.escenas.map((s, i) => (
            <SceneCard
              key={s.id}
              s={s}
              i={i}
              playing={playingScene === s.id}
              active={target?.sceneId === s.id}
              // Claude can change it only when the step is not running.
              onSelect={onTarget && st !== 'working' && st !== 'locked' ? () => onTarget(target?.sceneId === s.id ? undefined : { sceneId: s.id, label: `escena ${s.id}` }) : undefined}
            />
          ))}
        </div>
      ) : (
        <Card className="p-5">
          <SectionTitle title="guion.md" hint="Tabla segundo a segundo, voces, transiciones y plan de música" />
          <pre className="selectable max-h-[60vh] overflow-auto whitespace-pre-wrap font-mono text-[12px] leading-relaxed text-mute">{data?.guion ?? 'Sin guion.md'}</pre>
        </Card>
      )}
    </div>
  );
}
