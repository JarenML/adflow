// «Enviar y entregar»: what goes to the panel, and each part's progress while it goes. It can be closed: the
// sending goes on, and Entrega's button opens it again.
import { AlertTriangle, CheckCircle2, Circle, CloudUpload, Loader2 } from 'lucide-react';
import type { DeliveryPart } from '@shared/finalVideo';
import type { Delivery } from '../lib/delivery';
import { Button, cx, Modal } from './ui';


const PARTS: { id: DeliveryPart; label: string }[] = [
  { id: 'video', label: 'Video final (9:16 y 4:5)' },
  { id: 'texts', label: 'Textos de las redes' },
  { id: 'covers', label: 'Miniaturas' },
  { id: 'deliver', label: 'Marcar como entregado' },
];

/** The video is older than what was asked for: a notice, not a stop (the person may want this one). */
export function UnrenderedNote({ n, className }: { n: number; className?: string }) {
  return (
    <p className={cx('flex items-start gap-2 rounded-xl border border-warn/30 bg-warn/10 px-3.5 py-2.5 text-[12.5px] leading-snug text-warn', className)}>
      <AlertTriangle className="mt-px size-4 shrink-0" aria-hidden="true" />
      El video todavía no tiene {n === 1 ? 'un cambio que pediste' : `${n} cambios que pediste`}. Para incluirlo, renderiza de nuevo en Render final antes de entregar.
    </p>
  );
}

export function DeliverDialog({ parts, inPanel, cutsFeed, unrendered, busy, error, onSend, onClose }: {
  parts: Delivery['parts'];
  /** What the panel already has as it is now. */
  inPanel: { video: boolean; texts: boolean; covers: boolean };
  /** There is no 4:5: it is cut before the video goes up. */
  cutsFeed: boolean;
  /** Changes asked for that the video does not have yet. */
  unrendered: number;
  busy: boolean;
  error: string | null;
  onSend: () => void;
  onClose: () => void;
}) {
  const finished = parts.deliver?.state === 'done';
  const pending = (id: DeliveryPart) =>
    id === 'deliver' ? 'Pasa a Terminado y entra en la cola de publicación' : inPanel[id] ? 'Ya está en el panel' : id === 'video' && cutsFeed ? 'Falta enviar · antes se recorta el 4:5' : 'Falta enviar';
  return (
    <Modal
      title={finished ? 'Episodio entregado' : busy ? 'Enviando al panel' : 'Enviar y entregar'}
      subtitle={finished ? 'Todo está en el panel.' : busy ? 'Puedes cerrar esta ventana: el envío sigue. No cierres AdFlow.' : 'Esto es lo que se envía al panel. Lo que ya está no se sube otra vez.'}
      icon={<CloudUpload className="size-4" />}
      maxWidth={520}
      onClose={onClose}
      footer={
        <div className="flex justify-end gap-2">
          <Button variant={finished ? 'primary' : 'ghost'} onClick={onClose}>
            {finished ? 'Listo' : busy ? 'Ocultar' : 'Cancelar'}
          </Button>
          {!finished && (
            <Button variant="primary" loading={busy} onClick={onSend}>
              {busy ? 'Enviando…' : error ? 'Reintentar' : 'Enviar y entregar'}
            </Button>
          )}
        </div>
      }
    >
      {unrendered > 0 && !finished && <UnrenderedNote n={unrendered} className="mb-3" />}
      <ul className="divide-y divide-line rounded-xl border border-line" aria-live="polite">
        {PARTS.map(({ id, label }) => {
          const p = parts[id];
          const failed = Boolean(error) && p?.state === 'working';
          const working = busy && p?.state === 'working';
          const done = p?.state === 'done' || (!p && id !== 'deliver' && inPanel[id]);
          const Icon = failed ? AlertTriangle : working ? Loader2 : done ? CheckCircle2 : Circle;
          const uploading = working && p?.pct !== undefined;
          return (
            <li key={id} className="flex items-start gap-3 px-3.5 py-3">
              <Icon className={cx('mt-0.5 size-4 shrink-0', failed ? 'text-bad' : working ? 'animate-spin text-brand-2' : done ? 'text-ok' : 'text-faint')} aria-hidden="true" />
              <div className="min-w-0 flex-1">
                <p className="text-[13px] font-medium text-ink">{label}</p>
                <p className={cx('text-[12px]', failed ? 'text-bad' : 'text-mute')}>
                  {failed ? 'No llegó' : uploading ? `Subiendo… ${p.pct} %` : working ? (id === 'deliver' ? 'Entregando…' : id === 'video' && cutsFeed ? 'Preparando el 4:5…' : 'Enviando…') : p?.state === 'done' ? (id === 'deliver' ? 'Entregado' : 'En el panel') : pending(id)}
                </p>
                {uploading && (
                  <div className="mt-1.5 h-1 overflow-hidden rounded-full bg-panel-2" role="progressbar" aria-label={label} aria-valuenow={p.pct} aria-valuemin={0} aria-valuemax={100}>
                    <div className="h-full brand-gradient transition-[width]" style={{ width: `${p.pct}%` }} />
                  </div>
                )}
              </div>
            </li>
          );
        })}
      </ul>
      {error && (
        <p className="selectable mt-3 text-[12px] leading-snug text-bad" role="alert">
          No se pudo entregar: {error} El video y las miniaturas que ya llegaron no se repiten.
        </p>
      )}
    </Modal>
  );
}
