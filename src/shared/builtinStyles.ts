// The visual styles AdFlow ships, for any brand: src/estilos/ has their rules (estilos.md), what each one
// changes in the script and the montage (estilos.json) and their Remotion pieces (piezas/).
import estilos from '../estilos/estilos.json';
import { playbookConfigSchema, type PlaybookConfig } from './playbookConfig';

/** Their sections are «estilo:N», so they never clash with a playbook's own section N. */
export const STYLE_SECTION = 'estilo:';
export const BUILTIN_STYLES: PlaybookConfig['styles'] = playbookConfigSchema.parse({ styles: estilos }).styles;

/** The config with AdFlow's styles; a style the playbook defines stays exactly as the playbook says. */
export const withBuiltinStyles = (cfg: PlaybookConfig): PlaybookConfig => ({ ...cfg, styles: { ...BUILTIN_STYLES, ...cfg.styles } });
