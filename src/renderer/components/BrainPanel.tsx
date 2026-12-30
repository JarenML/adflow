// Right-hand panel: Claude's chat, one for the whole episode. Claude answers and proposes changes of any step;
// one of this step is made on «Sí, aplicar», the others wait in their steps (PendingChanges).
import { Fragment, useEffect, useRef, useState, type ReactNode } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowUp,
  Bot,
  CircleAlert,
  CircleCheck,
  FileEdit,
  Info,
  Loader2,
  MessageCircleQuestion,
  Mic,
  PanelRightClose,
  PencilLine,
  ShieldCheck,
  Sparkles,
  Square,
} from 'lucide-react';
import type { ActivityEvent, EpisodeState, StepId, VideoMark } from '@shared/types';
import { STEPS } from '@shared/types';
import { api, useActivity } from '../lib/api';
import { useDictation } from '../lib/dictation';
import { cx } from './ui';

const ICON: Record<ActivityEvent['kind'], typeof Info> = {
  start: Sparkles,
  text: Bot,
  tool: FileEdit,
  result: CircleCheck,
  error: CircleAlert,
  info: Info,
  question: MessageCircleQuestion,
  proposal: PencilLine,
};

export interface ChatTarget {
  sceneId?: string;
  /** A moment flagged on the final video (Render final). */
  mark?: VideoMark;
  label: string;
}

/** Ideas for an empty chat: questions and changes go in the same box. */
const EXAMPLES = [
  '¿Qué tengo que hacer en este paso?',
  '¿Cuál es la escena más larga y por qué?',
  '¿Qué gasta créditos y qué no?',
];

/** **bold** and `code` inside a line of Claude's answer. */
function inline(line: string): ReactNode[] {
  return line.split(/(\*\*[^*]+\*\*|`[^`]+`)/g).map((part, i) =>
    part.length > 4 && part.startsWith('**') && part.endsWith('**') ? (
      <b key={i} className="font-semibold text-ink">
        {part.slice(2, -2)}
      </b>
    ) : part.length > 2 && part.startsWith('`') && part.endsWith('`') ? (
      <code key={i} className="rounded bg-black/30 px-1 text-[11.5px]">
        {part.slice(1, -1)}
      </code>
    ) : (
      <Fragment key={i}>{part}</Fragment>
    ),
  );
}

/** Claude's answers come in light markdown: bold, code, quotes (> …) and headings (# …), shown as text. */
function answer(text: string): ReactNode {
  return text.split('\n').map((raw, i) => {
    const quote = /^>\s?/.test(raw);
    const line = raw.replace(/^>\s?/, '').replace(/^#{1,6}\s+/, '');
    return quote ? (
      <span key={i} className="my-1 block border-l-2 border-brand-2/50 pl-2.5 text-mute">
        {inline(line)}
      </span>
    ) : (
      <Fragment key={i}>
        {inline(line)}
        {'\n'}
      </Fragment>
    );
  });
}

/** What is being written to Claude in each episode: hiding the panel or leaving the episode does not lose it. */
const drafts = new Map<string, string>();

export function BrainPanel({
  episode,
  step,
  target,
  onClearTarget,
  goTo,
  onCollapse,
}: {
  episode: EpisodeState;
  step: StepId;
  target?: ChatTarget;
  onClearTarget: () => void;
  goTo: (step: StepId) => void;
  /** Hides the panel (the episode view keeps a thin bar to show it again). */
  onCollapse?: () => void;
}) {
  const all = useActivity(episode.id);
  // One chat (owner's decision, Dec 2026): the conversation (every step) and this step's work, in order.
  const shown = all.filter((a) => a.mode === 'ask' || a.step === step);
  const conversation = all.filter((a) => a.mode === 'ask');
  const [message, setMessage] = useState(() => drafts.get(episode.id) ?? '');
  useEffect(() => void drafts.set(episode.id, message), [episode.id, message]);
  const [sending, setSending] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [confirmError, setConfirmError] = useState('');
  const listRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  // Dictado: what is said is added to the message, to read and send as written.
  const dictation = useDictation((text) => {
    setMessage((m) => (m.trim() ? `${m.trimEnd()} ${text}` : text));
    requestAnimationFrame(() => inputRef.current?.focus());
  });

  const working = episode.steps[step].status === 'working';
  const lastAsk = conversation[conversation.length - 1];
  // A message left open by an AdFlow that closed comes back already closed from main (recentActivity).
  const asking = sending || (!!lastAsk && lastAsk.kind !== 'result' && lastAsk.kind !== 'error' && lastAsk.kind !== 'proposal' && lastAsk.kind !== 'info');
  /** The change Claude proposed, waiting for «Sí, aplicar» or «No». */
  const pending = lastAsk?.kind === 'proposal' && (lastAsk.change || lastAsk.changes?.length) ? lastAsk : undefined;
  const pendingBusy = !!pending?.change && episode.steps[pending.step].status === 'working';
  const blocked = asking || confirming;
  const busy = asking || working;

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: 'smooth' });
  }, [shown.length]);

  useEffect(() => setConfirmError(''), [pending?.at]);

  const send = () => {
    const text = message.trim();
    if (!text || blocked) return;
    setSending(true);
    const t = target ? { sceneId: target.sceneId, mark: target.mark } : undefined;
    void api.act(episode.id, { step, type: 'ask', message: text, target: t }).finally(() => setSending(false));
    setMessage('');
    onClearTarget();
  };

  const confirm = async (accept: boolean) => {
    setConfirming(true);
    setConfirmError('');
    try {
      await api.act(episode.id, { step, type: 'confirmChange', accept });
      if (accept && pending?.changes?.length) goTo(pending.changes[0].step);
    } catch (err) {
      setConfirmError(String((err as Error)?.message ?? err).replace(/^Error invoking remote method '[^']+': (Error: )?/, ''));
    } finally {
      setConfirming(false);
    }
  };

  const stepLabel = STEPS.find((s) => s.id === step)?.label;

  const placeholder = asking
    ? 'Esperando la respuesta…'
    : pending
      ? 'Responde arriba si aplicas el cambio, o escribe otra cosa…'
      : step === 'render' && target?.mark
        ? 'Ej.: en este momento el subtítulo tapa la cara, súbelo…'
        : step === 'render'
          ? 'Pregunta o pide un cambio. Ej.: los subtítulos más grandes…'
          : step === 'script' && target
            ? 'Ej.: que el narrador diga «…» en vez de lo que dice ahora…'
            : step === 'publish'
              ? 'Pregunta o pide un cambio. Ej.: el texto más corto…'
              : 'Pregunta o pide un cambio. Ej.: ¿por qué la escena 3 no tiene clip?';

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center justify-between gap-2 border-b border-line px-4 py-3">
        <div className="flex min-w-0 items-center gap-2.5">
          <div className="relative grid size-7 place-items-center rounded-lg bg-[#d97757]/15 text-[#e8956f]">
            <Sparkles className="size-4" />
            {(working || asking) && <span className="absolute -right-0.5 -top-0.5 size-2 animate-pulse rounded-full bg-brand-2" />}
          </div>
          <div>
            <p className="text-[13px] font-semibold">Claude</p>
            <p className="text-[11px] text-faint">{asking ? 'Pensando la respuesta…' : working ? 'Trabajando…' : `Paso: ${stepLabel}`}</p>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          {busy && (
            <button
              className="no-drag flex items-center gap-1.5 rounded-md px-2 py-1 text-[11px] text-mute hover:bg-panel-2 hover:text-ink"
              onClick={() => api.act(episode.id, asking ? { step, type: 'cancelAsk' } : { step, type: 'cancel' })}
            >
              <Square className="size-3" /> Detener
            </button>
          )}
          {onCollapse && (
            <button className="no-drag grid size-7 place-items-center rounded-lg text-faint hover:bg-panel-2 hover:text-ink" title="Ocultar el panel de Claude" onClick={onCollapse}>
              <PanelRightClose className="size-4" />
            </button>
          )}
        </div>
      </div>

      <div ref={listRef} className="flex-1 space-y-2 overflow-y-auto px-4 py-4">
        {shown.length === 0 && (
          <div className="pt-6 text-center">
            <MessageCircleQuestion className="mx-auto size-6 text-brand-2/70" />
            <p className="mt-2 text-[12.5px] font-medium text-ink">Pregunta o pide un cambio</p>
            <p className="mt-1 text-[12px] leading-relaxed text-faint">
              Sobre AdFlow o sobre cualquier paso de este episodio.
              <br />
              Antes de cambiar algo, Claude te pedirá confirmación.
            </p>
            <div className="mt-4 space-y-1.5">
              {EXAMPLES.map((q) => (
                <button
                  key={q}
                  className="no-drag block w-full rounded-lg border border-line px-3 py-2 text-left text-[12px] text-mute hover:border-brand-2/40 hover:text-ink"
                  onClick={() => {
                    setMessage(q);
                    inputRef.current?.focus();
                  }}
                >
                  {q}
                </button>
              ))}
            </div>
          </div>
        )}
        <AnimatePresence initial={false}>
          {shown.map((a, i) => {
            if (a.mode === 'ask' && a.kind === 'result') return null;
            if (a.kind === 'proposal') {
              const open = a === pending;
              return (
                <motion.div key={`${a.at}-${i}`} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.2 }} className="rounded-xl border border-brand/40 bg-brand/[0.07] px-3 py-2.5">
                  <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-[#c4b5ff]">
                    <PencilLine className="size-3.5" /> {!open ? 'Cambio propuesto' : a.changes?.length ? '¿Seguro que quieres corregir esto?' : '¿Aplicar este cambio?'}
                  </p>
                  <p className="selectable mt-1.5 whitespace-pre-wrap break-words text-[12.5px] leading-relaxed text-ink">{a.text}</p>
                  {open && !!a.changes?.length && (
                    <p className="mt-1.5 text-[11.5px] leading-relaxed text-mute">
                      {new Set(a.changes.map((c) => c.step)).size > 1 ? 'Quedará un aviso en cada paso' : `Te llevo a ${STEPS.find((s) => s.id === a.changes![0].step)!.label}`}: ahí lo aplicas con su botón.
                    </p>
                  )}
                  {open && (
                    <>
                      <div className="mt-2.5 flex flex-wrap items-center gap-2">
                        <button
                          className="no-drag brand-gradient inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-[12px] font-medium text-white disabled:opacity-40"
                          disabled={confirming || pendingBusy}
                          onClick={() => void confirm(true)}
                        >
                          <CircleCheck className="size-3.5" /> {a.changes?.length ? 'Sí, corregir' : 'Sí, aplicar'}
                        </button>
                        <button className="no-drag inline-flex h-8 items-center rounded-lg px-3 text-[12px] text-mute hover:bg-panel-2 hover:text-ink disabled:opacity-40" disabled={confirming} onClick={() => void confirm(false)}>
                          No
                        </button>
                      </div>
                      {pendingBusy && <p className="mt-1.5 text-[11px] text-faint">Claude todavía trabaja en este paso: podrás aplicarlo cuando termine.</p>}
                      {confirmError && <p className="mt-1.5 text-[11px] text-bad">{confirmError}</p>}
                    </>
                  )}
                </motion.div>
              );
            }
            if (a.kind === 'question')
              return (
                <motion.div key={`${a.at}-${i}`} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.2 }} className="flex justify-end pt-1">
                  <span className="selectable max-w-[88%] whitespace-pre-wrap break-words rounded-xl rounded-br-sm bg-brand-2/15 px-3 py-2 text-[12.5px] leading-relaxed text-ink">
                    {a.text}
                  </span>
                </motion.div>
              );
            const Icon = ICON[a.kind];
            return (
              <motion.div
                key={`${a.at}-${i}`}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.2 }}
                className={cx(
                  'flex gap-2.5 rounded-lg px-2.5 leading-relaxed',
                  a.mode === 'ask' && a.kind === 'tool' ? 'py-0.5 text-[11.5px]' : 'py-2 text-[12.5px]',
                  a.kind === 'text' && 'bg-panel-2 text-ink',
                  a.kind === 'tool' && (a.mode === 'ask' ? 'text-faint' : 'text-mute'),
                  a.kind === 'info' && 'text-faint',
                  a.kind === 'start' && 'text-faint',
                  a.kind === 'result' && 'text-ok',
                  a.kind === 'error' && 'bg-bad/10 text-bad',
                )}
              >
                <Icon className="mt-0.5 size-3.5 shrink-0" />
                <span className="selectable whitespace-pre-wrap break-words">{a.kind === 'text' ? answer(a.text) : a.text}</span>
              </motion.div>
            );
          })}
        </AnimatePresence>
        {busy && (
          <div className="flex items-center gap-2 px-2.5 py-2 text-[12px]">
            <span className="flex gap-1">
              {[0, 1, 2].map((d) => (
                <motion.span
                  key={d}
                  className={cx('size-1.5 rounded-full', asking ? 'bg-brand-2' : 'bg-brand')}
                  animate={{ opacity: [0.2, 1, 0.2] }}
                  transition={{ duration: 1.2, repeat: Infinity, delay: d * 0.2 }}
                />
              ))}
            </span>
          </div>
        )}
      </div>

      <div className="border-t border-line p-3">
        {target && (
          <div className="mb-2 flex items-center justify-between rounded-md bg-brand/10 px-2.5 py-1.5 text-[11px] text-[#b6a5ff]">
            <span>Sobre: {target.label}</span>
            <button className="no-drag text-mute hover:text-ink" onClick={onClearTarget}>
              quitar
            </button>
          </div>
        )}
        <div className="mb-2 flex items-center gap-1.5 text-[11px] text-brand-2">
          <ShieldCheck className="size-3.5" />
          <span>Pregunta o pide cambios de cualquier paso: antes de tocar algo, Claude te pide confirmación.</span>
        </div>
        {dictation.state === 'recording' && (
          <div className="mb-2 flex items-center justify-between rounded-md bg-bad/10 px-2.5 py-1.5 text-[11px] text-bad" role="status">
            <span className="flex items-center gap-1.5">
              <span className="size-2 animate-pulse rounded-full bg-bad" />
              Grabando {Math.floor(dictation.seconds / 60)}:{String(dictation.seconds % 60).padStart(2, '0')} · pulsa el micrófono para terminar
            </span>
            <button className="no-drag text-mute hover:text-ink" onClick={dictation.cancel}>
              cancelar
            </button>
          </div>
        )}
        {dictation.error && (
          <div className="mb-2 flex items-start justify-between gap-2 rounded-md bg-warn/10 px-2.5 py-1.5 text-[11px] text-warn" role="alert">
            <span>
              {dictation.error}
              {/clave de Groq/.test(dictation.error) && (
                <button className="no-drag ml-1 underline hover:text-ink" onClick={() => {
                  window.location.hash = 'settings:providers';
                  // By hand too, for when the hash already points there.
                  window.dispatchEvent(new HashChangeEvent('hashchange'));
                }}>
                  Ir a Ajustes
                </button>
              )}
            </span>
            <button className="no-drag shrink-0 text-mute hover:text-ink" onClick={dictation.clearError}>
              cerrar
            </button>
          </div>
        )}
        <div className="relative rounded-lg border border-brand-2/40 focus-within:border-brand-2/70 focus-within:ring-2 focus-within:ring-brand-2/20">
          <textarea
            ref={inputRef}
            className="no-drag block min-h-[76px] w-full resize-none rounded-lg bg-[#0a0c11] px-3 py-2 pr-20 text-[13px] text-ink outline-none placeholder:text-faint disabled:opacity-60"
            placeholder={placeholder}
            value={message}
            disabled={blocked || dictation.state === 'transcribing'}
            onChange={(e) => setMessage(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                send();
              }
            }}
          />
          <button
            className={cx(
              'no-drag absolute bottom-2.5 right-11 grid size-7 place-items-center rounded-md disabled:opacity-30',
              dictation.state === 'recording' ? 'bg-bad text-white' : 'text-mute hover:bg-panel-2 hover:text-ink',
            )}
            disabled={dictation.state === 'transcribing' || (blocked && dictation.state === 'idle')}
            onClick={dictation.toggle}
            aria-label={dictation.state === 'recording' ? 'Terminar de grabar' : dictation.state === 'transcribing' ? 'Transcribiendo' : 'Dictar por voz'}
            title={dictation.state === 'recording' ? 'Terminar y transcribir' : dictation.state === 'transcribing' ? 'Transcribiendo con Groq…' : 'Dictar por voz (Groq)'}
          >
            {dictation.state === 'transcribing' ? <Loader2 className="size-4 animate-spin" /> : dictation.state === 'recording' ? <Square className="size-3.5 fill-current" /> : <Mic className="size-4" />}
          </button>
          <button
            className="no-drag absolute bottom-2.5 right-2.5 grid size-7 place-items-center rounded-md bg-brand-2 text-[#06222a] disabled:opacity-30"
            disabled={!message.trim() || blocked}
            onClick={send}
            aria-label="Enviar a Claude"
            title="Enviar (Claude pide confirmación antes de cambiar algo)"
          >
            <ArrowUp className="size-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
