import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'adflow-user-'));
vi.mock('electron', () => ({ app: { getPath: () => os.tmpdir(), isPackaged: false } }));
const { initStore, loadSettings } = await import('../store');
const { fetchTeamUser } = await import('./teamAdmin');

const answer = (status: number, body: unknown) => vi.stubGlobal('fetch', async () => new Response(JSON.stringify(body), { status }));

beforeEach(() => {
  fs.rmSync(path.join(dir, 'settings.json'), { force: true });
  initStore(dir);
  process.env.ADFLOW_TEAM_URL = 'https://panel.test/';
  process.env.ADFLOW_TEAM_TOKEN = 'adflow_ana';
});
afterEach(() => vi.unstubAllGlobals());
afterAll(() => fs.rmSync(dir, { recursive: true, force: true }));

describe('Who is signed in', () => {
  it('is the owner of the token, and remembers the name', async () => {
    answer(200, { name: 'Ana', email: 'ana@panel.test' });
    expect(await fetchTeamUser()).toEqual({ state: 'connected', name: 'Ana', email: 'ana@panel.test' });
    expect(loadSettings().team.userName).toBe('Ana');
  });

  it('keeps the last name when the panel does not answer, marked as offline', async () => {
    answer(200, { name: 'Ana', email: 'ana@panel.test' });
    await fetchTeamUser();
    vi.stubGlobal('fetch', async () => { throw new DOMException('timeout', 'TimeoutError'); });
    expect(await fetchTeamUser()).toMatchObject({ state: 'offline', name: 'Ana' });
  });

  it('shows no name for a revoked token', async () => {
    answer(401, { code: 'adflow_unauthorized' });
    const user = await fetchTeamUser();
    expect(user).toMatchObject({ state: 'rejected', error: expect.stringContaining('revocado') });
    expect(user?.name).toBeUndefined();
  });

  it('ignores an answer about a token that was changed meanwhile', async () => {
    vi.stubGlobal('fetch', async (_url: string, init: RequestInit) => {
      const asked = (init.headers as Record<string, string>).Authorization;
      process.env.ADFLOW_TEAM_TOKEN = 'adflow_luis';
      return new Response(JSON.stringify({ name: asked.endsWith('ana') ? 'Ana' : 'Luis', email: '' }), { status: 200 });
    });
    expect((await fetchTeamUser())?.name).toBe('Luis');
    expect(loadSettings().team.userName).toBe('Luis');
  });
});
