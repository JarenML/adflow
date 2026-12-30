// One's own playbook in Ajustes and in Crear: the invitation to start from AdFlow's base, and the brand's form.
import { useEffect, useState } from 'react';
import { Check, ImagePlus, Sparkles, Trash2 } from 'lucide-react';
import { BRAND_COLORS, type Brand, type BrandImage, type BrandView } from '@shared/brand';
import { api } from '../lib/api';
import { InfoButton, type InfoId } from './InfoButton';
import { Button, Card, cx, inputCls, SectionTitle, Tag } from './ui';

const clean = (err: unknown) => String((err as Error)?.message ?? err).replace(/^Error invoking remote method '[^']+': (Error: )?/, '');

/** `onDone`: the playbook in use changed. `connect`: takes the person to the panel's connection. */
export function CreatePlaybook({ onDone, connect, hasTeam }: { onDone: (v: BrandView) => void; connect?: () => void; hasTeam?: boolean }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const create = async () => {
    setBusy(true);
    try {
      onDone(await api.saveBrand({}));
    } catch (err) {
      setError(clean(err));
      setBusy(false);
    }
  };
  return (
    <Card className={cx('p-6', !hasTeam && 'border-brand/40 bg-gradient-to-br from-brand/15 via-panel to-panel')}>
      <div className="flex flex-wrap items-center justify-between gap-5">
        <div className="min-w-[16rem] max-w-2xl flex-1">
          <h3 className="flex items-center gap-1.5 text-[17px] font-semibold text-ink">
            {hasTeam ? 'Crea un playbook para otra marca' : 'Crea tu playbook'} <InfoButton id="playbook" />
          </h3>
          <p className="mt-1 text-[13.5px] leading-relaxed text-mute">
            Te recomendamos empezar con el playbook base: ya trae las reglas, dos formatos y todos los estilos, sin ninguna empresa. Después agregas tu logo, tu mascota, tus colores y lo que quieras. Todo es opcional.
          </p>
          {hasTeam && <p className="mt-1.5 text-[12.5px] text-faint">El de tu equipo se conserva: puedes volver a él cuando quieras.</p>}
        </div>
        <div className="flex flex-col items-stretch gap-2">
          <Button variant="primary" size="lg" icon={<Sparkles className="size-4" />} loading={busy} onClick={() => void create()}>Empezar con el playbook base</Button>
          {connect && <Button variant="ghost" size="sm" onClick={connect}>Mi equipo ya tiene uno: conectar</Button>}
        </div>
      </div>
      {error && <p role="alert" className="mt-3 text-[12.5px] text-bad">{error}</p>}
    </Card>
  );
}

function Label({ id, htmlFor, children }: { id: InfoId; htmlFor?: string; children: string }) {
  return (
    <div className="mb-1 flex items-center gap-1">
      <label htmlFor={htmlFor} className="text-[12.5px] font-medium text-mute">{children}</label>
      <InfoButton id={id} />
    </div>
  );
}

/** «Tu marca»: what the videos carry of it, and what is still missing. */
export function BrandCard({ view, onChange, hasTeam }: { view: BrandView; onChange: (v: BrandView) => void; hasTeam: boolean }) {
  const [b, setB] = useState<Brand>(view.brand ?? {});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => setB(view.brand ?? {}), [view.brand]);
  const dirty = JSON.stringify(b) !== JSON.stringify(view.brand ?? {});
  const run = async (fn: () => Promise<BrandView>) => {
    setBusy(true);
    setError('');
    try {
      onChange(await fn());
    } catch (err) {
      setError(clean(err));
    } finally {
      setBusy(false);
    }
  };
  /** An image is saved on its own: what was typed goes with it, so it is not lost. */
  const image = (kind: BrandImage, remove?: boolean) => run(async () => {
    if (dirty) await api.saveBrand(b);
    return api.brandImage(kind, remove);
  });
  const set = (k: keyof Brand) => (v: string) => setB((x) => {
    const { [k]: _, ...rest } = x;
    return v ? { ...rest, [k]: v } : rest;
  });
  const parts: [string, boolean][] = [
    ['Nombre', !!b.name], ['Logo', !!view.logo], ['Mascota', !!view.mascot || !!b.mascotName], ['Colores', !!(b.color1 || b.color2)],
    ['Página web', !!b.web], ['Frase de cierre', !!b.phrase], ['Qué haces', !!b.about], ['Reglas propias', !!b.rules],
  ];
  const done = parts.filter(([, ok]) => ok).length;
  const text = (k: keyof Brand, id: InfoId, label: string, placeholder: string, max: number) => (
    <div>
      <Label id={id} htmlFor={`brand-${k}`}>{label}</Label>
      <input id={`brand-${k}`} className={inputCls} maxLength={max} placeholder={placeholder} value={b[k] ?? ''} onChange={(e) => set(k)(e.target.value)} />
    </div>
  );
  const area = (k: keyof Brand, id: InfoId, label: string, placeholder: string, max: number) => (
    <div>
      <Label id={id} htmlFor={`brand-${k}`}>{label}</Label>
      <textarea id={`brand-${k}`} rows={3} className={cx(inputCls, 'resize-y')} maxLength={max} placeholder={placeholder} value={b[k] ?? ''} onChange={(e) => set(k)(e.target.value)} />
    </div>
  );
  const picture = (kind: BrandImage, id: InfoId, label: string, url?: string) => (
    <div>
      <Label id={id}>{label}</Label>
      <div className="flex items-center gap-3">
        <button type="button" disabled={busy} onClick={() => void image(kind)} aria-label={url ? `Cambiar: ${label}` : `Agregar: ${label}`} className="no-drag grid size-24 shrink-0 place-items-center overflow-hidden rounded-xl border border-dashed border-line-2 bg-[#0a0c11] text-faint transition-colors hover:border-brand/60 hover:text-ink">
          {url ? <img src={url} alt={label} className="size-full object-contain p-2" /> : <ImagePlus className="size-6" aria-hidden="true" />}
        </button>
        <div className="flex flex-col items-start gap-1.5">
          <Button size="sm" disabled={busy} onClick={() => void image(kind)}>{url ? 'Cambiar' : 'Agregar'}</Button>
          {url && <Button size="sm" variant="ghost" disabled={busy} icon={<Trash2 className="size-3.5" />} onClick={() => void image(kind, true)}>Quitar</Button>}
        </div>
      </div>
    </div>
  );
  const color = (k: 'color1' | 'color2', label: string) => (
    <div className="flex items-center gap-2.5">
      <input type="color" aria-label={label} value={b[k] ?? BRAND_COLORS[k]} onChange={(e) => set(k)(e.target.value)} className={cx('no-drag size-10 cursor-pointer rounded-lg border border-line-2 bg-transparent p-1', !b[k] && 'opacity-50')} />
      <span className="text-[12.5px] text-mute">{label}<span className="block text-[11.5px] text-faint">{b[k] ?? 'El de la base'}</span></span>
      {b[k] && <Button size="sm" variant="ghost" onClick={() => set(k)('')}>Quitar</Button>}
    </div>
  );
  return (
    <Card className="min-w-0 p-5">
      <SectionTitle
        title="Tu marca"
        hint="Lo que tus videos llevan de ti. Todo es opcional: lo que dejes vacío simplemente no aparece."
        right={
          <>
            <Tag tone={view.active ? 'ok' : 'default'}>{view.active ? 'En uso' : 'Sin usar'}</Tag>
            {hasTeam && <Button size="sm" loading={busy} onClick={() => void run(() => api.useOwnPlaybook(!view.active))}>{view.active ? 'Usar el del equipo' : 'Usar este'}</Button>}
          </>
        }
      />
      <div className="mb-5 rounded-xl border border-line bg-panel-2/40 px-4 py-3">
        <p className="text-[12.5px] font-medium text-ink">{done === parts.length ? 'Tu marca está completa' : done ? `Llevas ${done} de ${parts.length}. Puedes agregar lo que falta:` : 'Tu playbook ya funciona. Hazlo tuyo agregando:'}</p>
        <ul className="mt-2 flex flex-wrap gap-1.5">
          {parts.map(([name, ok]) => (
            <li key={name} className={cx('flex items-center gap-1 rounded-full border px-2.5 py-1 text-[12px]', ok ? 'border-ok/30 bg-ok/10 text-ok' : 'border-dashed border-line-2 text-mute')}>
              {ok && <Check className="size-3" aria-hidden="true" />}{name}<span className="sr-only">{ok ? ': listo' : ': falta'}</span>
            </li>
          ))}
        </ul>
      </div>
      <form className="grid gap-x-6 gap-y-5 @min-[52rem]:grid-cols-2" onSubmit={(e) => { e.preventDefault(); void run(() => api.saveBrand(b)); }}>
        {text('name', 'name', 'Nombre', 'Panadería Aurora', 80)}
        {text('web', 'web', 'Página web', 'panaderiaaurora.com', 200)}
        {picture('logo', 'logo', 'Logo', view.logo)}
        {picture('mascota', 'mascot', 'Mascota', view.mascot)}
        {(view.mascot || b.mascotName || b.mascotLook) && (
          <div className="grid gap-x-6 gap-y-5 @min-[52rem]:col-span-2 @min-[52rem]:grid-cols-2">
            {text('mascotName', 'mascot', 'Nombre de la mascota', 'Miga', 40)}
            {text('mascotLook', 'mascot', 'Cómo es', 'un panecillo redondo con gorro de chef', 200)}
          </div>
        )}
        <div>
          <Label id="colors">Colores</Label>
          <div className="flex flex-wrap gap-x-6 gap-y-3">{color('color1', 'Principal')}{color('color2', 'Acento')}</div>
        </div>
        {text('phrase', 'phrase', 'Frase de cierre', 'Pan recién hecho, todos los días', 80)}
        {area('about', 'about', 'Qué haces', 'Pan artesanal y desayunos para llevar', 400)}
        {area('rules', 'rules', 'Reglas propias', 'Tratar de «usted». No mencionar precios.', 3000)}
        <div className="flex flex-wrap items-center gap-3 @min-[52rem]:col-span-2">
          <Button type="submit" variant="primary" loading={busy} disabled={!dirty}>Guardar</Button>
          <span role="status" className="text-[12.5px] text-faint">{error ? <span className="text-bad">{error}</span> : dirty ? 'Hay cambios sin guardar.' : 'Guardado. Se aplica desde el próximo paso que hagas.'}</span>
        </div>
      </form>
    </Card>
  );
}
