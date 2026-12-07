// Right-hand panel: Claude's chat, in two modes the person always sees which one is on:
// · Pedir cambios: the message is an order; Claude edits the step's files (live activity of the step).
// · Preguntar: Claude only answers (read-only tools in main), a conversation of its own.
import { Fragment, useEffect, useRef, useState, type ReactNode } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowUp,
  Bot,
  CircleAlert,
  CircleCheck,
  FileEdit,
  Info,
  MessageCircleQuestion,
  PanelRightClose,
  PencilLine,
  ShieldCheck,
  Sparkles,
  Square,
} from 'lucide-react';
import type { ActivityEvent, EpisodeState, StepId, VideoMark } from '@shared/types';
import { STEPS } from '@shared/types';
import { api, useActivity } from '../lib/api';
import { cx } from './ui';

const ICON: Record<ActivityEvent['kind'], typeof Info> = {
  start: Sparkles,
  text: Bot,
  tool: FileEdit,
  result: CircleCheck,
  error: CircleAlert,
  info: Info,
  question: MessageCircleQuestion,
};

export interface ChatTarget {
  sceneId?: string;
  /** A moment flagged on the final video (Render final). */
  mark?: VideoMark;
  label: string;
}

export type ChatMode = 'edit' | 'ask';

/** Each mode has its own color everywhere it shows: the switch, the box, the send button. */
const MODE = {
  edit: {
    label: 'Pedir cambios',
    icon: PencilLine,
    note: 'Claude edita los archivos de este paso.',
    on: 'bg-brand/15 text-[#c4b5ff] ring-1 ring-brand/50',
    box: 'border-brand/40 focus-within:border-brand/70 focus-within:ring-2 focus-within:ring-brand/20',
    send: 'brand-gradient text-white',
  },
  ask: {
    label: 'Preguntar',
    icon: MessageCircleQuestion,
    note: 'Claude solo responde: no cambia nada del episodio.',
    on: 'bg-brand-2/15 text-brand-2 ring-1 ring-brand-2/50',
    box: 'border-brand-2/40 focus-within:border-brand-2/70 focus-within:ring-2 focus-within:ring-brand-2/20',
    send: 'bg-brand-2 text-[#06222a]',
  },
} as const;

const MODE_KEY = 'adflow.chatMode';

const ASK_EXAMPLES = [
  '¿Qué tengo que hacer en este paso?',
  '¿Cuál es la escena más larga y por qué?',
  '¿Qué gasta créditos y qué no?',
];

/** A question whose answer never came (AdFlow closed meanwhile) stops showing as in progress. */
const ASK_STALE_MS = 15 * 60_000;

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

export function BrainPanel({
  episode,
  step,
  target,
  onClearTarget,
  onCollapse,
}: {
  episode: EpisodeState;
  step: StepId;
  target?: ChatTarget;
  onClearTarget: () => void;
  /** Hides the panel (the episode view keeps a thin bar to show it again). */
  onCollapse?: () => void;
}) {
  const all = useActivity(episode.id);
  const [mode, setModeState] = useState<ChatMode>(() => (localStorage.getItem(MODE_KEY) === 'ask' ? 'ask' : 'edit'));
  const setMode = (m: ChatMode) => {
    setModeState(m);
    localStorage.setItem(MODE_KEY, m);
  };
  // The step's work, and the questions (one conversation per episode, whatever the step).
  const activity = all.filter((a) => a.step === step && a.mode !== 'ask');
  const conversation = all.filter((a) => a.mode === 'ask');
  const [message, setMessage] = useState('');
  const [sending, setSending] = useState(false);
  const listRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  const working = episode.steps[step].status === 'working';
  const canChat = (step === 'script' || step === 'images' || step === 'videos' || step === 'render' || step === 'publish') && episode.steps[step].status !== 'locked';
  const hasOutput = !!episode.brain.sessions[step];
  const lastAsk = conversation[conversation.length - 1];
  const asking =
    sending || (!!lastAsk && lastAsk.kind !== 'result' && lastAsk.kind !== 'error' && Date.now() - Date.parse(lastAsk.at) < ASK_STALE_MS);

  const editBlocked = !canChat || !hasOutput || working;
  const blocked = mode === 'ask' ? asking : editBlocked;
  const shown = mode === 'ask' ? conversation : activity;

  // Picking a scene or a moment of the video is for asking a change: the chat goes to that mode.
  useEffect(() => {
    if (target) setMode('edit');
  }, [target]);

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: 'smooth' });
  }, [shown.length, mode]);

  const send = () => {
    const text = message.trim();
    if (!text || blocked) return;
    if (mode === 'ask') {
      setSending(true);
      void api.act(episode.id, { step, type: 'ask', message: text }).finally(() => setSending(false));
      setMessage('');
      return;
    }
    const action =
      step === 'script'
        ? ({ step, type: 'feedback', message: text, sceneId: target?.sceneId } as const)
        : step === 'render'
          ? ({ step, type: 'feedback', message: text, mark: target?.mark } as const)
          : step === 'publish'
          ? ({ step, type: 'feedback', message: text } as const)
          : step === 'images'
          ? ({ step, type: 'feedback', message: text, sceneId: target?.sceneId } as const)
          : ({ step: 'videos', type: 'feedback', message: text, sceneId: target?.sceneId } as const);
    void api.act(episode.id, action);
    setMessage('');
    onClearTarget();
  };

  const stepLabel = STEPS.find((s) => s.id === step)?.label;
  const M = MODE[mode];
  const busy = mode === 'ask' ? asking : working;

  const editPlaceholder = !canChat
    ? 'Los cambios por chat están en Guion, Imágenes, Videos, Render final y Entrega. Puedes usar «Preguntar».'
    : !hasOutput
      ? 'Genera este paso para pedir cambios.'
      : step === 'publish'
        ? 'Ej.: el texto más corto y que mencione la demo gratis…'
        : step === 'render' && target?.mark
        ? 'Ej.: en este momento el subtítulo tapa la cara, súbelo…'
        : step === 'render'
        ? 'Ej.: los subtítulos más grandes y que el logo entre medio segundo antes…'
        : step === 'script' && target
        ? 'Ej.: que el narrador diga «…» en vez de lo que dice ahora…'
        : step === 'script'
        ? 'Ej.: el gancho es muy lento, que el contador aparezca desde el primer cuadro… (o elige una escena)'
        : 'Ej.: en la S02 el personaje debe mirar a cámara…';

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
            <p className="text-[11px] text-faint">{busy ? (mode === 'ask' ? 'Pensando la respuesta…' : 'Trabajando…') : `Paso: ${stepLabel}`}</p>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          {busy && (
            <button
              className="no-drag flex items-center gap-1.5 rounded-md px-2 py-1 text-[11px] text-mute hover:bg-panel-2 hover:text-ink"
              onClick={() => api.act(episode.id, mode === 'ask' ? { step, type: 'cancelAsk' } : { step, type: 'cancel' })}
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

      {/* The mode switch: always visible, each mode with its color. */}
      <div className="border-b border-line px-3 py-2.5">
        <div className="grid grid-cols-2 gap-1 rounded-lg bg-panel-2 p-1" role="tablist" aria-label="Modo del chat">
          {(['edit', 'ask'] as const).map((m) => {
            const Icon = MODE[m].icon;
            const on = mode === m;
            return (
              <button
                key={m}
                role="tab"
                aria-selected={on}
                className={cx(
                  'no-drag relative flex items-center justify-center gap-1.5 rounded-md px-2 py-1.5 text-[12px] font-medium transition-colors',
                  on ? MODE[m].on : 'text-faint hover:text-ink',
                )}
                onClick={() => {
                  setMode(m);
                  inputRef.current?.focus();
                }}
              >
                <Icon className="size-3.5" />
                {MODE[m].label}
                {m === 'ask' && !on && asking && <span className="size-1.5 animate-pulse rounded-full bg-brand-2" />}
                {m === 'edit' && !on && working && <span className="size-1.5 animate-pulse rounded-full bg-brand" />}
              </button>
            );
          })}
        </div>
      </div>

      <div ref={listRef} className="flex-1 space-y-2 overflow-y-auto px-4 py-4">
        {shown.length === 0 &&
          (mode === 'ask' ? (
            <div className="pt-6 text-center">
              <MessageCircleQuestion className="mx-auto size-6 text-brand-2/70" />
              <p className="mt-2 text-[12.5px] font-medium text-ink">Pregunta lo que quieras</p>
              <p className="mt-1 text-[12px] leading-relaxed text-faint">
                Sobre cómo funciona AdFlow o sobre este episodio.
                <br />
                Aquí Claude no cambia nada.
              </p>
              <div className="mt-4 space-y-1.5">
                {ASK_EXAMPLES.map((q) => (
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
          ) : (
            <p className="pt-8 text-center text-[12px] leading-relaxed text-faint">
              Aquí aparecerá la actividad de Claude en este paso:
              <br />
              archivos que lee, cambios y decisiones.
            </p>
          ))}
        <AnimatePresence initial={false}>
          {shown.map((a, i) => {
            if (mode === 'ask' && a.kind === 'result') return null;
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
                  mode === 'ask' && a.kind === 'tool' ? 'py-0.5 text-[11.5px]' : 'py-2 text-[12.5px]',
                  a.kind === 'text' && 'bg-panel-2 text-ink',
                  a.kind === 'tool' && (mode === 'ask' ? 'text-faint' : 'text-mute'),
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
                  className={cx('size-1.5 rounded-full', mode === 'ask' ? 'bg-brand-2' : 'bg-brand')}
                  animate={{ opacity: [0.2, 1, 0.2] }}
                  transition={{ duration: 1.2, repeat: Infinity, delay: d * 0.2 }}
                />
              ))}
            </span>
          </div>
        )}
      </div>

      <div className="border-t border-line p-3">
        {mode === 'edit' && target && (
          <div className="mb-2 flex items-center justify-between rounded-md bg-brand/10 px-2.5 py-1.5 text-[11px] text-[#b6a5ff]">
            <span>Sobre: {target.label}</span>
            <button className="no-drag text-mute hover:text-ink" onClick={onClearTarget}>
              quitar
            </button>
          </div>
        )}
        <div className={cx('mb-2 flex items-center gap-1.5 text-[11px]', mode === 'ask' ? 'text-brand-2' : 'text-[#c4b5ff]')}>
          {mode === 'ask' ? <ShieldCheck className="size-3.5" /> : <PencilLine className="size-3.5" />}
          <span>
            <b className="font-semibold">{M.label}:</b> {M.note}
          </span>
        </div>
        <div className={cx('relative rounded-lg border', M.box)}>
          <textarea
            ref={inputRef}
            className="no-drag block min-h-[76px] w-full resize-none rounded-lg bg-[#0a0c11] px-3 py-2 pr-11 text-[13px] text-ink outline-none placeholder:text-faint disabled:opacity-60"
            placeholder={mode === 'ask' ? (asking ? 'Esperando la respuesta…' : 'Ej.: ¿por qué la escena 3 no tiene clip de video?') : editPlaceholder}
            value={message}
            disabled={blocked}
            onChange={(e) => setMessage(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                send();
              }
            }}
          />
          <button
            className={cx('no-drag absolute bottom-2.5 right-2.5 grid size-7 place-items-center rounded-md disabled:opacity-30', M.send)}
            disabled={!message.trim() || blocked}
            onClick={send}
            aria-label={mode === 'ask' ? 'Preguntar a Claude' : 'Pedir el cambio a Claude'}
            title={mode === 'ask' ? 'Preguntar (no cambia nada)' : 'Pedir el cambio'}
          >
            {mode === 'ask' ? <MessageCircleQuestion className="size-4" /> : <ArrowUp className="size-4" />}
          </button>
        </div>
      </div>
    </div>
  );
}
