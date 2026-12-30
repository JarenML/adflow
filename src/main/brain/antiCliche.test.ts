import { describe, expect, it } from 'vitest';
import { coversPrompt, midCoversPrompt, minimalCoversPrompt, scriptPrompt } from './prompts';

const RULE = 'Contra lo obvio';

describe('anti-cliché rule', () => {
  it('goes in the script, whatever the format', () => {
    expect(scriptPrompt('Demo')).toContain(RULE);
    expect(scriptPrompt('Demo', 'Reglas del formato')).toContain(RULE);
  });

  it.each([coversPrompt, midCoversPrompt, minimalCoversPrompt])('goes in new miniaturas, not in a change request', (prompt) => {
    expect(prompt({ brandFiles: [] })).toContain(RULE);
    expect(prompt({ brandFiles: [], feedback: 'el título más corto' })).not.toContain(RULE);
  });
});
