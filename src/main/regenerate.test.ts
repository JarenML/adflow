// «Regenerar» and the changes of the chat that wait in other steps, with the real pipeline and files on disk.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeEach, expect, it, vi } from 'vitest';
import type { EpisodeState, StepId } from '@shared/types';

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'adflow-regen-'));
vi.mock('electron', () => ({ app: { getPath: () => root, isPackaged: false, getAppPath: () => process.cwd() } }));
const brain = vi.hoisted(() => ({ answer: '', ok: true, prompts: [] as string[] }));
vi.mock('./brain/claudeCli', async (original) => ({
  ...(await original<typeof import('./brain/claudeCli')>()),
  runBrain: async (o: { prompt: string; onEvent: (e: unknown) => void }) => {
    brain.prompts.push(o.prompt);
    if (brain.answer) o.onEvent({ kind: 'text', text: brain.answer });
    return { ok: brain.ok, sessionId: 's', error: brain.ok ? undefined : 'falló' };
  },
}));
vi.mock('./playbook', async (original) => ({ ...(await original<object>()), stepContext: () => ({ text: '', sections: [] }) }));
vi.mock('./providers/codexImage', () => ({
  // Draws only what is not stopped, as Codex does.
  generateWithCodex: (o: { file: string; signal: AbortSignal }) => {
    brain.prompts.push(o.file);
    return new Promise((res) => o.signal.addEventListener('abort', () => res({ ok: false, error: 'Cancelado' })));
  },
}));
const { initStore, newEpisodeSteps, saveEpisode } = await import('./store');
const { Pipeline } = await import('./pipeline');

const dir = path.join(root, 'ep');
const FILES = ['guion.md', 'escenas.json', 'images-9x16/S01.png', 'video/S01.mp4', 'voces/n.mp3', 'remotion/a.tsx', 'ep.mp4', 'anuncio.md', 'web/captura.png'];
const has = (f: string) => fs.existsSync(path.join(dir, f));
let p: InstanceType<typeof Pipeline>;

beforeEach(() => {
  fs.rmSync(dir, { recursive: true, force: true });
  initStore(root);
  for (const f of FILES) {
    fs.mkdirSync(path.dirname(path.join(dir, f)), { recursive: true });
    fs.writeFileSync(path.join(dir, f), f.endsWith('.json') ? '{"escenas":[{"id":"S01","tipo":"imagen","inicio":0,"fin":3,"locucion":"Hola a todos."}]}' : 'x');
  }
  const steps = newEpisodeSteps();
  for (const s of Object.keys(steps) as StepId[]) steps[s] = { status: 'approved' };
  saveEpisode({
    id: 'e1', title: 'Prueba', dir, slug: 'ep', current: 'publish', steps, delivered: { at: 'x' }, costs: [], versions: {}, createdAt: 'x',
    providers: {}, brain: { account: '', model: '', sessions: { script: 'a', images: 'b', videos: 'c', render: 'd', publish: 'e' } },
  } as unknown as EpisodeState);
  const nothing = () => {};
  p = new Pipeline({ episode: nothing, activity: nothing, queue: nothing, pickFile: async () => null, autoUpload: async () => {} } as never);
  Object.assign(brain, { answer: '', ok: true, prompts: [] });
});
afterAll(() => fs.rmSync(root, { recursive: true, force: true }));

it('keeps what was chosen and puts the rest away', () => {
  const e = p.regenerate('e1', { keep: ['script', 'voice'] });
  expect(FILES.filter(has)).toEqual(['guion.md', 'escenas.json', 'voces/n.mp3', 'web/captura.png']);
  expect(has('.adflow/versions/regenerar-1/video/S01.mp4')).toBe(true);
  expect(has('.adflow/versions/regenerar-1/ep.mp4')).toBe(true);
  expect([e.current, e.steps.images.status, e.steps.voice.status, e.delivered, e.reworking]).toEqual(['images', 'ready', 'approved', undefined, true]);
  expect(e.brain.sessions).toEqual({ script: 'a' });
});

it('all or nothing: a file that cannot be moved leaves the episode as it was', () => {
  const real = fs.renameSync;
  const spy = vi.spyOn(fs, 'renameSync').mockImplementation((a, b) => {
    if (String(a).endsWith('ep.mp4') && !String(a).includes('versions')) throw Object.assign(new Error('EBUSY'), { path: a });
    real(a, b);
  });
  expect(() => p.regenerate('e1', { keep: [] })).toThrow(/ep\.mp4/);
  spy.mockRestore();
  expect(FILES.every(has)).toBe(true);
  expect(p.get('e1').steps.script.status).toBe('approved');
});

it('from Entrega: a change of two steps waits in both, applies in order and stays if it fails', async () => {
  brain.answer = 'Lo cambio.\n[[CAMBIO guion]] S01: decir hola.\n[[CAMBIO render]] S01: título más grande.';
  await p.act('e1', { step: 'publish', type: 'ask', message: 'cambia la S01' });
  expect(p.get('e1').steps.script.pending).toBeUndefined();
  await p.act('e1', { step: 'publish', type: 'confirmChange', accept: true });
  expect(p.get('e1').steps.script.pending?.[0].summary).toBe('S01: decir hola.');
  await expect(p.act('e1', { step: 'render', type: 'applyPending' })).rejects.toThrow(/Guion/);

  Object.assign(brain, { answer: '', ok: false });
  await p.act('e1', { step: 'script', type: 'applyPending' });
  expect(p.get('e1').steps.script.pending).toHaveLength(1);

  brain.ok = true;
  await p.act('e1', { step: 'script', type: 'applyPending' });
  expect(brain.prompts.at(-1)).toContain('S01: decir hola.');
  expect(p.get('e1').steps.script.pending).toBeUndefined();
  expect(p.get('e1').steps.render.pending).toHaveLength(1);
});

it('images: «Detener» leaves none «Generando» and starts no other one', async () => {
  const img = (n: number, referencias: string[] = []) => ({ escena: `S0${n}`, archivo: `images-9x16/n${n}.png`, prompt: 'Una imagen de prueba larga.', referencias });
  fs.writeFileSync(path.join(dir, 'prompts_imagenes.json'), JSON.stringify({ imagenes: [img(1), img(2, ['images-9x16/n1.png'])] }));
  const e = p.get('e1');
  e.providers.image = 'codex-cli';
  e.steps.images = { status: 'review' };
  saveEpisode(e);
  const run = p.act('e1', { step: 'images', type: 'generate' });
  await vi.waitFor(() => expect(brain.prompts).toHaveLength(1));
  expect(p.images('e1').map((i) => i.status)).toEqual(['working', 'working']);
  await p.act('e1', { step: 'images', type: 'cancel' });
  await run;
  expect(brain.prompts).toEqual(['images-9x16/n1.png']);
  expect(p.images('e1').map((i) => i.status)).toEqual(['error', 'pending']);
});
