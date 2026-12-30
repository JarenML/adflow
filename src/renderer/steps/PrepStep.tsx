import { useContext, useEffect, useState } from 'react';
import { ArrowRight, FolderOpen, Info } from 'lucide-react';
import type { EpisodeState, ProviderInfo, Settings } from '@shared/types';
import { formatShape, type FormatInfo } from '@shared/playbookConfig';
import { montageStylesText, stylesFor } from '@shared/visualStyles';
import { canHaveLife, lifeOn, MAX_LIFE } from '@shared/life';
import { api } from '../lib/api';
import { Button, Card, cx, SectionTitle } from '../components/ui';
import { PrepOptions, type PrepChoice } from '../components/PrepOptions';
import { StyleChooser, StyleMatrix } from '../components/StyleChooser';
import { StartSummary } from '../components/StartSummary';
import { StepNavContext } from '../components/ApproveButton';
import { WebPageCard } from '../components/WebPageCard';

export { billingTag, planTag, providerLabel } from '../components/PrepOptions';

const SOURCE_HINT: Record<string, string> = {
  'produccion-redes': 'Episodio de Producción de redes.',
  local: 'Episodio de tu propio playbook.',
};

export function PrepStep({ episode }: { episode: EpisodeState }) {
  const [providers, setProviders] = useState<ProviderInfo[]>([]);
  const [settings, setSettings] = useState<Settings>();
  const [starting, setStarting] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [formats, setFormats] = useState<FormatInfo[]>([]);
  const [matrix, setMatrix] = useState(false);
  useEffect(() => {
    api.providers().then(setProviders);
    api.getSettings().then(setSettings);
    api.playbookFormats().then(setFormats);
  }, []);
  const locked = episode.steps.prep.status === 'approved';
  // A video picks among the video kinds (its options too); an episode is always an Episodio.
  const videoFormats = formats.filter((f) => f.id !== 'episodio');
  const shape = formatShape(formats.find((f) => f.id === (episode.format ?? 'episodio')), episode.formatOptions);
  const offerStyles = stylesFor(shape, { locked, current: episode.visualStyle });

  const choice: PrepChoice = { providers: episode.providers, account: episode.brain.account, model: episode.brain.model };
  const change = (patch: Partial<PrepChoice>) =>
    api.patchEpisode(episode.id, {
      ...(patch.providers && { providers: patch.providers }),
      // What was chosen in Voz or Videos belongs to the provider it had.
      ...(patch.providers && episode.voice && patch.providers.voice !== episode.providers.voice && patch.providers.voice !== episode.voice.provider && { voice: undefined }),
      ...(patch.providers && episode.videoConfig && patch.providers.video !== episode.providers.video && { videoConfig: { ...episode.videoConfig, provider: patch.providers.video } }),
      ...((patch.account || patch.model) && { brain: { ...episode.brain, account: patch.account ?? episode.brain.account, model: patch.model ?? episode.brain.model } }),
    });

  const goTo = useContext(StepNavContext);
  const start = async () => {
    setStarting(true);
    await api.act(episode.id, { step: 'prep', type: 'approve' });
    await api.act(episode.id, { step: 'script', type: 'generate' });
    setStarting(false);
    setConfirming(false);
    goTo('script');
  };

  return (
    <div className="space-y-6">
      <Card className="p-5">
        <SectionTitle
          title="Episodio"
          hint={SOURCE_HINT[episode.source?.id ?? ''] ?? 'Episodio local.'}
          right={
            <Button size="sm" variant="ghost" icon={<FolderOpen className="size-4" />} onClick={() => api.openPath(episode.dir)}>
              Abrir carpeta
            </Button>
          }
        />
        <div className="grid grid-cols-2 gap-4 text-[13px] @min-[48rem]:grid-cols-4">
          {[
            ['Caso', episode.caseNumber ? `#${episode.caseNumber}` : '—'],
            [episode.format ? 'Serie' : 'Tipo de negocio', episode.format ? `Video · ${episode.businessType}` : (episode.businessType ?? '—')],
            ['Solución', episode.solution ?? '—'],
            ['Carpeta', `${episode.serie}/${episode.slug}`],
          ].map(([k, v]) => (
            <div key={k} className="rounded-xl border border-line bg-panel-2/50 px-3.5 py-3">
              <p className="text-[11px] uppercase tracking-wide text-faint">{k}</p>
              <p className="selectable mt-1 font-medium text-ink break-words">{v}</p>
            </div>
          ))}
        </div>
      </Card>

      {episode.format && videoFormats.length > 0 && (
        <Card className="p-5">
          {(() => {
            const f = videoFormats.find((x) => x.id === episode.format);
            return (
              <SectionTitle
                title={`Video · ${f?.label ?? episode.format}`}
                hint={locked ? 'Se eligió antes de escribir el guion.' : 'El tipo de video es su serie y no cambia aquí. Sus opciones deciden el guion, los pasos y la plantilla; después del guion ya no se cambian.'}
              />
            );
          })()}
          {videoFormats.find((x) => x.id === episode.format)?.options.length === 0 && <p className="text-[12.5px] text-mute">{videoFormats.find((x) => x.id === episode.format)?.description}</p>}
          {videoFormats
            .find((f) => f.id === episode.format)
            ?.options.map((o) => {
              const value = episode.formatOptions?.[o.id] ?? o.choices[0].id;
              return (
                <div key={o.id} className="mt-4">
                  <p className="text-[12px] font-medium text-mute">{o.label}</p>
                  <div className="mt-2 grid gap-2 @min-[48rem]:grid-cols-3">
                    {o.choices.map((c) => (
                      <label
                        key={c.id}
                        className={cx(
                          'flex items-start gap-2.5 rounded-xl border px-3.5 py-2.5',
                          value === c.id ? 'border-brand/50 bg-brand/5' : 'border-line bg-panel-2/40',
                          locked ? 'cursor-default opacity-70' : 'cursor-pointer',
                        )}
                      >
                        <input
                          type="radio"
                          name={`option-${o.id}`}
                          className="mt-0.5 size-3.5 accent-[#7c5cff]"
                          checked={value === c.id}
                          disabled={locked}
                          onChange={() => void api.patchEpisode(episode.id, { formatOptions: { ...episode.formatOptions, [o.id]: c.id } })}
                        />
                        <span>
                          <span className="block text-[12.5px] font-medium text-ink">{c.label}</span>
                          {c.description && <span className="block text-[11.5px] text-mute">{c.description}</span>}
                        </span>
                      </label>
                    ))}
                  </div>
                </div>
              );
            })}
        </Card>
      )}

      {offerStyles.length > 1 && (
      <Card className="p-5">
        <SectionTitle
          title="Estilo visual"
          hint={`${montageStylesText()} se pueden cambiar hasta el montaje. Los demás cambian el guion: se eligen antes de aprobar.`}
          right={<Button variant="ghost" size="sm" onClick={() => setMatrix(true)}><Info className="size-4" aria-hidden="true" /> Qué estilo va con cada video</Button>}
        />
        <StyleChooser value={episode.visualStyle} shape={shape} offer={offerStyles} onChange={(visualStyle) => void api.patchEpisode(episode.id, { visualStyle })} />
        {canHaveLife(episode.visualStyle) && (
          <label className="mt-4 flex cursor-pointer items-start gap-3 rounded-xl border border-line bg-panel-2/40 px-4 py-3">
            <input
              type="checkbox"
              className="mt-0.5 size-4 accent-[#7c5cff]"
              checked={lifeOn(episode)}
              onChange={(ev) => void api.patchEpisode(episode.id, { life: ev.target.checked })}
            />
            <span>
              <span className="block text-[13px] font-medium text-ink">Personajes con vida</span>
              <span className="block text-[12px] text-mute">
                El personaje respira, parpadea y sonríe en hasta {MAX_LIFE} escenas clave, y en una puede saludar. Codex hace 1 imagen extra por cada una.
              </span>
            </span>
          </label>
        )}
        {matrix && <StyleMatrix formats={formats} onClose={() => setMatrix(false)} />}
      </Card>
      )}

      <WebPageCard episodeId={episode.id} locked={locked} />

      <PrepOptions value={choice} onChange={(p) => void change(p)} providers={providers} settings={settings} />

      <Card className="p-5">
        <SectionTitle title="Formatos" hint="El 9:16 siempre se renderiza. El 4:5 sale del mismo montaje, para los feeds." />
        <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-line bg-panel-2/40 px-4 py-3">
          <input
            type="checkbox"
            className="mt-0.5 size-4 accent-[#7c5cff]"
            checked={episode.feed45 !== false}
            onChange={(ev) => void api.patchEpisode(episode.id, { feed45: ev.target.checked })}
          />
          <span>
            <span className="block text-[13px] font-medium text-ink">También en 4:5 (1080×1350)</span>
            <span className="block text-[12px] text-mute">Para el feed de Instagram, Facebook y LinkedIn. El 9:16 queda para Reels, Stories y TikTok. Casi duplica el tiempo de render.</span>
          </span>
        </label>
      </Card>

      <div className={cx('flex items-center justify-between rounded-2xl border px-5 py-4', locked ? 'border-ok/30 bg-ok/5' : 'border-brand/30 bg-brand/5')}>
        <div>
          <p className="text-sm font-semibold">{locked ? 'Preparación aprobada' : 'Listo para escribir el guion'}</p>
          <p className="text-[12px] text-mute">
            {locked ? 'Puedes cambiar proveedores de imágenes, video y voz antes de cada paso.' : 'Claude leerá el playbook y el caso, y escribirá el guion y las escenas.'}
          </p>
        </div>
        {!locked && (
          <Button variant="primary" size="lg" loading={starting} icon={<ArrowRight className="size-4" />} onClick={() => setConfirming(true)}>
            Comenzar con el guion
          </Button>
        )}
      </div>
      {confirming && (
        <StartSummary video={{ ...episode, style: episode.visualStyle ?? 'normal', episodeId: episode.id }} choice={choice} providers={providers} settings={settings} busy={starting} onAccept={() => void start()} onClose={() => setConfirming(false)} />
      )}
    </div>
  );
}
