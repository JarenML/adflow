import { describe, expect, it, vi } from 'vitest';

vi.mock('../store', () => ({ loadSettings: () => ({ codex: { model: 'gpt-6.2-sol', effort: 'medium' } }) }));
vi.mock('../proc', () => ({ runCli: vi.fn() }));

import { codexArgs, codexTokens } from './codexImage';

describe('codexArgs', () => {
  it('passes the model and effort chosen in AdFlow, then the references and stdin', () => {
    expect(codexArgs('C:/ep', 'gpt-6.2-sol', 'medium', ['a.png', 'b.png'])).toEqual([
      'exec', '--json', '--skip-git-repo-check', '--sandbox', 'workspace-write',
      '-m', 'gpt-6.2-sol', '-c', 'model_reasoning_effort=medium',
      '-C', 'C:/ep', '-i', 'a.png', '-i', 'b.png', '-',
    ]);
  });

  it('uses high when chosen', () => {
    expect(codexArgs('x', 'gpt-6.2-sol', 'high', [])).toContain('model_reasoning_effort=high');
  });
});

describe('codexTokens', () => {
  it('adds up the turns and takes the cached input apart', () => {
    const out = [
      '{"type":"thread.started","thread_id":"x"}',
      '{"type":"turn.completed","usage":{"input_tokens":20394,"cached_input_tokens":12288,"cache_write_input_tokens":0,"output_tokens":5,"reasoning_output_tokens":0}}',
      '{"type":"item.completed","item":{"type":"agent_message","text":"turn.completed"}}',
      '{"type":"turn.completed","usage":{"input_tokens":1000,"cached_input_tokens":0,"output_tokens":40}}',
    ].join('\n');
    expect(codexTokens(out)).toEqual({ input: 8106 + 1000, cacheRead: 12288, cacheWrite: 0, output: 45 });
  });

  it('is undefined when Codex reported no usage', () => {
    expect(codexTokens('{"type":"turn.failed","error":{"message":"boom"}}\nnot json')).toBeUndefined();
  });
});
