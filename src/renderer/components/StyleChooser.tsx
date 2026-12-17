import { VISUAL_STYLES, DEFAULT_STYLE, type VisualStyle } from '@shared/visualStyles';
import normal from '../assets/styles/normal.mp4';
import depth from '../assets/styles/25d.mp4';
import tres from '../assets/styles/3d.mp4';
import cine from '../assets/styles/cine.mp4';
import { PreviewPicker } from './PreviewPicker';

/** A 6 s looping sample of each style, each made to show what that style does best. */
const PREVIEW: Record<VisualStyle, string> = { normal, '25d': depth, '3d': tres, cine };

/** «Estilo visual»: each style shown by its preview, with one short line. */
export function StyleChooser({ value, onChange, min }: { value?: VisualStyle; onChange: (v: VisualStyle) => void; min?: number }) {
  return (
    <PreviewPicker
      label="Estilo visual"
      min={min}
      value={value ?? DEFAULT_STYLE}
      onChange={(id) => onChange(id as VisualStyle)}
      items={VISUAL_STYLES.map((s) => ({ id: s.id, label: s.label, text: s.short, detail: s.description, video: PREVIEW[s.id] }))}
    />
  );
}
