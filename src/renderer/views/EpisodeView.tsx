import { useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Bot, Building2, ChevronLeft, Film, FolderOpen, PanelRightOpen } from 'lucide-react';
import type { StepId } from '@shared/types';
import { STEPS } from '@shared/types';
import { api, useEpisode } from '../lib/api';
import { BrainPanel, type ChatTarget } from '../components/BrainPanel';
import { PendingChanges } from '../components/PendingChanges';
import { RegenerateButton } from '../components/RegenerateButton';
import { DeleteEpisodeButton } from '../components/DeleteEpisodeButton';
import { AutoButton } from '../components/AutoMode';
import { EpisodeClaudeUsage } from '../components/ClaudeUsage';
import { CompactTimeline, STEP_ICONS } from '../components/Timeline';
import { StepNavContext } from '../components/ApproveButton';
import { Button, StatusPill, TeamStatusPill } from '../components/ui';
import { PrepStep } from '../steps/PrepStep';
import { ScriptStep } from '../steps/ScriptStep';
import { ImagesStep } from '../steps/ImagesStep';
import { VideosStep } from '../steps/VideosStep';
import { VoiceStep } from '../steps/VoiceStep';
import { RenderStep } from '../steps/RenderStep';
import { PublishStep } from '../steps/PublishStep';
import { toTeamStatus } from '@shared/progress';

const CHAT_DEFAULT = 360;
const CHAT_MIN = 260;
const CHAT_MAX = 640;
const CHAT_KEY = 'adflow.chatPanel';
/** Sidebar (216) + room the step keeps: in a small window the panel gives way instead of crushing the step. */
const CONTENT_MIN = 216 + 560;

/** Width and collapsed state of Claude's panel, remembered on this computer. */
function useChatPanel() {
  const saved = (() => {
    try {
      return JSON.parse(localStorage.getItem(CHAT_KEY) ?? '{}') as { width?: number; collapsed?: boolean };
    } catch {
      return {};
    }
  })();
  const [width, setWidthState] = useState(Math.min(CHAT_MAX, Math.max(CHAT_MIN, saved.width ?? CHAT_DEFAULT)));
  const [collapsed, setCollapsed] = useState(!!saved.collapsed);
  useEffect(() => {
    try {
      localStorage.setItem(CHAT_KEY, JSON.stringify({ width, collapsed }));
    } catch {
      /* storage unavailable: just don't remember it */
    }
  }, [width, collapsed]);
  const setWidth = (w: number) => setWidthState(Math.min(CHAT_MAX, Math.max(CHAT_MIN, Math.round(w))));
  const startDrag = (e: ReactPointerEvent) => {
    e.preventDefault();
    const startX = e.clientX;
    const startW = width;
    const move = (ev: PointerEvent) => setWidth(startW + (startX - ev.clientX));
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      document.body.style.cursor = '';
      document.body.style.userSelect = '';
    };
    document.body.style.cursor = 'col-resize';
    document.body.style.userSelect = 'none';
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  };
  return { width, setWidth, collapsed, setCollapsed, startDrag };
}

export function EpisodeView({ id, initialStep, onBack }: { id: string; initialStep?: StepId; onBack: () => void }) {
  const episode = useEpisode(id);
  const chat = useChatPanel();
  const [selected, setSelected] = useState<StepId | null>(initialStep ?? null);
  const [target, setTarget] = useState<ChatTarget>();
  const mainRef = useRef<HTMLElement>(null);
  const goTo = useCallback((s: StepId) => {
    setSelected(s);
    setTarget(undefined);
    mainRef.current?.scrollTo({ top: 0 });
  }, []);

  // Follow the episode's current step until the person picks another one.
  useEffect(() => {
    if (episode && selected === null) setSelected(episode.current);
  }, [episode, selected]);

  if (!episode) return (
      <div className="flex items-center gap-4 p-10 text-mute">
        Cargando…
        <button className="no-drag underline hover:text-ink" onClick={onBack}>
          Volver
        </button>
      </div>
    );
  const step = selected ?? episode.current;
  const meta = STEPS.find((s) => s.id === step)!;
  const stepIndex = STEPS.indexOf(meta);
  const StepIcon = STEP_ICONS[step];
  // A step the episode's format does not use (Presentador has no Imágenes, Videos or Voz).
  const skipped = episode.steps[step].skipped;
  const panel = skipped ? (
    <div className="rounded-2xl border border-line bg-panel/60 px-5 py-4 text-[13px] text-mute">Este tipo de video no usa este paso.</div>
  ) : {
    prep: <PrepStep episode={episode} />,
    script: <ScriptStep episode={episode} target={target} onTarget={setTarget} />,
    images: <ImagesStep episode={episode} onTarget={setTarget} target={target} />,
    videos: <VideosStep episode={episode} onTarget={setTarget} />,
    voice: <VoiceStep episode={episode} />,
    render: <RenderStep episode={episode} target={target} onTarget={setTarget} />,
    publish: <PublishStep episode={episode} />,
  }[step];

  return (
    <div className="flex h-full flex-col">
      <header className="drag flex items-center gap-3 border-b border-line bg-[#090b10] px-5 py-2.5">
        <button
          className="no-drag grid size-9 shrink-0 place-items-center rounded-xl border border-line bg-panel/60 text-mute transition-colors hover:border-line-2 hover:bg-panel-2 hover:text-ink"
          onClick={onBack}
          aria-label="Volver a la biblioteca"
          title="Volver"
        >
          <ChevronLeft className="size-4" />
        </button>
        <div className="mx-1 h-8 w-px shrink-0 bg-line" aria-hidden="true" />
        <div className="min-w-0">
          <div className="flex min-w-0 items-center gap-2">
            {episode.caseNumber && <span className="shrink-0 rounded-md bg-panel-2 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-mute">#{episode.caseNumber}</span>}
            <h1 className="min-w-0 truncate text-[16px] font-semibold" title={episode.title}>
              {episode.title}
            </h1>
            <span className="shrink-0">
              <TeamStatusPill progress={toTeamStatus(episode)} />
            </span>
          </div>
          <p className="mt-0.5 flex min-w-0 items-center gap-3 text-[12px] text-faint">
            <span className="flex min-w-0 items-center gap-1.5 truncate">
              {episode.format ? <Film className="size-3.5 shrink-0" /> : <Building2 className="size-3.5 shrink-0" />}
              <span className="truncate">{episode.format ? `Video · ${episode.businessType}` : episode.businessType}</span>
            </span>
            {episode.solution && (
              <span className="flex min-w-0 items-center gap-1.5 truncate">
                <Bot className="size-3.5 shrink-0" />
                <span className="truncate">{episode.solution}</span>
              </span>
            )}
          </p>
        </div>
        <div className="ml-auto flex shrink-0 items-center gap-2 pr-36">
          <EpisodeClaudeUsage episode={episode} />
          <RegenerateButton episode={episode} goTo={goTo} />
          <AutoButton episode={episode} goTo={goTo} />
          <Button size="sm" variant="secondary" icon={<FolderOpen className="size-4" />} onClick={() => api.openPath(episode.dir)}>
            Carpeta
          </Button>
          <DeleteEpisodeButton episode={episode} onDeleted={onBack} />
        </div>
      </header>

      {/* Step header: stays put while the step scrolls; the timeline sits compact on the right. */}
      <div className="relative flex shrink-0 flex-wrap items-center gap-x-6 gap-y-3 border-b border-line bg-gradient-to-r from-brand/[0.07] via-panel/40 to-panel/40 px-6 py-3.5">
        <div className="flex min-w-0 flex-1 items-center gap-3.5">
          <span className="grid size-11 shrink-0 place-items-center rounded-xl brand-gradient text-white shadow-[0_8px_24px_-10px_rgba(124,92,255,0.8)]">
            <StepIcon className="size-5" strokeWidth={1.9} />
          </span>
          <div className="min-w-0">
            <p className="text-[11px] font-medium uppercase tracking-[0.08em] text-faint">
              Paso {stepIndex + 1} de {STEPS.length}
            </p>
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
              <h2 className="text-[19px] font-semibold leading-tight">{meta.label}</h2>
              <StatusPill status={episode.steps[step].status} />
            </div>
            <p className="truncate text-[12.5px] text-mute">{meta.hint}</p>
          </div>
        </div>
        <div className="ml-auto w-[min(100%,40rem)] rounded-2xl border border-line bg-panel/70 px-3 pb-1.5 pt-2">
          <CompactTimeline
            episode={episode}
            selected={step}
            onSelect={(s) => {
              setSelected(s);
              setTarget(undefined);
            }}
          />
        </div>
      </div>

      <div className="flex min-h-0 flex-1">
        <main ref={mainRef} className="@container min-w-0 flex-1 overflow-y-auto">
          <StepNavContext.Provider value={goTo}>
          <div className="px-4 py-6 @min-[64rem]:px-8">
            <PendingChanges episode={episode} step={step} />
            {/* Render final shows it among the changes its video does not have yet. */}
            {step !== 'render' && episode.steps[step].status !== 'approved' && episode.steps[step].outdated && (
              <div className="selectable mb-5 rounded-xl border border-warn/30 bg-warn/5 px-4 py-3 text-[12.5px] text-warn">{episode.steps[step].outdated}</div>
            )}
            {episode.steps[step].status === 'error' && episode.steps[step].error && (
              <div className="selectable mb-5 rounded-xl border border-bad/30 bg-bad/5 px-4 py-3 text-[12.5px] text-bad">{episode.steps[step].error}</div>
            )}
            <AnimatePresence mode="wait">
              <motion.div key={step} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.2 }}>
                {panel}
              </motion.div>
            </AnimatePresence>
          </div>
          </StepNavContext.Provider>
        </main>
        {chat.collapsed ? (
          <aside className="flex w-11 shrink-0 flex-col items-center border-l border-line bg-panel/60 pt-3">
            <button className="no-drag grid size-8 place-items-center rounded-lg text-mute hover:bg-panel-2 hover:text-ink" title="Mostrar el panel de Claude" onClick={() => chat.setCollapsed(false)}>
              <PanelRightOpen className="size-4" />
            </button>
            <span className="mt-3 text-[11px] text-faint [writing-mode:vertical-rl]">Claude</span>
          </aside>
        ) : (
          <aside className="relative shrink-0 border-l border-line bg-panel/60" style={{ width: `max(${CHAT_MIN}px, min(${chat.width}px, calc(100vw - ${CONTENT_MIN}px)))` }}>
            {/* Drag to resize; double click goes back to the default width. */}
            <div
              role="separator"
              aria-orientation="vertical"
              title="Arrastra para ajustar el ancho · Doble clic para restablecerlo"
              className="no-drag group absolute inset-y-0 -left-1.5 z-10 w-3 cursor-col-resize"
              onPointerDown={chat.startDrag}
              onDoubleClick={() => chat.setWidth(CHAT_DEFAULT)}
            >
              <div className="mx-auto h-full w-px bg-transparent transition-colors group-hover:bg-brand/60" />
            </div>
            <BrainPanel episode={episode} step={step} target={target} onClearTarget={() => setTarget(undefined)} goTo={goTo} onCollapse={() => chat.setCollapsed(true)} />
          </aside>
        )}
      </div>
    </div>
  );
}

