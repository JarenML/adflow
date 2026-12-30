// Entrega, in order (owner's decision, Dec 2026): 1) the final video in 9:16 and 4:5, 2) the ad
// texts Claude writes, one per network (sent on their own to the team's panel, which publishes each
// with the video in its network), 3) the miniaturas, and 4) «Marcar como entregado», once the three are
// in the panel: only then is the episode Terminado (Entrega aprobada) and enters the panel's publishing
// queue. Publicado is marked by the team in the panel (robles.ai), not here.
//
// Layout: a checklist of where the delivery stands on top, then the four steps one under the other.
import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import { motion } from 'framer-motion';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  CloudUpload,
  Copy,
  FileArchive,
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
import { sendsToPanel } from '@shared/auto';
import { coverInPanel, type CoversView } from '@shared/covers';
import { api, useLive } from '../lib/api';
import { Button, Card, cx, Modal, Tooltip } from '../components/ui';
import { PostAccount, PostMockup, type PostMedia } from '../components/PostMockup';
import { adCopySections as sections, composeCaptions, composeComments, NETWORK_INFO, NETWORKS, type Captions, type Network } from '@shared/adCopy';
import { SocialIcon } from '../components/SocialIcon';
import { FormatSwitch } from '../components/FormatSwitch';
import { CoversCard } from './CoversCard';
import { SendBar, SendToPanelButton } from '../components/SendToPanel';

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
          <span className="min-w-[6ch] truncate font-mono text-mute">{short}</span>
          <span className="truncate rounded-full bg-brand-2/10 px-1.5 py-px text-[10.5px] font-medium text-brand-2" title={`Enlace con seguimiento de ${NETWORK_INFO[network].label}`}>
            seguimiento
          </span>
        </span>
      </Tooltip>
      <CopyButton value={url} />
    </div>
  );
}

const LINK_HELP: Record<'bio' | 'comment', string> = {
  bio: 'En esta red el enlace del post no se puede pulsar: va en el enlace del perfil (bio), y el texto invita a ir allí.',
  comment: 'Esta red reduce el alcance de los posts con enlace: el panel lo publica como primer comentario, justo después del post. Si la red no le deja comentar, pone el enlace en el texto en lugar de «👇 Enlace en el primer comentario».',
};

/** Characters used against the network's limit. */
function LimitBar({ network, len }: { network: Network; len: number }) {
  const info = NETWORK_INFO[network];
  const over = len > info.max;
  const pct = Math.min(100, (len / info.max) * 100);
  return (
    <div className="min-w-[140px] flex-1">
      <p className="text-[11px] tabular-nums">
        <span className={over ? 'font-semibold text-bad' : 'text-mute'}>{num(len)}</span> <span className="text-faint">/ {num(info.max)} caracteres</span>
      </p>
      <div className="mt-1 h-1 overflow-hidden rounded-full bg-panel-2" aria-hidden="true">
        <div className={cx('h-full rounded-full', over ? 'bg-bad' : pct > 85 ? 'bg-warn' : 'bg-brand')} style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

/** Where the link goes in this network, with the reason in its tooltip. */
function LinkPlacementChip({ network }: { network: Network }) {
  const comment = NETWORK_INFO[network].link === 'comment';
  return (
    <Tooltip content={LINK_HELP[NETWORK_INFO[network].link]}>
      <span tabIndex={0} className="no-drag inline-flex cursor-help items-center gap-1.5 whitespace-nowrap rounded-full border border-line-2 px-2.5 py-1 text-[11px] text-mute">
        {comment ? <MessageCircle className="size-3.5" aria-hidden="true" /> : <UserRound className="size-3.5" aria-hidden="true" />}
        {comment ? 'Enlace en el 1.er comentario' : 'Enlace en el perfil'}
      </span>
    </Tooltip>
  );
}

/**
 * The post of one network as it will look in that network (text cut where it puts «más», the video's
 * cover, the first comment), with its limit, where the link goes, the copy actions and the link.
 * Compact: one column, for the four side by side.
 */
function PostPreview({ network, text, comment, link, media, compact }: { network: Network; text: string | undefined; comment: string | undefined; link: string | undefined; media: PostMedia; compact?: boolean }) {
  const info = NETWORK_INFO[network];
  const len = text?.length ?? 0;
  const over = len > info.max;

  if (!text)
    return (
      <div className="grid place-items-center rounded-xl border border-dashed border-line-2 px-4 py-10 text-center">
        <p className="max-w-xs text-[12.5px] text-faint">Sin texto para {info.label}. Pídelo a Claude en el chat o genera otra versión.</p>
      </div>
    );

  const overNote = over && (
    <p className="flex items-start gap-1.5 text-[12px] text-bad" role="alert">
      <AlertTriangle className="mt-px size-3.5 shrink-0" /> Supera el límite de {info.label} por {num(len - info.max)} caracteres: pide a Claude que lo acorte.
    </p>
  );
  const mock = <PostMockup network={network} text={text} comment={info.link === 'comment' ? comment : undefined} media={media} />;

  if (compact)
    return (
      <div className="space-y-3">
        <div className="flex items-center gap-2.5">
          <SocialIcon network={network} />
          <p className="min-w-0 flex-1 truncate text-[13.5px] font-semibold text-ink">{info.label}</p>
          <CopyButton value={text} />
        </div>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <LimitBar network={network} len={len} />
          <LinkPlacementChip network={network} />
        </div>
        {overNote}
        {mock}
        {link && <LinkRow network={network} url={link} />}
      </div>
    );

  return (
    <div className="grid items-start gap-5 @3xl:grid-cols-[minmax(0,360px)_minmax(0,1fr)]">
      {mock}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <LimitBar network={network} len={len} />
          <CopyButton value={text} label="Copiar texto" solid />
        </div>
        <LinkPlacementChip network={network} />
        {overNote}
        <p className="text-[12px] leading-relaxed text-faint">
          Así se ve en el feed de {info.label}: lo que queda antes de «más» es lo que la mayoría lee. Pulsa «más» en la vista previa para ver el texto completo.
        </p>
        {info.link === 'comment' && (
          <div className="rounded-xl border border-line bg-panel-2/40 px-3.5 py-2.5">
            <div className="flex items-center justify-between gap-2">
              <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-faint">
                <MessageCircle className="size-3.5" aria-hidden="true" /> Primer comentario
              </p>
              {comment && <CopyButton value={comment} />}
            </div>
            {!comment && <p className="mt-1 text-[12.5px] text-mute">Sin comentario: pide otra versión para que lleve el enlace.</p>}
          </div>
        )}
        {link && <LinkRow network={network} url={link} />}
      </div>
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

/** The texts' send bar: where they stand in the panel and «Enviar al panel» (like the video and the miniaturas, they go only when it is pressed). */
function SyncControl({ episode, state }: { episode: EpisodeState; state: ReturnType<typeof syncState> }) {
  const [sending, setSending] = useState(false);
  if (!sendsToPanel(episode)) return null;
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
  // The same send bar as the video and the miniaturas: where the texts stand, and «Enviar al panel».
  return (
    <SendBar
      className="mt-4 pt-4"
      status={
        <Tooltip content={details}>
          <span tabIndex={0} className={cx('no-drag inline-flex cursor-help items-start gap-1.5', state.tone === 'ok' ? 'text-ok' : state.tone === 'bad' ? 'text-bad' : state.tone === 'warn' ? 'text-warn' : 'text-faint')}>
            {state.tone === 'ok' ? <CheckCircle2 className="mt-px size-3.5 shrink-0" /> : state.tone === 'idle' ? <CloudUpload className="mt-px size-3.5 shrink-0" /> : <AlertTriangle className="mt-px size-3.5 shrink-0" />}
            {state.long}
          </span>
        </Tooltip>
      }
    >
      <SendToPanelButton sent={state.sent} sending={sending} onClick={() => void send()} />
    </SendBar>
  );
}

/** Step 1: Claude writes the headline and one post per network; AdFlow puts the links; changes go in the side chat. */
function AdTextStep({ episode, copy, texts, comments, sync, locked, media }: { episode: EpisodeState; copy: string | null | undefined; texts: Captions; comments: Captions; sync: ReturnType<typeof syncState>; locked: string | null; media: Record<'reel' | 'feed', PostMedia> }) {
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
          <StepBadge n={2} done={Boolean(copy) && (!sendsToPanel(episode) || sync.sent)} locked={Boolean(locked) && !copy} />
          <div className="min-w-0">
            <div className="flex items-center gap-1">
              <h3 className="text-[15px] font-semibold text-ink">Texto del anuncio</h3>
              <InfoTip label="Cómo se escriben los textos">
                Claude escribe un post distinto para cada red, pensado para cómo esa red da alcance: gancho en la primera línea, hashtags precisos y el enlace donde no le quita alcance. Llegan al
                panel cuando pulsas «Enviar al panel».
              </InfoTip>
            </div>
            <p className="text-[12px] text-mute">Un post por red, listo para publicar con el video.</p>
          </div>
        </div>
        {copy && (
          <Button size="sm" icon={<RotateCcw className="size-3.5" />} disabled={working} loading={working} onClick={write}>
            Otra versión
          </Button>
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
            <PostPreview network={active} text={texts[active]} comment={comments[active]} link={links[active]} media={media[active === 'tiktok' ? 'reel' : 'feed']} />
          </div>

          <p className="flex items-center gap-2 border-t border-line pt-3.5 text-[12px] text-faint">
            <Sparkles className="size-3.5 shrink-0 text-[#b6a5ff]" aria-hidden="true" />
            <span>
              ¿Quieres cambiar algo? Pídeselo a Claude en el chat, por ejemplo: <span className="text-mute">«el gancho de TikTok más directo»</span>.
            </span>
          </p>
        </div>
      )}

      {copy && <SyncControl episode={episode} state={sync} />}

      {all && (
        <Modal
          title="Textos de las cuatro redes"
          subtitle={ad['titular'] ? <>Titular: <span className="text-ink">{ad['titular']}</span></> : 'Cada red con su texto, su primer comentario y su enlace.'}
          icon={<LayoutGrid className="size-4" />}
          onClose={() => setAll(false)}
          maxWidth={1240}
        >
          {/* Columns by the modal's own width (not the screen's): as many as fit at a readable width. */}
          <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,270px),1fr))] items-start gap-4">
            {NETWORKS.map((n) => (
              <div key={n} className="rounded-xl border border-line bg-panel-2/30 p-3">
                <PostPreview network={n} text={texts[n]} comment={comments[n]} link={links[n]} media={media[n === 'tiktok' ? 'reel' : 'feed']} compact />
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
        <div className="flex min-h-0 items-center justify-center bg-[#0a0c11] p-3">
          {/*
            A fixed stage, as wide as the widest format available (4:5 when there is a feed version),
            so switching formats never resizes the modal; each video keeps its own shape inside it.
          */}
          <div className="grid grid-cols-[minmax(0,1fr)] place-items-center" style={{ width: `calc(${STAGE_H} * ${feed ? 0.8 : 0.5625})`, maxWidth: '100%', aspectRatio: feed ? '4 / 5' : '9 / 16' }}>
          <video
            ref={ref}
            key={shown.url}
            src={shown.url}
            className="h-full max-w-full rounded-lg bg-black object-contain"
            style={{ aspectRatio: isFeed ? '4 / 5' : '9 / 16' }}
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

/** Height of the players in the card: as tall as the window allows, so the section stays in view. */
const CARD_H = 'clamp(300px, calc(100vh - 500px), 560px)';

/**
 * Step 1: the render to check, 9:16 and 4:5 side by side, and «Enviar al panel», which sends both
 * formats to the team admin (it keeps every version). Without the 4:5 it cannot be uploaded. If the
 * upload fails, the message shows under the button to retry. Uploading does not finish the episode: step 4 does.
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
  const [progress, setProgress] = useState<{ sent: number; total: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<number | null>(null);
  const reelPlayer = useRef<HTMLVideoElement>(null);
  const feedPlayer = useRef<HTMLVideoElement>(null);
  /** The large view: which format and from where; its 9:16 / 4:5 switch can change the format. */
  const [large, setLarge] = useState<{ at: number; feed: boolean } | null>(null);
  // Opens the large view where the small player was, and the small one picks up where it left off.
  const openLarge = (isFeed: boolean) => {
    const v = (isFeed ? feedPlayer : reelPlayer).current;
    setLarge({ at: v?.currentTime ?? 0, feed: isFeed });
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
      ? 'Este episodio no se envía a ningún panel: los videos están en su carpeta.'
      : info?.error
        ? `No se pudo consultar el panel de administración: ${info.error}`
        : info && !info.storage
          ? 'El panel de administración todavía no tiene configurado el almacenamiento de videos.'
          : null;

  return (
    <Card className="overflow-hidden">
      <div className="flex items-center gap-3 px-4 pb-3 pt-4">
        <StepBadge n={1} done={ready} />
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1">
            <h3 className="text-[15px] font-semibold text-ink">Video final</h3>
            <InfoTip label="Qué pasa al enviar el video">
              Envía el render al panel en sus dos formatos: 9:16 para Reels y TikTok y 4:5 para los feeds. Después vienen los textos y las miniaturas; el episodio se
              termina recién al marcarlo como entregado (paso 4).
            </InfoTip>
          </div>
          <p className="text-[12px] text-mute">{sendsToPanel(episode) ? 'Revisa los dos formatos y envíalos al panel.' : 'Revisa los dos formatos.'}</p>
        </div>
        <Tooltip content="Abrir la carpeta del episodio">
          <Button size="sm" variant="ghost" icon={<FolderOpen className="size-3.5" />} onClick={() => api.openPath(episode.dir)} aria-label="Abrir carpeta" />
        </Tooltip>
      </div>

      {/*
        Both formats at once, at the same height: the columns split the width 45:64, which is the
        ratio of a 9:16 and a 4:5 of equal height, so each shrinks with the card and keeps its shape.
      */}
      <div className="border-y border-line bg-[#0a0c11] px-4 py-4">
        <div className="mx-auto grid grid-cols-[45fr_64fr] gap-4" style={{ maxWidth: `calc(${CARD_H} * 1.3625 + 1rem)` }}>
          <FormatPlayer label="9:16" use="Reels y TikTok" ratio="9 / 16" clip={video} player={reelPlayer} onLarge={() => openLarge(false)} />
          <FormatPlayer label="4:5" use="Feed" ratio="4 / 5" clip={feed} player={feedPlayer} onLarge={() => openLarge(true)} />
        </div>
      </div>

      {large !== null && (
        <VideoLightbox
          video={video}
          feed={feed}
          isFeed={large.feed && Boolean(feed)}
          onFeed={(f) => setLarge((l) => (l ? { ...l, feed: f } : l))}
          startAt={large.at}
          onClose={(at) => {
            const p = (large.feed ? feedPlayer : reelPlayer).current;
            setLarge(null);
            if (p) p.currentTime = at;
          }}
        />
      )}

      {/* The send bar, the same in the three sections: status on the left, «Enviar al panel» on the right. */}
      <SendBar
        className="px-4 py-3"
        progress={uploading ? pct : undefined}
        status={
          blocked ? (
            <span className="flex items-start gap-1.5 text-faint">
              <Lock className="mt-px size-3.5 shrink-0" /> {blocked}
            </span>
          ) : offline ? (
            <span className="text-faint">{offline}</span>
          ) : error ? (
            <span className="selectable text-bad" role="alert">
              No se pudo enviar el video final: {error}
            </span>
          ) : done !== null ? (
            <span className="flex items-start gap-1.5 text-ok">
              <CheckCircle2 className="mt-px size-3.5 shrink-0" /> En el panel como versión {done}. Sigue con los textos (paso 2).
            </span>
          ) : uploading ? (
            <span className="text-mute">Enviando el 9:16 y el 4:5 al panel…</span>
          ) : (
            <span className={cx('flex items-start gap-1.5', same ? 'text-ok' : 'text-faint')}>
              {same && <CheckCircle2 className="mt-px size-3.5 shrink-0" />}
              {same
                ? `En el panel como versión ${same.version}.`
                : latest
                  ? `Última versión en el panel: v${latest.version} · ${latest.formats.map((f) => FORMAT_LABEL[f]).join(' + ')} · ${shortDate(latest.createdAt)}`
                  : 'Aún no se envió ningún video final de este episodio.'}
            </span>
          )
        }
      >
        <SendToPanelButton
          sent={ready}
          sending={uploading}
          percent={progress?.total ? pct : undefined}
          disabled={Boolean(blocked) || Boolean(offline)}
          onClick={() => void upload()}
        />
      </SendBar>
    </Card>
  );
}

/** One format of the final video in the delivery card: what it is for, the player and its file. */
function FormatPlayer({
  label,
  use,
  ratio,
  clip,
  player,
  onLarge,
}: {
  label: string;
  use: string;
  ratio: string;
  clip: { file: string; url: string } | null | undefined;
  player: RefObject<HTMLVideoElement | null>;
  onLarge: () => void;
}) {
  return (
    <figure className="min-w-0 space-y-2">
      <p className="flex items-baseline gap-1.5 text-[12px]">
        <span className="font-semibold text-ink">{label}</span>
        <span className="truncate text-mute">{use}</span>
      </p>
      <div className="group relative w-full" style={{ aspectRatio: ratio }}>
        {clip ? (
          <>
            <video
              ref={player}
              key={clip.url}
              src={clip.url}
              className="absolute inset-0 size-full rounded-lg bg-black object-contain"
              controls
              controlsList="noremoteplayback"
              disablePictureInPicture
              onDoubleClick={onLarge}
              aria-label={`Video final ${label}`}
            />
            <Tooltip content="Ver en grande (o doble clic en el video)" className="absolute right-2 top-2">
              <button
                type="button"
                className="no-drag grid size-8 place-items-center rounded-lg bg-black/60 text-white opacity-80 backdrop-blur-sm transition-opacity hover:bg-black/80 hover:opacity-100 focus-visible:opacity-100 group-hover:opacity-100"
                onClick={onLarge}
                aria-label={`Ver el ${label} en grande`}
              >
                <Maximize2 className="size-4" />
              </button>
            </Tooltip>
          </>
        ) : (
          <div className="absolute inset-0 grid place-items-center rounded-lg border border-dashed border-line-2 p-3 text-center text-[12px] text-faint">
            Aún no hay video {label}: renderízalo en el paso anterior.
          </div>
        )}
      </div>
      <figcaption className="truncate font-mono text-[11px] text-faint" title={clip?.file}>
        {clip?.file ?? 'Sin render'}
      </figcaption>
    </figure>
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
function DeliverCard({ episode, items, onSent }: { episode: EpisodeState; items: { label: string; done: boolean }[]; onSent: () => void }) {
  const [busy, setBusy] = useState(false);
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);
  const sendAll = async () => {
    setSendError(null);
    setSending(true);
    try {
      await api.sendAll(episode.id);
      onSent();
    } catch (err) {
      setSendError(String((err as Error).message ?? err).replace(/^.*?Error: /, ''));
    } finally {
      setSending(false);
    }
  };
  const [error, setError] = useState<string | null>(null);
  const panel = sendsToPanel(episode);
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
  const [exporting, setExporting] = useState(false);
  const [exported, setExported] = useState<{ text: string; bad?: boolean } | null>(null);
  const exportZip = async () => {
    setExported(null);
    setExporting(true);
    try {
      const r = await api.exportProject(episode.id);
      if (r) setExported({ text: `Guardado en ${r.file}.${r.missing.length ? ` Le falta: ${r.missing.join(', ')}.` : ' Está completo.'}` });
    } catch (err) {
      setExported({ text: `No se pudo exportar: ${String((err as Error).message ?? err).replace(/^.*?Error: /, '')}`, bad: true });
    } finally {
      setExporting(false);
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
                ? `Entregado el ${shortDate(delivered.at)}.${panel ? ' En el panel está Terminado y entra en la cola de publicación.' : ''}`
                : !panel ? 'Cuando el video, los textos y las miniaturas estén listos, márcalo como entregado: pasa a Terminado.' : 'Cuando el video, los textos y las miniaturas estén en el panel, márcalo como entregado: pasa a Terminado y entra en la cola de publicación.'}
            </p>
          </div>
        </div>
        {!delivered && (
          <div className="flex flex-wrap gap-2">
            {sendsToPanel(episode) && !ready && (
              <Button size="lg" icon={<CloudUpload className="size-4" />} loading={sending} onClick={() => void sendAll()}>
                Enviar todo al panel
              </Button>
            )}
            <Button variant="primary" size="lg" icon={<PackageCheck className="size-4" />} disabled={!ready || sending} loading={busy} onClick={() => void deliver()}>
              Marcar como entregado
            </Button>
          </div>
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
      {sendError && !sending && (
        <p className="selectable mt-3 text-[12px] leading-snug text-bad" role="alert">
          No se pudo enviar todo: {sendError}
        </p>
      )}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
        <p className={cx('selectable min-w-0 flex-1 break-words text-[12px] leading-snug', exported?.bad ? 'text-bad' : 'text-mute')} role={exported?.bad ? 'alert' : 'status'}>
          {exported?.text ?? 'También puedes guardar el proyecto en un ZIP (guion, videos, textos y miniaturas)' + (panel ? ' y subirlo en el panel: Producción de redes → Importar.' : '.')}
        </p>
        <Button icon={<FileArchive className="size-4" />} loading={exporting} onClick={() => void exportZip()}>
          Exportar ZIP
        </Button>
      </div>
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
  const team = sendsToPanel(episode);
  const [own] = useLive(() => api.brand(), [], episode.id);
  const name = own?.brand?.name || 'Tu marca';

  // 1 · This render is in the panel, as the current version, in 9:16 and 4:5.
  const current = versionsOf(info?.videos ?? []).find((v) => v.isCurrent);
  const videoReady = team
    ? Boolean(video && info && uploadedAs(video, info.videos) && current?.formats.includes('9x16') && current.formats.includes('4x5'))
    : Boolean(video && feed);
  // 2 · Every network has its text, and the panel has these texts.
  const textsReady = Boolean(copy) && (team ? sync.sent : true);
  // 3 · Both miniaturas, uploaded as they are now.
  const made = (covers?.items ?? []).filter((i) => i.complete);
  // With the panel: its cover is one of the miniaturas as it is now (the other variations need not go). Without: one is made.
  const coversReady = made.length > 0 && (team ? coverInPanel(made) : true);
  // The post shows the panel's cover (the last one sent), or else the first one made.
  const shown = made.find((i) => i.current) ?? made[0];

  const items = [
    { label: 'Video final 9:16 y 4:5', done: videoReady },
    { label: 'Textos de las redes', done: textsReady },
    { label: 'Miniaturas 9:16 y 4:5', done: coversReady },
  ];

  return (
    <div className="@container space-y-5">
      <DeliveryChecklist
        items={[
          { label: 'Video final', done: videoReady, hint: team ? 'Envía el render al panel en 9:16 y 4:5 (paso 1).' : 'El render en 9:16 y 4:5 (paso 1).' },
          { label: 'Textos', done: textsReady, hint: `Claude escribe un post por red${team ? '; envíalos al panel con «Enviar al panel»' : ''} (paso 2).` },
          { label: 'Miniaturas', done: coversReady, hint: `La portada en 9:16 y 4:5${team ? '; el panel la usa al publicar en Instagram y Facebook' : ''} (paso 3).` },
          { label: 'Entregado', done: Boolean(episode.delivered), hint: `Con las tres listas, márcalo como entregado: pasa a Terminado${team ? ' y entra en la cola de publicación' : ''} (paso 4).` },
        ]}
      />

      <VideoDeliveryCard episode={episode} ready={videoReady} video={video} feed={feed} info={info} reload={reload} />

      {(() => {
        const step = (
          <AdTextStep
            episode={episode}
            copy={copy}
            texts={texts}
            comments={comments}
            sync={sync}
            locked={videoReady ? null : team ? 'Primero envía el video final al panel en 9:16 y 4:5 (paso 1).' : 'Primero termina el video final en 9:16 y 4:5 (paso 1).'}
            media={{
              reel: { image: shown?.files['9x16']?.url, video: video?.url },
              feed: { image: shown?.files['4x5']?.url, video: (feed ?? video)?.url },
            }}
          />
        );
        return team ? step : <PostAccount value={{ name, handle: name.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '') }}>{step}</PostAccount>;
      })()}

      <CoversCard episode={episode} step={3} locked={copy ? null : 'Primero escribe los textos de las redes (paso 2): la miniatura parte de ellos.'} />

      <DeliverCard episode={episode} items={items} onSent={reload} />
    </div>
  );
}
