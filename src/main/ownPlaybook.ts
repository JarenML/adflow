// The person's own playbook: AdFlow's base (src/playbook-base, copied so Python and Claude can read it outside
// the app's package) plus their brand. Lives in <data>/playbook-propio.
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import type { Brand, BrandImage, BrandView } from '@shared/brand';
import { BRAND_COLORS, brandWeb } from '@shared/brand';
import type { Playbook } from '@shared/types';
import { brandBlock, neutral } from './brain/neutral';
import { loadSettings, OWN_PLAYBOOK, ownPlaybookDir, readBrand, writeJson } from './store';

const BASE_DIR = path.join(__dirname, '../playbook-base');
const IMAGES: Record<BrandImage, string> = { logo: 'public/images/logo.png', mascota: 'public/mascota/mascota.png' };
export const MASCOT_REFERENCE = IMAGES.mascota;
const imageFile = (kind: BrandImage) => path.join(ownPlaybookDir(), IMAGES[kind]);

/** Copies a folder with plain reads: fs.cpSync does not see inside the app's asar. */
function copy(from: string, to: string): void {
  fs.mkdirSync(to, { recursive: true });
  for (const e of fs.readdirSync(from, { withFileTypes: true })) {
    const [a, b] = [path.join(from, e.name), path.join(to, e.name.replace('package-lock.txt', 'package-lock.json'))]; // see build-main.mjs
    if (e.isDirectory()) copy(a, b);
    else fs.writeFileSync(b, fs.readFileSync(a));
  }
}

/** Brings the base up to date (each start, each change of the brand) and puts the closing phrase in its config. */
export function refreshOwnPlaybook(): void {
  const brand = readBrand();
  if (!brand) return;
  const base = path.join(ownPlaybookDir(), 'base');
  copy(BASE_DIR, base);
  const file = path.join(base, 'playbook.json');
  writeJson(file, { ...JSON.parse(fs.readFileSync(file, 'utf8')), ...(brand.phrase && { closingLine: brand.phrase }) });
}

export function saveBrand(b: Brand): void {
  const clean = Object.fromEntries(Object.entries(b).map(([k, v]) => [k, String(v ?? '').trim()]).filter(([, v]) => v));
  writeJson(path.join(ownPlaybookDir(), 'marca.json'), clean);
  refreshOwnPlaybook();
}

/** Keeps the logo or the mascot (PNG bytes), or removes it. */
export function setBrandImage(kind: BrandImage, png: Buffer | null): void {
  const file = imageFile(kind);
  if (!png) return fs.rmSync(file, { force: true });
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, png);
}

export function brandView(): BrandView {
  const url = (kind: BrandImage) => (fs.existsSync(imageFile(kind)) ? `adflow://file/${encodeURIComponent(pathToFileURL(imageFile(kind)).href)}?v=${fs.statSync(imageFile(kind)).mtimeMs}` : undefined);
  return { brand: readBrand(), active: loadSettings().episodeSource === 'local', logo: url('logo'), mascot: url('mascota') };
}

/** The brand of that playbook: only the person's own has one here (the team's brings its own rules). */
export const brandFor = (p: Pick<Playbook, 'id'>): Brand | null => (p.id === OWN_PLAYBOOK ? readBrand() : null);

/** What Claude gets, with this playbook's brand and no other. */
export function branded<T extends { system: string; prompt: string }>(p: Playbook, run: T): T {
  const b = brandFor(p);
  if (!b) return run;
  const has = { logo: fs.existsSync(imageFile('logo')), mascot: fs.existsSync(imageFile('mascota')) };
  return { ...run, prompt: neutral(run.prompt, b), system: `${neutral(run.system, b)}\n\n${brandBlock(b, has)}` };
}

/** A transparent pixel: the mascot of the style «Mascota» when the brand has none. */
const EMPTY_PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');

/** Puts the brand in an episode's Remotion project (again on every render, so a change of the brand reaches it). */
export function brandProject(p: Playbook, project: string): void {
  const b = brandFor(p);
  if (!b) return;
  const [logo, mascota] = (['logo', 'mascota'] as const).map((k) => (fs.existsSync(imageFile(k)) ? fs.readFileSync(imageFile(k)) : null));
  const pub = path.join(project, 'public', 'marca');
  fs.mkdirSync(pub, { recursive: true });
  for (const [name, png] of [['logo', logo], ['mascota', mascota]] as const) {
    if (png) fs.writeFileSync(path.join(pub, `${name}.png`), png);
    else fs.rmSync(path.join(pub, `${name}.png`), { force: true });
  }
  writeJson(path.join(project, 'src', 'marca.json'), { nombre: b.name ?? '', web: brandWeb(b.web), frase: b.phrase ?? '', color1: b.color1 ?? BRAND_COLORS.color1, color2: b.color2 ?? BRAND_COLORS.color2, logo: !!logo, mascota: !!mascota });
  // The styles' pieces come with the example brand's logo and mascot.
  const styles = path.join(project, 'src', 'estilos');
  const poses = path.join(styles, 'mascota');
  if (fs.existsSync(poses)) for (const f of fs.readdirSync(poses).filter((x) => x.endsWith('.png'))) fs.writeFileSync(path.join(poses, f), mascota ?? EMPTY_PNG);
  const cube = path.join(styles, 'tresd.tsx');
  if (fs.existsSync(cube)) fs.writeFileSync(cube, fs.readFileSync(cube, 'utf8').replaceAll('plantilla-final/isotipo-robles-ai.png', 'marca/logo.png'));
}
