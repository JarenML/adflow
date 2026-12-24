// «Eliminar», with the real pipeline and files on disk and a fake panel.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeEach, expect, it, vi } from 'vitest';
import type { EpisodeState, StepId } from '@shared/types';

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'adflow-delete-'));
vi.mock('electron', () => ({ app: { getPath: () => root, isPackaged: false, getAppPath: () => process.cwd() } }));
vi.mock('./playbook', async (original) => ({ ...(await original<object>()), stepContext: () => ({ text: '', sections: [] }) }));
vi.mock('./brain/claudeCli', async (original) => ({
  ...(await original<typeof import('./brain/claudeCli')>()),
  // Works until it is stopped.
  runBrain: (o: { signal: AbortSignal }) => new Promise((res) => o.signal.addEventListener('abort', () => res({ ok: false, error: 'Cancelado' }))),
}));
const { initStore, newEpisodeSteps, saveEpisode } = await import('./store');
const { Pipeline } = await import('./pipeline');

const dir = path.join(root, 'ep');
const calls: string[] = [];
let answer: { status: number; body: object };
let trash: (d: string) => Promise<void>;
const discards = () => calls.filter((c) => c.endsWith('/discard'));

function make(patch: Partial<EpisodeState>, approved: StepId[]) {
  const steps = newEpisodeSteps();
  for (const s of approved) steps[s] = { status: 'approved' };
  saveEpisode({
    id: 'e1', title: 'Prueba', dir, slug: 'ep', current: 'script', steps, costs: [{ at: 'x', step: 'script', provider: 'claude-cli', label: 'c', usd: 2 }], versions: {}, createdAt: 'x',
    source: { id: 'produccion-redes', episodeId: 'team:7' }, providers: {}, brain: { account: '', model: '', sessions: {} }, ...patch,
  } as unknown as EpisodeState);
  const nothing = () => {};
  return new Pipeline({ episode: nothing, activity: nothing, queue: nothing, pickFile: async () => null, autoUpload: async () => {}, trash: (d: string) => trash(d) } as never);
}

beforeEach(() => {
  fs.rmSync(root, { recursive: true, force: true });
  initStore(root);
  calls.length = 0;
  answer = { status: 200, body: {} };
  trash = async (d) => fs.rmSync(d, { recursive: true });
  process.env.ADFLOW_TEAM_TOKEN = 't';
  process.env.ADFLOW_TEAM_URL = 'http://panel.test';
  vi.stubGlobal('fetch', async (url: string) => {
    calls.push(url);
    return url.endsWith('/discard') ? new Response(JSON.stringify(answer.body), { status: answer.status }) : new Response('{}');
  });
});
afterAll(() => {
  vi.unstubAllGlobals();
  fs.rmSync(root, { recursive: true, force: true });
});

it('in production: stops the work, deletes it here and in the panel, and keeps what it spent', async () => {
  const p = make({}, ['prep']);
  fs.writeFileSync(path.join(root, 'team-outbox.json'), JSON.stringify({ 'team:7': { status: 'en_produccion' }, 'team:8': { status: 'en_produccion' } }));
  const work = p.act('e1', { step: 'script', type: 'generate' });
  await vi.waitFor(() => expect(p.queue.isBusy('e1')).toBe(true));
  await p.deleteEpisode('e1');
  await work;
  expect(discards()).toEqual(['http://panel.test/api/adflow/episodes/7/discard']);
  // Nothing said to the panel after the discard puts it back in production.
  expect(calls.at(-1)).toMatch(/discard$/);
  expect(JSON.parse(fs.readFileSync(path.join(root, 'team-outbox.json'), 'utf8'))).not.toHaveProperty('team:7');
  expect([fs.existsSync(dir), p.list()]).toEqual([false, []]);
  expect(p.deletedEpisodes().map((e) => e.costs[0].usd)).toEqual([2]);
});

it('the panel does not answer: nothing is deleted', async () => {
  answer = { status: 502, body: { code: 'social_video_storage_error' } };
  const p = make({}, ['prep']);
  await expect(p.deleteEpisode('e1')).rejects.toThrow(/Google/);
  expect(p.get('e1').title).toBe('Prueba');
});

it.each([
  ['finished', { delivered: { at: 'x' } }, ['prep']],
  ['being made again after delivery', { reworking: true }, ['prep']],
  ['still in its Preparación', {}, []],
] as const)('%s: only the local copy, the panel is not touched', async (_n, patch, approved) => {
  const p = make(patch as Partial<EpisodeState>, [...approved]);
  await p.deleteEpisode('e1');
  expect(discards()).toEqual([]);
  expect(fs.existsSync(dir)).toBe(false);
});

it('finished meanwhile in the panel: it keeps its files and the local copy goes', async () => {
  answer = { status: 409, body: { code: 'social_episode_finished' } };
  const p = make({}, ['prep']);
  await p.deleteEpisode('e1');
  expect(p.list()).toEqual([]);
});

it('a folder in use stays, and the episode with it', async () => {
  trash = async () => Promise.reject(new Error('EBUSY'));
  const p = make({ delivered: { at: 'x' } } as Partial<EpisodeState>, ['prep']);
  await expect(p.deleteEpisode('e1')).rejects.toThrow(/en uso/);
  expect(p.list()).toHaveLength(1);
  expect(p.deletedEpisodes()).toEqual([]);
});
