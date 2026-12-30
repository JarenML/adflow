import { Check, Info } from 'lucide-react';
import { VISUAL_STYLES, STYLE_GROUPS, DEFAULT_STYLE, montageStylesText, stylesFor, styleMissingWhy, styleUses, type StyleShape, type VisualStyle } from '@shared/visualStyles';
import { formatShape, type FormatInfo } from '@shared/playbookConfig';
import { Modal } from './ui';
import normal from '../assets/styles/normal.mp4';
import depth from '../assets/styles/25d.mp4';
import tres from '../assets/styles/3d.mp4';
import cine from '../assets/styles/cine.mp4';
import iso from '../assets/styles/iso.mp4';
import caricatura from '../assets/styles/caricatura.mp4';
import ilustrado from '../assets/styles/ilustrado.mp4';
import minimal from '../assets/styles/minimal.mp4';
import palitos from '../assets/styles/palitos.mp4';
import desarme from '../assets/styles/desarme.mp4';
import mapa from '../assets/styles/mapa.mp4';
import realista from '../assets/styles/realista.mp4';
import mascota from '../assets/styles/mascota.mp4';
import pixel from '../assets/styles/pixel.mp4';
import pizarra from '../assets/styles/pizarra.mp4';
import comic from '../assets/styles/comic.mp4';
import afiche from '../assets/styles/afiche.mp4';
import caricatura2d from '../assets/styles/caricatura2d.mp4';
import tinta from '../assets/styles/tinta.mp4';
import terminal from '../assets/styles/terminal.mp4';
import plano from '../assets/styles/plano.mp4';
import silueta from '../assets/styles/silueta.mp4';
import recortes from '../assets/styles/recortes.mp4';
import manguera from '../assets/styles/manguera.mp4';
import lowpoly from '../assets/styles/lowpoly.mp4';
import voxel from '../assets/styles/voxel.mp4';
import linograbado from '../assets/styles/linograbado.mp4';
import risografia from '../assets/styles/risografia.mp4';
import escenario from '../assets/styles/escenario.mp4';
import maniqui from '../assets/styles/maniqui.mp4';
import mural from '../assets/styles/mural.mp4';
import { PreviewPicker } from './PreviewPicker';

/** A 6 s looping sample of each style, each made to show what that style does best. */
export const PREVIEW: Record<VisualStyle, string> = { normal, '25d': depth, '3d': tres, cine, iso, caricatura, ilustrado, minimal, palitos, desarme, mapa, realista, mascota, pixel, pizarra, comic, afiche, caricatura2d, tinta, terminal, plano, silueta, recortes, manguera, lowpoly, voxel, linograbado, risografia, escenario, maniqui, mural };

/** Every style in the picker's order, with its group. */
const STYLES = STYLE_GROUPS.flatMap((group) => group.styles.map((id) => ({ ...VISUAL_STYLES.find((s) => s.id === id)!, group })));

/** «Estilo visual»: each style shown by its preview, with one short line. */
/** `shape`: the video's format, which decides what each style uses. `offer`: the styles it can use (stylesFor); all by default. */
export function StyleChooser({ value, onChange, min, shape, offer }: { shape: StyleShape; value?: VisualStyle; onChange: (v: VisualStyle) => void; min?: number; offer?: readonly VisualStyle[] }) {
  return (
    <>
    <p className="mb-3 text-[12px] text-mute">Las etiquetas dicen qué usa cada estilo en este video. En todos, Claude escribe el guion y arma el video; la voz y la música van aparte.</p>
    <PreviewPicker
      label="Estilo visual"
      min={min}
      value={value ?? DEFAULT_STYLE}
      onChange={(id) => onChange(id as VisualStyle)}
      items={STYLES.filter((s) => !offer || offer.includes(s.id)).map((s) => ({ id: s.id, label: s.label, text: s.short, detail: s.description, video: PREVIEW[s.id], group: s.group, uses: styleUses(s.id, shape) }))}
    />
    </>
  );
}

/** The «i» of the style picker: which styles each kind of video (and option) can use, from the playbook's formats. */
export function StyleMatrix({ formats, onClose }: { formats: FormatInfo[]; onClose: () => void }) {
  const rows = formats.flatMap((f) => {
    const opt = f.options[0];
    if (!opt) return [{ name: f.label, shape: formatShape(f) }];
    return opt.choices.map((c) => ({ name: `${f.label} · ${c.label}`, shape: formatShape(f, { [opt.id]: c.id }) }));
  });
  return (
    <Modal title="Estilos por tipo de video" subtitle="Qué estilo visual puede usar cada tipo de video" icon={<Info className="size-4" />} onClose={onClose} maxWidth={920}>
      <div className="overflow-x-auto">
        <table className="w-full text-[12.5px]">
          <thead>
            <tr className="border-b border-line text-left text-faint">
              <th className="py-2 pr-3 font-medium">Tipo de video</th>
              {STYLES.map((s) => <th key={s.id} className="px-2 py-2 text-center font-medium">{s.label}</th>)}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => {
              const ok = stylesFor(r.shape);
              return (
                <tr key={r.name} className="border-b border-line/60">
                  <td className="py-2 pr-3">
                    <div className="font-medium">{r.name}</div>
                    {ok.length < VISUAL_STYLES.length && <div className="text-[11px] text-faint">{styleMissingWhy(r.shape)}</div>}
                  </td>
                  {STYLES.map((s) => (
                    <td key={s.id} className="px-2 py-2 text-center">
                      {ok.includes(s.id) ? <Check className="mx-auto size-4 text-emerald-400" aria-label="Sí" /> : <span className="text-faint" aria-label="No">—</span>}
                    </td>
                  ))}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="mt-4 text-[11.5px] leading-relaxed text-faint">{montageStylesText()} se pueden cambiar hasta el render final. Los demás cambian el guion: se eligen antes de aprobar la preparación.</p>
    </Modal>
  );
}
