// Types shared by the main process (Node) and the renderer (React).

import type { HeygenWay } from './heygen';

export const STEPS = [
  { id: 'prep', label: 'Preparación', hint: 'Episodio, datos y conexiones' },
  { id: 'script', label: 'Guion', hint: 'Escenas, locución y transiciones' },
  { id: 'images', label: 'Imágenes', hint: 'Una imagen por escena' },
  { id: 'videos', label: 'Videos', hint: 'Clips del gancho y los diálogos' },
  { id: 'voice', label: 'Voz del narrador', hint: 'Voz, tomas y narración completa' },
  { id: 'render', label: 'Render final', hint: 'Montaje, mezcla y control de calidad' },
  { id: 'publish', label: 'Entrega', hint: 'Subir el video final y el texto del anuncio' },
] as const;

export type StepId = (typeof STEPS)[number]['id'];
export const STEP_IDS: StepId[] = STEPS.map((s) => s.id);

/** One section of the master prompt, as Ajustes shows it. */
export interface PlaybookSection { id: string; title: string; found: boolean; text?: string }
/** What the playbook holds, organized to be read (Ajustes → Playbook). */
export interface PlaybookOutline {
  general: PlaybookSection[];
  /** What each step gets besides the general rules. */
  steps: { id: StepId; label: string; hint: string; sections: PlaybookSection[] }[];
  formats: { id: string; label: string; hint: string; sections: PlaybookSection[] }[];
  /** `fromPlaybook`: the playbook replaces AdFlow's version. No text: the style only changes the montage. */
  styles: { id: string; fromPlaybook: boolean; text?: string }[];
}

/** locked: an earlier step is not approved · ready: can start · working: the brain or a provider is busy ·
 * review: waiting for the person · approved: done · error: last run failed. */
export type StepStatus = 'locked' | 'ready' | 'working' | 'review' | 'approved' | 'error';

export type Capability = 'brain' | 'image' | 'video' | 'voice' | 'music';

/** How a provider is paid for. Paid providers are blocked until the person enables them. */
export type Billing = 'subscription' | 'credits' | 'free' | 'manual';

export interface ProviderInfo {
  id: string;
  capability: Capability;
  name: string;
  description: string;
  billing: Billing;
  /** The adapter can actually produce output today (otherwise it is listed but disabled). */
  implemented: boolean;
  /** Secret key name needed in Settings, if any. */
  secret?: string;
  /** Short note about cost, shown next to estimates. */
  costNote: string;
  /** Lowest plan of the provider's account that can use it (e.g. "Creator"), shown as a tag. */
  minPlan?: string;
}

export interface StepState {
  status: StepStatus;
  updatedAt?: string;
  /** The episode's format does not use this step (approved from the start, «No aplica»). */
  skipped?: boolean;
  note?: string;
  error?: string;
  /** Why an approved step went back to review because the script changed after it (cleared on approval). */
  outdated?: string;
  /** Render final: changes Claude made to the project (asked in the chat) that the video does not have
   * yet, in the order asked. Cleared when a render finishes. */
  unrendered?: string[];
  /**
   * Render final: what changed in other steps after the last render (a new clip, a new image, a
   * character's new line), in order. The next «Renderizar con los cambios» has Claude bring it into the
   * project first. Cleared when a render finishes.
   */
  upstream?: string[];
  /** Changes agreed in the chat for this step, waiting for the person to apply them here. */
  pending?: PendingChange[];
}

/** Pure: the first step with changes of the chat to apply: the later ones depend on it. */
export const firstPending = (steps: Record<StepId, StepState>): StepId | undefined => STEP_IDS.find((s) => steps[s].pending?.length);

/** A moment of the final video the person flagged for a change (Render final → chat). */
export interface VideoMark {
  /** Seconds from the start. */
  at: number;
  /** Which render was playing: the 9:16 or the 4:5. */
  format: 'reels' | 'feed';
}

/** Pure: 30.25 → «0:30.2». */
export function formatMark(at: number): string {
  const tenths = Math.round(Math.max(0, at) * 10) / 10;
  const m = Math.floor(tenths / 60);
  const s = tenths - m * 60;
  return `${m}:${s < 10 ? '0' : ''}${s.toFixed(1)}`;
}

/**
 * Pure: where «Aprobar y seguir» on `step` goes: the first later step that is not approved, skipping the
 * ones already approved (e.g. after a narrator line changed, Imágenes and Videos are still approved, so
 * it goes to Voz). When every later step is approved, the next one. Undefined on the last step.
 */
export function stepAfterApproval(steps: Record<StepId, StepState>, step: StepId): StepId | undefined {
  const later = STEP_IDS.slice(STEP_IDS.indexOf(step) + 1);
  return later.find((s) => steps[s].status !== 'approved') ?? later[0];
}

export interface CostEntry {
  at: string;
  step: StepId;
  provider: string;
  label: string;
  /** USD equivalent reported by Claude Code (covered by the subscription), or provider credits. */
  usd?: number;
  /** Provider credits (ElevenLabs, HeyGen premium…), as the provider reported them unless `estimated`. */
  credits?: number;
  /** The credits are AdFlow's estimate (the provider gave no reading). */
  estimated?: boolean;
  /**
   * Tokens of a Claude Code or Codex run, as each CLI reports them: input = new input tokens, cacheRead =
   * input served from the prompt cache, cacheWrite = input written to it, output = output (reasoning included).
   */
  tokens?: { input: number; output: number; cacheRead: number; cacheWrite: number };
  model?: string;
  durationMs?: number;
}

export interface VoiceChoice {
  provider: string;
  voiceId: string;
  voiceName: string;
}

export interface VideoClipConfig {
  provider: string;
  model: string;
  durationS: number;
  resolution: '720p' | '1080p';
}

/** The four statuses the whole team sees (AdFlow and the admin). */
export type TeamStatus = 'pendiente' | 'en_produccion' | 'terminado' | 'publicado';

export interface Publication {
  network: string;
  date: string;
  url?: string;
  utmContent?: string;
  by?: string;
}

/** What AdFlow tells the episode source after every change (see shared/progress.ts). */
export interface TeamProgress {
  status: TeamStatus;
  step?: StepId;
  waitingForYou?: boolean;
  error?: boolean;
  publication?: Publication;
}

export interface EpisodeState {
  id: string;
  /**
   * The episode was delivered: video (9:16 and 4:5), texts and miniaturas in the panel (owner's decision, Dec 2026: that is what Terminado means).
   * Set by «Marcar como entregado», or read back from the panel (Terminado).
   */
  delivered?: { version?: number; at: string };
  /** Being made again («Regenerar») after it was delivered: the panel still says Terminado (the old video). */
  reworking?: boolean;
  playbookId: string;
  /** Kind of video (a format of the playbook: presentador…). Unset: the playbook's own kind, Episodio. Chosen in Preparación. */
  format?: string;
  /** The format's options this episode chose (who appears, the visual style…), by option id. */
  formatOptions?: Record<string, string>;
  /** How the real images move (Normal, 2.5D…). Unset: Normal. Chosen in Preparación; used by the script and the render. */
  visualStyle?: import('./visualStyles').VisualStyle;
  /** Which episode source it came from and its stable id there. */
  source?: { id: string; episodeId: string };
  publication?: Publication;
  /** The miniaturas (covers) of Entrega: being made, ready or failed, and the version in the panel. */
  covers?: import('./covers').CoverState;
  /**
   * The post texts, one per network, sent to the team's panel (robles.ai publishes each with the
   * video). `sentAt` when the panel has them, `queued` while they wait (no connection, or a panel that
   * cannot take them yet: `pending` says why), `error` when the panel refused them.
   */
  caption?: {
    texts: Partial<Record<'instagram' | 'tiktok' | 'facebook' | 'linkedin', string>>;
    /** The first comment, with the link, of LinkedIn and Facebook. */
    comments?: Partial<Record<'instagram' | 'tiktok' | 'facebook' | 'linkedin', string>>;
    sentAt?: string;
    queued?: boolean;
    pending?: string;
    error?: string;
  };
  title: string;
  serie: string;
  slug: string;
  dir: string;
  caseNumber?: number;
  businessType?: string;
  solution?: string;
  createdAt: string;
  updatedAt: string;
  current: StepId;
  steps: Record<StepId, StepState>;
  providers: Record<Capability, string>;
  /**
   * askSession: Claude's session for the chat (one per episode, any step), made under the chat rules of
   * version askSessionV (another version starts a new one).
   */
  brain: { account: string; model: string; sessions: Partial<Record<StepId, string>>; askSession?: string; askSessionV?: number };
  voice?: VoiceChoice;
  /** The voice of each character that speaks (cast.ts), by name: picked by AdFlow, changed in Voz. */
  cast?: Record<string, VoiceChoice>;
  /** Max ElevenLabs credits one narrator run may spend (it stops before passing it). */
  voiceCreditLimit?: number;
  /** «Sin límite»: the ElevenLabs narrator run spends what it needs (HeyGen never has a limit). */
  voiceUnlimited?: boolean;
  closingVoice: 'narrator' | 'template';
  videoConfig?: VideoClipConfig;
  /** The 4:5 for the feeds is rendered with the 9:16 unless this is false (Preparación). */
  feed45?: boolean;
  /** «Personajes con vida»: up to 3 scenes get a second drawing and the character moves (life.ts). On unless false. */
  life?: boolean;
  costs: CostEntry[];
  versions: Partial<Record<StepId, number>>;
  /** Modo automático: queued, running, done (waiting for your approval in Entrega) or stopped on an error. */
  auto?: import('./auto').AutoState;
}

/** An episode as an episode source describes it (files of the playbook, the team admin…). */
export interface SourceEpisode {
  /** Stable id inside its source. */
  id: string;
  caseNumber?: number;
  /** Its number inside its type of business (Ep. 01, 02…), when the source numbers them. */
  number?: number;
  businessType: string;
  solution: string;
  title: string;
  /** Short description: the label people see in lists. */
  summary: string;
  /** Folder of the episode relative to the episodes root, when the source knows it. */
  folder?: string;
  status: TeamStatus;
  /** Step label as the source knows it (e.g. "8 · Revisión" or "Imágenes"). */
  stepLabel?: string;
  /** The step it is on, when the source knows it (an episode someone else is producing). */
  step?: StepId;
  assignee?: string;
  /** Kind of video (a format of the playbook) and its options, when it was chosen at «Nuevo episodio». */
  format?: string;
  formatOptions?: Record<string, string>;
  publication?: Publication;
  notes?: string;
  /** When it was created / last changed, when the source says it (ISO). */
  createdAt?: string;
  updatedAt?: string;
}

/** A row of the library: the source episode plus the local AdFlow episode linked to it, if any. */
export interface LibraryItem extends SourceEpisode {
  sourceId: string;
  episodeId?: string;
  /** Its style: the episode's, or the one chosen when it was registered here. Unset: Normal. */
  visualStyle?: import('./visualStyles').VisualStyle;
  /** The local episode's progress decides the status while it is in AdFlow. */
  progress?: TeamProgress;
}

export interface EpisodeSourceInfo {
  id: string;
  name: string;
  description: string;
  implemented: boolean;
  /** Shared with the team (statuses and assignees visible to everyone). */
  shared: boolean;
}

export interface Playbook {
  id: string;
  name: string;
  /** folder: read from a repo on this computer; team: downloaded from the team admin into AdFlow's storage; own: AdFlow's base with the person's brand. */
  origin?: 'folder' | 'team' | 'own';
  /** Root of the repository that holds the playbook (e.g. a clone of robles.ai). */
  rootDir: string;
  masterPrompt: string;
  /** Where episode folders live, relative to rootDir unless absolute. */
  episodesRoot: string;
  toolsDir: string;
  /** AdFlow config inside the playbook repo (sections per step, script checks). Falls back to a preset. */
  configFile: string;
}

export interface ClaudeAccount {
  id: string;
  label: string;
  /** Empty = whatever Claude Code is signed in as on this computer. */
  configDir?: string;
}

export const CODEX_MODELS = ['gpt-6.2-sol'] as const;
export type CodexModel = (typeof CODEX_MODELS)[number];
export const CODEX_EFFORTS = ['medium', 'high'] as const;
export type CodexEffort = (typeof CODEX_EFFORTS)[number];

export interface Settings {
  playbooks: Playbook[];
  activePlaybookId: string;
  /** Where the list of episodes comes from (see src/main/sources). */
  episodeSource: string;
  /** Team admin («Producción de redes»): its address and who the token belongs to. The token itself is a secret. */
  team: { url: string; userName?: string };
  claude: { model: string; effort: 'low' | 'medium' | 'high'; accounts: ClaudeAccount[]; defaultAccount: string };
  /**
   * Codex, the image provider: the agent model and how much it reasons. The agent only passes the
   * prompt to Codex's image tool and saves the file, so medium is enough; the drawing does not change.
   */
  codex: { model: CodexModel; effort: CodexEffort };
  /** The connection HeyGen is reached by first (see shared/heygen.ts). */
  heygenFirst: HeygenWay;
  defaults: Record<Capability, string>;
  concurrency: ConcurrencySettings;
  userName: string;
  /** Where episode folders are created. Empty = AdFlow's own storage (<app data>/episodios). */
  storageDir: string;
  /** On: new versions are looked for every 30 minutes and downloaded alone. Off: only with «Buscar ahora», and downloaded on request. */
  autoUpdate: boolean;
}

/** State of the playbook copy downloaded from the team admin. */
export interface PlaybookSyncStatus {
  version?: string;
  files: number;
  syncedAt?: string;
  /** Files downloaded by the last sync. */
  changed?: number;
  error?: string;
  syncing?: boolean;
}

export interface ActivityEvent {
  episodeId: string;
  step: StepId;
  at: string;
  /**
   * question: what the person wrote in the chat. proposal: a change Claude proposes from it, waiting
   * for the person's «Sí, aplicar» (nothing is touched before).
   */
  kind: 'start' | 'text' | 'tool' | 'result' | 'error' | 'info' | 'question' | 'proposal';
  text: string;
  /** 'ask': part of the chat's conversation (Claude answers with read-only tools). */
  mode?: 'ask';
  /** On a proposal: what goes to the step if the person confirms it. */
  change?: ChatChange;
  /** On a proposal for another step, or for several: they wait in each one (`change` is this step's only one). */
  changes?: (ChatChange & { step: StepId; summary: string })[];
}

/** A change agreed in the chat: the request for the step, and the scene or moment it is about. */
export interface ChatChange {
  message: string;
  sceneId?: string;
  mark?: VideoMark;
}

export interface PendingChange extends ChatChange {
  /** What the person reads (the message also carries what they asked). */
  summary: string;
  at: string;
}

export interface DiagnosticItem {
  id: string;
  label: string;
  ok: boolean;
  detail: string;
  required: boolean;
  /** When missing and AdFlow can install it: the command it runs, or why it cannot yet (e.g. needs Python). */
  install?: { command: string; blockedBy?: string };
}

/**
 * Kinds of work in the queue. brain: one Claude task (script, prompts, ad copy, assembling the
 * render). image: one image. clip: one video clip. voice: one batch of voices. render: one render phase.
 */
export type Lane = 'brain' | 'image' | 'clip' | 'voice' | 'render';

/**
 * How many images, clips and voice lines run at the same time in each episode (0 = all at once),
 * and how many episodes work at the same time whatever their step (0 = no limit).
 * Claude tasks are fixed at 1 per episode; render at 1 for the whole computer.
 */
export const MAX_RENDERS = 4;
/** Renders at the same time: at least 1 (render has no "no limit"), at most MAX_RENDERS. */
export const clampRenders = (n: number) => Math.min(MAX_RENDERS, Math.max(1, Math.round(Number(n)) || 1));

export interface ConcurrencySettings {
  image: number;
  clip: number;
  voice: number;
  /** Renders at the same time on this computer (1–4). They share the CPU. */
  render: number;
  episodes: number;
}

export interface QueueSnapshot {
  lanes: Record<Lane, { running: number; waiting: number; limit: number; scope: 'episode' | 'global' }>;
  /** Episodes working now (a job running) and the limit (0 = no limit). */
  episodes: { active: number; limit: number };
  jobs: { id: string; episodeId: string; step: StepId; label: string; lane: Lane; state: 'waiting' | 'running' }[];
}

export interface ImageItem {
  sceneId: string;
  file: string;
  prompt: string;
  references: string[];
  exists: boolean;
  url?: string;
  status: 'pending' | 'working' | 'done' | 'error';
  error?: string;
  description?: string;
  narration?: string;
  /** The script made this scene a video clip: the image is its first frame. */
  clip?: boolean;
  /** Search for a real archive photo (Wikimedia Commons) instead of drawing the prompt. */
  archiveQuery?: string;
  /** «Personajes con vida»: this scene has a second drawing (missing: not drawn yet, or it failed). */
  life?: { url?: string };
  /** The image is a real archive photo: who made it and where it comes from. */
  credit?: { title: string; author: string; license: string; source: string };
}

/** A real scene of the script that stays as an image (it could become a clip). */
export interface ClipCandidate {
  sceneId: string;
  image: string;
  imageUrl?: string;
  description?: string;
}

export interface ClipItem {
  sceneId: string;
  image: string;
  imageUrl?: string;
  prompt: string;
  audio: boolean;
  durationS: number;
  file: string;
  exists: boolean;
  url?: string;
  /** Generation state of this clip (pending until generated or uploaded). */
  status: 'pending' | 'working' | 'done' | 'error';
  error?: string;
  /** The ElevenLabs flow where it was generated (MCP), to keep editing it there. */
  flowUrl?: string;
  /** A talking clip whose line is cut (measured from its audio when it arrives). */
  speechProblem?: string;
}

export interface NarrationLine {
  id: string;
  sceneId: string;
  who: string;
  /** Said by a character with a voice of its own, not by the narrator. */
  character?: boolean;
  gender?: 'female' | 'male';
  tone: string;
  text: string;
  file?: string;
  url?: string;
  durationS?: number;
  /** When the audio file was written (ISO): tells a take of the current run from an older one. */
  takenAt?: string;
  /** The audio says another text (the script changed after it was generated): it needs a new take. */
  stale?: boolean;
  /** What the audio says, when it is stale. */
  recordedText?: string;
}

export interface VoiceOption {
  id: string;
  name: string;
  language: string;
  gender?: string;
  description?: string;
  /** A sample recorded by the provider (ElevenLabs preview_url): listening to it is free. */
  previewUrl?: string;
}

/** Actions the renderer can ask the pipeline to run. */
export type PipelineAction =
  | { step: 'script'; type: 'generate' }
  | { step: 'script'; type: 'feedback'; message: string; sceneId?: string }
  | { step: 'script'; type: 'regenerate' }
  | { step: 'images'; type: 'prepare' }
  | { step: 'images'; type: 'generate'; sceneIds?: string[] }
  | { step: 'images'; type: 'feedback'; sceneId?: string; message: string }
  | { step: 'videos'; type: 'prepare' }
  | { step: 'videos'; type: 'feedback'; sceneId?: string; message: string }
  | { step: 'videos'; type: 'import'; sceneId: string }
  | { step: 'videos'; type: 'generate'; sceneIds?: string[] }
  /** Turn a scene of the script into a clip (tipo real_clip) and write its prompt. */
  | { step: 'videos'; type: 'addClip'; sceneId: string }
  /** Turn a clip scene back into an image (tipo real_imagen). */
  | { step: 'videos'; type: 'removeClip'; sceneId: string }
  | { step: 'voice'; type: 'preview'; text: string }
  | { step: 'voice'; type: 'generate'; lineIds?: string[] }
  | { step: 'render'; type: 'build' }
  | { step: 'render'; type: 'feedback'; message: string; mark?: VideoMark }
  | { step: 'render'; type: 'rerender' }
  | { step: 'publish'; type: 'adCopy' }
  /** Sends the post text (built from anuncio.md) to the team's panel again. */
  | { step: 'publish'; type: 'sendCaption' }
  | { step: 'publish'; type: 'feedback'; message: string }
  /**
   * Entrega → Miniaturas. ilustrada (default): Claude writes the copy and prompts, Codex draws the 9:16
   * and the 4:5. intermedia: Codex draws one scene without text, AdFlow sets the texts.
   * minimalista: Claude picks the texts and the episode's pictures, AdFlow composes it.
   */
  | { step: 'publish'; type: 'covers'; style?: import('./covers').CoverStyle }
  /** A change to the miniaturas (both, or only one format): Claude rewrites, they are made again. */
  | { step: 'publish'; type: 'coversFeedback'; message: string; format?: '9x16' | '4x5'; style?: import('./covers').CoverStyle }
  /** Codex draws again with the same prompts. */
  | { step: 'publish'; type: 'coversRedraw'; format?: '9x16' | '4x5'; style?: 'ilustrada' | 'intermedia' }
  | { step: 'publish'; type: 'markPublished'; publication: Publication }
  | { step: 'publish'; type: 'unpublish' }
  | { step: StepId; type: 'approve' }
  | { step: StepId; type: 'reopen' }
  | { step: StepId; type: 'cancel' }
  /**
   * A message in the chat: Claude answers with read-only tools. When it asks for a change, Claude
   * proposes it and waits for confirmChange; `target` is the scene or moment picked for it.
   */
  | { step: StepId; type: 'ask'; message: string; target?: { sceneId?: string; mark?: VideoMark } }
  /** «Sí, aplicar» / «No» on the last change Claude proposed in the chat. */
  | { step: StepId; type: 'confirmChange'; accept: boolean }
  /** The step's changes agreed in the chat: Claude makes them all, or one (all without `at`) is dropped. */
  | { step: StepId; type: 'applyPending' }
  | { step: StepId; type: 'discardPending'; at?: string }
  /** Stops the question being answered. */
  | { step: StepId; type: 'cancelAsk' }
  /** Modo automático: puts the episode in the queue, or takes it out (stopping it if it is running). */
  | { step: StepId; type: 'autoQueue'; coverStyle?: import('./auto').AutoState['coverStyle']; fromScript?: import('./auto').AutoState['fromScript'] }
  | { step: StepId; type: 'autoStop' };

/** The last final render of an episode (.adflow/render.json). */
export interface RenderReport {
  at: string;
  file: string;
  durationS: number | null;
  sizeMB: number;
  mastered: boolean;
  note?: string;
  /** The 4:5 rendered with it (file in the episode folder), or why there is none. */
  feed?: { file: string; sizeMB: number } | null;
  feedNote?: string;
  /** Ritmo del montaje (shared/montageRhythm.ts): how still the scenes are, and what Claude gets if asked to fix it. */
  rhythm?: {
    quietPct: number;
    holdS: number;
    holdScene: string | null;
    warnings: string[];
    /** The message «Pedir a Claude que lo corrija» sends to the chat; null when there is nothing to fix. */
    ask: string | null;
    /** The contact sheet (adflow:// URL), or null. */
    sheetUrl: string | null;
  } | null;
}
