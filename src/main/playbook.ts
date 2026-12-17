// Reads the active playbook from disk: a repo on this computer (origin folder) or the copy downloaded
// from the team admin (origin team, kept up to date by teamPlaybook.ts).
import fs from 'node:fs';
import type { EpisodeState, Playbook, StepId } from '@shared/types';
import { effectiveStyle, formatOf, forFormat, playbookConfigSchema, sectionsFor, skippedSteps, type PlaybookConfig, type PlaybookFormat, type PlaybookStyle } from '@shared/playbookConfig';
import type { VisualStyle } from '@shared/visualStyles';
import { composeSections, sliceSections } from './playbookParse';
import { resolveIn } from './store';
import roblesPreset from '../../presets/robles-ai.playbook.json';

/** Fallback configs for playbooks whose repo has no adflow.playbook.json yet. */
const PRESETS: Record<string, unknown> = { 'robles-ai': roblesPreset };

export function read(p: Playbook, rel: string): string {
  return fs.readFileSync(resolveIn(p, rel), 'utf8');
}

export interface LoadedConfig {
  config: PlaybookConfig;
  /** Where it came from: the playbook repo, an AdFlow preset, or nothing. */
  origin: 'playbook' | 'preset' | 'empty';
  error?: string;
}

export function loadConfig(p: Playbook): LoadedConfig {
  const file = p.rootDir ? resolveIn(p, p.configFile || 'adflow.playbook.json') : '';
  if (file && fs.existsSync(file)) {
    try {
      const parsed = playbookConfigSchema.safeParse(JSON.parse(fs.readFileSync(file, 'utf8')));
      if (parsed.success) return { config: parsed.data, origin: 'playbook' };
      return { config: playbookConfigSchema.parse({}), origin: 'empty', error: `${p.configFile}: ${parsed.error.issues[0]?.message}` };
    } catch (err) {
      return { config: playbookConfigSchema.parse({}), origin: 'empty', error: `${p.configFile}: ${String(err)}` };
    }
  }
  if (PRESETS[p.id]) return { config: playbookConfigSchema.parse(PRESETS[p.id]), origin: 'preset' };
  return { config: playbookConfigSchema.parse({}), origin: 'empty' };
}

export function playbookReady(p: Playbook): { ok: boolean; problems: string[] } {
  const problems: string[] = [];
  if (!p.rootDir) problems.push(p.origin === 'team' ? 'El playbook aún no se ha descargado. Revisa la conexión en Ajustes.' : 'No está configurada la carpeta del playbook.');
  else if (!fs.existsSync(resolveIn(p, p.masterPrompt))) problems.push(`Prompt maestro: no existe ${p.masterPrompt}`);
  const cfg = loadConfig(p);
  if (cfg.error) problems.push(cfg.error);
  return { ok: problems.length === 0, problems };
}

/** Which kind of video an episode is: its format, the options it chose and its visual style. */
export type EpisodeFormat = Pick<EpisodeState, 'format' | 'formatOptions'> & Partial<Pick<EpisodeState, 'visualStyle'>>;

/** The config an episode follows (the playbook's own kind without a format), with its style's sections and rules. */
export function episodeConfig(p: Playbook, e?: EpisodeFormat): PlaybookConfig {
  return forFormat(loadConfig(p).config, e?.format, e?.formatOptions, e?.visualStyle);
}

/** The visual style the episode really uses (undefined = Normal) and what the playbook says about it. */
export function episodeStyle(p: Playbook, e: EpisodeFormat): { style?: VisualStyle; config?: PlaybookStyle } {
  const cfg = loadConfig(p).config;
  const style = effectiveStyle(cfg, e.format, e.formatOptions, e.visualStyle);
  return { style, config: style ? cfg.styles[style] : undefined };
}

/** The steps the episode does not use: its format's and its style's. */
export function episodeSkips(p: Playbook, e: EpisodeFormat): string[] {
  return skippedSteps(loadConfig(p).config, e.format, e.formatOptions, e.visualStyle);
}

/** The episode's format with its chosen options; undefined for the playbook's own kind (Episodio). */
export function episodeFormat(p: Playbook, e: EpisodeFormat): PlaybookFormat | undefined {
  return formatOf(loadConfig(p).config, e.format, e.formatOptions);
}

/** The part of the master prompt the brain gets for one step of that episode. */
export function stepContext(p: Playbook, step: StepId, e?: EpisodeFormat): { text: string; missing: string[] } {
  const sections = sliceSections(read(p, p.masterPrompt));
  return composeSections(sections, sectionsFor(episodeConfig(p, e), step));
}

export function sectionStatus(p: Playbook): { id: string; title: string; found: boolean; text?: string }[] {
  const sections = sliceSections(read(p, p.masterPrompt));
  const cfg = loadConfig(p).config;
  const formatSections = [...Object.values(cfg.formats).flatMap((f) => [f, ...f.options.flatMap((o) => o.choices)]), ...Object.values(cfg.styles)].flatMap((x) => Object.values(x.sections ?? {}).flat());
  const ids = [...new Set([...cfg.always, ...Object.values(cfg.sections).flat(), ...formatSections])];
  return ids.map((id) => ({ id, title: sections.get(id)?.title ?? '', found: sections.has(id), text: sections.get(id)?.text }));
}
