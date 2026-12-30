// A post as each network shows it in its feed (dark mode): who posts, the text cut where the network
// puts «más», the media and the actions. The phone width is fixed, so the cut falls in the same place
// for everyone, whatever their screen.
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { Bookmark, Ellipsis, Globe, Heart, MessageCircle, MessageCircleMore, Music2, Play, Repeat2, Send, Share2, ThumbsUp } from 'lucide-react';
import type { Network } from '@shared/adCopy';
import { cx } from './ui';

/** The account that publishes: the team's, unless the episode is of one's own playbook. */
export const PostAccount = createContext({ name: 'Robles.AI', handle: 'robles.ai' });

export type PostMedia = { image?: string; video?: string };

/** Hashtags, mentions and links in the network's link color. */
function Rich({ text, accent }: { text: string; accent: string }) {
  const parts = text.split(/(#[\p{L}\p{N}_]+|@[\w.]+|https?:\/\/\S+)/u);
  return (
    <>
      {parts.map((p, i) =>
        i % 2 ? (
          <span key={i} className={cx(accent, 'break-all')}>
            {p}
          </span>
        ) : (
          p
        ),
      )}
    </>
  );
}

/**
 * The text cut to `lines` lines with the network's «más» on the last one, as the feed shows it before
 * a tap; «más» opens the whole text and «menos» closes it.
 */
function Clamped({ lines, more, fade, children, className }: { lines: number; more: string; fade: string; children: ReactNode; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [cut, setCut] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || open) return;
    const check = () => setCut(el.scrollHeight > el.clientHeight + 1);
    check();
    const ro = new ResizeObserver(check);
    ro.observe(el);
    return () => ro.disconnect();
  }, [children, open]);
  return (
    <div className={cx('relative', className)}>
      <div ref={ref} className="selectable whitespace-pre-wrap break-words" style={open ? undefined : { display: '-webkit-box', WebkitBoxOrient: 'vertical', WebkitLineClamp: lines, overflow: 'hidden' }}>
        {children}
      </div>
      {cut && !open && (
        <button type="button" className={cx('no-drag absolute bottom-0 right-0 pl-6', fade)} onClick={() => setOpen(true)}>
          {more}
        </button>
      )}
      {open && (
        <button type="button" className="no-drag mt-1 opacity-70 hover:opacity-100" onClick={() => setOpen(false)}>
          menos
        </button>
      )}
    </div>
  );
}

/** The video's cover (the miniatura, or its first frame) with a play glyph, as the feed shows it. */
function Media({ media, ratio, play = true }: { media: PostMedia; ratio: string; play?: boolean }) {
  return (
    <div className="relative w-full overflow-hidden bg-[#111]" style={{ aspectRatio: ratio }}>
      {media.image ? (
        <img src={media.image} alt="" className="absolute inset-0 size-full object-cover" />
      ) : media.video ? (
        <video src={`${media.video}#t=0.1`} preload="metadata" muted className="absolute inset-0 size-full object-cover" aria-hidden="true" />
      ) : null}
      {play && (
        <span className="absolute left-1/2 top-1/2 grid size-11 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-black/45 text-white" aria-hidden="true">
          <Play className="size-5 translate-x-px fill-current" />
        </span>
      )}
    </div>
  );
}

function Avatar({ size = 'size-8' }: { size?: string }) {
  const { name } = useContext(PostAccount);
  return (
    <span className={cx('brand-gradient grid shrink-0 place-items-center rounded-full text-[12px] font-bold text-white', size)} aria-hidden="true">
      {name[0]}
    </span>
  );
}

/** The first comment, under the post, as the page's own reply. */
function FirstComment({ text, bubble, accent }: { text: string; bubble: string; accent: string }) {
  const account = useContext(PostAccount);
  return (
    <div className="flex items-start gap-2 px-3 pb-3">
      <Avatar size="size-7" />
      <div className={cx('min-w-0 rounded-2xl px-3 py-2', bubble)}>
        <p className="text-[12px] font-semibold">{account.name}</p>
        <p className="selectable whitespace-pre-wrap break-words text-[12.5px] leading-snug">
          <Rich text={text} accent={accent} />
        </p>
      </div>
    </div>
  );
}

const frame = 'mx-auto w-full max-w-[360px] overflow-hidden rounded-2xl border border-white/10 text-[13px] leading-snug shadow-xl';

/** The post of one network, as it reads in that network's feed. */
export function PostMockup({ network, text, comment, media }: { network: Network; text: string; comment?: string; media: PostMedia }) {
  const account = useContext(PostAccount);
  if (network === 'instagram')
    return (
      <div className={cx(frame, 'bg-black text-[#f5f5f5]')}>
        <div className="flex items-center gap-2.5 px-3 py-2.5">
          <Avatar />
          <p className="flex-1 text-[13px] font-semibold">{account.handle}</p>
          <Ellipsis className="size-4" aria-hidden="true" />
        </div>
        <Media media={media} ratio="4 / 5" />
        <div className="flex items-center gap-4 px-3 pb-1 pt-2.5" aria-hidden="true">
          <Heart className="size-[22px]" />
          <MessageCircle className="size-[22px] -scale-x-100" />
          <Send className="size-[22px]" />
          <Bookmark className="ml-auto size-[22px]" />
        </div>
        <Clamped className="px-3 pb-3" lines={2} more="más" fade="bg-gradient-to-r from-transparent via-black to-black text-[#a8a8a8]">
          <span className="font-semibold">{account.handle}</span> <Rich text={text} accent="text-[#e0f1ff]" />
        </Clamped>
      </div>
    );

  if (network === 'tiktok')
    return (
      <div className={cx(frame, 'max-w-[300px] bg-black text-white')}>
        <div className="relative">
          <Media media={media} ratio="9 / 16" play={false} />
          <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-transparent" />
          <div className="absolute bottom-24 right-2 flex flex-col items-center gap-4 text-[10px] font-semibold" aria-hidden="true">
            <Avatar size="size-9" />
            <Heart className="size-7 fill-current" />
            <MessageCircleMore className="size-7 fill-current" />
            <Bookmark className="size-7 fill-current" />
            <Share2 className="size-7" />
          </div>
          <div className="absolute inset-x-3 bottom-3 pr-12">
            <p className="text-[14px] font-semibold">{account.handle}</p>
            <Clamped className="mt-1 text-[13px]" lines={2} more="más" fade="bg-gradient-to-r from-transparent via-black/90 to-black/90 font-semibold">
              <Rich text={text} accent="font-semibold" />
            </Clamped>
            <p className="mt-2 flex items-center gap-1.5 text-[12px]" aria-hidden="true">
              <Music2 className="size-3.5" /> sonido original · {account.name}
            </p>
          </div>
        </div>
      </div>
    );

  if (network === 'facebook')
    return (
      <div className={cx(frame, 'bg-[#242526] text-[#e4e6eb]')}>
        <div className="flex items-center gap-2.5 px-3 pt-3">
          <Avatar size="size-9" />
          <div className="flex-1">
            <p className="text-[13.5px] font-semibold">{account.name}</p>
            <p className="flex items-center gap-1 text-[11.5px] text-[#b0b3b8]">
              Ahora · <Globe className="size-3" aria-hidden="true" />
            </p>
          </div>
          <Ellipsis className="size-5 text-[#b0b3b8]" aria-hidden="true" />
        </div>
        <Clamped className="px-3 py-2.5 text-[14px]" lines={5} more="Ver más" fade="bg-gradient-to-r from-transparent via-[#242526] to-[#242526] font-semibold">
          <Rich text={text} accent="text-[#4599ff]" />
        </Clamped>
        <Media media={media} ratio="4 / 5" />
        <div className="mx-3 grid grid-cols-3 border-y border-white/10 py-1.5 text-[12.5px] font-semibold text-[#b0b3b8]" aria-hidden="true">
          <span className="flex items-center justify-center gap-1.5"><ThumbsUp className="size-4" /> Me gusta</span>
          <span className="flex items-center justify-center gap-1.5"><MessageCircle className="size-4" /> Comentar</span>
          <span className="flex items-center justify-center gap-1.5"><Share2 className="size-4" /> Compartir</span>
        </div>
        <div className="pt-3">{comment ? <FirstComment text={comment} bubble="bg-[#3a3b3c]" accent="text-[#4599ff]" /> : null}</div>
      </div>
    );

  return (
    <div className={cx(frame, 'bg-[#1b1f23] text-[#e9e9e9]')}>
      <div className="flex items-start gap-2.5 px-3 pt-3">
        <Avatar size="size-10 rounded-md" />
        <div className="flex-1">
          <p className="text-[13.5px] font-semibold">{account.name}</p>
          <p className="text-[11.5px] text-[#a0a0a0]">Empresa</p>
          <p className="flex items-center gap-1 text-[11.5px] text-[#a0a0a0]">
            Ahora · <Globe className="size-3" aria-hidden="true" />
          </p>
        </div>
        <Ellipsis className="size-5 text-[#a0a0a0]" aria-hidden="true" />
      </div>
      <Clamped className="px-3 py-2.5 text-[13.5px]" lines={3} more="…más" fade="bg-gradient-to-r from-transparent via-[#1b1f23] to-[#1b1f23] text-[#a0a0a0]">
        <Rich text={text} accent="font-semibold text-[#71b7fb]" />
      </Clamped>
      <Media media={media} ratio="4 / 5" />
      <div className="mx-3 grid grid-cols-4 border-y border-white/10 py-1.5 text-[11.5px] font-semibold text-[#a0a0a0]" aria-hidden="true">
        <span className="flex flex-col items-center gap-0.5"><ThumbsUp className="size-4" /> Recomendar</span>
        <span className="flex flex-col items-center gap-0.5"><MessageCircle className="size-4" /> Comentar</span>
        <span className="flex flex-col items-center gap-0.5"><Repeat2 className="size-4" /> Compartir</span>
        <span className="flex flex-col items-center gap-0.5"><Send className="size-4" /> Enviar</span>
      </div>
      <div className="pt-3">{comment ? <FirstComment text={comment} bubble="bg-[#2a2f34]" accent="font-semibold text-[#71b7fb]" /> : null}</div>
    </div>
  );
}
