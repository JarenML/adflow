// Entrega, in order (owner's decision, Dec 2026): 1) «Subir video final» in 9:16 and 4:5, 2) the ad
// texts Claude writes, one per network (sent on their own to the team's panel, which publishes each
// with the video in its network), 3) the miniaturas, and 4) «Marcar como entregado», once the three are
// in the panel: only then is the episode Terminado (Entrega aprobada) and enters the panel's publishing
// queue. Publicado is marked by the team in the panel (robles.ai), not here.
//
// Layout: a checklist of where the delivery stands on top, then the four steps one under the other.
import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { motion } from 'framer-motion';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ChevronDown,
  CloudUpload,
  Copy,
  PackageCheck,
  FolderOpen,
  Info,
  LayoutGrid,
  Maximize2,
  Link2,
  Lock,
  MessageCircle,
  RotateCcw,
  Sparkles,
  UserRound,
  Wand2,
  X,
} from 'lucide-react';
import type { EpisodeState } from '@shared/types';
import { FORMAT_LABEL, uploadedAs, versionsOf, type FinalVideoUploads } from '@shared/finalVideo';
import { COVER_FORMATS, coversPending, type CoversView } from '@shared/covers';
import { api, useLive } from '../lib/api';
import { Button, Card, cx, Modal, Tooltip } from '../components/ui';
import { adCopySections as sections, composeCaptions, composeComments, hashtagsOf, NETWORK_INFO, NETWORKS, type Captions, type Network } from '@shared/adCopy';
import { SocialIcon } from '../components/SocialIcon';
import { FormatSwitch } from '../components/FormatSwitch';
import { CoversCard } from './CoversCard';

const shortDate = (iso: string) => new Date(iso).toLocaleString('es-PE', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
const num = (n: number) => n.toLocaleString('es-PE');

/** The number of a step (a check when done, a lock when it cannot start yet). */
function StepBadge({ n, done, locked }: { n: number; done?: boolean; locked?: boolean }) {
  return (
    <span
      className={cx(
        'grid size-7 shrink-0 place-items-center rounded-full text-[12.5px] font-semibold',
        done ? 'bg-ok/15 text-ok' : locked ? 'bg-panel-2 text-faint' : 'brand-gradient text-white',
      )}
      aria-hidden="true"
    >
      {done ? <Check className="size-4" /> : locked ? <Lock className="size-3.5" /> : n}
    </span>
  );
}

/** A small «i» that explains something on hover or focus. */
function InfoTip({ children, label }: { children: ReactNode; label: string }) {
  return (
    <Tooltip content={children}>
      <button type="button" className="no-drag grid size-5 place-items-center rounded-full text-faint hover:text-ink focus-visible:text-ink focus-visible:outline-none" aria-label={label}>
        <Info className="size-3.5" />
      </button>
    </Tooltip>
  );
}

/** A «Copiar» button that says «Copiado» for a moment. */
function CopyButton({ value, label = 'Copiar', solid }: { value: string; label?: string; solid?: boolean }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      className={cx(
        'no-drag flex shrink-0 items-center gap-1.5 rounded-lg text-[11.5px] font-medium transition-colors',
        solid ? 'h-8 border border-line-2 bg-panel-2 px-3 text-ink hover:border-faint' : 'px-2 py-1 text-mute hover:bg-panel-2 hover:text-ink',
      )}
      onClick={() => {
        void navigator.clipboard.writeText(value);
        setDone(true);
        setTimeout(() => setDone(false), 1200);
      }}
    >
      {done ? <Check className="size-3.5 text-ok" /> : <Copy className="size-3.5" />} {done ? 'Copiado' : label}
    </button>
  );
}

/** The trailing lines made only of hashtags, apart from the text (they show as chips). */
function splitHashtags(text: string): { body: string; tags: string[] } {
  const lines = text.split('\n');
  const tags: string[] = [];
  while (lines.length && /^\s*(#[\p{L}\p{N}_]+\s*)+$/u.test(lines[lines.length - 1])) tags.unshift(...hashtagsOf(lines.pop()!));
  while (lines.length && !lines[lines.length - 1].trim()) lines.pop();
  return { body: lines.join('\n'), tags };
}

/** «# Enlaces» of anuncio.md (AdFlow writes it): each network's link. */
function linksOf(section: string | undefined): Captions {
  const out: Captions = {};
  for (const line of (section ?? '').split('\n')) {
    const m = /^-\s*([^:]+):\s*(\S+)/.exec(line.trim());
    const n = m && NETWORKS.find((x) => NETWORK_INFO[x].label.toLowerCase() === m[1].trim().toLowerCase());
    if (n) out[n] = m![2];
  }
  return out;
}

/** A link shown short (host and path) with the full address, one per line, in its tooltip. */
function LinkRow({ network, url }: { network: Network; url: string }) {
  let short = url;
  let params: [string, string][] = [];
  try {
    const u = new URL(url);
    short = `${u.host}${u.pathname}`;
    params = [...u.searchParams.entries()];
  } catch {
    /* not a URL: show it as is */
  }
  return (
    <div className="flex items-center gap-2 rounded-lg border border-line bg-panel px-2.5 py-1.5">
      <Link2 className="size-3.5 shrink-0 text-faint" aria-hidden="true" />
      <Tooltip
        className="min-w-0 flex-1"
        width={420}
        content={
          <span className="block font-mono text-[11px]">
            <span className="block break-all text-ink">{url}</span>
            {params.length > 0 && (
              <span className="mt-1.5 block space-y-0.5">
                {params.map(([k, v]) => (
                  <span key={k} className="block">
                    <span className="text-faint">{k}</span> = {v}
                  </span>
                ))}
              </span>
            )}
          </span>
        }
      >
        <span className="selectable flex min-w-0 items-center gap-1.5 text-[12px]" tabIndex={0}>
          <span className="truncate font-mono text-mute">{short}</span>
          <span className="shrink-0 rounded-full bg-brand-2/10 px-1.5 py-px text-[10.5px] font-medium text-brand-2">seguimiento {NETWORK_INFO[network].label}</span>
        </span>
      </Tooltip>
      <CopyButton value={url} />
    </div>
  );
}

const LINK_HELP: Record<'bio' | 'comment', string> = {
  bio: 'En esta red el enlace del post no se puede pulsar: va en el enlace del perfil (bio), y el texto invita a ir allí.',
  comment: 'Esta red reduce el alcance de los posts con enlace: el panel lo publica como primer comentario, justo después del post.',
};

/** Hashtags of a post, as chips. */
function TagChips({ tags }: { tags: string[] }) {
  if (!tags.length) return null;
  return (
    <div className="mt-3 flex flex-wrap gap-1.5">
      {tags.map((t, i) => (
        <span key={`${t}-${i}`} className="rounded-full bg-brand/10 px-2 py-0.5 text-[11.5px] text-[#b6a5ff]">
          {t}
        </span>
      ))}
    </div>
  );
}

/** Height of the post (text and hashtags) while collapsed: the same for every network. */
const POST_H = 264;

/**
 * The post (text, then its hashtags, as it reads in the network) in a box of fixed height, the same
 * for every network, so switching never changes the card. When it does not fit, the end fades out
 * and «Ver texto completo» sits on the fade; open, «Ver menos» goes below. A new text starts closed.
 */
function PostBody({ body, tags }: { body: string; tags: string[] }) {
  const ref = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [overflows, setOverflows] = useState(false);

  useEffect(() => setOpen(false), [body]);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const check = () => setOverflows(el.scrollHeight > POST_H + 1);
    check();
    const ro = new ResizeObserver(check);
    ro.observe(el);
    return () => ro.disconnect();
  }, [body, tags.join(' ')]);

  const toggle = (
    <button
      type="button"
      className="no-drag flex items-center gap-1.5 rounded-full border border-line-2 bg-panel px-3 py-1 text-[12px] font-medium text-mute shadow-lg transition-colors hover:border-faint hover:text-ink"
      onClick={() => setOpen((o) => !o)}
      aria-expanded={open}
    >
      {open ? 'Ver menos' : 'Ver texto completo'}
      <ChevronDown className={cx('size-3.5 transition-transform', open && 'rotate-180')} aria-hidden="true" />
    </button>
  );

  return (
    <div>
      <motion.div className="relative overflow-hidden" initial={false} animate={{ height: open ? 'auto' : POST_H }} transition={{ duration: 0.25, ease: [0.2, 0.7, 0.2, 1] }}>
        <div ref={ref}>
          <p className="selectable whitespace-pre-wrap break-words text-[13.5px] leading-relaxed text-ink">{body}</p>
          <TagChips tags={tags} />
        </div>
        {overflows && !open && (
          <div className="absolute inset-x-0 bottom-0 flex h-20 items-end justify-center bg-gradient-to-t from-[#0a0c11] via-[#0a0c11]/85 to-transparent pb-0.5">
            {toggle}
          </div>
        )}
      </motion.div>
      {overflows && open && <div className="mt-3 flex justify-center">{toggle}</div>}
    </div>
  );
}

/** The post of one network as it goes out: limit, text, hashtags, first comment and link. */
function PostPreview({ network, text, comment, link, compact }: { network: Network; text: string | undefined; comment: string | undefined; link: string | undefined; compact?: boolean }) {
  const info = NETWORK_INFO[network];
  const { body, tags } = splitHashtags(text ?? '');
  const len = text?.length ?? 0;
  const over = len > info.max;
  const pct = Math.min(100, (len / info.max) * 100);

  if (!text)
    return (
      <div className="grid place-items-center rounded-xl border border-dashed border-line-2 px-4 py-10 text-center">
        <p className="max-w-xs text-[12.5px] text-faint">Sin texto para {info.label}. Pídelo a Claude en el chat o genera otra versión.</p>
      </div>
    );

  return (
    <div className="space-y-3">
      {/* Limit and where the link goes; the copy action at hand. */}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        {compact && (
          <div className="flex w-full items-center gap-2.5">
            <SocialIcon network={network} />
            <p className="flex-1 text-[13.5px] font-semibold text-ink">{info.label}</p>
            <CopyButton value={text} />
          </div>
        )}
        <div className="min-w-[140px] flex-1">
          <div className="flex items-baseline justify-between gap-2 text-[11px] tabular-nums">
            <span className={over ? 'font-semibold text-bad' : 'text-mute'}>
              {num(len)} <span className="text-faint">/ {num(info.max)} caracteres</span>
            </span>
          </div>
          <div className="mt-1 h-1 overflow-hidden rounded-full bg-panel-2" aria-hidden="true">
            <div className={cx('h-full rounded-full', over ? 'bg-bad' : pct > 85 ? 'bg-warn' : 'bg-brand')} style={{ width: `${pct}%` }} />
          </div>
        </div>
        <Tooltip content={LINK_HELP[info.link]}>
          <span tabIndex={0} className="no-drag inline-flex cursor-help items-center gap-1.5 rounded-full border border-line-2 px-2.5 py-1 text-[11px] text-mute">
            {info.link === 'comment' ? <MessageCircle className="size-3.5" aria-hidden="true" /> : <UserRound className="size-3.5" aria-hidden="true" />}
            {info.link === 'comment' ? 'Enlace en el 1.er comentario' : 'Enlace en el perfil'}
          </span>
        </Tooltip>
        {!compact && <CopyButton value={text} label="Copiar texto" solid />}
      </div>
      {over && (
        <p className="flex items-center gap-1.5 text-[12px] text-bad" role="alert">
          <AlertTriangle className="size-3.5 shrink-0" /> Supera el límite de {info.label} por {num(len - info.max)} caracteres: pide a Claude que lo acorte.
        </p>
      )}

      {/* The post itself. */}
      <div className={cx('rounded-xl border bg-[#0a0c11] p-4', over ? 'border-bad/40' : 'border-line')}>
        {compact ? (
          <>
            <p className="selectable whitespace-pre-wrap break-words text-[12.5px] leading-relaxed text-ink">{body}</p>
            <TagChips tags={tags} />
          </>
        ) : (
          <PostBody body={body} tags={tags} />
        )}
      </div>

      {info.link === 'comment' && (
        <div className="rounded-xl border border-line bg-panel-2/40 px-3.5 py-2.5">
          <div className="flex items-center justify-between gap-2">
            <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-faint">
              <MessageCircle className="size-3.5" aria-hidden="true" /> Primer comentario
            </p>
            {comment && <CopyButton value={comment} />}
          </div>
          <p className="selectable mt-1 whitespace-pre-wrap break-words text-[12.5px] leading-relaxed text-mute">{comment || 'Sin comentario: pide otra versión para que lleve el enlace.'}</p>
        </div>
      )}

      {link && <LinkRow network={network} url={link} />}
    </div>
  );
}

/** The four networks as tabs; arrows move between them. A dot marks a text missing or over the limit. */
function NetworkTabs({ active, onChange, texts }: { active: Network; onChange: (n: Network) => void; texts: Captions }) {
  const onKey = (e: KeyboardEvent) => {
    const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
    if (!d) return;
    e.preventDefault();
    const next = NETWORKS[(NETWORKS.indexOf(active) + d + NETWORKS.length) % NETWORKS.length];
    onChange(next);
    document.getElementById(`net-tab-${next}`)?.focus();
  };
  return (
    <div role="tablist" aria-label="Texto de cada red" className="flex min-w-0 flex-1 gap-1 rounded-xl border border-line bg-panel-2/50 p-1" onKeyDown={onKey}>
      {NETWORKS.map((n) => {
        const text = texts[n];
        const over = (text?.length ?? 0) > NETWORK_INFO[n].max;
        const sel = n === active;
        return (
          <button
            key={n}
            id={`net-tab-${n}`}
            role="tab"
            type="button"
            aria-selected={sel}
            aria-controls="net-panel"
            tabIndex={sel ? 0 : -1}
            aria-label={NETWORK_INFO[n].label}
            title={NETWORK_INFO[n].label}
            className={cx(
              'no-drag relative flex items-center justify-center gap-2 rounded-lg px-2.5 py-1.5 text-[12.5px] transition-colors',
              sel ? 'flex-auto shrink-0' : 'min-w-0 flex-1',
              sel ? 'font-semibold text-ink' : 'text-mute hover:bg-white/[0.03] hover:text-ink',
            )}
            onClick={() => onChange(n)}
          >
            {/* The selected tab: a tinted surface and a brand underline that slide to the new one. */}
            {sel && (
              <motion.span
                layoutId="net-tab-active"
                className="absolute inset-0 rounded-lg bg-brand/[0.12] ring-1 ring-inset ring-brand/35"
                transition={{ type: 'spring', stiffness: 500, damping: 38 }}
                aria-hidden="true"
              >
                <span className="brand-gradient absolute inset-x-3 -bottom-px h-0.5 rounded-full" />
              </motion.span>
            )}
            <SocialIcon network={n} size="sm" className={cx('relative transition-opacity', !sel && 'opacity-55 saturate-50')} />
            <span className={cx('relative truncate', !sel && 'hidden @lg:inline')}>{NETWORK_INFO[n].label}</span>
            {(!text || over) && <span className={cx('relative size-1.5 shrink-0 rounded-full', over ? 'bg-bad' : 'bg-faint')} title={over ? 'Supera el límite' : 'Sin texto'} />}
          </button>
        );
      })}
    </div>
  );
}

type SyncState = { tone: 'ok' | 'warn' | 'bad' | 'idle'; short: string; long: string };

/** Whether the panel has the current texts (the panel publishes each with the video in its network). */
function syncState(episode: EpisodeState, texts: Captions, comments: Captions): SyncState & { current: boolean; sent: boolean } {
  const c = episode.caption;
  const current = Boolean(c) && JSON.stringify(c!.texts) === JSON.stringify(texts) && JSON.stringify(c!.comments ?? {}) === JSON.stringify(comments);
  const sent = Boolean(current && c?.sentAt);
  const s: SyncState =
    current && c?.sentAt
      ? { tone: 'ok', short: 'En el panel', long: `Textos enviados al panel · ${shortDate(c.sentAt)}` }
      : current && c?.pending
        ? { tone: 'warn', short: 'Pendiente', long: c.pending }
        : current && c?.queued
          ? { tone: 'idle', short: 'Se enviará al reconectar', long: 'Sin conexión: los textos se enviarán al panel al reconectar.' }
          : current && c?.error
            ? { tone: 'bad', short: 'No se enviaron', long: `No se pudieron enviar al panel: ${c.error}` }
            : { tone: 'idle', short: 'Sin enviar', long: 'Estos textos todavía no están en el panel.' };
  return { ...s, current, sent };
}

const TONE: Record<SyncState['tone'], string> = {
  ok: 'text-ok bg-ok/10 border-ok/30',
  warn: 'text-warn bg-warn/10 border-warn/30',
  bad: 'text-bad bg-bad/10 border-bad/30',
  idle: 'text-mute bg-white/[0.04] border-line-2',
};

/** Sync with the panel as a chip (details on hover) and a button to send the texts (again). */
/** "Upload again": an upward arrow inside a circular arrow, drawn like lucide (24 grid, stroke 2). */
function ReuploadIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden>
      <path d="M21 12a9 9 0 1 1-2.64-6.36L21 8" />
      <path d="M21 3v5h-5" />
      <path d="M12 16.5v-8" />
      <path d="m8.75 11.5 3.25-3.25 3.25 3.25" />
    </svg>
  );
}

function SyncControl({ episode, state }: { episode: EpisodeState; state: ReturnType<typeof syncState> }) {
  const [sending, setSending] = useState(false);
  if (!episode.source) return null;
  const send = async () => {
    setSending(true);
    try {
      await api.act(episode.id, { step: 'publish', type: 'sendCaption' });
    } finally {
      setSending(false);
    }
  };
  const details = (
    <>
      <span className="block text-ink">{state.long}</span>
      <span className="mt-1 block">El panel publica cada texto con el video en su red y, en LinkedIn y Facebook, deja el enlace como primer comentario.</span>
    </>
  );
  // Not in the panel yet: one clear action instead of a status plus a button that say the same.
  if (!state.current)
    return (
      <Tooltip content={details}>
        <Button size="sm" icon={<CloudUpload className="size-3.5" />} loading={sending} onClick={() => void send()}>
          Enviar al panel
        </Button>
      </Tooltip>
    );
  return (
    <div className="flex items-center gap-1">
      <Tooltip content={details}>
        <span tabIndex={0} className={cx('no-drag inline-flex h-8 cursor-help items-center gap-1.5 rounded-lg border px-2.5 text-[11.5px] font-medium', TONE[state.tone])}>
          {state.tone === 'ok' ? <CheckCircle2 className="size-3.5" /> : state.tone === 'idle' ? <CloudUpload className="size-3.5" /> : <AlertTriangle className="size-3.5" />}
          {state.short}
        </span>
      </Tooltip>
      <Tooltip content={state.sent ? 'Volver a subir los textos al panel' : 'Intentar subirlos de nuevo'}>
        <Button size="sm" variant="ghost" aria-label={state.sent ? 'Enviar de nuevo al panel' : 'Reintentar el envío al panel'} loading={sending} onClick={() => void send()} icon={<ReuploadIcon className="size-3.5" />}>
          {state.tone === 'bad' ? 'Reintentar' : null}
        </Button>
      </Tooltip>
    </div>
  );
}

/** Step 1: Claude writes the headline and one post per network; AdFlow puts the links; changes go in the side chat. */
function AdTextStep({ episode, copy, texts, comments, sync, locked }: { episode: EpisodeState; copy: string | null | undefined; texts: Captions; comments: Captions; sync: ReturnType<typeof syncState>; locked: string | null }) {
  const ad = useMemo(() => sections(copy ?? ''), [copy]);
  const links = useMemo(() => linksOf(ad['enlaces']), [ad]);
  const [active, setActive] = useState<Network>('instagram');
  const [all, setAll] = useState(false);
  const working = episode.steps.publish.status === 'working';
  const write = () => api.act(episode.id, { step: 'publish', type: 'adCopy' });

  return (
    <Card className="@container p-5">
      {/* Header: number, title (the long explanation in the «i»), panel sync and a new version. */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <StepBadge n={2} done={Boolean(copy) && (!episode.source || sync.sent)} locked={Boolean(locked) && !copy} />
          <div className="min-w-0">
            <div className="flex items-center gap-1">
              <h3 className="text-[15px] font-semibold text-ink">Texto del anuncio</h3>
              <InfoTip label="Cómo se escriben los textos">
                Claude escribe un post distinto para cada red, pensado para cómo esa red da alcance: gancho en la primera línea, hashtags precisos y el enlace donde no le quita alcance. Se
                envían solos al panel.
              </InfoTip>
            </div>
            <p className="text-[12px] text-mute">Un post por red, listo para publicar con el video.</p>
          </div>
        </div>
        {copy && (
          <div className="flex items-center gap-2">
            <SyncControl episode={episode} state={sync} />
            <span className="h-5 w-px bg-line" aria-hidden="true" />
            <Button size="sm" icon={<RotateCcw className="size-3.5" />} disabled={working} loading={working} onClick={write}>
              Otra versión
            </Button>
          </div>
        )}
      </div>

      {!copy ? (
        working ? (
          <div className="mt-5 space-y-2.5" aria-busy="true">
            <p className="text-[12.5px] text-mute">Claude está escribiendo los textos…</p>
            <div className="shimmer h-10 rounded-xl" />
            <div className="shimmer h-40 rounded-xl" />
          </div>
        ) : (
          <div className="mt-5 flex flex-col items-center rounded-xl border border-dashed border-line-2 px-6 py-10 text-center">
            <div className="flex -space-x-1.5">
              {NETWORKS.map((n) => (
                <SocialIcon key={n} network={n} className="ring-2 ring-panel" />
              ))}
            </div>
            <p className="mt-4 text-[14px] font-medium text-ink">Aún no hay textos para las redes</p>
            <p className="mt-1 max-w-sm text-[12.5px] text-mute">Claude escribe el titular y un post para Instagram, TikTok, Facebook y LinkedIn en menos de un minuto.</p>
            <Button className="mt-5" variant="primary" size="lg" icon={<Wand2 className="size-4" />} disabled={Boolean(locked)} onClick={write}>
              Escribir texto del anuncio
            </Button>
            {locked && (
              <p className="mt-3 flex items-center gap-1.5 text-[12px] text-faint">
                <Lock className="size-3.5 shrink-0" /> {locked}
              </p>
            )}
          </div>
        )
      ) : (
        <div className="mt-5 space-y-4">
          {sync.current && (sync.tone === 'bad' || sync.tone === 'warn') && (
            <p className={cx('selectable flex items-start gap-2 rounded-xl border px-3.5 py-2.5 text-[12px] leading-snug', TONE[sync.tone])} role="alert">
              <AlertTriangle className="mt-px size-3.5 shrink-0" /> {sync.long}
            </p>
          )}

          {/* The headline, shared by every network. */}
          {ad['titular'] && (
            <div className="flex items-start justify-between gap-3 rounded-xl border border-line bg-panel-2/40 px-4 py-3">
              <div className="min-w-0">
                <p className="text-[10.5px] font-semibold uppercase tracking-wider text-faint">Titular · todas las redes</p>
                <p className="selectable mt-1 text-[16px] font-semibold leading-snug text-ink">{ad['titular']}</p>
              </div>
              <CopyButton value={ad['titular']} />
            </div>
          )}

          {/* One network at a time; all four side by side in a modal. */}
          <div className="flex items-center gap-2">
            <NetworkTabs active={active} onChange={setActive} texts={texts} />
            <Tooltip content="Ver los cuatro textos lado a lado">
              <Button variant="ghost" icon={<LayoutGrid className="size-4" />} onClick={() => setAll(true)} aria-label="Ver todas las redes">
                <span className="hidden @xl:inline">Ver todas</span>
              </Button>
            </Tooltip>
          </div>
          <div id="net-panel" role="tabpanel" aria-labelledby={`net-tab-${active}`}>
            <PostPreview network={active} text={texts[active]} comment={comments[active]} link={links[active]} />
          </div>

          <p className="flex items-center gap-2 border-t border-line pt-3.5 text-[12px] text-faint">
            <Sparkles className="size-3.5 shrink-0 text-[#b6a5ff]" aria-hidden="true" />
            <span>
              ¿Quieres cambiar algo? Pídeselo a Claude en el chat, por ejemplo: <span className="text-mute">«el gancho de TikTok más directo»</span>.
            </span>
          </p>
        </div>
      )}

      {all && (
        <Modal
          title="Textos de las cuatro redes"
          subtitle={ad['titular'] ? <>Titular: <span className="text-ink">{ad['titular']}</span></> : 'Cada red con su texto, su primer comentario y su enlace.'}
          icon={<LayoutGrid className="size-4" />}
          onClose={() => setAll(false)}
          maxWidth={1240}
        >
          <div className="grid gap-4 md:grid-cols-2 2xl:grid-cols-4">
            {NETWORKS.map((n) => (
              <div key={n} className="rounded-xl border border-line bg-panel-2/30 p-4">
                <PostPreview network={n} text={texts[n]} comment={comments[n]} link={links[n]} compact />
              </div>
            ))}
          </div>
        </Modal>
      )}
    </Card>
  );
}

/** Height of the video in the modal: the window's height minus the title bar, header and margins. */
const STAGE_H = 'min(calc(100vh - 11rem), 900px)';

/**
 * The final video in large, in a modal: a box in the middle of the window, clear of the title bar,
 * with its own header and X (so it is never confused with the window's close), playing from where the
 * small player was. Closes with Esc, its X or a click outside; the 9:16 / 4:5 switch is kept here too.
 * The player's own fullscreen button works (Esc leaves fullscreen first, without closing the modal).
 */
function VideoLightbox({
  video,
  feed,
  isFeed,
  onFeed,
  startAt,
  onClose,
}: {
  video: { file: string; url: string } | null | undefined;
  feed: { file: string; url: string } | null | undefined;
  isFeed: boolean;
  onFeed: (f: boolean) => void;
  startAt: number;
  onClose: (at: number) => void;
}) {
  const ref = useRef<HTMLVideoElement>(null);
  const shown = isFeed && feed ? feed : video;
  const close = () => onClose(ref.current?.currentTime ?? 0);
  useEffect(() => {
    // In fullscreen, Esc only leaves fullscreen; the modal stays open.
    const onKey = (e: globalThis.KeyboardEvent) => e.key === 'Escape' && !document.fullscreenElement && close();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });
  if (!shown) return null;
  return createPortal(
    // Top padding leaves the window's title bar (40 px, with minimize / maximize / close) uncovered.
    <div
      className="no-drag fixed inset-0 z-50 grid place-items-center bg-black/75 px-6 pb-6 pt-14 backdrop-blur-sm"
      onClick={close}
      role="dialog"
      aria-modal="true"
      aria-labelledby="video-modal-title"
    >
      <div
        className="flex max-h-full flex-col overflow-hidden rounded-2xl border border-line-2 bg-panel shadow-2xl"
        style={{ width: `max(460px, calc(${STAGE_H} * ${feed ? 0.8 : 0.5625} + 26px))`, maxWidth: 'calc(100vw - 3rem)' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3 border-b border-line px-4 py-2.5">
          <div className="min-w-0 flex-1">
            <p id="video-modal-title" className="text-[13.5px] font-semibold text-ink">
              Video final
            </p>
            <p className="truncate font-mono text-[11px] text-faint" title={shown.file}>
              {shown.file}
            </p>
          </div>
          {feed && <FormatSwitch id="large" feed={isFeed} onChange={onFeed} className="text-[12px]" />}
          <button
            type="button"
            className="grid size-8 shrink-0 place-items-center rounded-lg text-mute transition-colors hover:bg-panel-2 hover:text-ink"
            onClick={close}
            aria-label="Cerrar el video (Esc)"
            title="Cerrar (Esc)"
          >
            <X className="size-4" />
          </button>
        </div>
        <div className="grid min-h-0 place-items-center bg-[#0a0c11] p-3">
          {/*
            A fixed stage, as wide as the widest format available (4:5 when there is a feed version),
            so switching formats never resizes the modal; each video keeps its own shape inside it.
          */}
          <div className="grid w-full place-items-center" style={{ height: STAGE_H }}>
          <video
            ref={ref}
            key={shown.url}
            src={shown.url}
            className="max-w-full rounded-lg bg-black object-contain"
            style={{ height: STAGE_H, aspectRatio: isFeed ? '4 / 5' : '9 / 16' }}
            controls
            controlsList="noremoteplayback"
            disablePictureInPicture
            autoPlay
            onLoadedMetadata={(e) => {
              if (startAt) e.currentTarget.currentTime = startAt;
            }}
          />
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}

/** Height of the player in the card: as tall as the window allows, so the column stays in view. */
const CARD_H = 'clamp(300px, calc(100vh - 500px), 560px)';

/**
 * Step 1: the render to check (9:16 / 4:5) and «Subir video final», which sends both formats to the
 * team admin (it keeps every version). Without the 4:5 it cannot be uploaded. If the upload fails, the
 * message shows under the button to retry. Uploading does not finish the episode: step 4 does.
 */
function VideoDeliveryCard({
  episode,
  ready,
  video,
  feed,
  info,
  reload,
}: {
  episode: EpisodeState;
  ready: boolean;
  video: { file: string; size: number; url: string } | null | undefined;
  feed: { file: string; url: string } | null | undefined;
  info: FinalVideoUploads | null | undefined;
  reload: () => void;
}) {
  const [showFeed, setShowFeed] = useState(false);
  const [progress, setProgress] = useState<{ sent: number; total: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<number | null>(null);
  const shown = showFeed && feed ? feed : video;
  const isFeed = showFeed && Boolean(feed);
  const player = useRef<HTMLVideoElement>(null);
  const [large, setLarge] = useState<number | null>(null);
  // Opens the large view where the small player was, and the small one picks up where it left off.
  const openLarge = () => {
    const v = player.current;
    setLarge(v?.currentTime ?? 0);
    v?.pause();
  };

  useEffect(
    () =>
      api.on('videoUpload', (p) => {
        if (p.episodeId === episode.id) setProgress({ sent: p.sent, total: p.total });
      }),
    [episode.id],
  );

  const uploading = progress !== null;
  const versions = versionsOf(info?.videos ?? []);
  const latest = versions.find((v) => v.isCurrent) ?? versions[0];
  // The same render (name and size) already went up: say so, but still allow uploading it again.
  const same = video && info ? uploadedAs(video, info.videos) : null;
  const delivered = Boolean(same || done !== null);

  const upload = async () => {
    setError(null);
    setDone(null);
    setProgress({ sent: 0, total: 0 });
    try {
      const v = await api.uploadFinalVideo(episode.id);
      setDone(v[0]?.version ?? null);
      reload();
    } catch (err) {
      // Electron wraps the message: «Error invoking remote method 'adflow:…': Error: <message>».
      setError(String((err as Error).message ?? err).replace(/^.*?Error: /, ''));
    } finally {
      setProgress(null);
    }
  };

  const pct = progress && progress.total ? Math.round((progress.sent / progress.total) * 100) : 0;
  const blocked = !video
    ? 'Aún no hay video final (.mp4) en la carpeta del episodio: renderízalo en el paso anterior.'
    : !feed
      ? 'Falta el video 4:5 (feed): renderízalo en el paso anterior. Se suben los dos formatos.'
      : null;
  const offline =
    info && !info.team
      ? 'Este episodio no está conectado al panel de administración.'
      : info?.error
        ? `No se pudo consultar el panel de administración: ${info.error}`
        : info && !info.storage
          ? 'El panel de administración todavía no tiene configurado el almacenamiento de videos.'
          : null;

  return (
    // In the side column it reads top to bottom; full width (narrow windows) the player goes on the
    // left and the rest beside it, so it never leaves a tall empty band.
    <Card className="@container overflow-hidden">
      <div className="flex flex-col @lg:grid @lg:grid-cols-[auto_minmax(0,1fr)] @lg:grid-rows-[auto_auto_auto_1fr]">
      <div className="flex items-center gap-3 px-4 pb-3 pt-4 @lg:col-start-2">
        <StepBadge n={1} done={ready} />
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1">
            <h3 className="text-[15px] font-semibold text-ink">Video final</h3>
            <InfoTip label="Qué pasa al subir el video">
              Sube el render al panel en sus dos formatos: 9:16 para Reels y TikTok y 4:5 para los feeds. Después vienen los textos y las miniaturas; el episodio se
              termina recién al marcarlo como entregado (paso 4).
            </InfoTip>
          </div>
          <p className="text-[12px] text-mute">Revísalo y súbelo al panel en 9:16 y 4:5.</p>
        </div>
      </div>

      {feed && (
        <div className="px-4 pb-3 @lg:col-start-2">
          <FormatSwitch id="card" feed={showFeed} onChange={setShowFeed} className="text-[11.5px]" />
        </div>
      )}

      {/* The player: as tall as the window allows, so the column stays fully in view. */}
      <div className="grid place-items-center border-y border-line bg-[#0a0c11] px-3 py-3 @lg:col-start-1 @lg:row-[1/-1] @lg:border-y-0 @lg:border-r">
        {/* Fixed stage (as wide as the widest format), so switching 9:16 / 4:5 never moves the card. */}
        <div className="grid place-items-center" style={{ height: CARD_H, width: `calc(${CARD_H} * ${feed ? 0.8 : 0.5625})`, maxWidth: '100%' }}>
        <div
          className="group relative max-w-full"
          style={{ height: CARD_H, aspectRatio: isFeed ? '4 / 5' : '9 / 16' }}
        >
          {shown ? (
            <>
              <video ref={player} key={shown.url} src={shown.url} className="absolute inset-0 size-full rounded-lg bg-black object-contain" controls controlsList="noremoteplayback" disablePictureInPicture onDoubleClick={openLarge} />
              <Tooltip content="Ver en grande (o doble clic en el video)" className="absolute right-2 top-2">
                <button
                  type="button"
                  className="no-drag grid size-8 place-items-center rounded-lg bg-black/60 text-white opacity-80 backdrop-blur-sm transition-opacity hover:bg-black/80 hover:opacity-100 focus-visible:opacity-100 group-hover:opacity-100"
                  onClick={openLarge}
                  aria-label="Ver el video en grande"
                >
                  <Maximize2 className="size-4" />
                </button>
              </Tooltip>
            </>
          ) : (
            <div className="absolute inset-0 grid place-items-center rounded-lg border border-dashed border-line-2 p-4 text-center text-[12px] text-faint">
              Aún no hay video final (.mp4) en la carpeta del episodio.
            </div>
          )}
        </div>
        </div>
      </div>
      <div className="flex items-center justify-between gap-2 px-4 py-1.5 @lg:col-start-2">
        <Tooltip content={shown?.file} className="min-w-0">
          <span className="block truncate font-mono text-[11px] text-faint">{shown?.file ?? 'Sin render'}</span>
        </Tooltip>
        <Tooltip content="Abrir la carpeta del episodio">
          <Button size="sm" variant="ghost" icon={<FolderOpen className="size-3.5" />} onClick={() => api.openPath(episode.dir)} aria-label="Abrir carpeta" />
        </Tooltip>
      </div>
      {large !== null && (
        <VideoLightbox
          video={video}
          feed={feed}
          isFeed={isFeed}
          onFeed={setShowFeed}
          startAt={large}
          onClose={(at) => {
            setLarge(null);
            if (player.current) player.current.currentTime = at;
          }}
        />
      )}

      {/* The delivery action. */}
      <div className="space-y-2.5 border-t border-line px-4 py-4 @lg:col-start-2 @lg:self-end">
        <Button
          className="w-full"
          variant={!delivered ? 'primary' : 'secondary'}
          size="lg"
          icon={<CloudUpload className="size-4" />}
          disabled={Boolean(blocked) || Boolean(offline) || uploading}
          onClick={() => void upload()}
        >
          {uploading ? `Subiendo… ${pct} %` : same ? 'Subir de nuevo' : 'Subir video final'}
        </Button>
        {uploading && (
          <div className="h-1.5 overflow-hidden rounded-full bg-panel-2" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
            <div className="h-full bg-brand transition-[width]" style={{ width: `${pct}%` }} />
          </div>
        )}
        {blocked ? (
          <p className="flex items-start gap-1.5 text-[12px] leading-snug text-faint">
            <Lock className="mt-px size-3.5 shrink-0" /> {blocked}
          </p>
        ) : offline ? (
          <p className="text-[12px] leading-snug text-faint">{offline}</p>
        ) : error ? (
          <p className="selectable text-[12px] leading-snug text-bad" role="alert">
            No se pudo subir el video final: {error}
          </p>
        ) : done !== null ? (
          <p className="flex items-start gap-1.5 text-[12px] leading-snug text-ok">
            <CheckCircle2 className="mt-px size-3.5 shrink-0" /> Subido como versión {done}. Sigue con los textos (paso 2).
          </p>
        ) : !uploading ? (
          <p className={cx('flex items-start gap-1.5 text-[12px] leading-snug', same ? 'text-ok' : 'text-faint')}>
            {same && <CheckCircle2 className="mt-px size-3.5 shrink-0" />}
            {same
              ? `Este render ya está en el panel como versión ${same.version}.`
              : latest
                ? `Última versión subida: v${latest.version} · ${latest.formats.map((f) => FORMAT_LABEL[f]).join(' + ')} · ${shortDate(latest.createdAt)}`
                : 'Aún no se subió ningún video final de este episodio.'}
          </p>
        ) : null}
      </div>
      </div>
    </Card>
  );
}

/** Where the delivery stands, at a glance: each milestone done or not, and what is next. */
function DeliveryChecklist({ items }: { items: { label: string; done: boolean; hint: string }[] }) {
  const next = items.findIndex((i) => !i.done);
  return (
    <ol className="flex flex-wrap items-center gap-x-2 gap-y-2 rounded-2xl border border-line bg-panel px-4 py-2.5" aria-label="Progreso de la entrega">
      {items.map((it, i) => (
        <li key={it.label} className="flex items-center gap-2">
          {i > 0 && <span className={cx('h-px w-4 @3xl:w-8', items[i - 1].done ? 'bg-ok/40' : 'bg-line-2')} aria-hidden="true" />}
          <Tooltip content={it.hint}>
            <span
              tabIndex={0}
              className={cx(
                'no-drag inline-flex cursor-help items-center gap-1.5 rounded-full px-2 py-1 text-[12px]',
                it.done ? 'text-ok' : i === next ? 'bg-brand/10 font-medium text-ink' : 'text-faint',
              )}
            >
              <span
                className={cx(
                  'grid size-4 place-items-center rounded-full text-[9.5px] font-semibold',
                  it.done ? 'bg-ok/15' : i === next ? 'brand-gradient text-white' : 'border border-line-2',
                )}
                aria-hidden="true"
              >
                {it.done ? <Check className="size-2.5" /> : i === next ? <span className="size-1.5 rounded-full bg-white" /> : null}
              </span>
              {it.label}
              <span className="sr-only">{it.done ? ' (hecho)' : i === next ? ' (siguiente)' : ' (pendiente)'}</span>
            </span>
          </Tooltip>
        </li>
      ))}
    </ol>
  );
}

/**
 * Step 4: «Marcar como entregado», once the video (9:16 and 4:5), the texts and the miniaturas are in
 * the panel. The panel checks them again and makes the episode Terminado (Entrega aprobada), which puts
 * it in its publishing queue.
 */
function DeliverCard({ episode, items }: { episode: EpisodeState; items: { label: string; done: boolean }[] }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const ready = items.every((i) => i.done);
  const delivered = episode.delivered;
  const deliver = async () => {
    setError(null);
    setBusy(true);
    try {
      await api.deliver(episode.id);
    } catch (err) {
      setError(String((err as Error).message ?? err).replace(/^.*?Error: /, ''));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Card className="p-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex min-w-0 items-center gap-3">
          <StepBadge n={4} done={Boolean(delivered)} locked={!ready && !delivered} />
          <div className="min-w-0">
            <h3 className="text-[15px] font-semibold text-ink">Entrega</h3>
            <p className="text-[12px] text-mute">
              {delivered
                ? `Entregado el ${shortDate(delivered.at)}. En el panel está Terminado y entra en la cola de publicación.`
                : 'Cuando el video, los textos y las miniaturas estén en el panel, márcalo como entregado: pasa a Terminado y entra en la cola de publicación.'}
            </p>
          </div>
        </div>
        {!delivered && (
          <Button variant="primary" size="lg" icon={<PackageCheck className="size-4" />} disabled={!ready} loading={busy} onClick={() => void deliver()}>
            Marcar como entregado
          </Button>
        )}
      </div>
      {!delivered && (
        <ul className="mt-4 grid gap-2 sm:grid-cols-3">
          {items.map((i) => (
            <li key={i.label} className={cx('flex items-center gap-2 rounded-xl border px-3 py-2 text-[12.5px]', i.done ? 'border-ok/30 bg-ok/5 text-ok' : 'border-line text-mute')}>
              {i.done ? <CheckCircle2 className="size-4 shrink-0" /> : <Lock className="size-3.5 shrink-0 text-faint" />}
              {i.label}
            </li>
          ))}
        </ul>
      )}
      {error && (
        <p className="selectable mt-3 text-[12px] leading-snug text-bad" role="alert">
          No se pudo marcar como entregado: {error}
        </p>
      )}
    </Card>
  );
}

export function PublishStep({ episode }: { episode: EpisodeState }) {
  const [copy] = useLive(() => api.adCopy(episode.id), [episode.id], episode.id);
  const [video] = useLive(() => api.finalVideo(episode.id), [episode.id], episode.id);
  const [feed] = useLive(() => api.feedVideo(episode.id), [episode.id], episode.id);
  const [info, reload] = useLive<FinalVideoUploads>(() => api.finalVideoUploads(episode.id), [episode.id], episode.id);
  const [covers] = useLive<CoversView>(() => api.coversView(episode.id), [episode.id], episode.id);
  const texts = useMemo(() => composeCaptions(copy ?? ''), [copy]);
  const comments = useMemo(() => composeComments(copy ?? ''), [copy]);
  const sync = syncState(episode, texts, comments);
  const team = Boolean(episode.source);

  // 1 · This render is in the panel, as the current version, in 9:16 and 4:5.
  const current = versionsOf(info?.videos ?? []).find((v) => v.isCurrent);
  const videoReady = team
    ? Boolean(video && info && uploadedAs(video, info.videos) && current?.formats.includes('9x16') && current.formats.includes('4x5'))
    : Boolean(video && feed);
  // 2 · Every network has its text, and the panel has these texts.
  const textsReady = Boolean(copy) && (team ? sync.sent : true);
  // 3 · Both miniaturas, uploaded as they are now.
  const local = covers?.local ?? [];
  const coversReady = COVER_FORMATS.every((f) => local.some((c) => c.format === f)) && (team ? Boolean(episode.covers?.uploaded) && !coversPending(local, episode.covers) : true);

  const items = [
    { label: 'Video final 9:16 y 4:5', done: videoReady },
    { label: 'Textos de las redes', done: textsReady },
    { label: 'Miniaturas 9:16 y 4:5', done: coversReady },
  ];

  return (
    <div className="@container space-y-5">
      <DeliveryChecklist
        items={[
          { label: 'Video final', done: videoReady, hint: 'Sube el render al panel en 9:16 y 4:5 (paso 1).' },
          { label: 'Textos', done: textsReady, hint: 'Claude escribe un post por red y se envían solos al panel (paso 2).' },
          { label: 'Miniaturas', done: coversReady, hint: 'La portada en 9:16 y 4:5; el panel la usa al publicar en Instagram y Facebook (paso 3).' },
          { label: 'Entregado', done: Boolean(episode.delivered), hint: 'Con las tres listas, márcalo como entregado: pasa a Terminado y entra en la cola de publicación (paso 4).' },
        ]}
      />

      <VideoDeliveryCard episode={episode} ready={videoReady} video={video} feed={feed} info={info} reload={reload} />

      <AdTextStep
        episode={episode}
        copy={copy}
        texts={texts}
        comments={comments}
        sync={sync}
        locked={videoReady ? null : 'Primero sube el video final en 9:16 y 4:5 (paso 1).'}
      />

      <CoversCard episode={episode} step={3} locked={copy ? null : 'Primero escribe los textos de las redes (paso 2): la miniatura parte de ellos.'} />

      <DeliverCard episode={episode} items={items} />
    </div>
  );
}
