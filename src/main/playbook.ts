// Reads the active playbook from disk: a repo on this computer (origin folder) or the copy downloaded
// from the team admin (origin team, kept up to date by teamPlaybook.ts).
import fs from 'node:fs';
import path from 'node:path';
import { STEPS, type EpisodeState, type Playbook, type PlaybookOutline, type StepId } from '@shared/types';
import { effectiveStyle, formatOf, forFormat, playbookConfigSchema, sectionsFor, skippedSteps, type PlaybookConfig, type PlaybookFormat, type PlaybookStyle } from '@shared/playbookConfig';
import { VISUAL_STYLES, type VisualStyle } from '@shared/visualStyles';
import { BUILTIN_STYLES, STYLE_SECTION, withBuiltinStyles } from '@shared/builtinStyles';
import { composeSections, sliceSections, type Section } from './playbookParse';
import { neutral } from './brain/neutral';
import { OWN_PLAYBOOK, readBrand, resolveIn } from './store';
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

/** AdFlow's own styles (rules, notes and Remotion pieces): src/estilos, copied to dist/estilos by the build. */
export const STYLES_DIR = path.join(__dirname, '../estilos');

/** The playbook's config plus the visual styles AdFlow ships (the playbook wins where it defines one). */
export function loadConfig(p: Playbook): LoadedConfig {
  const c = readConfig(p);
  const config = withBuiltinStyles(c.config);
  if (p.id !== OWN_PLAYBOOK) return { ...c, config };
  // The styles ask for the example brand's mascot, which this one does not have.
  const styles = Object.fromEntries(Object.entries(config.styles).map(([id, s]) => [id, s.script?.mentions ? { ...s, script: { ...s.script, mentions: s.script.mentions.filter((m) => m.id !== 'robly') } } : s]));
  return { ...c, config: { ...config, styles } };
}

function readConfig(p: Playbook): LoadedConfig {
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
  return composeStep(sliceSections(read(p, p.masterPrompt)), sectionsFor(episodeConfig(p, e), step));
}

let ownSections: Map<string, Section> | undefined;
/** The playbook's sections with AdFlow's style sections added as «estilo:N». */
function withStyleSections(sections: Map<string, Section>): Map<string, Section> {
  ownSections ??= new Map([...sliceSections(fs.readFileSync(path.join(STYLES_DIR, 'estilos.md'), 'utf8'))].map(([id, s]) => [STYLE_SECTION + id, { ...s, id: STYLE_SECTION + id }]));
  return new Map([...sections, ...ownSections]);
}
/** §1-E (the rules every style shares) is the playbook's, or AdFlow's if it has none. */
const COMMON = '1-E';
const commonId = (sections: Map<string, Section>, id: string) => (id === COMMON && !sections.has(COMMON) ? STYLE_SECTION + COMMON : id);

export function composeStep(sections: Map<string, Section>, ids: string[]): { text: string; missing: string[] } {
  return composeSections(withStyleSections(sections), ids.map((id) => commonId(sections, id)));
}

export function sectionStatus(p: Playbook): { id: string; title: string; found: boolean; text?: string }[] {
  const own = sliceSections(read(p, p.masterPrompt));
  const sections = withStyleSections(own);
  const cfg = loadConfig(p).config;
  const formatSections = [...Object.values(cfg.formats).flatMap((f) => [f, ...f.options.flatMap((o) => o.choices)]), ...Object.values(cfg.styles)].flatMap((x) => Object.values(x.sections ?? {}).flat());
  const ids = [...new Set([...cfg.always, ...Object.values(cfg.sections).flat(), ...formatSections].map((id) => commonId(own, id)))];
  return ids.map((id) => ({ id, title: sections.get(id)?.title ?? '', found: sections.has(id), text: sections.get(id)?.text }));
}

/**
 * What the playbook holds, organized for a person: the general rules, what each step adds to them, the
 * formats and the visual styles (AdFlow's or the playbook's). Without a downloaded playbook, the styles are still there.
 */
export function playbookOutline(p: Playbook): PlaybookOutline {
  const cfg = loadConfig(p).config;
  // As Claude gets it: with the brand of this playbook.
  const brand = p.id === OWN_PLAYBOOK ? readBrand() : null;
  const say = <T extends string | undefined>(t: T) => (t && brand ? (neutral(t, brand) as T) : t);
  const own = p.rootDir && fs.existsSync(resolveIn(p, p.masterPrompt)) ? sliceSections(read(p, p.masterPrompt)) : new Map<string, Section>();
  const sections = withStyleSections(own);
  const list = (ids: string[]) =>
    [...new Set(ids.map((id) => commonId(own, id)))].map((id) => ({ id, title: sections.get(id)?.title ?? '', found: sections.has(id), text: say(sections.get(id)?.text) }));
  return {
    general: list(cfg.always),
    steps: STEPS.map((s) => ({ id: s.id, label: s.label, hint: s.hint, sections: list((cfg.sections[s.id] ?? []).filter((id) => !cfg.always.includes(id))) })),
    formats: Object.entries(cfg.formats).map(([id, f]) => ({
      id,
      label: f.label,
      hint: f.tagline ?? f.description ?? '',
      sections: list([f, ...f.options.flatMap((o) => o.choices)].flatMap((x) => Object.values(x.sections ?? {}).flat())),
    })),
    styles: VISUAL_STYLES.map(({ id }) => {
      const st = cfg.styles[id];
      const rules = list(Object.values(st?.sections ?? {}).flat().filter((x) => x !== COMMON)).map((x) => x.text);
      // A style without a section of its own is told only by its notes.
      const text = rules.some(Boolean) ? rules.filter(Boolean).join('\n\n') : [st?.scriptNote && `### Guion\n\n${st.scriptNote}`, st?.renderNote && `### Montaje\n\n${st.renderNote}`].filter(Boolean).join('\n\n');
      return { id, fromPlaybook: !brand && !!st && st !== BUILTIN_STYLES[id], text: say(text || undefined) };
    }),
  };
}
