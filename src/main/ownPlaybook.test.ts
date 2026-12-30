import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('electron', () => ({ app: { getPath: () => os.tmpdir(), isPackaged: false }, safeStorage: { isEncryptionAvailable: () => false } }));

import { adLink, fillLinks } from '@shared/adCopy';
import { adLinkData } from '@shared/brief';
import type { Brand } from '@shared/brand';
import { BUILTIN_STYLES } from '@shared/builtinStyles';
import { playbookConfigSchema } from '@shared/playbookConfig';
import { STYLE_GROUPS } from '@shared/visualStyles';
import { brandBlock, neutral } from './brain/neutral';
import * as prompts from './brain/prompts';
import { composeStep, STYLES_DIR } from './playbook';
import { sliceSections } from './playbookParse';

const BASE = path.join(__dirname, '../playbook-base');
const none = { logo: false, mascot: false };
/** The example brand, as a person would see it (not a component's name). */
const EXAMPLE = /Robles\.(AI|IA)|(?<![<\w`\\/])Robly(?![\w`])|robles\.ai|punto\s+ei|Reporte Rápido|«R»/;
const read = (f: string) => fs.readFileSync(f, 'utf8');

function walk(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(dir, e.name)) : [path.join(dir, e.name)]));
}

describe('the base playbook', () => {
  const config = playbookConfigSchema.parse(JSON.parse(read(path.join(BASE, 'playbook.json'))));
  it('names no company and no mascot of anyone', () => {
    for (const f of walk(BASE)) expect(read(f), f).not.toMatch(/robl(y|es)|javier/i);
  });
  it('every section its config asks for exists', () => {
    const md = sliceSections(read(path.join(BASE, 'prompt.md')));
    const ids = [config.always, ...Object.values(config.sections), ...Object.values(config.formats).flatMap((f) => Object.values(f.sections ?? {}))];
    for (const x of ids) expect(composeStep(md, x as string[]).missing).toEqual([]);
  });
});

describe('neutral', () => {
  it('takes the example brand out of every rule and prompt Claude reads', () => {
    const texts = [read(path.join(STYLES_DIR, 'estilos.md')), JSON.stringify(BUILTIN_STYLES), ...Object.values(prompts).filter((x) => typeof x === 'string'), read(path.join(__dirname, 'brain/prompts.ts'))];
    for (const b of [{}, { name: 'Aurora', web: 'aurora.pe', mascotName: 'Miga' }] as Brand[]) for (const t of texts) {
      const hit = EXAMPLE.exec(neutral(t, b));
      expect(hit && neutral(t, b).slice(Math.max(0, hit.index - 80), hit.index + 80)).toBeNull();
    }
  });
  it('leaves the paths of this computer and the components alone', () => {
    const t = 'C:\\Users\\x\\robles.ai (W)\\ep y /home/robles.ai/x con <Robly /> y RoblyChibi';
    expect(neutral(t, { name: 'Aurora' })).toBe(t);
  });
  it('puts $ of a brand as typed', () => expect(neutral('Robles.AI', { name: 'Ca$h $& Co' })).toBe('Ca$h $& Co'));
  it('says what the brand does not have, so nothing is made up', () => {
    const empty = brandBlock({}, none);
    for (const x of ['no nombres ninguna empresa', 'No tiene web', 'No tiene logo', 'No tiene mascota']) expect(empty).toContain(x);
    const full = brandBlock({ name: 'Aurora', web: 'https://www.aurora.pe/', phrase: 'Pan de hoy', mascotName: 'Miga' }, { logo: true, mascot: true });
    expect(full).toContain('- Web: aurora.pe');
    expect(full).not.toMatch(/No tiene/);
  });
});

describe('links of one’s own playbook', () => {
  const d = adLinkData('', { title: 'Uno', businessType: 'Panaderías', solution: '' });
  it('go to its web, or nowhere', () => {
    expect(adLink('tiktok', { ...d, web: 'https://aurora.pe/pan' })).toMatch(/^https:\/\/aurora\.pe\/pan\?utm_source=tiktok/);
    expect(adLink('tiktok', { ...d, web: null })).toBe('');
    expect(fillLinks('# Instagram\nHola [ENLACE]', { ...d, web: null })).not.toMatch(/robles|ENLACE|http/);
  });
});

describe('the playbook in use', () => {
  let dir: string;
  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'adflow-own-'));

    vi.resetModules();
  });
  it('is one’s own once created; its episodes live here and the team’s stay the team’s', async () => {
    const store = await import('./store');
    store.initStore(dir);
    const own = await import('./ownPlaybook');
    const local = await import('./sources/local');
    expect(own.brandView()).toMatchObject({ brand: null, active: false });
    expect(store.activePlaybook(store.loadSettings()).id).not.toBe('propio');
    own.saveBrand({ name: ' Aurora ', phrase: 'Pan de hoy', web: '' });
    store.saveSettings({ ...store.loadSettings(), episodeSource: 'local' });
    const pb = store.activePlaybook(store.loadSettings());
    expect(pb).toMatchObject({ id: 'propio', name: 'Aurora' });
    expect(own.brandView().brand).toEqual({ name: 'Aurora', phrase: 'Pan de hoy' });
    expect(JSON.parse(read(path.join(pb.rootDir, pb.configFile!))).closingLine).toBe('Pan de hoy');
    expect(store.activePlaybook(store.loadSettings(), { playbookId: 'equipo' }).id).not.toBe('propio');
    const input = { businessType: 'Panaderías', title: 'Uno', summary: 's', details: { before: 'a', after: 'b' } };
    expect([local.createLocalEpisode(input), local.createLocalEpisode(input)]).toEqual(['local:1', 'local:2']);
    expect((await local.localSource.list(pb)).map((e) => e.number)).toEqual([1, 2]);
    expect(await local.localSource.brief(pb, 'local:1')).toContain('**Antes:** a');
    expect(STYLE_GROUPS.length).toBeGreaterThan(0);
  });
});
