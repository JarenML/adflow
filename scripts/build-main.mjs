// Bundles the Electron main and preload processes with esbuild.
// Usage: node scripts/build-main.mjs [--watch]
import { build, context } from 'esbuild';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const watch = process.argv.includes('--watch');

const common = {
  bundle: true,
  platform: 'node',
  target: 'node22',
  format: 'cjs',
  sourcemap: true,
  external: ['electron'],
  alias: { '@shared': path.join(root, 'src/shared') },
  logLevel: 'info',
};

const entries = [
  { entryPoints: [path.join(root, 'src/main/index.ts')], outfile: path.join(root, 'dist/main/index.js') },
  { entryPoints: [path.join(root, 'src/preload/index.ts')], outfile: path.join(root, 'dist/preload/index.js') },
];

// The visual styles (rules and Remotion pieces) and the base playbook are read from disk at run time (src/main/playbook.ts).
for (const dir of ['estilos', 'playbook-base']) {
  fs.rmSync(path.join(root, 'dist', dir), { recursive: true, force: true });
  fs.cpSync(path.join(root, 'src', dir), path.join(root, 'dist', dir), { recursive: true });
}
// electron-builder leaves out every package-lock.json: it travels with another name (ownPlaybook.ts gives it back).
const template = path.join(root, 'dist/playbook-base/plantilla-proyecto');
fs.renameSync(path.join(template, 'package-lock.json'), path.join(template, 'package-lock.txt'));

if (watch) {
  for (const e of entries) {
    const ctx = await context({ ...common, ...e });
    await ctx.watch();
  }
} else {
  await Promise.all(entries.map((e) => build({ ...common, ...e })));
}
