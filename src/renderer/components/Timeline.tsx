// The pipeline as an animated timeline: one node per step, a line that fills as steps are
// approved, a spinning ring on the step that is working and a glow on the step waiting for you.
import { motion } from 'framer-motion';
import { Check, Clapperboard, FileText, Film, ImageIcon, Lock, Mic, Send, Settings2, TriangleAlert } from 'lucide-react';
import type { EpisodeState, StepId } from '@shared/types';
import { STEPS } from '@shared/types';
import { cx, STATUS_LABEL, Tooltip } from './ui';

/** «Por actualizar»: a rendered step whose video lacks something the project now has. */
function stepLabel(st: EpisodeState['steps'][StepId]): string {
  if (st.pending?.length) return 'Cambio pendiente';
  if (st.status === 'review' && (st.upstream?.length || st.unrendered?.length || st.outdated)) return 'Por actualizar';
  return STATUS_LABEL[st.status];
}

export const STEP_ICONS: Record<StepId, typeof FileText> = {
  prep: Settings2,
  script: FileText,
  images: ImageIcon,
  videos: Clapperboard,
  voice: Mic,
  render: Film,
  publish: Send,
};

export function Timeline({ episode, selected, onSelect }: { episode: EpisodeState; selected: StepId; onSelect: (s: StepId) => void }) {
  const approved = STEPS.filter((s) => episode.steps[s.id].status === 'approved').length;
  const progress = Math.min(1, approved / (STEPS.length - 1));

  return (
    <div className="relative px-6 pt-4 pb-4">
      {/* Track */}
      <div className="absolute left-[calc(6rem/2+1.5rem)] right-[calc(6rem/2+1.5rem)] top-[2.5rem] h-[2px] rounded-full bg-line" />
      <motion.div
        className="absolute left-[calc(6rem/2+1.5rem)] top-[2.5rem] h-[2px] overflow-hidden rounded-full brand-gradient"
        initial={false}
        animate={{ width: `calc((100% - 6rem - 3rem) * ${progress})` }}
        transition={{ type: 'spring', stiffness: 60, damping: 18 }}
      >
        {/* Light travelling along the filled part */}
        <motion.div
          className="absolute inset-y-0 w-24 bg-gradient-to-r from-transparent via-white/80 to-transparent"
          animate={{ left: ['-30%', '110%'] }}
          transition={{ duration: 2.6, repeat: Infinity, ease: 'easeInOut', repeatDelay: 0.6 }}
        />
      </motion.div>

      <div className="relative flex justify-between">
        {STEPS.map((s, i) => {
          const st = episode.steps[s.id];
          const Icon = st.status === 'approved' ? Check : st.status === 'locked' ? Lock : st.status === 'error' ? TriangleAlert : STEP_ICONS[s.id];
          const isSel = selected === s.id;
          return (
            <motion.button
              key={s.id}
              type="button"
              onClick={() => st.status !== 'locked' && onSelect(s.id)}
              className={cx('no-drag group flex w-24 shrink-0 flex-col items-center text-center', st.status === 'locked' ? 'cursor-not-allowed' : 'cursor-pointer')}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: i * 0.06, duration: 0.35, ease: 'easeOut' }}
            >
              <div className="relative grid size-12 place-items-center">
                {st.status === 'working' && (
                  <span className="spin-slow absolute inset-0 rounded-full" style={{ background: 'conic-gradient(from 0deg, transparent 0 55%, #22d3ee 75%, #7c5cff 100%)' }} />
                )}
                {st.status === 'review' && (
                  <motion.span
                    className="absolute inset-0 rounded-full border border-warn/60"
                    animate={{ scale: [1, 1.35], opacity: [0.7, 0] }}
                    transition={{ duration: 1.8, repeat: Infinity, ease: 'easeOut' }}
                  />
                )}
                <div
                  className={cx(
                    'relative z-10 grid size-[42px] place-items-center rounded-full border transition-all duration-300',
                    st.status === 'approved' && 'border-ok/40 bg-[#0f1f1a] text-ok',
                    st.status === 'working' && 'border-transparent bg-panel text-brand-2',
                    st.status === 'review' && 'border-warn/50 bg-[#1f1a0e] text-warn',
                    st.status === 'ready' && 'border-line-2 bg-panel-2 text-ink',
                    st.status === 'error' && 'border-bad/50 bg-[#211015] text-bad',
                    st.status === 'locked' && 'border-line bg-panel text-faint',
                    isSel && 'glow scale-105',
                  )}
                >
                  <Icon className="size-[18px]" strokeWidth={1.8} />
                </div>
              </div>
              <span className={cx('mt-2 whitespace-nowrap text-[13px] font-semibold', isSel ? 'text-ink' : st.status === 'locked' ? 'text-faint' : 'text-mute group-hover:text-ink')}>{s.label}</span>
              <span
                className={cx(
                  'mt-0.5 text-[11px]',
                  st.status === 'working' && 'text-brand-2',
                  st.status === 'review' && 'text-warn',
                  st.status === 'approved' && 'text-ok',
                  st.status === 'error' && 'text-bad',
                  (st.status === 'locked' || st.status === 'ready') && 'text-faint',
                )}
              >
                {stepLabel(st)}
              </span>
            </motion.button>
          );
        })}
      </div>
    </div>
  );
}

const STATUS_TEXT: Record<EpisodeState['steps'][StepId]['status'], string> = {
  approved: 'text-ok',
  working: 'text-brand-2',
  review: 'text-warn',
  error: 'text-bad',
  ready: 'text-mute',
  locked: 'text-faint',
};

/** One row for the step header: icon and short name per step; status and position in the tooltip. */
export function CompactTimeline({ episode, selected, onSelect }: { episode: EpisodeState; selected: StepId; onSelect: (s: StepId) => void }) {
  return (
    <nav className="grid grid-cols-7" aria-label="Pasos del episodio">
      {STEPS.map((s, i) => {
        const st = episode.steps[s.id];
        const Icon = st.status === 'approved' ? Check : st.status === 'locked' ? Lock : st.status === 'error' ? TriangleAlert : STEP_ICONS[s.id];
        const isSel = selected === s.id;
        return (
          <div key={s.id} className="relative flex min-w-0 justify-center">
            {/* Equal columns, so every connector has the same length whatever the label. */}
            {i > 0 && <div className={cx('absolute right-[calc(50%+22px)] left-[calc(-50%+22px)] top-[17px] h-[2px] rounded-full', episode.steps[STEPS[i - 1].id].status === 'approved' ? 'brand-gradient' : 'bg-line')} />}
            <Tooltip className="min-w-0 max-w-full"
              width={220}
              content={
                <span className="block whitespace-nowrap">
                  <span className="text-faint">Paso {i + 1} de {STEPS.length}{isSel && ' · aquí estás'}</span>
                  <span className="block text-[12.5px] font-semibold text-ink">{s.label}</span>
                  <span className={st.pending?.length ? 'text-warn' : STATUS_TEXT[st.status]}>{stepLabel(st)}</span>
                </span>
              }
            >
            <button
              type="button"
              aria-label={`${s.label}: ${stepLabel(st)}`}
              aria-current={isSel ? 'step' : undefined}
              onClick={() => st.status !== 'locked' && onSelect(s.id)}
              className={cx('no-drag group flex min-w-0 max-w-full flex-col items-center gap-1', st.status === 'locked' ? 'cursor-not-allowed' : 'cursor-pointer')}
            >
              <span className="relative grid size-9 place-items-center">
              {st.status === 'working' && (
                <span className="spin-slow absolute inset-0 rounded-full" style={{ background: 'conic-gradient(from 0deg, transparent 0 55%, #22d3ee 75%, #7c5cff 100%)' }} />
              )}
              {st.status === 'review' && (
                <motion.span
                  className="absolute inset-0 rounded-full border border-warn/60"
                  animate={{ scale: [1, 1.3], opacity: [0.7, 0] }}
                  transition={{ duration: 1.8, repeat: Infinity, ease: 'easeOut' }}
                />
              )}
              <span
                className={cx(
                  'relative z-10 grid size-8 place-items-center rounded-full border transition-all duration-300',
                  st.status === 'approved' && 'border-ok/40 bg-[#0f1f1a] text-ok',
                  st.status === 'working' && 'size-[30px] border-transparent bg-panel text-brand-2',
                  st.status === 'review' && 'border-warn/50 bg-[#1f1a0e] text-warn',
                  st.status === 'ready' && 'border-line-2 bg-panel-2 text-ink',
                  st.status === 'error' && 'border-bad/50 bg-[#211015] text-bad',
                  st.status === 'locked' && 'border-line bg-panel text-faint',
                  isSel && 'glow ring-2 ring-brand/70',
                )}
              >
                <Icon className="size-[15px]" strokeWidth={1.9} />
              </span>
              {!!st.pending?.length && <span className="absolute right-0 top-0 z-20 size-2.5 rounded-full border-2 border-panel bg-warn" />}
              </span>
              <span className={cx('max-w-full truncate px-0.5 text-[11px] leading-tight', isSel ? 'font-semibold text-ink' : st.status === 'locked' ? 'text-faint' : 'text-mute group-hover:text-ink')}>{s.label}</span>
            </button>
            </Tooltip>
          </div>
        );
      })}
    </nav>
  );
}

/** Small version for cards in the production board. */
export function MiniTimeline({ episode }: { episode: EpisodeState }) {
  return (
    <div className="flex items-center gap-1">
      {STEPS.map((s, i) => {
        const st = episode.steps[s.id].status;
        return (
          <div key={s.id} className="flex items-center gap-1">
            <div
              title={`${s.label}: ${STATUS_LABEL[st]}`}
              className={cx(
                'size-2.5 rounded-full',
                st === 'approved' && 'bg-ok',
                st === 'working' && 'bg-brand-2 animate-pulse',
                st === 'review' && 'bg-warn',
                st === 'error' && 'bg-bad',
                st === 'ready' && 'bg-line-2 ring-1 ring-mute',
                st === 'locked' && 'bg-line-2',
              )}
            />
            {i < STEPS.length - 1 && <div className={cx('h-px w-4', st === 'approved' ? 'bg-ok/50' : 'bg-line-2')} />}
          </div>
        );
      })}
    </div>
  );
}
