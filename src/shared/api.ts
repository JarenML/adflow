// The bridge between the UI and the main process (exposed by the preload as window.adflow).
import type {
  ActivityEvent,
  Capability,
  ClipCandidate,
  ClipItem,
  DiagnosticItem,
  EpisodeSourceInfo,
  EpisodeState,
  ImageItem,
  LibraryItem,
  NarrationLine,
  PipelineAction,
  PlaybookSyncStatus,
  ProviderInfo,
  QueueSnapshot,
  RenderReport,
  Settings,
  VoiceOption,
} from './types';
import type { Script, ScriptCheck } from './schemas';
import type { FinalVideoUploads, RemoteVideo, VideoUploadProgress } from './finalVideo';
import type { CoversView, RemoteCover } from './covers';
import type { PreviewLine } from './narrationPreview';

/** An update downloaded and installed when AdFlow closes (or now, with restartToUpdate). */
export interface UpdateState {
  readyVersion: string | null;
  /** dev: running from source, there is nothing to update. */
  /** available: found but not downloaded, because automatic updates are off. */
  status: 'dev' | 'idle' | 'checking' | 'latest' | 'available' | 'downloading' | 'ready' | 'error';
  /** The version found or being downloaded (status 'available' or 'downloading'). */
  newVersion?: string;
  /** 0–100 while downloading. */
  progress?: number;
  /** When the last check finished (ISO). */
  checkedAt?: string;
  error?: string;
}

/** One usage limit of the Claude account, as Claude Code reports it. */
export interface LimitWindow {
  /** 0–100 */
  pct: number;
  /** When the window resets (ms since epoch). */
  resetsAt: number;
}

export interface ClaudeUsage {
  /** The email of the account these limits belong to (the default account in Settings). */
  account?: string;
  fiveHour?: LimitWindow;
  sevenDay?: LimitWindow;
  /** When they were last read (from Anthropic, or from a Claude Code run). */
  at?: string;
  /** They are being read now. */
  refreshing?: boolean;
  /** Learned from AdFlow's own runs: % of the 5-hour limit per USD equivalent (null until there is enough data). */
  pctPerUsd: number | null;
  samples: number;
}

/** Codex subscription limits, read from the latest Codex session log on this computer. */
export interface CodexUsage {
  /** false = no Codex session with limits on this computer yet. */
  found: boolean;
  fiveHour?: LimitWindow;
  sevenDay?: LimitWindow;
  /** When they were read: asked to Codex now (live) or written by its last session here (log). */
  at?: string;
  source?: 'live' | 'log';
  /** The subscription plan, when Codex says it (live reads). */
  plan?: string;
}

/** The team this AdFlow works for, as set in the team admin (name and logo). */
export interface TeamIdentity {
  name: string;
  /** data: URL of the logo, or null. */
  logo: string | null;
  /** One's own playbook, not a team's. */
  own?: boolean;
}

/**
 * Who the saved AdFlow token belongs to.
 * connected: the panel just confirmed it; offline: the panel did not answer, so the name is the last
 * one confirmed (if any); rejected: the token is not valid, was revoked or has no access.
 */
export interface TeamUser {
  state: 'connected' | 'offline' | 'rejected';
  name?: string;
  email?: string;
  /** Why it is not connected, ready to show. */
  error?: string;
}

export interface AppInfo extends UpdateState {
  version: string;
  /** False when running from source (npm run dev): the patch number is only set by the release workflow. */
  packaged: boolean;
  electron: string;
  chrome: string;
  node: string;
  /** e.g. "win32 x64" */
  platform: string;
  /** AdFlow's data folder (settings, logs, caches). */
  dataDir: string;
  /** GitHub releases page the updates come from. */
  releasesUrl: string;
}

/** One MCP server of Claude Code, as `claude mcp list` reports it. */
export interface McpServer {
  name: string;
  target: string;
  status: 'connected' | 'auth' | 'failed' | 'unknown';
}

/** Balances read through Claude Code's MCP (ElevenLabs and HeyGen); null: the tool was not available. */
export interface McpBalances {
  at: string;
  elevenlabs: { used?: number; limit?: number; tier?: string; resetsAt?: number } | null;
  heygen: { remaining?: number; plan?: string } | null;
}

/** Balances of the paid providers, for the Uso view. */
export interface ProviderUsageReport {
  elevenlabs: { connected: boolean; tier?: string; used?: number; limit?: number; resetsAt?: number; error?: string };
  /** HeyGen is only reached through Claude Code: its premium balance as read after the last AdFlow run. */
  heygen: { remaining?: number; at?: string };
}

export interface AdflowApi {
  getSettings(): Promise<Settings>;
  saveSettings(s: Settings): Promise<Settings>;
  setSecret(name: string, value: string): Promise<Record<string, boolean>>;
  secretStatus(): Promise<Record<string, boolean>>;
  secretLabels(): Promise<Record<string, string>>;
  /** Dictado por voz del chat: Groq (Whisper) transcribes the recording with the key of Ajustes. */
  transcribe(audio: Uint8Array, mimeType: string): Promise<string>;
  providers(): Promise<ProviderInfo[]>;
  estimate(providerId: string, units: number, model?: string): Promise<string>;
  diagnostics(): Promise<DiagnosticItem[]>;
  /** Installs a missing tool listed in Diagnóstico (by its item id; the command is fixed in the main process). */
  installTool(id: string): Promise<{ ok: boolean; output: string }>;
  playbookOutline(): Promise<import('./types').PlaybookOutline>;
  /** The kinds of video the playbook makes (Episodio, Presentador…), for Preparación. */
  playbookFormats(): Promise<import('./playbookConfig').FormatInfo[]>;
  playbookConfigOrigin(): Promise<{ origin: 'playbook' | 'preset' | 'empty'; error?: string }>;
  episodeSources(): Promise<EpisodeSourceInfo[]>;
  /** Saves the admin address (and a new token, if given) and checks them; returns who the token belongs to. */
  teamConnect(url: string, token?: string): Promise<{ name: string; email: string }>;
  /** The copy of the team playbook downloaded from the admin. */
  /** One's own playbook: its brand, saving it (the first time creates the playbook and uses it), its images and which playbook is in use. */
  brand(): Promise<import('./brand').BrandView>;
  saveBrand(brand: import('./brand').Brand): Promise<import('./brand').BrandView>;
  brandImage(kind: import('./brand').BrandImage, remove?: boolean): Promise<import('./brand').BrandView>;
  useOwnPlaybook(own: boolean): Promise<import('./brand').BrandView>;
  playbookStatus(): Promise<PlaybookSyncStatus>;
  playbookSync(): Promise<PlaybookSyncStatus>;
  /** The folder where new episodes are created. */
  storagePath(): Promise<string>;

  library(): Promise<LibraryItem[]>;
  /** «Nuevo episodio» (Producción de redes): the CRM's types of business, as the panel's form lists them. */
  newEpisodeBusinessTypes(): Promise<NewEpisodeBusinessType[]>;
  /** «Proponer con IA»: the panel's AI proposes the episode. Nothing is saved. */
  /** format: the kind of video to write it for, or «auto» for the panel's AI to recommend one (and its options). */
  suggestNewEpisode(businessType: string, idea: string, format?: string): Promise<NewEpisodeSuggestion>;
  /** Registers the episode in the panel as Pendiente; returns its library id. */
  createSourceEpisode(input: NewEpisodeInput): Promise<string>;
  /** The brief of an episode of the source (what Claude will read), before creating it. */
  sourceBrief(sourceEpisodeId: string): Promise<string>;
  episodes(): Promise<EpisodeState[]>;
  episode(id: string): Promise<EpisodeState>;
  createEpisode(sourceEpisodeId: string): Promise<EpisodeState>;
  patchEpisode(id: string, patch: Partial<Pick<EpisodeState, 'providers' | 'voice' | 'cast' | 'voiceCreditLimit' | 'voiceUnlimited' | 'closingVoice' | 'videoConfig' | 'brain' | 'feed45' | 'format' | 'formatOptions' | 'visualStyle' | 'life'>>): Promise<EpisodeState>;
  act(id: string, action: PipelineAction): Promise<void>;
  /** Makes the episode again keeping what was chosen; what is not kept goes to .adflow/versions. */
  regenerate(id: string, opts: import('./regenerate').RegenOptions): Promise<EpisodeState>;
  /** Deletes the episode from this computer (its folder goes to the recycle bin) and, while in production, its files in the panel. */
  deleteEpisode(id: string): Promise<void>;
  /** What is kept of the deleted episodes (state and spending, no files). */
  deletedEpisodes(): Promise<EpisodeState[]>;
  /** Monitoreo: the app-wide log (oldest first), clearing it, its file, and an error of the window. */
  monitorEntries(): Promise<import('./monitor').MonitorEntry[]>;
  monitorClear(): Promise<void>;
  monitorFile(): Promise<string>;
  monitorLog(e: Pick<import('./monitor').MonitorEntry, 'level' | 'message' | 'detail'>): Promise<void>;
  /** «Enviar todo al panel»: what is missing of the video, the texts and the miniaturas (`preferred` last: the cover). Never delivers. */
  sendAll(id: string, preferred?: import('./covers').CoverVariant): Promise<void>;
  activity(id: string): Promise<ActivityEvent[]>;
  queue(): Promise<QueueSnapshot>;

  script(id: string): Promise<{ script: Script | null; guion: string | null; checks: ScriptCheck[]; error?: string }>;
  images(id: string): Promise<ImageItem[]>;
  /** «Tu página web» (Preparación): its real screenshots, or null; capturing replaces them, null removes them. */
  webPage(id: string): Promise<import('./webPage').WebPageView | null>;
  captureWeb(id: string, url: string | null): Promise<import('./webPage').WebPageView | null>;
  clips(id: string): Promise<ClipItem[]>;
  /** Real scenes of the script that stay as an image (could become a clip). */
  clipCandidates(id: string): Promise<ClipCandidate[]>;
  narration(id: string): Promise<NarrationLine[]>;
  /** Voices of a provider; refresh re-reads a cached catalog (HeyGen). */
  voices(providerId: string, refresh?: boolean): Promise<VoiceOption[]>;
  previewVoice(id: string, text: string): Promise<{ url?: string; error?: string }>;
  /** «Escuchar la narración» (Guion): every narrator line with a free Edge TTS voice, only as a test. */
  previewNarration(id: string, voiceId: string): Promise<{ lines: PreviewLine[]; error?: string; missingEdge?: boolean }>;
  /** Local URL of a voice's recorded sample (ElevenLabs preview_url): free, no credits. */
  /** One voice by its ID (free), for a voice heard on the provider's site. */
  voiceById(providerId: string, voiceId: string): Promise<VoiceOption>;
  voiceSample(voiceId: string, previewUrl: string): Promise<string>;
  adCopy(id: string): Promise<string | null>;
  finalVideo(id: string): Promise<{ file: string; url: string; size: number } | null>;
  /** The 4:5 render for the feeds, when there is one. */
  feedVideo(id: string): Promise<{ file: string; url: string; size: number } | null>;
  /** False for episodes made outside AdFlow: no Remotion project, so no re-render. */
  hasProject(id: string): Promise<boolean>;
  /** «Renderizar de nuevo» of an episode made outside AdFlow: its 4:5 cut from the 9:16. */
  cropFeed(id: string): Promise<{ file: string; sizeMB: number }>;
  /** The versions of the final video already in the team admin (Producción de redes episodes). */
  finalVideoUploads(id: string): Promise<FinalVideoUploads>;
  /** «Enviar al panel» del video final: uploads the newest render (9:16 and, if there is one, 4:5) as one version; progress arrives as 'videoUpload' events. */
  uploadFinalVideo(id: string): Promise<RemoteVideo[]>;
  /** Entrega → Miniaturas: Claude's plan, the images on disk and the cover versions in the panel. */
  coversView(id: string): Promise<CoversView>;
  /** «Enviar al panel» of one miniatura: its two formats as one cover version, which the panel makes its current cover. */
  uploadCovers(id: string, variant: import('./covers').CoverVariant): Promise<RemoteCover[]>;
  /** «Marcar como entregado»: with the video (9:16 and 4:5), texts and covers in the panel, the episode is Terminado. */
  deliver(id: string): Promise<EpisodeState>;
  /** «Exportar ZIP»: saves the project as a ZIP the panel can import; `missing` says what it does not have yet. Null: cancelled. */
  exportProject(id: string): Promise<{ file: string; missing: string[] } | null>;
  renderReport(id: string): Promise<RenderReport | null>;

  openPath(p: string): Promise<void>;
  pickFolder(): Promise<string | null>;
  defaults(cap: Capability): Promise<string>;

  /** The installed version and the update waiting to be installed, if any. */
  appInfo(): Promise<AppInfo>;
  /** Closes AdFlow, installs the downloaded update and opens the new version. */
  restartToUpdate(): Promise<void>;
  /** Looks for a new version now (it is also checked every 30 minutes); progress arrives as 'update' events. */
  checkForUpdates(): Promise<UpdateState>;
  /** Downloads the version found by a check (when automatic updates are off). */
  downloadUpdate(): Promise<UpdateState>;
  /** The Claude account's usage limits, as last reported by Claude Code. */
  claudeUsage(): Promise<ClaudeUsage>;
  /** Reads the limits now from Anthropic (no usage spent); a minimal Claude request only if the sign-in must be renewed. */
  refreshClaudeUsage(): Promise<ClaudeUsage>;
  /** The Codex account's limits, from its latest session log (no usage spent). */
  codexUsage(): Promise<CodexUsage>;
  /** Asks Codex now for the account's real limits (no usage spent). */
  refreshCodexUsage(): Promise<CodexUsage>;
  /** The team of the connected admin panel (null when not working with a team panel). */
  teamIdentity(): Promise<TeamIdentity | null>;
  /** The person this AdFlow is signed in as, according to its token (null without a token). */
  teamUser(): Promise<TeamUser | null>;
  /** ElevenLabs subscription (read now, free) and HeyGen's last known balance. */
  providerUsage(): Promise<ProviderUsageReport>;
  /** Claude Code's MCP servers and whether they are connected (a health check; spends nothing). */
  mcpServers(): Promise<McpServer[]>;
  /** AdFlow's own MCP server (Ajustes → MCP): its state, on/off, and copying how to connect an AI. */
  mcpState(): Promise<McpServerState>;
  mcpEnable(on: boolean): Promise<McpServerState>;
  mcpCopy(client: 'claude' | 'codex' | 'json'): Promise<void>;
  /** The last balances read through MCP (null if never read). */
  mcpBalances(): Promise<McpBalances | null>;
  /** Reads ElevenLabs' and HeyGen's balances through MCP now (a short Claude run). */
  refreshMcpBalances(): Promise<McpBalances>;

  on(channel: 'episode', cb: (e: EpisodeState) => void): () => void;
  on(channel: 'activity', cb: (a: ActivityEvent) => void): () => void;
  on(channel: 'queue', cb: (q: QueueSnapshot) => void): () => void;
  on(channel: 'update', cb: (u: UpdateState) => void): () => void;
  on(channel: 'claudeUsage', cb: (u: ClaudeUsage) => void): () => void;
  on(channel: 'videoUpload', cb: (p: VideoUploadProgress) => void): () => void;
  /** The panel's address or token changed: the team and the person must be read again. */
  on(channel: 'teamConnection', cb: () => void): () => void;
  on(channel: 'monitor', cb: (e: import('./monitor').MonitorEntry) => void): () => void;
}

export const API_METHODS = [
  'getSettings',
  'saveSettings',
  'setSecret',
  'secretStatus',
  'secretLabels',
  'transcribe',
  'providers',
  'estimate',
  'diagnostics',
  'installTool',
  'playbookOutline',
  'playbookFormats',
  'playbookConfigOrigin',
  'episodeSources',
  'teamConnect',
  'brand',
  'saveBrand',
  'brandImage',
  'useOwnPlaybook',
  'playbookStatus',
  'playbookSync',
  'storagePath',
  'adCopy',
  'finalVideo',
  'feedVideo',
  'hasProject',
  'cropFeed',
  'finalVideoUploads',
  'uploadFinalVideo',
  'coversView',
  'uploadCovers',
  'deliver',
  'exportProject',
  'renderReport',
  'library',
  'newEpisodeBusinessTypes',
  'suggestNewEpisode',
  'createSourceEpisode',
  'sourceBrief',
  'episodes',
  'episode',
  'createEpisode',
  'patchEpisode',
  'act',
  'regenerate',
  'deleteEpisode',
  'deletedEpisodes',
  'sendAll',
  'monitorEntries',
  'monitorClear',
  'monitorFile',
  'monitorLog',
  'activity',
  'queue',
  'script',
  'images',
  'webPage',
  'captureWeb',
  'clips',
  'clipCandidates',
  'narration',
  'voices',
  'previewVoice',
  'previewNarration',
  'voiceById',
  'voiceSample',
  'openPath',
  'pickFolder',
  'defaults',
  'appInfo',
  'restartToUpdate',
  'checkForUpdates',
  'downloadUpdate',
  'claudeUsage',
  'refreshClaudeUsage',
  'codexUsage',
  'refreshCodexUsage',
  'teamIdentity',
  'teamUser',
  'providerUsage',
  'mcpServers',
  'mcpState',
  'mcpEnable',
  'mcpCopy',
  'mcpBalances',
  'refreshMcpBalances',
] as const;

/** AdFlow's own MCP server. The token never reaches the window. */
export interface McpServerState {
  enabled: boolean;
  running: boolean;
  url: string;
  error?: string;
}

/** «Nuevo episodio»: what the panel's form sends and gets (robles.ai, server/socialRoutes.ts). */
export interface NewEpisodeBusinessType {
  id: number;
  name: string;
}
export interface NewEpisodeSuggestion {
  title: string;
  summary: string;
  before: string;
  after: string;
  /** The kind of video it was written for (the one asked, or the one the AI recommends) and its options. */
  format?: string;
  options?: Record<string, string>;
  /** Why the AI recommends that kind of video (only when it chose it). */
  why?: string;
}
export interface NewEpisodeInput {
  /** A type of the CRM, or a free name (e.g. «Cualquier negocio»). */
  businessTypeId?: number;
  businessType?: string;
  title: string;
  summary: string;
  /** format/options: the kind of video (a format of the playbook) and its chosen options. */
  details: { before: string; after: string; format?: string; options?: Record<string, string> };
  /** The visual style chosen in the form; AdFlow keeps it until the episode is opened here. */
  visualStyle?: import('./visualStyles').VisualStyle;
}
