import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, expect, it, vi } from 'vitest';
import type { EpisodeState } from '@shared/types';
import type { CoverItem } from '@shared/covers';

vi.mock('electron', () => ({ app: { getPath: () => os.tmpdir(), isPackaged: false } }));
const { projectEntries, writeZip } = await import('./exportProject');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'adflow-zip-'));
afterAll(() => fs.rmSync(dir, { recursive: true, force: true }));
const put = (rel: string, data: string | Buffer) => {
  fs.mkdirSync(path.dirname(path.join(dir, rel)), { recursive: true });
  fs.writeFileSync(path.join(dir, rel), data);
  return rel;
};
const episode = { id: 'e1', dir, title: 'Viejo', businessType: 'Clínicas dentales', source: { id: 'produccion-redes', episodeId: 'team:4' } } as EpisodeState;
const cover = (variant: string, current: boolean) =>
  ({ variant, current, complete: true, files: { '9x16': { file: put(`miniaturas/${variant}-9.jpg`, `${variant}9`) }, '4x5': { file: put(`miniaturas/${variant}-4.jpg`, `${variant}4`) } } }) as unknown as CoverItem;

it('exports what the panel keeps, with its cover first, in a ZIP other tools can open', async () => {
  put('guion.md', '# Guion con ñ');
  put('escenas.json', '{"a":1}');
  const big = Buffer.alloc(3_000_000, 7);
  const { entries, missing } = projectEntries({
    episode,
    remote: { businessType: 'Clínicas dentales', title: 'Nuevo título', summary: 'S', solution: null, caseNumber: null, details: { before: 'a', after: 'b' } } as never,
    adCopy: '# Instagram\nhola\n# TikTok\nhola\n# Facebook\nhola\n# LinkedIn\nhola\n# LinkedIn · primer comentario\nlink',
    video: put('ep-final.mp4', big),
    feed: put('ep-feed.mp4', 'feed'),
    covers: [cover('ilustrada', false), cover('A', true)],
  });
  expect(missing).toEqual([]);
  const zip = path.join(dir, 'p.zip');
  await writeZip(zip, entries);
  expect(fs.existsSync(`${zip}.part`)).toBe(false);
  // Windows and macOS ship bsdtar, which reads ZIP and checks each CRC.
  const tar = process.platform === 'win32' ? path.join(process.env.SystemRoot!, 'System32', 'tar.exe') : 'bsdtar';
  const out = path.join(dir, 'out');
  fs.mkdirSync(out);
  execFileSync(tar, ['-xf', zip, '-C', out]);
  const m = JSON.parse(fs.readFileSync(path.join(out, 'proyecto.json'), 'utf8'));
  expect(m).toMatchObject({ format: 'robles-ai-social-project', version: 1, episode: { title: 'Nuevo título', details: { before: 'a', after: 'b' } }, script: { guion: '# Guion con ñ', escenas: '{"a":1}' }, comments: { linkedin: 'link' } });
  expect(m.covers.map((c: Record<string, string>) => c['9x16'])).toEqual(['miniaturas/A/9x16.jpg', 'miniaturas/ilustrada/9x16.jpg']);
  expect(fs.readFileSync(path.join(out, m.video['9x16'])).equals(big)).toBe(true);
  expect(fs.readFileSync(path.join(out, m.covers[0]['4x5']), 'utf8')).toBe('A4');
});

it('says what is missing and never exports a text without its link', () => {
  const base = { episode, remote: null, video: null, feed: null, covers: [] };
  expect(projectEntries({ ...base, adCopy: null }).missing).toHaveLength(5);
  expect(() => projectEntries({ ...base, adCopy: '# Instagram\n[ENLACE]' })).toThrow('ENLACE');
});

it('without a panel, the texts go ready to copy and the panel is not missed', () => {
  const own = { ...episode, source: { id: 'local', episodeId: 'x' } } as EpisodeState;
  const { entries, missing } = projectEntries({ episode: own, remote: null, video: null, feed: null, covers: [], adCopy: '# LinkedIn\nhola\n# LinkedIn · primer comentario\nlink' });
  const txt = entries.find((e) => e.name === 'textos/linkedin.txt') as { data: Buffer };
  expect(txt.data.toString()).toMatch(/^hola[^]*Primer comentario[^]*link$/);
  expect(missing.join()).not.toContain('panel');
});
