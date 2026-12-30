// «Eliminar»: the episode off this computer and, while it is in production, its files off the panel.
import { useState } from 'react';
import { Trash2, TriangleAlert } from 'lucide-react';
import type { EpisodeState } from '@shared/types';
import { sendsToPanel } from '@shared/auto';
import { deletesFromPanel, toTeamStatus } from '@shared/progress';
import { api } from '../lib/api';
import { Button, Modal } from './ui';

export function DeleteEpisodeButton({ episode, onDeleted }: { episode: EpisodeState; onDeleted: () => void }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const fromPanel = deletesFromPanel(episode);
  const finished = ['terminado', 'publicado'].includes(toTeamStatus(episode).status) || !!episode.reworking;
  const close = () => !busy && setOpen(false);

  const run = async () => {
    setBusy(true);
    setError('');
    try {
      await api.deleteEpisode(episode.id);
      onDeleted();
    } catch (err) {
      setError(String((err as Error)?.message ?? err).replace(/^Error invoking remote method '[^']+': (Error: )?/, ''));
      setBusy(false);
    }
  };

  return (
    <>
      <Button size="sm" variant="secondary" icon={<Trash2 className="size-4" />} title="Eliminar este video" onClick={() => setOpen(true)}>
        Eliminar
      </Button>
      {open && (
        <Modal
          title={finished ? 'Eliminar de este equipo' : 'Eliminar el video'}
          subtitle={`«${episode.title}»`}
          icon={<Trash2 className="size-4" />}
          maxWidth={520}
          onClose={close}
          footer={
            <div className="flex justify-end gap-2">
              <Button variant="secondary" disabled={busy} onClick={close}>
                Cancelar
              </Button>
              <Button variant="danger" loading={busy} icon={<Trash2 className="size-4" />} onClick={() => void run()}>
                {finished ? 'Eliminar de este equipo' : 'Eliminar'}
              </Button>
            </div>
          }
        >
          <ul className="list-disc space-y-2 pl-5 text-[13px] leading-relaxed text-mute">
            <li>{finished ? 'Se borra solo la copia de este equipo' : 'Se detiene lo que esté haciendo y se borra lo generado'}: toda la carpeta del episodio va a la Papelera.</li>
            {fromPanel && <li>También se borran los videos y miniaturas que ya envió al panel. Eso no se puede recuperar. El episodio vuelve a Pendiente, con su guion y sus textos.</li>}
            <li>Se conservan sus datos y lo que gastó.</li>
          </ul>
          {finished && sendsToPanel(episode) && (
            <div className="mt-4 flex items-start gap-2 rounded-xl border border-warn/25 bg-warn/5 p-3 text-[12px] text-warn">
              <TriangleAlert className="mt-0.5 size-4 shrink-0" />
              <span>El video final ya subido sigue en el panel y solo se puede eliminar desde ahí.</span>
            </div>
          )}
          {error && <p className="selectable mt-3 text-[12.5px] text-bad">{error}</p>}
        </Modal>
      )}
    </>
  );
}
