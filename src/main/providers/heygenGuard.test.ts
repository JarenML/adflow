import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { GUARD_SCRIPT, HEYGEN_PREFIXES, heygenMatcher } from './heygenMcp';

const hash = (t: string) => createHash('sha256').update(t).digest('hex').slice(0, 16);
const LINES = ['Frase uno.', 'Frase dos.', 'Frase tres.', 'Frase cuatro.'];

// Each check starts a real Node process, several in a row: with the whole suite running, 5 s is not enough.
vi.setConfig({ testTimeout: 30_000 });

let dir: string;
let limit: number | 'none';

/** Runs the hook as Claude Code would; true when it lets the call through. */
function hook(event: Record<string, unknown>): { ok: boolean; why: string } {
  const r = spawnSync(process.execPath, [path.join(dir, 'guard.cjs'), path.join(dir, 'allowed.json'), path.join(dir, 'used'), String(limit)], {
    input: JSON.stringify(event),
    encoding: 'utf8',
  });
  return { ok: r.status === 0, why: r.stderr };
}
/** The HeyGen MCP answer to get_current_user, as Claude Code passes it to PostToolUse. */
const balance = (n: number) =>
  hook({
    hook_event_name: 'PostToolUse',
    tool_name: 'mcp__heygen__get_current_user',
    tool_response: [{ type: 'text', text: JSON.stringify({ subscription: { credits: { premium_credits: { remaining: n } } } }) }],
  });
const speak = (text: string) => hook({ hook_event_name: 'PreToolUse', tool_name: 'mcp__heygen__create_speech_without_player', tool_input: { text } });

beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hg-guard-'));
  fs.writeFileSync(path.join(dir, 'guard.cjs'), GUARD_SCRIPT);
  fs.writeFileSync(path.join(dir, 'allowed.json'), JSON.stringify(LINES.map(hash)));
});

describe('HeyGen guard: credit limit on the real balance', () => {
  it('needs the balance first, and again after every line', () => {
    limit = 10;
    expect(speak(LINES[0]).ok).toBe(false);
    balance(100);
    expect(speak(LINES[0]).ok).toBe(true);
    expect(speak(LINES[1]).ok).toBe(false); // no balance read since the last line
    balance(99);
    expect(speak(LINES[1]).ok).toBe(true);
  });

  it('stops before the line that would pass the limit, learning what a line costs', () => {
    limit = 5;
    balance(100);
    expect(speak(LINES[0]).ok).toBe(true);
    balance(98); // spent 2; a line costs up to 2
    expect(speak(LINES[1]).ok).toBe(true); // 2 + 2 ≤ 5
    balance(95); // spent 5; a line costs up to 3
    const r = speak(LINES[2]);
    expect(r.ok).toBe(false);
    expect(r.why).toContain('límite');
    expect(JSON.parse(fs.readFileSync(path.join(dir, 'used', 'state.json'), 'utf8')).limitReached).toBe(true);
  });

  it('never repeats a line and only speaks the texts asked for', () => {
    limit = 10;
    balance(100);
    expect(speak('Otra cosa').ok).toBe(false);
    expect(speak(LINES[0]).ok).toBe(true);
    balance(99);
    expect(speak(LINES[0]).ok).toBe(false);
  });

  it('«Sin límite» sends every line once, without needing the balance', () => {
    limit = 'none';
    expect(speak(LINES[0]).ok).toBe(true);
    expect(speak(LINES[1]).ok).toBe(true);
    expect(speak(LINES[1]).ok).toBe(false); // still one attempt per line
    expect(speak('Otra cosa').ok).toBe(false);
  });

  it('sends nothing when the balance cannot be read', () => {
    limit = 10;
    hook({ hook_event_name: 'PostToolUse', tool_name: 'mcp__heygen__get_current_user', tool_response: 'sin datos' });
    expect(speak(LINES[0]).ok).toBe(false);
  });
});

describe('HeyGen through the claude.ai connector', () => {
  const CONNECTOR = 'mcp__claude_ai_HeyGen__';

  it('the hook matchers catch the connector and the local MCP, and nothing else', () => {
    expect(HEYGEN_PREFIXES).toContain(CONNECTOR);
    const any = new RegExp(heygenMatcher('.*'));
    const bal = new RegExp(heygenMatcher('get_current_user'));
    expect(any.test(`${CONNECTOR}create_speech_without_player`)).toBe(true);
    expect(any.test('mcp__heygen__create_speech_without_player')).toBe(true);
    expect(any.test('mcp__claude_ai_HyperFrames_by_HeyGen__compose')).toBe(false);
    expect(bal.test(`${CONNECTOR}get_current_user`)).toBe(true);
    expect(bal.test(`${CONNECTOR}list_voices`)).toBe(false);
  });

  it('keeps the limit and the single attempt with the connector tool names', () => {
    limit = 10;
    const post = (n: number) =>
      hook({
        hook_event_name: 'PostToolUse',
        tool_name: `${CONNECTOR}get_current_user`,
        tool_response: [{ type: 'text', text: JSON.stringify({ subscription: { credits: { premium_credits: { remaining: n } } } }) }],
      });
    const say = (text: string) => hook({ hook_event_name: 'PreToolUse', tool_name: `${CONNECTOR}create_speech_without_player`, tool_input: { text } });
    expect(say(LINES[0]).ok).toBe(false); // balance first
    post(100);
    expect(say(LINES[0]).ok).toBe(true);
    post(99);
    expect(say(LINES[0]).ok).toBe(false); // never repeated, not even through the local MCP
    expect(speak(LINES[0]).ok).toBe(false);
  });
});
