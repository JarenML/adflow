// Entrega, in two numbered steps: 1) the ad texts Claude writes, one per network (sent on their own to
// the team's panel, which publishes each with the video in its network), 2) «Subir video final», unlocked once there is a text (it makes
// the episode Terminado and puts it in the panel's publishing queue). Publicado is marked by the team
// in the panel (robles.ai), not here.
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { AlertTriangle, Check, CheckCircle2, CloudUpload, Copy, FolderOpen, Link2, Lock, MessageCircle, RotateCcw, Wand2 } from 'lucide-react';
import type { EpisodeState } from '@shared/types';
import { FORMAT_LABEL, uploadedAs, versionsOf, type FinalVideoUploads } from '@shared/finalVideo';
import { api, useLive } from '../lib/api';
import { Button, Card, cx, TeamStatusPill } from '../components/ui';
import { toTeamStatus } from '@shared/progress';
import { adCopySections as sections, composeCaptions, composeComments, hashtagsOf, NETWORK_INFO, NETWORKS, type Captions, type Network } from '@shared/adCopy';
import { SocialIcon } from '../components/SocialIcon';

const shortDate = (iso: string) => new Date(iso).toLocaleString('es-PE', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

/** One numbered step of Entrega: its number (or a check when done), title, purpose and content. */
function StepCard({
  n,
  title,
  purpose,
  done,
  locked,
  right,
  children,
}: {
  n: number;
  title: string;
  purpose: string;
  done?: boolean;
  locked?: boolean;
  right?: ReactNode;
  children: ReactNode;
}) {
  return (
    <Card className={cx('p-5', locked && 'opacity-60')}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 flex-1 items-start gap-3">
          <span
            className={cx(
              'grid size-7 shrink-0 place-items-center rounded-full text-[12.5px] font-semibold',
              done ? 'bg-ok/15 text-ok' : locked ? 'bg-panel-2 text-faint' : 'brand-gradient text-white',
            )}
            aria-hidden="true"
          >
            {done ? <Check className="size-4" /> : locked ? <Lock className="size-3.5" /> : n}
          </span>
          <div className="min-w-0">
            <h3 className="text-[15px] font-semibold text-ink">{title}</h3>
            <p className="mt-0.5 text-[12.5px] leading-relaxed text-mute">{purpose}</p>
          </div>
        </div>
        {right && <div className="flex shrink-0 items-center gap-2">{right}</div>}
      </div>
      <div className="mt-4">{children}</div>
    </Card>
  );
}

/** A «Copiar» button that says «Copiado» for a moment. */
function CopyButton({ value, label = 'Copiar' }: { value: string; label?: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      className="no-drag flex shrink-0 items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] text-mute hover:bg-panel-2 hover:text-ink"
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

/** The post as it goes out in one network: its logo, limit, text, hashtags and (LinkedIn, Facebook) first comment. */
function NetworkCaption({ network, text, comment }: { network: Network; text: string | undefined; comment: string | undefined }) {
  const info = NETWORK_INFO[network];
  const { body, tags } = splitHashtags(text ?? '');
  const over = (text?.length ?? 0) > info.max;
  return (
    <div className={cx('flex min-w-0 flex-col rounded-xl border bg-panel-2/40 p-3.5', over ? 'border-bad/50' : 'border-line')}>
      <div className="mb-2 flex items-center gap-2.5">
        <SocialIcon network={network} />
        <div className="min-w-0 flex-1">
          <p className="text-[13px] font-semibold text-ink">{info.label}</p>
          <p className={cx('text-[11px] tabular-nums', over ? 'font-semibold text-bad' : 'text-faint')}>
            {(text?.length ?? 0).toLocaleString('es-PE')} / {info.max.toLocaleString('es-PE')} · {info.link === 'comment' ? 'enlace en el 1.er comentario' : 'enlace en el perfil'}
          </p>
        </div>
        {text && <CopyButton value={text} />}
      </div>
      {text ? (
        <>
          <p className="selectable whitespace-pre-wrap break-words text-[13px] leading-relaxed text-ink">{body}</p>
          {tags.length > 0 && (
            <div className="mt-2.5 flex flex-wrap gap-1.5">
              {tags.map((t, i) => (
                <span key={`${t}-${i}`} className="rounded-full bg-brand/10 px-2 py-0.5 text-[11.5px] text-[#b6a5ff]">
                  {t}
                </span>
              ))}
            </div>
          )}
          {info.link === 'comment' && (
            <div className="mt-3 rounded-lg border border-line bg-panel px-3 py-2">
              <div className="flex items-center justify-between gap-2">
                <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-faint">
                  <MessageCircle className="size-3.5" aria-hidden="true" /> Primer comentario
                </p>
                {comment && <CopyButton value={comment} />}
              </div>
              <p className="selectable mt-1 whitespace-pre-wrap break-all text-[12px] leading-relaxed text-mute">{comment || 'Sin comentario: pide otra versión para que lleve el enlace.'}</p>
            </div>
          )}
        </>
      ) : (
        <p className="text-[12px] text-faint">Sin texto para esta red. Pídelo en el chat o genera otra versión.</p>
      )}
    </div>
  );
}

/**
 * Whether the panel has these texts: robles.ai publishes each with the video in its network. A new
 * version is sent on its own; the button sends it again (e.g. after an error).
 */
function CaptionSync({ episode, texts, comments }: { episode: EpisodeState; texts: Captions; comments: Captions }) {
  const [sending, setSending] = useState(false);
  const c = episode.caption;
  const current = Boolean(c) && JSON.stringify(c!.texts) === JSON.stringify(texts) && JSON.stringify(c!.comments ?? {}) === JSON.stringify(comments);
  if (!episode.source) return null;
  const send = async () => {
    setSending(true);
    try {
      await api.act(episode.id, { step: 'publish', type: 'sendCaption' });
    } finally {
      setSending(false);
    }
  };
  const state =
    current && c?.sentAt
      ? { tone: 'text-ok', text: `Textos enviados al panel · ${shortDate(c.sentAt)}` }
      : current && c?.pending
        ? { tone: 'text-warn', text: c.pending }
        : current && c?.queued
          ? { tone: 'text-faint', text: 'Sin conexión: los textos se enviarán al panel al reconectar.' }
          : current && c?.error
            ? { tone: 'text-bad', text: `No se pudieron enviar al panel: ${c.error}` }
            : { tone: 'text-faint', text: 'Estos textos todavía no están en el panel.' };
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line bg-panel-2 px-3.5 py-2.5">
      <p className={cx('min-w-0 flex-1 text-[12px] leading-snug', state.tone)} role={current && c?.error ? 'alert' : undefined}>
        {current && c?.sentAt ? <CheckCircle2 className="mr-1 inline size-3.5 align-[-2px]" /> : current && (c?.error || c?.pending) ? <AlertTriangle className="mr-1 inline size-3.5 align-[-2px]" /> : null}
        {state.text}
        <span className="mt-0.5 block text-[11.5px] text-faint">El panel publica cada texto con el video en su red y, en LinkedIn y Facebook, deja el enlace como primer comentario.</span>
      </p>
      <Button size="sm" variant="ghost" icon={<CloudUpload className="size-3.5" />} disabled={sending} onClick={() => void send()}>
        {sending ? 'Enviando…' : current && c?.sentAt ? 'Enviar de nuevo' : 'Enviar al panel'}
      </Button>
    </div>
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

/** Step 1: Claude writes the headline and one post per network; AdFlow puts the links; changes go in the side chat. */
function AdTextStep({ episode, copy }: { episode: EpisodeState; copy: string | null | undefined }) {
  const ad = useMemo(() => sections(copy ?? ''), [copy]);
  const texts = useMemo(() => composeCaptions(copy ?? ''), [copy]);
  const comments = useMemo(() => composeComments(copy ?? ''), [copy]);
  const links = useMemo(() => linksOf(ad['enlaces']), [ad]);
  const working = episode.steps.publish.status === 'working';
  const write = () => api.act(episode.id, { step: 'publish', type: 'adCopy' });
  return (
    <StepCard
      n={1}
      title="Texto del anuncio"
      purpose="Claude escribe un post para cada red, pensado para cómo esa red da alcance: gancho en la primera línea, hashtags precisos y el enlace donde no le quita alcance. Se envían solos al panel."
      done={Boolean(copy)}
      right={
        copy ? (
          <Button size="sm" icon={<RotateCcw className="size-3.5" />} disabled={working} onClick={write}>
            Otra versión
          </Button>
        ) : undefined
      }
    >
      {!copy ? (
        working ? (
          <div className="space-y-2.5" aria-busy="true">
            <p className="text-[12.5px] text-mute">Claude está escribiendo los textos…</p>
            {[0, 1].map((i) => (
              <div key={i} className="shimmer h-16 rounded-xl" />
            ))}
          </div>
        ) : (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              {NETWORKS.map((n) => (
                <span key={n} className="flex items-center gap-1.5 rounded-full border border-line px-2 py-1 text-[11.5px] text-mute">
                  <SocialIcon network={n} size="sm" />
                  {NETWORK_INFO[n].label}
                </span>
              ))}
            </div>
            <Button variant="primary" size="lg" icon={<Wand2 className="size-4" />} onClick={write}>
              Escribir texto del anuncio
            </Button>
          </div>
        )
      ) : (
        <div className="space-y-3">
          {/* Shared: the headline, and the robles.ai link of each network (AdFlow builds them). */}
          <div className="rounded-xl border border-line bg-panel-2/40 p-3.5">
            {ad['titular'] && (
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-faint">Titular</p>
                  <p className="selectable mt-0.5 text-[15px] font-semibold leading-snug text-ink">{ad['titular']}</p>
                </div>
                <CopyButton value={ad['titular']} />
              </div>
            )}
            {Object.keys(links).length > 0 && (
              <div className={cx('space-y-1.5', ad['titular'] && 'mt-3 border-t border-line pt-3')}>
                <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-faint">
                  <Link2 className="size-3.5" aria-hidden="true" /> Enlaces a robles.ai (con el seguimiento de cada red)
                </p>
                {NETWORKS.filter((n) => links[n]).map((n) => (
                  <div key={n} className="flex items-center gap-2">
                    <SocialIcon network={n} size="sm" />
                    <p className="selectable min-w-0 flex-1 truncate font-mono text-[11px] text-mute" title={links[n]}>
                      {links[n]}
                    </p>
                    <CopyButton value={links[n]!} />
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* One post per network, as it goes out. */}
          <div className="grid gap-3 xl:grid-cols-2">
            {NETWORKS.map((n) => (
              <NetworkCaption key={n} network={n} text={texts[n]} comment={comments[n]} />
            ))}
          </div>

          <CaptionSync episode={episode} texts={texts} comments={comments} />
          <p className="text-[11.5px] text-faint">¿Quieres cambiar algo? Pídeselo a Claude en el chat de la derecha (por ejemplo: «el gancho de TikTok más directo»).</p>
        </div>
      )}
    </StepCard>
  );
}

/**
 * Step 2, «Subir video final»: sends the newest render to the team admin, which keeps every version.
 * Locked until there is an ad text. If it fails, the message shows under the button to retry.
 */
function UploadStep({
  episode,
  hasCopy,
  video,
  feed,
}: {
  episode: EpisodeState;
  hasCopy: boolean;
  video: { file: string; size: number } | null | undefined;
  feed: { file: string } | null | undefined;
}) {
  const [info, reload] = useLive<FinalVideoUploads>(() => api.finalVideoUploads(episode.id), [episode.id], episode.id);
  const [progress, setProgress] = useState<{ sent: number; total: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<number | null>(null);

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
  const blocked = !hasCopy
    ? 'Primero escribe el texto del anuncio (paso 1).'
    : !video
      ? 'Aún no hay video final (.mp4) en la carpeta del episodio: renderízalo en el paso anterior.'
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
    <StepCard
      n={2}
      title="Subir video final"
      purpose={`Sube el render al panel${feed ? ' (9:16 para Reels y TikTok, 4:5 para los feeds)' : ''}. El episodio pasa a Terminado y entra en la cola de publicación del panel.`}
      done={delivered}
      locked={!hasCopy}
    >
      <div className="space-y-2.5">
        <Button
          variant={hasCopy ? 'primary' : 'secondary'}
          size="lg"
          icon={<CloudUpload className="size-4" />}
          disabled={Boolean(blocked) || Boolean(offline) || uploading}
          onClick={() => void upload()}
        >
          {uploading ? `Subiendo… ${pct} %` : same ? 'Subir de nuevo' : feed ? 'Subir video final (9:16 + 4:5)' : 'Subir video final'}
        </Button>
        {uploading && (
          <div className="h-1.5 max-w-md overflow-hidden rounded-full bg-panel-2" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
            <div className="h-full bg-brand transition-[width]" style={{ width: `${pct}%` }} />
          </div>
        )}
        {blocked ? (
          <p className="text-[12px] text-faint">{blocked}</p>
        ) : offline ? (
          <p className="text-[12px] text-faint">{offline}</p>
        ) : error ? (
          <p className="text-[12px] leading-snug text-bad" role="alert">
            No se pudo subir el video final: {error}
          </p>
        ) : done !== null ? (
          <p className="text-[12px] text-ok">Video final subido como versión {done}. El episodio ya está en la cola de publicación del panel.</p>
        ) : !uploading ? (
          <p className="text-[12px] leading-snug text-faint">
            {same
              ? `Este render ya está en el panel como versión ${same.version}.`
              : latest
                ? `Última versión subida: v${latest.version} · ${latest.formats.map((f) => FORMAT_LABEL[f]).join(' + ')} · ${shortDate(latest.createdAt)}`
                : 'Aún no se subió ningún video final de este episodio.'}
          </p>
        ) : null}
      </div>
    </StepCard>
  );
}

export function PublishStep({ episode }: { episode: EpisodeState }) {
  const [copy] = useLive(() => api.adCopy(episode.id), [episode.id], episode.id);
  const [video] = useLive(() => api.finalVideo(episode.id), [episode.id], episode.id);
  const [feed] = useLive(() => api.feedVideo(episode.id), [episode.id], episode.id);
  const [showFeed, setShowFeed] = useState(false);
  const shown = showFeed && feed ? feed : video;
  const isFeed = showFeed && Boolean(feed);
  // Publicado is marked by the team in the panel (robles.ai); here it is only shown.
  const pub = episode.publication;

  return (
    <div className="space-y-5">
      {/* What finishing Entrega means, and where the team status stands. */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-panel px-5 py-3">
        <p className="min-w-0 flex-1 text-[12.5px] leading-snug text-mute">
          Para terminar la entrega: <span className="text-ink">1 · escribe el texto del anuncio</span> y luego{' '}
          <span className="text-ink">2 · sube el video final</span>. El panel lo publica en las redes según su programación semanal.
        </p>
        <div className="flex items-center gap-2">
          <TeamStatusPill progress={toTeamStatus(episode)} />
          {pub && (
            <span className="text-[12px] text-faint">
              {pub.network} · {pub.date}
              {pub.by ? ` · ${pub.by}` : ''}
            </span>
          )}
        </div>
      </div>

      <div className="grid grid-cols-[minmax(200px,250px)_minmax(0,1fr)] items-start gap-5">
        {/* The render to check before delivering it: small enough to keep both steps in view. */}
        <Card className="overflow-hidden">
          {feed && (
            <div className="flex gap-1 border-b border-line p-1.5 text-[11.5px]">
              {[false, true].map((f) => (
                <button
                  key={String(f)}
                  className={cx('no-drag flex-1 rounded-md px-2 py-1', showFeed === f ? 'bg-panel-2 font-semibold text-ink' : 'text-mute hover:text-ink')}
                  onClick={() => setShowFeed(f)}
                >
                  {f ? '4:5 · feed' : '9:16 · Reels'}
                </button>
              ))}
            </div>
          )}
          <div className="grid place-items-center bg-[#0a0c11] p-2">
            {/* Height capped to the window (46vh); the width follows the format. */}
            <div className={cx('relative w-full', isFeed ? 'aspect-[4/5]' : 'aspect-[9/16]')} style={{ maxWidth: isFeed ? 'calc(46vh * 0.8)' : 'calc(46vh * 0.5625)' }}>
              {shown ? (
                <video key={shown.url} src={shown.url} className="absolute inset-0 size-full rounded-md object-cover" controls />
              ) : (
                <div className="absolute inset-0 grid place-items-center p-4 text-center text-[12px] text-faint">Aún no hay video final (.mp4) en la carpeta del episodio.</div>
              )}
            </div>
          </div>
          <div className="flex items-center justify-between gap-2 px-3 py-2">
            <span className="truncate text-[11px] text-faint" title={shown?.file}>
              {shown?.file ?? 'Sin render'}
            </span>
            <Button size="sm" variant="ghost" icon={<FolderOpen className="size-3.5" />} onClick={() => api.openPath(episode.dir)}>
              Carpeta
            </Button>
          </div>
        </Card>

        <div className="min-w-0 space-y-4">
          <AdTextStep episode={episode} copy={copy} />
          <UploadStep episode={episode} hasCopy={Boolean(copy)} video={video} feed={feed} />
        </div>
      </div>
    </div>
  );
}
