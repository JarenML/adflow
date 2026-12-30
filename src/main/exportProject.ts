// «Exportar ZIP» (Entrega): what the panel keeps of an episode (detail, script, texts, final video and
// miniaturas) in one file, to import it by hand in robles.ai (Producción de redes → Importar).
// The format is shared/socialProject.ts in robles.ai: change both together.
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { composeCaptions, composeComments, hasLinkToken, NETWORK_INFO, NETWORKS, tooLong } from '@shared/adCopy';
import { COVER_FORMATS, type CoverItem } from '@shared/covers';
import { sendsToPanel } from '@shared/auto';
import type { EpisodeState } from '@shared/types';
import { SCRIPT_LIMITS, type RemoteEpisode } from './sources/teamAdmin';

export type ZipEntry = { name: string; data: Buffer } | { name: string; file: string };

export interface ProjectInput {
  episode: EpisodeState;
  /** The episode as the panel has it (its title, summary and detail win); null without a panel or connection. */
  remote: RemoteEpisode | null;
  adCopy: string | null;
  /** File names inside the episode's folder. */
  video: string | null;
  feed: string | null;
  covers: CoverItem[];
}

/** The entries of the ZIP and, in words, what the episode does not have yet. */
export function projectEntries({ episode: e, remote, adCopy, video, feed, covers }: ProjectInput, now = new Date()): { entries: ZipEntry[]; missing: string[] } {
  const read = (f: string) => (fs.existsSync(path.join(e.dir, f)) ? fs.readFileSync(path.join(e.dir, f), 'utf8') : null);
  const guion = read('guion.md')?.trim() || null;
  const escenas = read('escenas.json');
  if ((guion?.length ?? 0) > SCRIPT_LIMITS.guion || (escenas?.length ?? 0) > SCRIPT_LIMITS.escenas) throw new Error('El guion es demasiado largo para el panel de administración.');
  const captions = composeCaptions(adCopy ?? '');
  const comments = composeComments(adCopy ?? '');
  if (hasLinkToken(captions) || hasLinkToken(comments)) throw new Error('Quedó un [ENLACE] sin su enlace en los textos: vuelve a escribirlos.');
  const long = tooLong(captions);
  if (long.length) throw new Error(`Texto demasiado largo para ${long.map((n) => NETWORK_INFO[n].label).join(', ')}. Pide uno más corto.`);

  const files: ZipEntry[] = [];
  const team = sendsToPanel(e);
  // Without a panel the person publishes by hand: each network's text in a file of its own, ready to copy.
  if (!team)
    for (const n of NETWORKS)
      if (captions[n]) files.push({ name: `textos/${n}.txt`, data: Buffer.from([captions[n], comments[n] && `\n--- Primer comentario ---\n${comments[n]}`].filter(Boolean).join('\n')) });
  const add = (name: string, rel: string) => {
    files.push({ name, file: path.join(e.dir, rel) });
    return name;
  };
  // The panel's cover first: the import makes the first one the current cover.
  const complete = covers.filter((c) => c.complete).sort((a, b) => Number(b.current) - Number(a.current));
  const manifest = {
    format: 'robles-ai-social-project',
    version: 1,
    exportedAt: now.toISOString(),
    episode: {
      businessType: remote?.businessType || e.businessType || 'Cualquier negocio',
      title: remote?.title ?? e.title,
      summary: remote?.summary ?? '',
      solution: remote?.solution ?? e.solution ?? null,
      caseNumber: remote?.caseNumber ?? e.caseNumber ?? null,
      details: {
        before: remote?.details?.before ?? '',
        after: remote?.details?.after ?? '',
        format: e.format || remote?.details?.format || undefined,
        options: e.formatOptions ?? remote?.details?.options ?? undefined,
      },
    },
    script: guion ? { guion, escenas } : null,
    captions,
    comments,
    // The render keeps its own name: AdFlow recognizes it later in the panel by name and size.
    video: {
      ...(video && { '9x16': add(`video/${path.basename(video)}`, video) }),
      ...(feed && { '4x5': add(`video/${path.basename(feed)}`, feed) }),
    },
    covers: complete.map((c) => Object.fromEntries(COVER_FORMATS.map((f) => [f, add(`miniaturas/${c.variant}/${f}${path.extname(c.files[f]!.file)}`, c.files[f]!.file)]))),
  };
  const missing = [
    !guion && 'el guion',
    !video && 'el video 9:16',
    !feed && 'el video 4:5',
    !NETWORKS.every((n) => captions[n]) && 'los textos de alguna red',
    !complete.length && 'las miniaturas',
    team && !remote && 'el detalle del episodio (no se pudo leer del panel)',
  ].filter((m): m is string => Boolean(m));
  return { entries: [{ name: 'proyecto.json', data: Buffer.from(JSON.stringify(manifest, null, 2)) }, ...files], missing };
}

/**
 * Writes a ZIP without compressing (video and images already are), streaming each file so a big render
 * never sits in memory. It only takes its name once complete.
 */
// ponytail: no ZIP64, so 4 GB in total at most; the panel takes 2 GB per video anyway.
export async function writeZip(dest: string, entries: ZipEntry[], now = new Date()): Promise<void> {
  const tmp = `${dest}.part`;
  const time = (now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1);
  const date = ((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate();
  const out = await fs.promises.open(tmp, 'w');
  try {
    const central: Buffer[] = [];
    let offset = 0;
    for (const e of entries) {
      const name = Buffer.from(e.name, 'utf8');
      const start = offset;
      let crc = 0;
      let size = 0;
      offset += 30 + name.length;
      for await (const chunk of 'data' in e ? [e.data] : (fs.createReadStream(e.file, { highWaterMark: 1 << 20 }) as AsyncIterable<Buffer>)) {
        await out.write(chunk, 0, chunk.length, offset);
        crc = zlib.crc32(chunk, crc);
        size += chunk.length;
        offset += chunk.length;
        if (offset > 0xfffffff0) throw new Error('El proyecto pesa más de 4 GB: no cabe en un ZIP.');
      }
      // What the local and the central headers share: version, flags (UTF-8 names), stored, date, CRC and sizes.
      const common = Buffer.alloc(26);
      common.writeUInt16LE(20, 0);
      common.writeUInt16LE(0x0800, 2);
      common.writeUInt16LE(time, 6);
      common.writeUInt16LE(date, 8);
      common.writeUInt32LE(crc, 10);
      common.writeUInt32LE(size, 14);
      common.writeUInt32LE(size, 18);
      common.writeUInt16LE(name.length, 22);
      const local = Buffer.concat([Buffer.from('PK\x03\x04', 'latin1'), common, name]);
      await out.write(local, 0, local.length, start);
      const tail = Buffer.alloc(14);
      tail.writeUInt32LE(start, 10);
      central.push(Buffer.from('PK\x01\x02\x14\x00', 'latin1'), common, tail, name);
    }
    const dir = Buffer.concat(central);
    const end = Buffer.alloc(22);
    end.writeUInt32LE(0x06054b50, 0);
    end.writeUInt16LE(entries.length, 8);
    end.writeUInt16LE(entries.length, 10);
    end.writeUInt32LE(dir.length, 12);
    end.writeUInt32LE(offset, 16);
    const last = Buffer.concat([dir, end]);
    await out.write(last, 0, last.length, offset);
    await out.close();
    await fs.promises.rename(tmp, dest);
  } catch (err) {
    await out.close().catch(() => {});
    await fs.promises.rm(tmp, { force: true });
    throw err;
  }
}
