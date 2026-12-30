// Miniaturas (covers) of an episode, made in Entrega: Claude writes the copy and one image prompt per
// format (miniaturas/miniaturas.json), Codex draws them, AdFlow fits each to its exact size and the
// person uploads them to the team's panel, which uses the current one as the post's cover.
import { z } from 'zod';
import type { VideoFormat } from './finalVideo';

export const COVER_FORMATS: VideoFormat[] = ['9x16', '4x5'];
export const COVER_SIZE: Record<VideoFormat, { w: number; h: number }> = { '9x16': { w: 1080, h: 1920 }, '4x5': { w: 1080, h: 1350 } };
/** How Codex is asked to frame each format. */
export const COVER_SHAPE: Record<VideoFormat, string> = {
  '9x16': 'portrait 9:16, 1080x1920 or larger in that same shape',
  '4x5': 'portrait 4:5, 1080x1350 or larger in that same shape',
};

export const COVERS_DIR = 'miniaturas';
export const COVERS_PLAN = `${COVERS_DIR}/miniaturas.json`;
/** Codex's raw image, and the JPEG of each format the panel has as its current cover (the last one sent). */
export const COVER_FRAMES_DIR = `${COVERS_DIR}/cuadros`;
export const coverRaw = (f: VideoFormat) => `${COVERS_DIR}/miniatura-${f}.png`;
export const coverFile = (f: VideoFormat) => `${COVERS_DIR}/miniatura-${f}.jpg`;
/** Codex's miniatura fitted to its size. */
export const illustratedFile = (f: VideoFormat) => `${COVERS_DIR}/ilustrada/miniatura-${f}.jpg`;

/**
 * Three ways to make them, one miniatura each (owner's decision, Dec 2026): «ilustrada» (Codex draws a finished
 * poster), «intermedia» (Codex draws one scene without text, AdFlow sets the texts; see midCover.ts) and
 * «minimalista» (composed by AdFlow from the episode's own images; see minimalCover.ts).
 */
export type CoverStyle = 'ilustrada' | 'intermedia' | 'minimalista';
export const COVER_STYLES: CoverStyle[] = ['ilustrada', 'intermedia', 'minimalista'];
/**
 * A miniatura: one design in both formats, chosen and sent as a whole (never the 9:16 of one with the 4:5
 * of another). 'A' is the minimalist one; 'B' was its second variation, no longer made and only kept for
 * the episodes that already sent it to the panel.
 */
export type CoverVariant = 'ilustrada' | 'intermedia' | 'A' | 'B';
export const COVER_VARIANTS: CoverVariant[] = ['ilustrada', 'intermedia', 'A', 'B'];
export const COVER_VARIANT_LABEL: Record<CoverVariant, string> = { ilustrada: 'Ilustrada', intermedia: 'Intermedia', A: 'Minimalista', B: 'Minimalista B (anterior)' };
/** The miniatura each style makes. */
export const STYLE_VARIANT = { ilustrada: 'ilustrada', intermedia: 'intermedia', minimalista: 'A' } as const satisfies Record<CoverStyle, CoverVariant>;
export const variantStyle = (v: CoverVariant): CoverStyle => (v === 'A' || v === 'B' ? 'minimalista' : v);

/** One format of a miniatura on disk. */
export interface CoverCandidate {
  format: VideoFormat;
  variant: CoverVariant;
  file: string;
  url: string;
  /** Of the file's bytes: tells whether it changed since it was sent. */
  hash: string;
}

/** A miniatura with its two formats and where it stands with the panel. */
export interface CoverItem {
  variant: CoverVariant;
  files: Partial<Record<VideoFormat, CoverCandidate>>;
  /** Both formats are on disk: only then can it be sent. */
  complete: boolean;
  hash: string;
  sent?: CoverSent;
  /** new: never sent; changed: made again after it was sent; sent: the panel has it as it is now. */
  status: 'new' | 'changed' | 'sent';
  /** The panel's current cover (the last one sent). */
  current: boolean;
}

export interface CoverSent {
  version: number;
  at: string;
  hash: string;
}

/** What Claude writes: the copy (shown in AdFlow for review) and one prompt per format. */
export const coverPlanSchema = z.object({
  texto: z.object({
    gancho: z.string().min(1),
    destacado: z.array(z.string()).max(3).default([]),
    beneficios: z.array(z.string().min(1)).min(2).max(4),
    cierre: z.string().min(1),
  }),
  /** Images given to Codex: the episode's (relative) or the playbook's brand files (absolute). */
  referencias: z.array(z.string()).max(6).default([]),
  /** Frames of the final video (COVER_FRAMES_DIR) that show its visual style: Codex draws in that look. */
  estilo: z.array(z.string()).max(3).default([]),
  prompts: z.object({ '9x16': z.string().min(40), '4x5': z.string().min(40) }),
});
export type CoverPlan = z.infer<typeof coverPlanSchema>;

/** Where the miniaturas are: being made, ready to review, failed; and the version already in the panel. */
export interface CoverState {
  status: 'working' | 'review' | 'error';
  error?: string;
  /** How they were last made (none: «ilustrada», the only way before). */
  style?: CoverStyle;
  /** Each miniatura sent to the panel: its cover version and what its images were. */
  sent?: Partial<Record<CoverVariant, CoverSent>>;
  /** The last one sent, which the panel uses as the post's cover. */
  current?: CoverVariant;
  /** The cover version the panel recorded, and when (from the last upload). */
  uploaded?: { version: number; at: string };
}

/** A miniatura on disk. */
export interface LocalCover {
  format: VideoFormat;
  file: string;
  url: string;
  size: number;
  mtimeMs: number;
}

/** A cover version as the panel keeps it (SocialCover in robles.ai). */
export interface RemoteCover {
  id: number;
  version: number;
  format: VideoFormat;
  size: number;
  isCurrent: boolean;
  uploadedBy: string | null;
  createdAt: string;
}

/** What Entrega shows next to the miniaturas: the plan, the local images and the panel's versions. */
export interface CoversView {
  plan: CoverPlan | null;
  /** What Claude chose for the minimalist ones (texts and pictures), or null. */
  minimal: import('./minimalCover').MinimalPlan | null;
  /** The texts and scene prompts of the «intermedia», or null. */
  mid: import('./midCover').MidPlan | null;
  local: LocalCover[];
  /** Every miniatura on disk (every style), with its two formats and its state with the panel. */
  items: CoverItem[];
  /** false: not an episode of Producción de redes. */
  team: boolean;
  storage: boolean;
  remote: RemoteCover[];
  error?: string;
}

/** Both formats' images, as one fingerprint. */
export const itemHash = (files: Partial<Record<VideoFormat, CoverCandidate>>) => COVER_FORMATS.map((f) => files[f]?.hash ?? '').join(':');

/** Pure: the miniaturas on disk, each with its two formats and its state with the panel. */
export function coverItems(candidates: CoverCandidate[], state: CoverState | undefined): CoverItem[] {
  return COVER_VARIANTS.flatMap((variant) => {
    const mine = candidates.filter((c) => c.variant === variant);
    if (!mine.length) return [];
    const files = Object.fromEntries(mine.map((c) => [c.format, c])) as CoverItem['files'];
    const hash = itemHash(files);
    const sent = state?.sent?.[variant];
    return [
      {
        variant,
        files,
        complete: COVER_FORMATS.every((f) => files[f]),
        hash,
        sent,
        status: !sent ? 'new' : sent.hash === hash ? 'sent' : 'changed',
        current: state?.current === variant,
      } satisfies CoverItem,
    ];
  });
}

/** Pure: the miniaturas that still have to go to the panel (never sent, or made again since). */
export function coversPending(items: CoverItem[]): CoverItem[] {
  return items.filter((i) => i.complete && i.status !== 'sent');
}

/**
 * Pure: the miniaturas to send in one go: every one still pending, with `preferred` last so it ends up as the
 * panel's cover (the panel makes the last one sent the current one). `preferred` goes even when it is not
 * pending, if it is not the panel's cover yet, or when the panel has no cover (`empty`: deleted there).
 */
export function coversToSend(items: CoverItem[], preferred?: CoverVariant, empty = false): CoverItem[] {
  const complete = items.filter((i) => i.complete);
  const pick = complete.find((i) => i.variant === preferred) ?? complete.find((i) => i.current && i.status === 'sent') ?? coversPending(items)[0];
  const others = coversPending(items).filter((i) => i !== pick);
  const pickGoes = pick && (empty || others.length > 0 || pick.status !== 'sent' || !pick.current);
  return [...others, ...(pickGoes ? [pick] : [])];
}

/** Pure: the miniatura that will be the cover: the one picked, or the first still to send, or the panel's. */
export function coverPick(items: CoverItem[], picked: CoverVariant | null): CoverItem | undefined {
  const complete = items.filter((i) => i.complete);
  return complete.find((i) => i.variant === picked) ?? coversPending(items)[0] ?? complete.find((i) => i.current) ?? complete[0];
}

/** Pure: the panel's current cover has its two formats. */
export const panelHasCover = (remote: RemoteCover[]) => COVER_FORMATS.every((f) => remote.some((r) => r.isCurrent && r.format === f));

/** Pure: the panel has the cover as it is now: one miniatura is its cover and was not made again since. */
export const coverInPanel = (items: CoverItem[]) => items.some((i) => i.complete && i.current && i.status === 'sent');

/**
 * Pure: miniaturas the panel already has though AdFlow has no record (sent from another computer, or the record
 * was lost), recognised by the size of both formats. `isCurrent`: that version is the panel's cover. Only adds:
 * a miniatura already recorded is left as it is.
 */
export function coversInRemote(items: CoverItem[], sizes: Record<string, Partial<Record<VideoFormat, number>>>, remote: RemoteCover[]): { variant: CoverVariant; version: number; isCurrent: boolean }[] {
  const out: { variant: CoverVariant; version: number; isCurrent: boolean }[] = [];
  const versions = [...new Set(remote.map((r) => r.version))].sort((a, b) => b - a);
  for (const item of items) {
    if (!item.complete) continue;
    const mine = sizes[item.variant] ?? {};
    // A version is one upload: it belongs to one miniatura only.
    const version = versions.find((v) => !out.some((o) => o.version === v) && COVER_FORMATS.every((f) => remote.some((r) => r.version === v && r.format === f && r.size === mine[f])));
    if (version === undefined) continue;
    const isCurrent = remote.some((r) => r.version === version && r.isCurrent);
    if (item.status !== 'sent' || (isCurrent && !item.current)) out.push({ variant: item.variant, version, isCurrent });
  }
  return out;
}
