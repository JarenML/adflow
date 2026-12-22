import { useEffect, useState } from 'react';
import { Camera, Trash2 } from 'lucide-react';
import type { WebPageView } from '@shared/webPage';
import { api } from '../lib/api';
import { Button, Card, SectionTitle } from './ui';

/** «Tu página web» (Preparación): real screenshots of a public page, which the script and the montage then use. */
export function WebPageCard({ episodeId, locked }: { episodeId: string; locked: boolean }) {
  const [page, setPage] = useState<WebPageView | null>(null);
  const [url, setUrl] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    let live = true;
    void api.webPage(episodeId).then((p) => {
      if (!live) return;
      setPage(p);
      setUrl(p?.url ?? '');
    });
    return () => {
      live = false;
    };
  }, [episodeId]);
  if (locked && !page) return null;

  const run = async (target: string | null) => {
    setBusy(true);
    setError('');
    try {
      setPage(await api.captureWeb(episodeId, target));
      if (target === null) setUrl('');
    } catch (err) {
      // Electron puts its own prefix before the message.
      setError(String((err as Error)?.message ?? err).replace(/^Error invoking remote method '[^']*': (Error: )?/, ''));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card className="p-5">
      <SectionTitle
        title="Tu página web (opcional)"
        hint={locked ? 'Se capturó antes de escribir el guion.' : 'AdFlow toma capturas reales de la página y el video las muestra, en vez de inventar la pantalla. Solo páginas públicas, sin contraseña.'}
      />
      {!locked && (
        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            void run(url);
          }}
        >
          <input
            className="min-w-0 flex-1 rounded-xl border border-line bg-panel-2 px-3.5 py-2 text-[13px] text-ink outline-none placeholder:text-faint focus:border-brand/60"
            aria-label="Dirección de la página web"
            placeholder="robles.ai/get-started"
            value={url}
            disabled={busy}
            onChange={(e) => setUrl(e.target.value)}
          />
          <Button type="submit" loading={busy} disabled={!url.trim()} icon={<Camera className="size-4" />}>
            {page ? 'Capturar de nuevo' : 'Capturar'}
          </Button>
          {page && (
            <Button type="button" variant="ghost" disabled={busy} icon={<Trash2 className="size-4" />} onClick={() => void run(null)}>
              Quitar
            </Button>
          )}
        </form>
      )}
      {error && <p role="alert" className="mt-2 text-[12px] text-bad">{error}</p>}
      {page && (
        <>
          <p className="mt-3 text-[12px] text-mute">{page.title || page.url} · {page.shots.length} {page.shots.length === 1 ? 'captura' : 'capturas'}</p>
          <div className="mt-2 flex gap-2.5 overflow-x-auto pb-1">
            {page.shots.map((s) => (
              <img key={s.file} src={s.src} alt={s.headings[0] ?? `Captura ${s.file}`} title={s.headings.join(' · ')} className="aspect-[9/16] w-[92px] shrink-0 rounded-lg border border-line object-cover" />
            ))}
          </div>
        </>
      )}
    </Card>
  );
}
