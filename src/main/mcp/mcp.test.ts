import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { STEP_IDS, type EpisodeState } from '@shared/types';

const team = vi.hoisted(() => ({ createTeamEpisode: vi.fn(), suggestTeamEpisode: vi.fn(), teamBusinessTypes: vi.fn(async () => [{ id: 7, name: 'Ferreterías' }]) }));
vi.mock('../sources', () => ({ businessTypes: team.teamBusinessTypes, createEpisode: team.createTeamEpisode, suggestEpisode: team.suggestTeamEpisode }));
vi.mock('../secrets', () => ({ getSecrets: () => ({}) }));
vi.mock('../providers/voices', () => ({ listVoices: async () => [] }));
vi.mock('../store', () => ({ activePlaybook: () => ({}), getDataDir: () => '', loadSettings: () => ({ defaults: { voice: 'edge-tts' } }) }));
vi.mock('../playbook', async () => {
  const { playbookConfigSchema } = await import('@shared/playbookConfig');
  const config = playbookConfigSchema.parse({
    formats: { informativo: { label: 'Informativo', options: [{ id: 'visual', label: 'Visual', choices: [{ id: 'solo-2d', label: 'Solo 2D', skipSteps: ['images', 'videos'] }, { id: 'mixto', label: 'Mixto' }] }] } },
  });
  return { loadConfig: () => ({ config }), episodeConfig: () => config };
});

import { startMcpServer } from './server';
import { mcpTools } from './tools';

const made: EpisodeState[] = [];
const episode = (id: string, over: Partial<EpisodeState> = {}) =>
  ({ id, title: id, dir: '', current: 'prep', providers: { voice: 'windows-sapi', video: 'elevenlabs-mcp' }, steps: Object.fromEntries(STEP_IDS.map((s) => [s, { status: 'ready' }])), ...over }) as EpisodeState;
const voice = { provider: 'heygen-voice', voiceId: 'v1', voiceName: 'Ana' };
const pipeline = {
  list: () => [episode('viejo', { voice, voiceCreditLimit: 900 })],
  get: (id: string) => made.find((e) => e.id === id)!,
  createFromSource: vi.fn(async (id: string) => (made.push(episode(`local-${id}`)), made.at(-1)!)),
  patch: vi.fn((id: string, p: Partial<EpisodeState>) => Object.assign(made.find((e) => e.id === id)!, p)),
  rememberStyle: vi.fn(),
  act: vi.fn(async (_id: string, _action: unknown) => undefined),
};

let server: Server;
let url: string;
const post = (body: unknown, headers: Record<string, string> = {}) =>
  fetch(url, { method: 'POST', headers: { Authorization: 'Bearer secreto', 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(body) });
const call = async (name: string, args: unknown) => {
  const r = (await (await post({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } })).json()) as { result: { isError?: boolean; content: { text: string }[] } };
  return { isError: !!r.result.isError, text: r.result.content[0].text };
};

beforeAll(async () => {
  server = await startMcpServer({ port: 0, token: 'secreto', version: '1', instructions: 'x', tools: mcpTools(pipeline as never) });
  url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/mcp`;
});
afterAll(() => void server.close());
beforeEach(() => {
  made.length = 0;
  vi.clearAllMocks();
  let n = 0;
  team.createTeamEpisode.mockImplementation(async () => `team:${++n}`);
});

describe('MCP server', () => {
  it('answers only with the token, and never to a web page', async () => {
    const ping = { jsonrpc: '2.0', id: 1, method: 'ping' };
    expect((await post(ping)).status).toBe(200);
    expect((await post(ping, { Authorization: 'Bearer otro' })).status).toBe(401);
    expect((await post(ping, { Origin: 'https://malo.com' })).status).toBe(403);
    expect((await post(ping, { Origin: 'http://localhost.malo.com' })).status).toBe(403);
    expect((await post({ jsonrpc: '2.0', method: 'notifications/initialized' })).status).toBe(202);
  });

  it('has no tool to deliver or publish', async () => {
    const r = (await (await post({ jsonrpc: '2.0', id: 1, method: 'tools/list' })).json()) as { result: { tools: { name: string; inputSchema: { type: string } }[] } };
    expect(r.result.tools.map((t) => t.name).sort()).toEqual(['continuar_video', 'corregir_guion', 'crear_videos', 'detener_video', 'listar_videos', 'listar_voces', 'opciones_de_video', 'ver_video']);
    expect(r.result.tools.every((t) => t.inputSchema.type === 'object')).toBe(true);
  });
});

describe('crear_videos', () => {
  it('registers each one and queues it from the script, with its style and the last voice', async () => {
    const r = await call('crear_videos', { videos: [{ tipo: 'informativo', titulo: 'Uno', estilo: 'pizarra' }, { tipo: 'episodio', negocio: 'ferreterías', titulo: 'Dos' }] });
    expect(r.isError).toBe(false);
    expect(team.createTeamEpisode.mock.calls[0][0]).toMatchObject({ businessType: 'Informativo', title: 'Uno', details: { format: 'informativo', options: { visual: 'solo-2d' } } });
    expect(team.createTeamEpisode.mock.calls[1][0]).toMatchObject({ businessTypeId: 7, title: 'Dos' });
    expect(pipeline.rememberStyle).toHaveBeenCalledExactlyOnceWith('team:1', 'pizarra');
    expect(made[0]).toMatchObject({ voice, voiceCreditLimit: 900, providers: { voice: 'heygen-voice' } });
    expect(pipeline.act.mock.calls.map((c) => c[1])).toEqual(Array(2).fill({ step: 'prep', type: 'autoQueue', coverStyle: 'ambas', fromScript: 'approve' }));
  });

  it('creates none if one is wrong', async () => {
    const r = await call('crear_videos', { videos: [{ tipo: 'informativo', titulo: 'Uno' }, { tipo: 'informativo', titulo: 'Dos', estilo: 'nada' }] });
    expect(r).toMatchObject({ isError: true });
    expect(r.text).toMatch(/Video 2.*pizarra/);
    expect(team.createTeamEpisode).not.toHaveBeenCalled();
  });

  it('one that fails in the panel does not stop the rest', async () => {
    team.createTeamEpisode.mockRejectedValueOnce(new Error('sin conexión'));
    const r = JSON.parse((await call('crear_videos', { videos: [{ tipo: 'informativo', titulo: 'Uno' }, { tipo: 'informativo', titulo: 'Dos' }] })).text);
    expect(r.videos[0].error).toBe('sin conexión');
    expect(r.videos[1].id).toBe('local-team:1');
  });
});
