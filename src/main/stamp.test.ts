import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('electron', () => ({ app: { getPath: () => os.tmpdir(), isPackaged: false } }));
const { setStamp } = await import('./render');

const OLD = (top: string, safe: boolean) => `import React from 'react';
export const FONT = 'Inter';
${safe ? 'export const useSafeTop = (t: number, h = 0) => t + h * 0;\n' : ''}
/** «Recreación» stamp: small, top left, y ≈ 180 at 720 (≈ 270 at 1080). */
export const Recreacion: React.FC = () => (
  <div style={{ position: 'absolute', left: 28, top: ${top}, padding: '4px 10px', borderRadius: 6, fontFamily: FONT, fontSize: 13 }}>
    Recreación
  </div>
);

/** Dark plate. */
export const Plate = 1;
`;

const dirs: string[] = [];
const project = (code: string) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'adflow-stamp-'));
  dirs.push(dir);
  fs.mkdirSync(path.join(dir, 'src'));
  fs.writeFileSync(path.join(dir, 'src', 'common.tsx'), code);
  return dir;
};
const read = (dir: string) => fs.readFileSync(path.join(dir, 'src', 'common.tsx'), 'utf8');
afterEach(() => dirs.splice(0).forEach((d) => fs.rmSync(d, { recursive: true, force: true })));

describe('setStamp', () => {
  it('puts the business type in the stamp, a bit bigger, inside the 4:5 window', () => {
    const dir = project(OLD('useSafeTop(172, 24)', true));
    expect(setStamp(dir, 'Clínicas dentales')).toBe(true);
    const code = read(dir);
    expect(code).toContain('{"Clínicas dentales"}');
    expect(code).not.toContain('Recreación\n');
    expect(code).toContain("padding: '7px 13px'");
    expect(code).toContain('fontSize: 15');
    expect(code).toContain('top: useSafeTop(172, 32)');
    expect(code).toContain('export const Plate = 1;');
  });

  it('keeps the fixed place in projects made before the 4:5', () => {
    const dir = project(OLD('172', false));
    setStamp(dir, 'Inmobiliarias');
    expect(read(dir)).toContain('top: 172,');
  });

  it('can run again with another text (each render)', () => {
    const dir = project(OLD('172', true));
    setStamp(dir, 'Talleres');
    setStamp(dir, 'Estudios "contables"');
    const code = read(dir);
    expect(code).toContain('{"Estudios \\"contables\\""}');
    expect(code).not.toContain('Talleres');
    expect(code.match(/export const Recreacion/g)).toHaveLength(1);
  });

  it('works with Windows line endings', () => {
    const dir = project(OLD('172', true).replace(/\n/g, '\r\n'));
    expect(setStamp(dir, 'Inmobiliarias')).toBe(true);
    expect(read(dir)).toContain('{"Inmobiliarias"}');
  });

  it('leaves a common.tsx without the stamp alone', () => {
    const dir = project('export const FONT = 1;\n');
    expect(setStamp(dir, 'Talleres')).toBe(false);
    expect(read(dir)).toBe('export const FONT = 1;\n');
  });
});
