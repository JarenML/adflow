// The last look before the script: what was chosen and what each part will use. Nothing starts until «Aceptar».
// Shared by Crear (the episode is not created yet) and an episode's own Preparación.
import { useEffect, useState, type ReactNode } from 'react';
import { ArrowRight, ClipboardCheck } from 'lucide-react';
import type { TeamIdentity } from '@shared/api';
import { canHaveLife, lifeOn, MAX_LIFE } from '@shared/life';
import { DEFAULT_FORMAT, formatShape, type FormatInfo } from '@shared/playbookConfig';
import type { EpisodeState, ProviderInfo, Settings } from '@shared/types';
import { stylesFor, styleLabel, styleUses, type VisualStyle } from '@shared/visualStyles';
import { api } from '../lib/api';
import { billingTag, CAPS, planTag, type PrepChoice } from './PrepOptions';
import { Button, Modal, Tag } from './ui';

const EFFORT = { low: 'bajo', medium: 'medio', high: 'alto' } as const;

export interface StartVideo extends Partial<Pick<EpisodeState, 'format' | 'formatOptions' | 'caseNumber' | 'businessType' | 'solution' | 'feed45' | 'life'>> {
  title: string;
  summary?: string;
  style: VisualStyle;
  /** The local episode, once it exists. */
  episodeId?: string;
}

export function StartSummary({ video, choice, providers, settings, busy, onAccept, onClose }: {
  video: StartVideo;
  choice: PrepChoice;
  providers: ProviderInfo[];
  settings?: Settings;
  busy: boolean;
  onAccept: () => void;
  onClose: () => void;
}) {
  const [formats, setFormats] = useState<FormatInfo[]>();
  const [identity, setIdentity] = useState<TeamIdentity | null>();
  const [web, setWeb] = useState<string>();
  useEffect(() => {
    api.playbookFormats().then(setFormats, () => setFormats([]));
    api.teamIdentity().then(setIdentity, () => setIdentity(null));
    if (video.episodeId) void api.webPage(video.episodeId).then((p) => setWeb(p?.url), () => {});
  }, [video.episodeId]);

  const format = formats?.find((f) => f.id === (video.format ?? DEFAULT_FORMAT));
  const shape = formatShape(format, video.formatOptions);
  // A style its format cannot use is not applied (effectiveStyle does the same in the pipeline).
  const style = stylesFor(shape).includes(video.style) ? video.style : 'normal';
  // Which AI media the video has; unknown (undefined) until the format is.
  const uses = format ? styleUses(style, shape).map((u) => u.id) : undefined;
  const unused = (cap: string) => !!uses && ((cap === 'image' && !uses.includes('images')) || (cap === 'video' && !uses.includes('clips')));

  const rows: [string, ReactNode][] = [
    ['Tema', <>«{video.title}»{video.summary && <span className="mt-0.5 block text-[12px] font-normal text-mute">{video.summary}</span>}</>],
    [video.format ? 'Serie' : 'Tipo de negocio', [video.businessType, video.caseNumber && `caso #${video.caseNumber}`].filter(Boolean).join(' · ')],
    ['Solución', video.solution],
    ['Formato', format?.label ?? video.format ?? 'Episodio'],
    ...(video.format ? (format?.options ?? []) : []).map((o): [string, ReactNode] => [o.label, (o.choices.find((c) => c.id === video.formatOptions?.[o.id]) ?? o.choices[0]).label]),
    ['Estilo visual', styleLabel(style)],
    ['Personajes con vida', canHaveLife(style) && (lifeOn(video) ? `Sí, en hasta ${MAX_LIFE} escenas` : 'No')],
    ['Página web', web],
    ['Medidas', video.feed45 === false ? 'Solo vertical 9:16' : 'Vertical 9:16 y feed 4:5'],
    ['Playbook', identity === undefined ? 'Cargando…' : (identity?.name ?? settings?.playbooks.find((p) => p.id === settings.activePlaybookId)?.name)],
  ];

  return (
    <Modal
      title="Revisa antes de empezar"
      subtitle="Lo que elegiste y lo que se va a usar. Nada empieza hasta que aceptes."
      icon={<ClipboardCheck className="size-4" />}
      maxWidth={680}
      onClose={() => !busy && onClose()}
      footer={
        <div className="flex items-center justify-end gap-2">
          <Button variant="ghost" disabled={busy} onClick={onClose}>
            Volver y cambiar
          </Button>
          <Button variant="primary" loading={busy} onClick={onAccept}>
            Aceptar y escribir el guion <ArrowRight className="size-4" />
          </Button>
        </div>
      }
    >
      <h4 className="mb-2 text-[13px] font-semibold text-ink">Lo que elegiste</h4>
      <dl className="grid grid-cols-[9.5rem_minmax(0,1fr)] gap-x-4 gap-y-2 text-[13px]">
        {rows.filter(([, v]) => v).map(([k, v]) => (
          <div key={k} className="contents">
            <dt className="text-mute">{k}</dt>
            <dd className="break-words font-medium text-ink">{v}</dd>
          </div>
        ))}
      </dl>

      <h4 className="mb-2 mt-5 text-[13px] font-semibold text-ink">Lo que se va a usar</h4>
      <ul className="divide-y divide-line rounded-xl border border-line">
        {CAPS.map(({ id, label, icon: Icon }) => {
          const p = providers.find((x) => x.id === choice.providers[id]);
          const detail =
            id === 'brain'
              ? [choice.model && `modelo ${choice.model[0].toUpperCase()}${choice.model.slice(1)}`, settings && `esfuerzo ${EFFORT[settings.claude.effort]}`, settings?.claude.accounts.find((a) => a.id === choice.account)?.label]
              : p?.id === 'codex-cli'
                ? [settings && `modelo ${settings.codex.model}`]
                : [];
          return (
            <li key={id} className="flex items-start gap-3 px-3.5 py-2.5">
              <Icon className="mt-0.5 size-4 shrink-0 text-faint" aria-hidden="true" />
              <div className="min-w-0 flex-1">
                <p className="text-[12px] text-mute">{label}</p>
                <p className="text-[13px] font-medium text-ink">{unused(id) ? 'No se usa en este video' : [p?.name ?? choice.providers[id], ...detail].filter(Boolean).join(' · ')}</p>
                {p && !unused(id) && <p className="text-[11.5px] leading-relaxed text-faint">{p.costNote}</p>}
              </div>
              {p && !unused(id) ? <span className="flex shrink-0 gap-1">{planTag(p)}{billingTag(p)}</span> : unused(id) && <Tag>Sin costo</Tag>}
            </li>
          );
        })}
      </ul>
      <p className="mt-3 text-[12px] leading-relaxed text-mute">Al aceptar, Claude solo escribe el guion con tu suscripción. Lo marcado con «Créditos» se gasta más adelante, al hacer cada parte.</p>
    </Modal>
  );
}
