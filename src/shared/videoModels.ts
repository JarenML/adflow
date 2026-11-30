// The video models AdFlow can generate clips with (ElevenLabs API and MCP), and the fixed clip length.
import { MAX_CLIP_S } from './schemas';

export interface VideoModel {
  /** Id saved in the episode's videoConfig. */
  id: string;
  /** model_id in ElevenLabs. */
  elevenId: string;
  label: string;
  /**
   * ElevenLabs credits per second of clip. Fast is measured (3,640 per 4 s); Lite and the full model
   * are estimated from Google's price ratio to Fast. The MCP recipe refuses to generate above this
   * price + 15 %, so a wrong estimate fails safe (no credits spent).
   */
  creditsPerSecond: number;
  /** Only the ElevenLabs connector (MCP) offers it; the Image & Video API does not list it. */
  mcpOnly?: boolean;
  /** Clip lengths the model accepts (duration_secs). */
  durations: readonly number[];
  /** The model takes generate_audio (Veo). Without it, sending the field is rejected. */
  audioParam: boolean;
}

const range = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => from + i);
const VEO_DURATIONS = [4, 6, 8] as const;

export const VIDEO_MODELS: VideoModel[] = [
  { id: 'veo-3.1-lite', elevenId: 'veo-3.1-lite-generate-001', label: 'Veo 3.1 Lite', creditsPerSecond: 455, mcpOnly: true, durations: VEO_DURATIONS, audioParam: true },
  { id: 'veo-3.1-fast', elevenId: 'veo-3.1-fast-generate-001', label: 'Veo 3.1 Fast', creditsPerSecond: 910, durations: VEO_DURATIONS, audioParam: true },
  { id: 'veo-3.1', elevenId: 'veo-3.1-generate-001', label: 'Veo 3.1', creditsPerSecond: 2430, durations: VEO_DURATIONS, audioParam: true },
  // Schema read from the connector (creative_get_model_schema): 3–15 s, 9:16, up to 4k, start_frame
  // port, no generate_audio parameter. Price measured with an estimate-only run: ≈ 2,592 per 4 s 1080p.
  {
    id: 'gemini-omni-1.2-flash',
    elevenId: 'gemini-omni-1.2-flash',
    label: 'Gemini Omni 1.2 Flash',
    creditsPerSecond: 648,
    mcpOnly: true,
    durations: range(3, 15),
    audioParam: false,
  },
];

export const DEFAULT_VIDEO_MODEL = 'veo-3.1-fast';

/** Every clip lasts this long: the script keeps clip scenes within it, and Veo's shortest clip is 4 s. */
export const CLIP_S = MAX_CLIP_S;

export function videoModel(id: string | undefined): VideoModel {
  return VIDEO_MODELS.find((m) => m.id === id) ?? VIDEO_MODELS.find((m) => m.id === DEFAULT_VIDEO_MODEL)!;
}

/** The models a video provider can use (Lite and Omni only through the MCP). */
export function videoModelsFor(provider: string | undefined): VideoModel[] {
  return VIDEO_MODELS.filter((m) => !m.mcpOnly || provider === 'elevenlabs-mcp');
}

/** The model a provider will really use: the chosen one if it offers it, otherwise the default. */
export function videoModelFor(provider: string | undefined, id: string | undefined): VideoModel {
  const m = videoModel(id);
  return videoModelsFor(provider).includes(m) ? m : videoModel(DEFAULT_VIDEO_MODEL);
}

/** The shortest length the model accepts that holds the clip (its longest if none does). */
export function clipDuration(modelId: string | undefined, seconds: number): number {
  const d = videoModel(modelId).durations;
  return d.find((x) => x >= seconds) ?? d[d.length - 1];
}

/** model_parameters for ElevenLabs: only the fields the model accepts. */
export function clipParams(modelId: string | undefined, seconds: number, resolution: string, audio: boolean): Record<string, unknown> {
  const m = videoModel(modelId);
  return {
    duration_secs: clipDuration(m.id, seconds),
    aspect_ratio: '9:16',
    resolution,
    ...(m.audioParam ? { generate_audio: audio } : {}),
  };
}

/** Estimated ElevenLabs credits for one clip of CLIP_S seconds. */
export const clipCredits = (modelId: string | undefined) => Math.round(videoModel(modelId).creditsPerSecond * clipDuration(modelId, CLIP_S));
