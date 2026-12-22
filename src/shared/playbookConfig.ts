// What a playbook tells AdFlow about itself: which sections of its master prompt each step gets
// and how a script is checked. It lives in the playbook's own repo (adflow.playbook.json); AdFlow
// ships presets only as a fallback, so the app itself carries no brand rules.
import { z } from 'zod';
import type { StepId } from './types';
import { readingProblems, sceneDuration, sceneKind, type Script, type ScriptCheck, type SceneKind } from './schemas';
import { invitePattern } from './invite';
import { EPISODE_STYLES, styleAvailable, type StyleShape, type VisualStyle } from './visualStyles';

const range = z.tuple([z.number(), z.number()]);

const scriptRulesSchema = z.object({
  durationS: range.optional(),
  /** The first scene's tipo must contain this (e.g. "clip" for a hook with real video). */
  hookTipoIncludes: z.string().optional(),
  /** How many scenes of a kind (real, 2d, logo, final). */
  kindCount: z.record(z.string(), range).default({}),
  requiredKinds: z.array(z.string()).default([]),
  lastKind: z.string().optional(),
  /** Words that must appear somewhere in the scenes (regex, case-insensitive). */
  mentions: z.array(z.object({ id: z.string(), label: z.string(), pattern: z.string(), missing: z.string().optional() })).default([]),
});

/** What a format, or one choice of its options, sets about how the video is made. No defaults: unset = inherited. */
const formatFields = z.object({
  /** Remotion template folder next to the master prompt (default: plantilla-proyecto). */
  template: z.string().optional(),
  /** Sections per step that replace the playbook's for those steps. */
  sections: z.record(z.string(), z.array(z.string())).optional(),
  script: scriptRulesSchema.optional(),
  closingLine: z.string().optional(),
  /** Steps this format does not use: approved as «No aplica» when Preparación is approved. */
  skipSteps: z.array(z.string()).optional(),
  /** Replaces the Episodio rules (clips, dialogue) in the script prompt. */
  scriptNote: z.string().optional(),
  /** Replaces the Episodio montage rules (logo, 2D scenes, voz.tsx) in the render prompt. */
  renderNote: z.string().optional(),
  /** Files of the episode folder the render needs (e.g. the avatar video), with what to tell the person. */
  requiredFiles: z.array(z.object({ path: z.string(), missing: z.string() })).optional(),
  /**
   * Word timings the template reads: `from` (a file of the episode folder) is transcribed into `to`
   * (under the project's public/) with the playbook's herramientas/tiempos_palabras.py, again when it changes.
   */
  transcribe: z.array(z.object({ from: z.string(), to: z.string() })).optional(),
  /** The Robly the scene images get as reference (path in the playbook), in place of the official flat one: e.g. a 3D toy Robly. */
  roblyReference: z.string().optional(),
});

const briefField = z.object({ label: z.string(), placeholder: z.string().optional() });

/**
 * Another kind of video the playbook can make (Presentador, Reto, Informativo…). Without one, an episode
 * is the playbook's own kind («Episodio»). What a format sets replaces the playbook's value; the rest is shared.
 */
const formatSchema = formatFields.extend({
  label: z.string(),
  description: z.string().optional(),
  /** One short line for the format's card (the description is shown when its preview is enlarged). */
  tagline: z.string().optional(),
  /**
   * Choices the person makes for this format (who appears, the visual style…). The chosen one's
   * values replace the format's. The first choice is the default.
   */
  options: z
    .array(
      z.object({
        id: z.string(),
        label: z.string(),
        choices: z.array(formatFields.extend({ id: z.string(), label: z.string(), description: z.string().optional() })).min(1),
      }),
    )
    .default([]),
  /** What the episode's fields mean in this format (labels of «Nuevo episodio»; the panel's AI reads them too). */
  brief: z.object({ summary: briefField.optional(), before: briefField.optional(), after: briefField.optional() }).optional(),
});

/**
 * What a visual style (AdFlow's list: visualStyles.ts) changes in this playbook when an episode uses it.
 * Sections and skipped steps are added to the format's; script rules replace only the keys they set
 * (kindCount by kind, mentions are added); the notes go after the format's.
 */
const styleSchema = z.object({
  sections: z.record(z.string(), z.array(z.string())).optional(),
  skipSteps: z.array(z.string()).optional(),
  /** Steps the style needs even if the format skips them (Caricatura 3D brings its own images to a «Solo 2D»). */
  needsSteps: z.array(z.string()).optional(),
  script: scriptRulesSchema.partial().optional(),
  scriptNote: z.string().optional(),
  renderNote: z.string().optional(),
  /** The Robly the scene images get as reference (path in the playbook), e.g. a 3D toy Robly. */
  roblyReference: z.string().optional(),
});

export const playbookConfigSchema = z.object({
  name: z.string().optional(),
  /** Sections of the master prompt every step gets. */
  always: z.array(z.string()).default([]),
  /** Sections each step gets (ids: "N", "N-X", "pasoN", "intro"). */
  sections: z.record(z.string(), z.array(z.string())).default({}),
  script: scriptRulesSchema.default({ kindCount: {}, requiredKinds: [], mentions: [] }),
  /** Closing line spoken over the standard end scene, if the playbook has one. */
  closingLine: z.string().optional(),
  formats: z.record(z.string(), formatSchema).default({}),
  styles: z.record(z.string(), styleSchema).default({}),
});

export type PlaybookConfig = z.infer<typeof playbookConfigSchema>;
export type PlaybookFormat = z.infer<typeof formatSchema>;
export type PlaybookStyle = z.infer<typeof styleSchema>;
/** The options an episode chose, by option id (e.g. { visual: "solo-2d" }). */
export type FormatChoices = Record<string, string>;

/** The playbook's own kind of video, used when an episode has no format. */
export const DEFAULT_FORMAT = 'episodio';

export interface FormatInfo {
  id: string;
  label: string;
  description?: string;
  tagline?: string;
  options: { id: string; label: string; choices: { id: string; label: string; description?: string; skipSteps?: string[]; template?: string }[] }[];
  brief?: PlaybookFormat['brief'];
  skipSteps?: string[];
  template?: string;
}

/** What decides which visual styles a format can use (the Episodio: only EPISODE_STYLES). */
export type FormatShape = StyleShape;

/** Pure: the shape of a format with those choices (a chosen option's values replace the format's, as in formatOf). */
export function formatShape(f: FormatInfo | undefined, picked: FormatChoices = {}): FormatShape {
  if (!f || f.id === DEFAULT_FORMAT) return { only: EPISODE_STYLES };
  return f.options.reduce<FormatShape>((s, o) => {
    const c = o.choices.find((x) => x.id === picked[o.id]) ?? o.choices[0];
    return { skipSteps: c.skipSteps ?? s.skipSteps, template: c.template ?? s.template };
  }, { skipSteps: f.skipSteps, template: f.template });
}

/** The visual style an episode really uses: the chosen one if its format can use it, else none (Normal). */
export function effectiveStyle(cfg: PlaybookConfig, id?: string, choices?: FormatChoices, style?: VisualStyle): VisualStyle | undefined {
  if (!style || style === 'normal') return undefined;
  const f = formatOf(cfg, id, choices);
  return styleAvailable(style, f ? { skipSteps: f.skipSteps, template: f.template } : { only: EPISODE_STYLES }) ? style : undefined;
}

/** The steps an episode skips: its format's and its style's, minus what the style needs. */
export function skippedSteps(cfg: PlaybookConfig, id?: string, choices?: FormatChoices, style?: VisualStyle): string[] {
  const s = effectiveStyle(cfg, id, choices, style);
  const sc = s ? cfg.styles[s] : undefined;
  const skips = [...(formatOf(cfg, id, choices)?.skipSteps ?? []), ...(sc?.skipSteps ?? [])];
  return [...new Set(skips)].filter((step) => !sc?.needsSteps?.includes(step));
}

/** The formats a person can pick (Nuevo episodio, Preparación): the playbook's own first. */
export function formatList(cfg: PlaybookConfig): FormatInfo[] {
  const info = (id: string, f: PlaybookFormat): FormatInfo => ({
    id,
    label: f.label,
    description: f.description,
    tagline: f.tagline,
    options: f.options.map((o) => ({ id: o.id, label: o.label, choices: o.choices.map(({ id, label, description, skipSteps, template }) => ({ id, label, description, skipSteps, template })) })),
    brief: f.brief,
    skipSteps: f.skipSteps,
    template: f.template,
  });
  return [
    { id: DEFAULT_FORMAT, label: 'Episodio', description: 'Caso de uso de un tipo de negocio: escenas reales, 2D, logo y escena final.', options: [] },
    ...Object.entries(cfg.formats).filter(([id]) => id !== DEFAULT_FORMAT).map(([id, f]) => info(id, f)),
  ];
}

/** Pure: the choice of each option (the first one when unset or no longer offered). */
export function chosen(f: PlaybookFormat, choices: FormatChoices = {}): FormatChoices {
  return Object.fromEntries(f.options.map((o) => [o.id, (o.choices.find((c) => c.id === choices[o.id]) ?? o.choices[0]).id]));
}

/**
 * The format as an episode with those choices makes it: each chosen option's values over the format's
 * (sections step by step). Undefined for the playbook's own kind (or a format it no longer has).
 */
export function formatOf(cfg: PlaybookConfig, id?: string, choices?: FormatChoices): PlaybookFormat | undefined {
  const base = id && id !== DEFAULT_FORMAT ? cfg.formats[id] : undefined;
  if (!base) return undefined;
  const picked = chosen(base, choices);
  return base.options.reduce<PlaybookFormat>((f, o) => {
    const { id: _id, label: _label, description: _d, ...set } = o.choices.find((c) => c.id === picked[o.id])!;
    const defined = Object.fromEntries(Object.entries(set).filter(([, v]) => v !== undefined));
    return { ...f, ...defined, sections: { ...f.sections, ...set.sections } };
  }, base);
}

/**
 * The config as an episode of that format (and visual style) sees it: the format's values over the
 * playbook's, then the style's sections added and its script rules over those.
 */
export function forFormat(cfg: PlaybookConfig, id?: string, choices?: FormatChoices, style?: VisualStyle): PlaybookConfig {
  const f = formatOf(cfg, id, choices);
  const base = f ? { ...cfg, sections: { ...cfg.sections, ...f.sections }, script: f.script ?? cfg.script, closingLine: f.closingLine ?? cfg.closingLine } : cfg;
  const s = effectiveStyle(cfg, id, choices, style);
  const st = s ? cfg.styles[s] : undefined;
  if (!st) return base;
  const sections = { ...base.sections };
  for (const [step, ids] of Object.entries(st.sections ?? {})) sections[step] = [...new Set([...(sections[step] ?? []), ...ids])];
  const r = st.script ?? {};
  const defined = Object.fromEntries(Object.entries(r).filter(([k, v]) => v !== undefined && k !== 'kindCount' && k !== 'mentions'));
  const script = { ...base.script, ...defined, kindCount: { ...base.script.kindCount, ...r.kindCount }, mentions: [...base.script.mentions, ...(r.mentions ?? [])] };
  return { ...base, sections, script };
}

export function sectionsFor(cfg: PlaybookConfig, step: StepId): string[] {
  return [...cfg.always, ...(cfg.sections[step] ?? [])];
}

const KIND_LABEL: Record<string, string> = { real: 'reales', '2d': '2D', logo: 'de logo', final: 'finales' };

/** Acceptance checks of the script step, as the playbook defines them. */
export function checkScript(script: Script, cfg: PlaybookConfig): ScriptCheck[] {
  const rules = cfg.script;
  const scenes = script.escenas;
  const kinds = scenes.map((s) => sceneKind(s.tipo));
  const checks: ScriptCheck[] = [];

  if (rules.durationS) {
    const total = scenes.reduce((sum, s) => sum + sceneDuration(s), 0);
    const [min, max] = rules.durationS;
    checks.push({ id: 'duration', label: `Duración ${min}–${max} s`, ok: total >= min && total <= max, detail: `${total.toFixed(1)} s en total` });
  }
  if (rules.hookTipoIncludes) {
    const first = scenes[0];
    checks.push({
      id: 'hook',
      label: 'Gancho con video real',
      ok: !!first && first.tipo.toLowerCase().includes(rules.hookTipoIncludes),
      detail: first ? `${first.id}: ${first.tipo}` : 'Sin escenas',
    });
  }
  for (const [kind, [min, max]] of Object.entries(rules.kindCount)) {
    const n = kinds.filter((k) => k === kind).length;
    checks.push({
      id: `count-${kind}`,
      label: min === max ? `${min} escenas ${KIND_LABEL[kind] ?? kind}` : `${min}–${max} escenas ${KIND_LABEL[kind] ?? kind}`,
      ok: n >= min && n <= max,
      detail: `${n} escenas ${KIND_LABEL[kind] ?? kind}`,
    });
  }
  for (const kind of rules.requiredKinds) {
    const ok = kinds.includes(kind as SceneKind);
    checks.push({ id: `kind-${kind}`, label: kind === 'logo' ? 'Logo intermedio' : `Escena ${kind}`, ok, detail: ok ? 'Incluido' : `Falta la escena ${kind}` });
  }
  if (rules.lastKind) {
    const ok = kinds[kinds.length - 1] === rules.lastKind;
    checks.push({ id: 'last', label: rules.lastKind === 'final' ? 'Escena final estándar' : `Termina en ${rules.lastKind}`, ok, detail: ok ? 'Al final' : 'Debe ser la última escena' });
  }
  // AdFlow's own check, for every playbook: each on-screen text gets time to be read.
  const slow = readingProblems(script);
  const secs = (x: number) => `${x.toFixed(1).replace('.', ',')} s`;
  checks.push({
    id: 'reading',
    label: 'Tiempo para leer los textos',
    ok: slow.length === 0,
    detail: slow.length ? slow.map((p) => `${p.id}: ${p.words} palabras en ${secs(p.has)}, necesita ${secs(p.need)}`).join(' · ') : 'Cada texto en pantalla dura lo que toma leerlo',
  });
  const text = JSON.stringify(scenes).toLowerCase();
  for (const m of rules.mentions) {
    const ok = new RegExp(invitePattern(m.pattern), 'i').test(text);
    checks.push({ id: m.id, label: m.label, ok, detail: ok ? 'Sí' : (m.missing ?? 'No aparece') });
  }
  return checks;
}
