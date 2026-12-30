import { expect, it } from 'vitest';
import { runCli } from './proc';

it('stopping a command that runs through a shell also stops what the shell started', async () => {
  const c = new AbortController();
  const t = Date.now();
  // A shell that starts node, which would stay 20 s.
  const run = runCli('node', ['-e', 'setTimeout(Boolean,20000)'], { shell: true, signal: c.signal });
  setTimeout(() => c.abort(), 700);
  await run;
  expect(Date.now() - t).toBeLessThan(8000);
}, 25_000);
