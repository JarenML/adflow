// Jobs: what is being made and is not finished (also in modo automático), grouped by what it needs now.
// Not started, delivered and published videos are in the Biblioteca.
import { useState } from 'react';
import { motion } from 'framer-motion';
import { ClipboardCheck, Clapperboard, Cpu, Film, ImageIcon, Library, Mic, Plus, Send, Sparkles, Square, Zap } from 'lucide-react';
import type { EpisodeState, QueueSnapshot, StepId } from '@shared/types';
import { STEP_IDS } from '@shared/types';
import { JOB_GROUPS, jobGroup, jobStep, type JobGroup } from '@shared/jobs';
import { stepLabel } from '@shared/progress';
import { api, useLive, useQueue } from '../lib/api';
import { ClaudeCardLine } from '../components/ClaudeUsage';
import { MiniTimeline } from '../components/Timeline';
import { Button, cx, formatDate, Updated } from '../components/ui';

const GROUP: Record<JobGroup, { title: string; hint: string; dot: string; text: string }> = {
  error: { title: 'Detenidos', hint: 'Algo falló: ábrelos para ver qué pasó y reintentar.', dot: 'bg-bad', text: 'text-bad' },
  review: { title: 'Falta tu aprobación', hint: 'Terminaron un paso y esperan que lo revises.', dot: 'bg-warn', text: 'text-warn' },
  working: { title: 'En proceso', hint: 'AdFlow está trabajando en ellos ahora.', dot: 'bg-brand-2 animate-pulse', text: 'text-brand-2' },
  queued: { title: 'En cola', hint: 'Modo automático: se hacen de uno en uno, en este orden.', dot: 'bg-mute', text: 'text-mute' },
  idle: { title: 'Por continuar', hint: 'El siguiente paso espera que lo empieces.', dot: 'bg-line-2', text: 'text-mute' },
};

function Lanes({ q }: { q?: QueueSnapshot }) {
  if (!q) return null;
  const lanes = [
    ['brain', 'Claude', Cpu],
    ['image', 'Imágenes', ImageIcon],
    ['clip', 'Clips', Film],
    ['voice', 'Voz', Mic],
    ['render', 'Render', Clapperboard],
  ] as const;
  const ep = q.episodes;
  return (
    <div className="space-y-2">
    <p className="text-[12px] text-faint">
      Episodios trabajando: <span className="font-medium text-ink">{ep.active}</span>
      {ep.limit > 0 ? ` de ${ep.limit}` : ' (sin límite)'}
    </p>
    <div className="grid grid-cols-3 gap-3 @min-[48rem]:grid-cols-5">
      {lanes.map(([id, label, Icon]) => {
        const l = q.lanes[id];
        const max = l.limit === 0 ? 'sin límite' : l.scope === 'episode' ? `máx ${l.limit} por episodio` : `máx ${l.limit} en total`;
        return (
          <div key={id} className="flex items-center gap-3 rounded-xl border border-line bg-panel px-4 py-3">
            <div className={cx('grid size-9 place-items-center rounded-lg', l.running ? 'bg-brand-2/10 text-brand-2' : 'bg-panel-2 text-faint')}>
              <Icon className={cx('size-[18px]', l.running > 0 && 'animate-pulse')} />
            </div>
            <div>
              <p className="text-[13px] font-semibold">{label}</p>
              <p className="text-[11.5px] text-faint">
                {l.running} en curso · {l.waiting} en cola
              </p>
              <p className="text-[11px] text-faint/80">{max}</p>
            </div>
          </div>
        );
      })}
    </div>
    </div>
  );
}

function JobCard({ e, group, place, q, onOpen }: { e: EpisodeState; group: JobGroup; place?: number; q?: QueueSnapshot; onOpen: (id: string, step?: StepId) => void }) {
  const step = jobStep(e, group);
  // What waits for the person opens at its step; the rest follows the episode's current one.
  const open = () => (group === 'review' || group === 'error' ? onOpen(e.id, step) : onOpen(e.id));
  const running = q?.jobs.filter((j) => j.episodeId === e.id && j.state === 'running') ?? [];
  const now = {
    error: e.auto?.error ?? e.steps[step].error ?? 'Se detuvo por un error.',
    review: e.auto?.uploaded ? 'Ya está en el panel; falta entregarlo.' : 'Está listo: revísalo y apruébalo.',
    working: running.length ? `${running[0].label}${running.length > 1 ? ` y ${running.length - 1} más` : ''}` : 'Trabajando…',
    queued: `Puesto ${place} en la cola.`,
    idle: 'Falta empezar este paso.',
  }[group];
  return (
    <motion.li initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="flex min-w-0 flex-col rounded-2xl border border-line bg-panel p-4 transition-colors hover:border-line-2">
      <div className="flex items-start gap-3">
        <button className="no-drag min-w-0 flex-1 text-left" onClick={open}>
          <p className="truncate text-[14px] font-semibold text-ink hover:underline" title={e.title}>{e.title}</p>
          <p className="truncate text-[12px] text-faint">
            {[e.format ? 'Video' : 'Episodio', e.businessType, e.caseNumber && `#${e.caseNumber}`].filter(Boolean).join(' · ')}
          </p>
        </button>
        {e.auto && (
          <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-brand/30 bg-brand/10 px-2 py-0.5 text-[11px] font-medium text-brand-2">
            <Zap className="size-3" aria-hidden="true" /> Automático
          </span>
        )}
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5">
        <p className="text-[12.5px] text-mute">
          Paso {STEP_IDS.indexOf(step) + 1} de {STEP_IDS.length} · <span className="font-medium text-ink">{stepLabel(step)}</span>
        </p>
        <MiniTimeline episode={e} />
      </div>
      <p className={cx('mt-1.5 line-clamp-2 text-[12.5px]', GROUP[group].text)} title={now}>{now}</p>

      <div className="mt-auto flex items-end justify-between gap-3 pt-3">
        <div className="flex min-w-0 flex-wrap gap-x-3 gap-y-0.5 text-[11.5px] text-faint">
          <time dateTime={e.createdAt} className="whitespace-nowrap">Inicio: {formatDate(e.createdAt)}</time>
          <Updated at={e.updatedAt} />
          <ClaudeCardLine episode={e} />
        </div>
        <div className="flex shrink-0 gap-1.5">
          {(e.auto?.state === 'queued' || e.auto?.state === 'running') && (
            <Button size="sm" variant="ghost" icon={<Square className="size-3.5" />} onClick={() => void api.act(e.id, { step: e.current, type: 'autoStop' })}>
              {e.auto.state === 'queued' ? 'Quitar' : 'Detener'}
            </Button>
          )}
          <Button size="sm" variant={group === 'review' || group === 'error' ? 'primary' : 'secondary'} onClick={open}>
            {group === 'review' || group === 'error' ? 'Revisar' : group === 'idle' ? 'Continuar' : 'Abrir'}
          </Button>
        </div>
      </div>
    </motion.li>
  );
}

const HOW = [
  { icon: Sparkles, title: 'Elige el tema', text: 'Un episodio pendiente o un video nuevo, con su formato y su estilo.' },
  { icon: ClipboardCheck, title: 'Revisa y acepta', text: 'Ves el resumen de todo lo elegido antes de que Claude escriba el guion.' },
  { icon: Send, title: 'Síguelo aquí', text: 'Verás cada paso, y apruebas tú o lo dejas en modo automático.' },
];

function NoJobs({ onCreate, onLibrary }: { onCreate: () => void; onLibrary: () => void }) {
  return (
    <section className="rounded-3xl border border-line bg-panel px-6 py-12 text-center @min-[64rem]:py-16">
      <span className="brand-gradient mx-auto grid size-14 place-items-center rounded-2xl text-white">
        <Clapperboard className="size-7" aria-hidden="true" />
      </span>
      <h2 className="mt-5 text-xl font-semibold tracking-tight text-ink">Crea tu próximo video</h2>
      <p className="mx-auto mt-1.5 max-w-md text-[13px] text-mute">No hay ningún video en proceso ahora. Empieza uno y sigue aquí su avance, paso a paso.</p>
      <div className="mt-6 flex flex-wrap justify-center gap-2">
        <Button variant="primary" size="lg" icon={<Plus className="size-4" />} onClick={onCreate}>
          Crear un video
        </Button>
        <Button variant="ghost" size="lg" icon={<Library className="size-4" />} onClick={onLibrary}>
          Ver la Biblioteca
        </Button>
      </div>
      <ol className="mx-auto mt-10 grid max-w-4xl gap-3 text-left @min-[48rem]:grid-cols-3">
        {HOW.map(({ icon: Icon, title, text }, i) => (
          <li key={title} className="rounded-2xl border border-line bg-panel-2/40 p-4">
            <Icon className="size-5 text-brand-2" aria-hidden="true" />
            <p className="mt-3 text-[13px] font-semibold text-ink">{i + 1}. {title}</p>
            <p className="mt-1 text-[12px] leading-relaxed text-mute">{text}</p>
          </li>
        ))}
      </ol>
    </section>
  );
}

type Mode = 'all' | 'auto' | 'manual';

export function Dashboard({ onOpen, onCreate, onLibrary }: { onOpen: (id: string, step?: StepId) => void; onCreate: () => void; onLibrary: () => void }) {
  const [episodes] = useLive(() => api.episodes(), []);
  const q = useQueue();
  const [mode, setMode] = useState<Mode>('all');
  const jobs = (episodes ?? []).flatMap((e) => {
    const group = jobGroup(e);
    return group ? [{ e, group }] : [];
  });
  const inMode = (m: Mode) => jobs.filter(({ e }) => m === 'all' || (m === 'auto') === !!e.auto);
  const shown = inMode(mode);
  const groups = JOB_GROUPS.map((g) => ({
    g,
    // The queue in its order; the rest, the latest change first.
    list: shown.filter((j) => j.group === g).map((j) => j.e).sort((a, b) => (g === 'queued' ? a.auto!.queuedAt.localeCompare(b.auto!.queuedAt) : b.updatedAt.localeCompare(a.updatedAt))),
  })).filter((x) => x.list.length);

  return (
    <div className="@container flex min-h-0 flex-1 flex-col">
      <div className="shrink-0 px-4 pt-5 @min-[64rem]:px-8 @min-[64rem]:pt-8">
        <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight">Jobs</h1>
            <p className="mt-1 text-[13px] text-mute">Los videos que se están haciendo. Los terminados y los que no han empezado están en la Biblioteca.</p>
          </div>
          {jobs.length > 0 && (
            <Button variant="primary" icon={<Plus className="size-4" />} onClick={onCreate}>
              Crear
            </Button>
          )}
        </div>
        {jobs.length > 0 && (
          <>
            <Lanes q={q} />
            <div className="mt-6 mb-4 flex flex-wrap items-center gap-1.5">
              {([['all', 'Todos'], ['auto', 'Automáticos'], ['manual', 'Paso a paso']] as const).map(([id, label]) => (
                <button
                  key={id}
                  aria-pressed={mode === id}
                  onClick={() => setMode(id)}
                  className={cx('no-drag rounded-full border px-3 py-1 text-[12.5px] font-medium transition-colors', mode === id ? 'border-line-2 bg-panel-2 text-ink' : 'border-line text-mute hover:text-ink')}
                >
                  {label} <span className="ml-1 text-faint">{inMode(id).length}</span>
                </button>
              ))}
            </div>
          </>
        )}
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-8 @min-[64rem]:px-8">
        {episodes && !jobs.length && <NoJobs onCreate={onCreate} onLibrary={onLibrary} />}
        {jobs.length > 0 && !shown.length && <p className="py-10 text-center text-[13px] text-faint">{mode === 'auto' ? 'Ningún video en modo automático.' : 'Todos los videos en proceso van en modo automático.'}</p>}
        <div className="space-y-7">
          {groups.map(({ g, list }) => (
            <section key={g} aria-labelledby={`jobs-${g}`}>
              <div className="mb-3 flex flex-wrap items-baseline gap-x-2.5">
                <span className={cx('size-2 self-center rounded-full', GROUP[g].dot)} aria-hidden="true" />
                <h2 id={`jobs-${g}`} className="text-[14px] font-semibold text-ink">{GROUP[g].title}</h2>
                <span className="text-[12.5px] text-faint">{list.length}</span>
                <p className="text-[12px] text-faint">{GROUP[g].hint}</p>
              </div>
              <ul className="grid gap-3 @min-[64rem]:grid-cols-2">
                {list.map((e, i) => (
                  <JobCard key={e.id} e={e} group={g} place={i + 1} q={q} onOpen={onOpen} />
                ))}
              </ul>
            </section>
          ))}
        </div>
      </div>
    </div>
  );
}
