// The render in progress, on the page (not only in the chat): the stages lighting up as they go, a bar
// with the real percentage, the latest thing being done, the time running, and the episode's scenes
// with a playhead that goes through them as the frames are rendered.
import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Check, Loader2 } from 'lucide-react';
import type { ActivityEvent } from '@shared/types';
import { cx } from './ui';

type Stage = { label: string; state: 'done' | 'active' | 'todo'; pct?: number };

const PCT = /^Render (\d+) %$/;
const PCT_45 = /^Render 4:5 (\d+) %$/;

const lastIndex = (ev: ActivityEvent[], re: RegExp) => ev.findLastIndex((e) => re.test(e.text));
const lastPct = (ev: ActivityEvent[], re: RegExp) => {
  const i = lastIndex(ev, re);
  return i < 0 ? 0 : Number(re.exec(ev[i].text)![1]);
};

/** Where the run stands, read from its activity (the same lines the chat shows). Pure, for the test. */
export function renderStages(ev: ActivityEvent[], feed45: boolean): { stages: Stage[]; overall: number } {
  const r916 = lastIndex(ev, /^Renderiza el video/);
  const master = lastIndex(ev, /^Masteriza el audio/);
  const r45 = lastIndex(ev, /^Renderiza el formato 4:5/);
  const finalDone = lastIndex(ev, /^Video final:/) >= 0;
  const feedDone = lastIndex(ev, /^(Formato 4:5:|Sin formato 4:5)/) >= 0;
  const p916 = lastPct(ev, PCT);
  const p45 = lastPct(ev, PCT_45);
  const after916 = master >= 0 || r45 >= 0 || finalDone;
  const afterMaster = r45 >= 0 || finalDone;

  const stages: Stage[] = [
    { label: 'Claude monta las escenas', state: r916 >= 0 ? 'done' : 'active' },
    { label: 'Render 9:16', state: after916 ? 'done' : r916 >= 0 ? 'active' : 'todo', pct: after916 ? 100 : p916 },
    { label: 'Audio a −14 LUFS', state: afterMaster ? 'done' : master >= 0 ? 'active' : 'todo' },
  ];
  if (feed45) stages.push({ label: 'Render 4:5', state: feedDone ? 'done' : r45 >= 0 ? 'active' : 'todo', pct: feedDone ? 100 : p45 });

  // Weights: assembling is open-ended, the renders are most of the wait.
  const overall =
    r916 < 0 ? 6 : !after916 ? 15 + p916 * (feed45 ? 0.5 : 0.75) : !afterMaster ? (feed45 ? 66 : 92) : feed45 ? 70 + p45 * 0.3 : 96;
  return { stages, overall: Math.min(100, Math.round(overall)) };
}

function useElapsed(since: number) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  const s = Math.max(0, Math.floor((now - since) / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

export function RenderProgress({ events, feed45, since, thumbs }: { events: ActivityEvent[]; feed45: boolean; since: number; thumbs: string[] }) {
  const { stages, overall } = renderStages(events, feed45);
  const elapsed = useElapsed(since);
  const active = stages.find((s) => s.state === 'active');
  // The latest step in words (the percentages are already in the bar).
  const latestIdx = events.findLastIndex((e) => !PCT.test(e.text) && !PCT_45.test(e.text));
  const latest = latestIdx >= 0 ? events[latestIdx].text : 'Prepara el proyecto con el material del episodio';
  // The playhead over the scenes: the frames of the render under way; while assembling, a sweep.
  const head = active?.pct;

  return (
    <div className="space-y-4" role="status" aria-live="polite">
      {/* Overall bar with the stage, the percent and the time running. */}
      <div>
        <div className="mb-1.5 flex items-baseline justify-between gap-3 text-[12px]">
          <span className="truncate font-medium text-ink">{active?.label ?? 'Terminando'}{active?.pct ? ` · ${active.pct} %` : ''}</span>
          <span className="shrink-0 tabular-nums text-faint">
            {overall} % · {elapsed}
          </span>
        </div>
        <div className="relative h-2 overflow-hidden rounded-full bg-panel-2">
          <motion.div className="brand-gradient absolute inset-y-0 left-0 rounded-full" initial={false} animate={{ width: `${Math.max(overall, 3)}%` }} transition={{ duration: 0.6, ease: 'easeOut' }} />
          {/* A light running along the bar: it moves even while a stage gives no percentage. */}
          <motion.div
            className="absolute inset-y-0 w-1/4 bg-gradient-to-r from-transparent via-white/25 to-transparent"
            animate={{ left: ['-25%', '100%'] }}
            transition={{ duration: 1.6, repeat: Infinity, ease: 'linear' }}
            aria-hidden="true"
          />
        </div>
      </div>

      {/* The stages. */}
      <ol className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,130px),1fr))] gap-2">
        {stages.map((s) => (
          <li
            key={s.label}
            className={cx(
              'flex items-center gap-2 rounded-lg border px-2.5 py-2 text-[12px] transition-colors',
              s.state === 'done' && 'border-ok/25 bg-ok/5 text-ok',
              s.state === 'active' && 'border-brand-2/40 bg-brand-2/10 font-medium text-ink',
              s.state === 'todo' && 'border-line text-faint',
            )}
          >
            <span className="grid size-4 shrink-0 place-items-center" aria-hidden="true">
              {s.state === 'done' ? <Check className="size-3.5" /> : s.state === 'active' ? <Loader2 className="size-3.5 animate-spin text-brand-2" /> : <span className="size-1.5 rounded-full bg-line-2" />}
            </span>
            <span className="min-w-0 truncate">{s.label}</span>
            {s.state === 'active' && s.pct ? <span className="ml-auto shrink-0 tabular-nums text-brand-2">{s.pct} %</span> : null}
            <span className="sr-only">{s.state === 'done' ? ' (hecho)' : s.state === 'active' ? ' (en curso)' : ' (pendiente)'}</span>
          </li>
        ))}
      </ol>

      {/* The scenes, with the playhead going through them. */}
      {thumbs.length > 0 && (
        <div className="relative flex gap-1 overflow-hidden rounded-lg bg-[#0a0c11] p-1" aria-hidden="true">
          {thumbs.map((src, i) => {
            const passed = head != null && ((i + 1) / thumbs.length) * 100 <= head;
            return <img key={src + i} src={src} alt="" className={cx('aspect-[9/16] min-w-0 flex-1 rounded object-cover transition-opacity duration-500', passed ? 'opacity-100' : 'opacity-35')} />;
          })}
          {head != null ? (
            <motion.span className="absolute inset-y-0 w-0.5 bg-brand-2 shadow-[0_0_12px_2px] shadow-brand-2/60" initial={false} animate={{ left: `${head}%` }} transition={{ duration: 0.6, ease: 'easeOut' }} />
          ) : (
            <motion.span
              className="absolute inset-y-0 w-1/5 bg-gradient-to-r from-transparent via-brand-2/25 to-transparent"
              animate={{ left: ['-20%', '100%'] }}
              transition={{ duration: 2.4, repeat: Infinity, ease: 'easeInOut' }}
            />
          )}
        </div>
      )}

      {/* The latest thing being done, as it changes. */}
      <div className="flex min-h-5 items-center gap-2 overflow-hidden text-[12px] text-mute">
        <span className="relative flex size-2 shrink-0" aria-hidden="true">
          <span className="absolute inline-flex size-full animate-ping rounded-full bg-brand-2/60" />
          <span className="relative inline-flex size-2 rounded-full bg-brand-2" />
        </span>
        <AnimatePresence mode="wait" initial={false}>
          <motion.span key={latestIdx} className="truncate" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.2 }} title={latest}>
            {latest}
          </motion.span>
        </AnimatePresence>
      </div>
    </div>
  );
}
