import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import os from 'node:os';

vi.mock('electron', () => ({ app: { getPath: () => os.tmpdir(), isPackaged: false } }));

import { BUILTIN_STYLES, withBuiltinStyles } from '@shared/builtinStyles';
import { playbookConfigSchema } from '@shared/playbookConfig';
import { SCRIPT_STYLES, STYLE_NEEDS, STYLE_PACKAGE_VERSIONS } from '@shared/visualStyles';
import { composeStep, STYLES_DIR } from './playbook';
import { sliceSections } from './playbookParse';

describe('the styles AdFlow ships', () => {
  it('every script style has its rules, with nothing missing, for a playbook that knows no styles', () => {
    const playbook = sliceSections('## 1. ESTRUCTURA\nla de la marca\n## 37. OTRA COSA\nde la marca');
    for (const id of SCRIPT_STYLES) {
      const s = BUILTIN_STYLES[id];
      expect(s, id).toBeDefined();
      for (const ids of Object.values(s.sections ?? {})) expect(composeStep(playbook, ids).missing, id).toEqual([]);
    }
    const { text } = composeStep(playbook, ['1', ...BUILTIN_STYLES.voxel.sections!.script]);
    expect(text).toContain('ESTILO VÓXEL');
    expect(text).toContain('Ningún hueco vacío');
    expect(text).not.toContain('OTRA COSA');
  });

  it('the pieces their notes name are there', () => {
    for (const [id, s] of Object.entries(BUILTIN_STYLES)) {
      for (const [, file] of `${s.scriptNote} ${s.renderNote}`.matchAll(/src\/estilos\/([\w-]+\.(?:tsx|mjs))/g)) expect(fs.existsSync(path.join(STYLES_DIR, 'piezas', file)), `${id}: ${file}`).toBe(true);
    }
  });

  it('the playbook wins where it defines a style or §1-E', () => {
    const cfg = withBuiltinStyles(playbookConfigSchema.parse({ styles: { voxel: { scriptNote: 'mío' } } }));
    expect(cfg.styles.voxel).toEqual({ scriptNote: 'mío' });
    expect(cfg.styles.pixel).toBe(BUILTIN_STYLES.pixel);
    expect(composeStep(sliceSections('## 1. A\n### 1-E. Mis reglas\npropias'), ['1-E']).text).toContain('propias');
  });

  it('knows the version of every package a style needs', () => {
    for (const n of Object.values(STYLE_NEEDS)) for (const p of n!.packages) expect(p.startsWith('@remotion/') || p in STYLE_PACKAGE_VERSIONS, p).toBe(true);
  });
});
