import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { CircleAlert, Clapperboard, Eye, Sparkles, ImageIcon, RefreshCw, Wand2 } from 'lucide-react';
import type { EpisodeState, ImageItem } from '@shared/types';
import { api, useLive } from '../lib/api';
import type { ChatTarget } from '../components/BrainPanel';
import { Button, Card, cx, Empty, Modal, SectionTitle, Tag } from '../components/ui';
import { SceneModal } from '../components/SceneModal';
import { ApproveButton } from '../components/ApproveButton';
import { Carousel } from '../components/Carousel';

/**
 * One scene. Clicking the card picks it for the chat (what «Corregir» used to do); the eye opens the
 * scene with its prompt; «Regenerar» asks first, since it replaces the image and spends quota.
 */
function ImageCard({ img, episode, onAsk, onView, active }: { img: ImageItem; episode: EpisodeState; onAsk: () => void; onView: () => void; active: boolean }) {
  const [confirm, setConfirm] = useState(false);
  const regenerate = () => {
    setConfirm(false);
    void api.act(episode.id, { step: 'images', type: 'generate', sceneIds: [img.sceneId] });
  };
  return (
    <>
    <motion.div
      initial={{ opacity: 0, scale: 0.97 }}
      animate={{ opacity: 1, scale: 1 }}
      data-scene={img.sceneId}
      role="button"
      tabIndex={0}
      aria-pressed={active}
      aria-label={`Escena ${img.sceneId}: pedirle cambios a Claude sobre esta imagen`}
      title="Selecciona la escena para pedirle cambios a Claude en el chat"
      onClick={onAsk}
      onKeyDown={(e) => {
        if (e.target !== e.currentTarget) return;
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onAsk();
        }
      }}
      className={cx(
        'no-drag w-[168px] shrink-0 cursor-pointer snap-start overflow-hidden rounded-2xl border bg-panel outline-none transition-colors focus-visible:ring-2 focus-visible:ring-brand/60',
        active ? 'border-brand/60 glow' : 'border-line hover:border-line-2',
      )}
    >
      <div className="relative aspect-[9/16] bg-[#0a0c11]">
        {img.url && img.status !== 'working' ? (
          <img src={img.url} alt={img.sceneId} className="absolute inset-0 size-full object-cover" />
        ) : img.status === 'working' ? (
          <div className="shimmer absolute inset-0 grid place-items-center">
            <span className="rounded-full bg-black/40 px-3 py-1 text-[11px] text-brand-2">Generando…</span>
          </div>
        ) : (
          <div className="absolute inset-0 grid place-items-center text-faint">
            {img.status === 'error' ? <CircleAlert className="size-6 text-bad" /> : <ImageIcon className="size-6" />}
          </div>
        )}
        <div className="absolute inset-x-0 top-0 flex items-center justify-between bg-gradient-to-b from-black/70 to-transparent p-2.5">
          <span className="flex items-center gap-1.5">
            <span className="rounded-md bg-black/50 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-white">{img.sceneId}</span>
            {/* The script made this scene a video clip: this image is its first frame. */}
            {img.clip && (
              <span title="Esta escena será un clip de video; esta imagen es su primer fotograma.">
                <Tag tone="cyan">
                  <Clapperboard className="size-3" /> Clip
                </Tag>
              </span>
            )}
            {img.life && (
              <span title={img.life.url || img.status !== 'done' ? 'El personaje de esta escena se mueve en el video.' : 'Falta su segundo dibujo: sin él, la escena queda quieta.'}>
                <Tag tone={img.life.url || img.status !== 'done' ? 'cyan' : 'bad'}>
                  <Sparkles className="size-3" aria-label="Personaje con vida" />
                </Tag>
              </span>
            )}
          </span>
          <span className="flex items-center gap-1.5">
            {img.status === 'done' && <Tag tone="ok">{img.credit ? 'Foto real' : 'Lista'}</Tag>}
            {img.status === 'error' && <Tag tone="bad">Error</Tag>}
            {img.status === 'pending' && <Tag>Pendiente</Tag>}
            <button
              className="no-drag rounded-md bg-black/60 p-1 text-white/85 backdrop-blur-sm hover:bg-black/80 hover:text-white"
              onClick={(e) => {
                e.stopPropagation();
                onView();
              }}
              title="Ver la escena y su prompt"
              aria-label="Ver la escena"
            >
              <Eye className="size-3.5" />
            </button>
          </span>
        </div>
        {img.narration && (
          <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 to-transparent p-3 pt-10">
            <p className="line-clamp-2 text-[11px] leading-snug text-white/90">«{img.narration}»</p>
          </div>
        )}
      </div>
      <div className="space-y-2 p-3">
        {img.description && <p className="line-clamp-2 text-[12px] text-mute">{img.description}</p>}
        {img.error && <p className="text-[11px] text-bad">{img.error}</p>}
        <Button
          size="sm"
          variant="ghost"
          className="w-full"
          icon={<RefreshCw className="size-3.5" />}
          title="Generar otra versión de esta imagen"
          disabled={img.status === 'working'}
          onClick={(e) => {
            e.stopPropagation();
            setConfirm(true);
          }}
        >
          Regenerar
        </Button>
      </div>
    </motion.div>
    {/* Outside the card: events from a portal still bubble up the React tree, and a click in the
        dialog would also pick the scene. */}
    {confirm && (
        <Modal
          title={`¿Regenerar la imagen de ${img.sceneId}?`}
          subtitle={img.archiveQuery ? 'AdFlow busca otra foto de archivo libre; si no hay más, Codex la dibuja. Reemplaza la actual.' : 'Codex dibuja una versión nueva con el mismo prompt y reemplaza la actual.'}
          icon={<RefreshCw className="size-4" />}
          maxWidth={460}
          onClose={() => setConfirm(false)}
          footer={
            <div className="flex justify-end gap-2">
              <Button variant="ghost" onClick={() => setConfirm(false)}>
                Cancelar
              </Button>
              <Button variant="primary" icon={<RefreshCw className="size-4" />} onClick={regenerate}>
                Regenerar
              </Button>
            </div>
          }
        >
          <p className="text-[12.5px] leading-relaxed text-mute">
            Usa parte de tu límite de Codex. Si quieres cambiar algo concreto de la imagen, mejor selecciona la escena y pídeselo a Claude en el chat: reescribirá el prompt antes de generarla.
          </p>
        </Modal>
      )}
    </>
  );
}

export function ImagesStep({ episode, onTarget, target }: { episode: EpisodeState; onTarget: (t: ChatTarget) => void; target?: ChatTarget }) {
  const [images] = useLive(() => api.images(episode.id), [episode.id], episode.id);
  const [scriptData] = useLive(() => api.script(episode.id), [episode.id, episode.updatedAt], episode.id);
  const [viewing, setViewing] = useState<string>();
  const [estimate, setEstimate] = useState('');
  const st = episode.steps.images.status;
  const list = images ?? [];
  useEffect(() => {
    api.estimate(episode.providers.image, list.length || 6).then(setEstimate);
  }, [episode.providers.image, list.length]);

  if (!list.length) {
    return st === 'working' ? (
      <Carousel count={6}>
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <div key={i} className="shimmer aspect-[9/16] w-[168px] shrink-0 rounded-2xl" />
        ))}
      </Carousel>
    ) : (
      <Empty
        icon={<ImageIcon className="size-5" />}
        title={st === 'error' ? 'No se pudieron preparar las imágenes' : 'Claude prepara un prompt por escena y Codex genera cada imagen'}
        hint={episode.steps.images.error ?? `Mantiene la continuidad de personajes y objetos entre escenas. Estimado: ${estimate}.`}
        action={
          <Button variant="primary" icon={<Wand2 className="size-4" />} onClick={() => api.act(episode.id, { step: 'images', type: 'prepare' })}>
            Crear prompts y generar imágenes
          </Button>
        }
      />
    );
  }

  const viewImg = viewing ? list.find((i) => i.sceneId === viewing) : undefined;
  const done = list.filter((i) => i.status === 'done').length;
  const pending = list.filter((i) => i.status !== 'working' && (i.status !== 'done' || (i.life && !i.life.url))).length;
  return (
    <div className="space-y-5">
      <Card className="p-5">
        <SectionTitle
          title={`${done} de ${list.length} imágenes listas`}
          hint="Haz clic en una imagen para pedirle cambios a Claude en el chat: reescribirá el prompt y la generará de nuevo. El ojo muestra la escena y su prompt."
          right={
            <div className="flex gap-2">
              {pending > 0 && (
                <Button size="sm" icon={<RefreshCw className="size-3.5" />} disabled={st === 'working'} onClick={() => api.act(episode.id, { step: 'images', type: 'generate' })}>
                  Generar faltantes ({pending})
                </Button>
              )}
              <ApproveButton episode={episode} step="images" disabled={st === 'working' || done < list.length} />
            </div>
          }
        />
        <div className="h-1.5 overflow-hidden rounded-full bg-line">
          <motion.div className="h-full brand-gradient" animate={{ width: `${(done / list.length) * 100}%` }} />
        </div>
      </Card>
      <Carousel count={list.length} focus={target?.sceneId}>
        {[...list].sort((a, b) => a.sceneId.localeCompare(b.sceneId, undefined, { numeric: true })).map((img) => (
          <ImageCard key={img.sceneId} img={img} episode={episode} onView={() => setViewing(img.sceneId)} active={target?.sceneId === img.sceneId} onAsk={() => onTarget({ sceneId: img.sceneId, label: `imagen ${img.sceneId}` })} />
        ))}
      </Carousel>
      {viewImg && (
        <SceneModal
          sceneId={viewImg.sceneId}
          scene={scriptData?.script?.escenas.find((x) => x.id === viewImg.sceneId)}
          imageUrl={viewImg.status !== 'working' ? viewImg.url : undefined}
          prompt={viewImg.prompt}
          promptLabel="Prompt de la imagen"
          tags={
            viewImg.clip && (
              <Tag tone="cyan">
                <Clapperboard className="size-3" /> Clip
              </Tag>
            )
          }
          extra={
            <>
              {viewImg.credit && (
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-faint">Foto de archivo real</p>
                  <p className="selectable mt-1 text-[12px] text-mute">«{viewImg.credit.title}» · {viewImg.credit.author} · {viewImg.credit.license}</p>
                  <button className="no-drag mt-1 text-[12px] text-brand-2 hover:underline" onClick={() => void api.openPath(viewImg.credit!.source)}>
                    Ver su página en Wikimedia Commons
                  </button>
                </div>
              )}
              {viewImg.life?.url && (
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-faint">Lo que se mueve</p>
                  <img src={viewImg.life.url} alt={`Segundo dibujo de ${viewImg.sceneId}`} className="mt-1 aspect-[9/16] w-[120px] rounded-lg border border-line object-cover" />
                </div>
              )}
              {viewImg.references.length > 0 && (
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-faint">Referencias</p>
                  <p className="selectable mt-1 font-mono text-[12px] text-mute">{viewImg.references.join(', ')}</p>
                </div>
              )}
            </>
          }
          onClose={() => setViewing(undefined)}
        />
      )}
    </div>
  );
}
