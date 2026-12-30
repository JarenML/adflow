// Episode source of one's own playbook: a list on this computer, with no panel and no team.
import fs from 'node:fs';
import path from 'node:path';
import type { NewEpisodeBusinessType, NewEpisodeInput, NewEpisodeSuggestion } from '@shared/api';
import { formatList } from '@shared/playbookConfig';
import type { SourceEpisode } from '@shared/types';
import { runBrain } from '../brain/claudeCli';
import { brandFor } from '../ownPlaybook';
import { loadConfig } from '../playbook';
import { activePlaybook, getDataDir, loadSettings, ownPlaybookDir, writeJson } from '../store';
import type { EpisodeSource } from './types';

type Row = SourceEpisode & { before?: string; after?: string };
const file = () => path.join(ownPlaybookDir(), 'episodios.json');
const read = (): Row[] => (fs.existsSync(file()) ? JSON.parse(fs.readFileSync(file(), 'utf8')) : []);
const change = (id: string, set: Partial<Row>) => writeJson(file(), read().map((r) => (r.id === id ? { ...r, ...set, updatedAt: new Date().toISOString() } : r)));

/** Id 0: a name with no record in a CRM (the form then sends the name). */
export const localBusinessTypes = (): NewEpisodeBusinessType[] =>
  ['Restaurantes', 'Tiendas', 'Clínicas', 'Talleres', 'Salones de belleza', 'Cursos y academias', 'Servicios profesionales'].map((name) => ({ id: 0, name }));

export function createLocalEpisode(input: NewEpisodeInput): string {
  const businessType = input.businessType?.trim();
  const title = input.title.trim();
  if (!businessType || !title) throw new Error('Revisa el episodio: falta el tipo de negocio o el título.');
  const rows = read();
  const id = `local:${Math.max(0, ...rows.map((r) => Number(r.id.slice(6)))) + 1}`;
  const now = new Date().toISOString();
  const number = Math.max(0, ...rows.filter((r) => r.businessType === businessType).map((r) => r.number ?? 0)) + 1;
  const { before, after, format, options } = input.details;
  writeJson(file(), [...rows, { id, number, businessType, title, solution: '', summary: input.summary, before, after, format, formatOptions: options, status: 'pendiente', createdAt: now, updatedAt: now } satisfies Row]);
  return id;
}

/** «Proponer con IA» without a panel: the person's own Claude writes it. */
export async function suggestLocalEpisode(businessType: string, idea: string, format?: string): Promise<NewEpisodeSuggestion> {
  const s = loadSettings();
  const pb = activePlaybook(s);
  const brand = brandFor(pb);
  const formats = formatList(loadConfig(pb).config).filter((f) => f.id !== 'episodio');
  const kinds = format === 'auto' ? formats : formats.filter((f) => f.id === format);
  const done = read().filter((r) => r.businessType === businessType).map((r) => `«${r.title}»`);
  const cwd = path.join(getDataDir(), 'propuestas');
  fs.mkdirSync(cwd, { recursive: true });
  const r = await runBrain({
    cwd,
    tools: ['Read'],
    model: s.claude.model,
    effort: 'low',
    configDir: s.claude.accounts.find((a) => a.id === s.claude.defaultAccount)?.configDir || undefined,
    prompt: `Propón UN video corto para redes, en español sencillo.
${format ? `Tipo de video: ${kinds.map((k) => `${k.id} (${k.description ?? k.label}${k.options.map((o) => `; opción ${o.id}: ${o.choices.map((c) => c.id).join(' | ')}`).join('')})`).join('; ')}` : `Tipo de negocio: ${businessType}. Es un caso: un problema concreto y cómo cambia.`}
${kinds[0]?.brief && format !== 'auto' ? `"summary": ${kinds[0].brief.summary?.label}. "before": ${kinds[0].brief.before?.label}. "after": ${kinds[0].brief.after?.label}.` : ''}
${brand?.about ? `Quién lo publica: ${brand.name ?? ''} ${brand.about}` : 'No nombres ninguna empresa.'}
${idea ? `Idea de la persona (respétala): ${idea}` : 'Elige una situación concreta y poco vista.'}
${done.length ? `Ya existen, no los repitas: ${done.join(', ')}` : ''}
Sin cifras de resultados ni promesas. No leas ni escribas archivos. Responde SOLO con este JSON:
{"title": "hasta 60 caracteres", "summary": "1 o 2 frases", "before": "1 a 3 frases", "after": "1 a 3 frases"${format === 'auto' ? ', "format": "id del tipo", "options": {}, "why": "por qué ese tipo, en una frase"' : ''}}`,
  });
  if (!r.ok) throw new Error(`Claude no pudo proponer el episodio: ${r.error ?? 'sin respuesta'}`);
  let j: Record<string, unknown>;
  try {
    j = JSON.parse(/\{[\s\S]*\}/.exec(r.text)?.[0] ?? '');
  } catch {
    throw new Error('Claude no pudo proponer el episodio. Vuelve a intentarlo.');
  }
  const str = (k: string) => (typeof j[k] === 'string' ? (j[k] as string).trim() : '');
  if (!str('title')) throw new Error('Claude no pudo proponer el episodio. Vuelve a intentarlo.');
  const picked = kinds.find((k) => k.id === str('format'));
  return { title: str('title'), summary: str('summary'), before: str('before'), after: str('after'), ...(format === 'auto' && { format: (picked ?? kinds[0])?.id, why: str('why') }) };
}

export const localSource: EpisodeSource = {
  id: 'local',
  name: 'Mis episodios',
  description: 'Los episodios de tu propio playbook, en esta computadora.',
  implemented: true,
  shared: false,
  list: async () => read().map(({ before: _b, after: _a, ...r }) => r),
  async brief(_p, id) {
    const r = read().find((x) => x.id === id);
    if (!r) return '';
    const line = (label: string, v?: string) => (v?.trim() ? `- **${label}:** ${v.replace(/\s+/g, ' ').trim()}` : '');
    return [line('De qué trata', r.summary), line('Antes', r.before), line('Después', r.after)].filter(Boolean).join('\n');
  },
  claim: async () => {},
  report: async (_p, id, progress) => change(id, { status: progress.status }),
  async discard(_p, id) {
    change(id, { status: 'pendiente' });
    return true;
  },
};
