import os from 'node:os';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('electron', () => ({ app: { getPath: () => os.tmpdir(), isPackaged: false } }));
const { createTeamEpisode, suggestTeamEpisode, teamBusinessTypes } = await import('./teamAdmin');

/** Answers each fetch with the given status and body, and keeps what was sent. */
function panel(status: number, body: unknown) {
  const calls: { url: string; init: RequestInit }[] = [];
  vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
    calls.push({ url, init });
    return new Response(typeof body === 'string' ? body : JSON.stringify(body), { status });
  });
  return calls;
}

beforeEach(() => {
  process.env.ADFLOW_TEAM_URL = 'https://panel.test/';
  process.env.ADFLOW_TEAM_TOKEN = 'adflow_x';
});
afterEach(() => vi.unstubAllGlobals());

describe('Nuevo episodio (Producción de redes)', () => {
  it('registers the episode in the panel with the token and returns its library id', async () => {
    const calls = panel(201, { id: 42, number: 3, title: 'Desde AdFlow' });
    const input = { businessTypeId: 1, title: 'Desde AdFlow', summary: 's', details: { before: 'b', after: 'a' } };
    expect(await createTeamEpisode(input)).toBe('team:42');
    expect(calls[0].url).toBe('https://panel.test/api/adflow/episodes');
    expect(calls[0].init.method).toBe('POST');
    expect((calls[0].init.headers as Record<string, string>).Authorization).toBe('Bearer adflow_x');
    expect(JSON.parse(String(calls[0].init.body))).toEqual(input);
  });

  it('says to update the panel when it does not have the routes yet', async () => {
    panel(404, { error: 'Not found' });
    await expect(createTeamEpisode({ businessType: 'X', title: 't', summary: '', details: { before: '', after: '' } })).rejects.toThrow(/actualízalo/);
    // A GET on an older panel can come back as its web page.
    panel(200, '<!doctype html><html></html>');
    await expect(teamBusinessTypes()).rejects.toThrow(/actualízalo/);
  });

  it('explains the AI errors of the panel in Spanish', async () => {
    panel(429, { error: 'Too many suggestions in the last hour', code: 'social_suggest_limit' });
    await expect(suggestTeamEpisode('Veterinarias', '')).rejects.toThrow(/Demasiadas propuestas/);
    panel(200, { title: 'La receta perdida', summary: 's', before: 'b', after: 'a' });
    expect((await suggestTeamEpisode('Veterinarias', '')).title).toBe('La receta perdida');
  });
});
