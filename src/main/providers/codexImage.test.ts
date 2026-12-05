import { describe, expect, it, vi } from 'vitest';

vi.mock('../store', () => ({ loadSettings: () => ({ codex: { model: 'gpt-6.2-sol', effort: 'medium' } }) }));
vi.mock('../proc', () => ({ runCli: vi.fn() }));

import { codexArgs } from './codexImage';

describe('codexArgs', () => {
  it('passes the model and effort chosen in AdFlow, then the references and stdin', () => {
    expect(codexArgs('C:/ep', 'gpt-6.2-sol', 'medium', ['a.png', 'b.png'])).toEqual([
      'exec', '--skip-git-repo-check', '--sandbox', 'workspace-write',
      '-m', 'gpt-6.2-sol', '-c', 'model_reasoning_effort=medium',
      '-C', 'C:/ep', '-i', 'a.png', '-i', 'b.png', '-',
    ]);
  });

  it('uses high when chosen', () => {
    expect(codexArgs('x', 'gpt-6.2-sol', 'high', [])).toContain('model_reasoning_effort=high');
  });
});
