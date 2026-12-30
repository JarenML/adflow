import { useEffect, useMemo, useRef, useState } from 'react';
import { AudioLines, Check, ChevronDown, CircleAlert, Coins, Hash, Loader2, Mic, Pause, Play, RefreshCw, Search, Sparkles, Wand2 } from 'lucide-react';
import type { EpisodeState, ProviderInfo, VoiceOption } from '@shared/types';
import { DEFAULT_VOICE_CREDIT_LIMIT, heygenLineCredits, lineCredits, planVoiceRun } from '@shared/voiceCredits';
import { languageOptions, matchesVoice, voiceIdFromQuery, type GenderFilter } from '@shared/voiceFilter';
import { api, useLive } from '../lib/api';
import { Button, Card, cx, Empty, Field, inputCls, SectionTitle, Select, Tag, Updated } from '../components/ui';
import { ApproveButton } from '../components/ApproveButton';
import { billingTag } from './PrepStep';
import { castVoices } from '@shared/cast';
import { needsTake } from '@shared/voiceTakes';

const cleanError = (e: unknown) => String((e as Error)?.message ?? e).replace(/^Error invoking remote method '[^']+': (Error: )?/, '');
const fmt = (n: number) => n.toLocaleString('es-PE');

const GENDERS: { id: GenderFilter; label: string }[] = [
  { id: 'all', label: 'Todas' },
  { id: 'female', label: 'Femeninas' },
  { id: 'male', label: 'Masculinas' },
];

/** One group of filter buttons (only one active inside the group). */
function Segmented<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: { id: T; label: string }[]; onChange: (v: T) => void }) {
  return (
    <div className="flex items-center gap-2">
      <span className="text-[11.5px] text-faint">{label}</span>
      <div className="flex flex-wrap gap-1 rounded-xl border border-line bg-panel-2/40 p-1">
        {options.map((o) => (
          <button
            key={o.id}
            onClick={() => onChange(o.id)}
            className={cx('no-drag rounded-lg px-2.5 py-1 text-[12px] transition-colors', value === o.id ? 'bg-panel text-ink shadow-sm' : 'text-mute hover:text-ink')}
          >
            {o.label}
          </button>
        ))}
      </div>
    </div>
  );
}

export function VoiceStep({ episode }: { episode: EpisodeState }) {
  const [lines] = useLive(() => api.narration(episode.id), [episode.id], episode.id);
  const [providers, setProviders] = useState<ProviderInfo[]>([]);
  const [voices, setVoices] = useState<VoiceOption[]>([]);
  const [voicesLoading, setVoicesLoading] = useState(true);
  const [voiceError, setVoiceError] = useState('');
  const [query, setQuery] = useState('');
  // Two independent filters that combine: language (all, Spanish, English…) and gender.
  const [lang, setLang] = useState('all');
  const [gender, setGender] = useState<GenderFilter>('all');
  const [sample, setSample] = useState('');
  const [testOpen, setTestOpen] = useState(false);
  const [previewing, setPreviewing] = useState(false);
  const [previewUrl, setPreviewUrl] = useState<string>();
  const [playingAll, setPlayingAll] = useState<number | null>(null);
  const [tab, setTab] = useState<'config' | 'results' | null>(null);
  /** Lines the current run regenerates (null: all of them, also when the run was started elsewhere). */
  const [runIds, setRunIds] = useState<string[] | null>(null);
  const audioRef = useRef<HTMLAudioElement>(null);

  const providerId = episode.voice?.provider ?? episode.providers.voice;
  const prov = providers.find((p) => p.id === providerId);
  const usable = !!prov?.implemented;
  const st = episode.steps.voice.status;
  const list = lines ?? [];

  // ElevenLabs charges per character (eleven_v3): every run is planned against the episode's limit.
  const paid = providerId === 'elevenlabs';
  /** HeyGen: the catalog is cached and each line costs quota (premium credits, or the API's own balance). */
  const heygen = providerId === 'heygen-voice';
  const [hgApi, setHgApi] = useState(false);
  useEffect(() => {
    void Promise.all([api.getSettings(), api.secretStatus()]).then(([s, k]) => setHgApi(s.heygenFirst === 'api' && !!k.heygen));
  }, []);
  const savedLimit = episode.voiceCreditLimit ?? DEFAULT_VOICE_CREDIT_LIMIT;
  // «Sin límite»: the run spends what it needs; the number stays saved for when it is turned off.
  const unlimited = !!episode.voiceUnlimited;
  const limit = unlimited ? Infinity : savedLimit;
  const [limitDraft, setLimitDraft] = useState(String(savedLimit));
  useEffect(() => setLimitDraft(String(savedLimit)), [savedLimit]);
  const setUnlimited = (on: boolean) => void api.patchEpisode(episode.id, { voiceUnlimited: on });
  // A line whose text changed in the script after its take counts as missing: its audio says something else.
  const missingLines = list.filter(needsTake);
  const changedLines = list.filter((l) => l.stale);
  // While a run is going, a targeted line whose take is older than the run is waiting: its old audio is hidden.
  const runSince = Date.parse(episode.steps.voice.updatedAt ?? '') || 0;
  const isWaiting = (l: (typeof list)[number]) =>
    st === 'working' && (!runIds || runIds.includes(l.id)) && !(l.takenAt && Date.parse(l.takenAt) >= runSince - 1000);
  const waitingCount = list.filter(isWaiting).length;
  const runTotal = st === 'working' ? (runIds ? runIds.length : list.length) : 0;
  const playable = list.filter((l) => l.url && !isWaiting(l));
  const generated = Math.max(0, list.length - missingLines.length - list.filter((l) => isWaiting(l) && !needsTake(l)).length);
  const planAll = planVoiceRun(list.map((l) => l.text), limit);
  const planMissing = planVoiceRun(missingLines.map((l) => l.text), limit);
  /** HeyGen has no limit: only what the run costs, about 1 premium credit per line. */
  const hgNeed = list.reduce((n, l) => n + heygenLineCredits(l.text), 0);
  const saveLimit = () => {
    const n = Math.max(0, Math.round(Number(limitDraft.replace(/[^\d]/g, '')) || 0));
    setLimitDraft(String(n));
    if (n !== savedLimit) void api.patchEpisode(episode.id, { voiceCreditLimit: n });
  };

  useEffect(() => {
    api.providers().then((p) => setProviders(p.filter((x) => x.capability === 'voice')));
  }, []);
  const [catalogAt, setCatalogAt] = useState<string>();
  const loadVoices = (refresh = false) => {
    if (!refresh) setVoices([]);
    setVoiceError('');
    setVoicesLoading(true);
    api
      .voices(providerId, refresh)
      .then(setVoices)
      .catch((e) => setVoiceError(cleanError(e)))
      .finally(() => {
        setVoicesLoading(false);
        void api.voicesAt(providerId).then(setCatalogAt);
      });
  };
  useEffect(() => loadVoices(), [providerId]);
  useEffect(() => {
    if (!sample && list[0]) setSample(list[0].text);
  }, [list.length]);

  const languages = useMemo(() => languageOptions(voices), [voices]);
  const filtered = useMemo(() => voices.filter((v) => matchesVoice(v, lang, gender, query)).slice(0, 120), [voices, query, lang, gender]);
  const chosen = voices.find((v) => v.id === episode.voice?.voiceId);

  // The characters that speak, each with a voice of its own: the one AdFlow will use, until another is chosen.
  const people = [...new Map(list.filter((l) => l.character).map((l) => [l.who, { who: l.who, gender: l.gender }])).values()];
  const cast = episode.voice ? castVoices(people, voices, episode.voice, episode.cast) : {};
  const castOptions = voices.filter((v) => v.id !== episode.voice?.voiceId && matchesVoice(v, 'es', 'all'));

  // A voice ID pasted in the search (copied from the provider's site, where its sample is heard in
  // Spanish): if the list does not have it, AdFlow looks it up (free) and adds it.
  const pastedId = voiceIdFromQuery(query);
  const idInList = !!pastedId && voices.some((v) => v.id === pastedId);
  const canLookup = !!pastedId && !idInList && (heygen || paid);
  const [lookingUp, setLookingUp] = useState(false);
  const lookupById = async () => {
    if (!pastedId) return;
    setLookingUp(true);
    setVoiceError('');
    try {
      const v = await api.voiceById(providerId, pastedId);
      setVoices((prev) => [v, ...prev.filter((x) => x.id !== v.id)]);
      setLang('all');
      setGender('all');
      await choose(v);
    } catch (e) {
      setVoiceError(cleanError(e));
    } finally {
      setLookingUp(false);
    }
  };

  // Free samples: ElevenLabs' own recording of each voice, downloaded once and played locally.
  const sampleAudio = useRef<HTMLAudioElement | null>(null);
  const [samplePlaying, setSamplePlaying] = useState<string | null>(null);
  const [sampleLoading, setSampleLoading] = useState<string | null>(null);
  const playSample = async (v: VoiceOption) => {
    sampleAudio.current?.pause();
    if (samplePlaying === v.id) return setSamplePlaying(null);
    setSampleLoading(v.id);
    try {
      const url = await api.voiceSample(v.id, v.previewUrl!);
      const a = new Audio(url);
      sampleAudio.current = a;
      a.onended = () => setSamplePlaying(null);
      setSamplePlaying(v.id);
      await a.play();
    } catch (e) {
      setVoiceError(cleanError(e));
      setSamplePlaying(null);
    } finally {
      setSampleLoading(null);
    }
  };
  useEffect(() => () => sampleAudio.current?.pause(), []);

  const choose = (v: VoiceOption) => api.patchEpisode(episode.id, { voice: { provider: providerId, voiceId: v.id, voiceName: v.name } });

  const preview = async () => {
    setPreviewing(true);
    const r = await api.previewVoice(episode.id, sample);
    setPreviewing(false);
    if (r.url) {
      setPreviewUrl(r.url);
      setTimeout(() => audioRef.current?.play(), 50);
    } else setVoiceError(r.error ?? 'No se pudo generar la muestra');
  };

  // "Escuchar todo": plays every line in order; the button pauses and resumes it.
  const allAudio = useRef<HTMLAudioElement | null>(null);
  const [allPaused, setAllPaused] = useState(false);
  const playAll = (i = 0) => {
    const withAudio = playable;
    if (i >= withAudio.length) {
      allAudio.current = null;
      return setPlayingAll(null);
    }
    setPlayingAll(i);
    const a = new Audio(withAudio[i].url);
    allAudio.current = a;
    a.onplay = () => setAllPaused(false);
    a.onpause = () => !a.ended && setAllPaused(true); // also when another audio takes over
    a.onended = () => allAudio.current === a && playAll(i + 1);
    void a.play();
  };
  const toggleAll = () => {
    const a = allAudio.current;
    if (!a) return playAll();
    if (a.paused) void a.play();
    else a.pause();
  };
  useEffect(() => () => allAudio.current?.pause(), []);

  if (!list.length) {
    return <Empty icon={<Mic className="size-5" />} title="No hay frases del narrador" hint="Aprueba el guion para continuar; las frases se toman de la locución de cada escena." />;
  }

  const SampleButton = ({ v, size = 'md' }: { v: VoiceOption; size?: 'sm' | 'md' }) =>
    v.previewUrl ? (
      <button
        onClick={(e) => {
          e.stopPropagation();
          void playSample(v);
        }}
        title="Escuchar la muestra del proveedor (no consume créditos)"
        className={cx(
          'no-drag grid shrink-0 place-items-center rounded-full border transition-colors',
          size === 'sm' ? 'size-7' : 'size-8',
          samplePlaying === v.id ? 'border-brand/60 bg-brand/15 text-ink' : 'border-line-2 text-mute hover:border-brand/50 hover:text-ink',
        )}
      >
        {samplePlaying === v.id ? <Pause className="size-3.5" /> : sampleLoading === v.id ? <Loader2 className="size-3.5 animate-spin" /> : <Play className="size-3.5" />}
      </button>
    ) : null;

  // What the limit card shows (ElevenLabs).
  const overLimit = planAll.total > limit;
  const meterPct = Math.min(100, Math.round((planAll.total / Math.max(1, limit)) * 100));

  // Two tabs: set up the voice, then hear the takes. Opens on the results once there are any.
  const view = tab ?? (generated > 0 || st === 'working' ? 'results' : 'config');
  const generateAll = () => {
    setRunIds(null);
    void api.act(episode.id, { step: 'voice', type: 'generate' });
    setTab('results');
  };
  const generateCost = paid ? `≈ ${fmt(planAll.total)} créditos` : heygen ? (hgApi ? 'gasta saldo de la API' : `≈ ${hgNeed} crédito${hgNeed === 1 ? '' : 's'} premium`) : '';

  return (
    <div className="space-y-5">
      {/* Two parts of the step: pick the voice, then the narration it produced. */}
      <div role="tablist" className="grid grid-cols-2 gap-1.5 rounded-2xl border border-line bg-panel/60 p-1.5">
        {(
          [
            {
              id: 'config',
              icon: <Mic className="size-4" />,
              label: 'Elegir voz',
              detail: episode.voice ? episode.voice.voiceName : 'Ninguna elegida',
              tone: episode.voice ? 'text-ok' : 'text-faint',
            },
            {
              id: 'results',
              icon: st === 'working' ? <Loader2 className="size-4 animate-spin" /> : <AudioLines className="size-4" />,
              label: 'Narración',
              detail: st === 'working' ? `Generando… ${runTotal - waitingCount} de ${runTotal}` : generated ? `${generated} de ${list.length} frases` : 'Sin generar',
              tone: st === 'working' ? 'text-brand-2' : generated === list.length ? 'text-ok' : generated ? 'text-warn' : 'text-faint',
            },
          ] as const
        ).map((t) => (
          <button
            key={t.id}
            role="tab"
            aria-selected={view === t.id}
            onClick={() => setTab(t.id)}
            className={cx(
              'no-drag flex min-w-0 items-center gap-3 rounded-xl px-4 py-2.5 text-left transition-colors',
              view === t.id ? 'bg-panel-2 shadow-sm ring-1 ring-brand/40' : 'hover:bg-panel-2/50',
            )}
          >
            <span className={cx('grid size-8 shrink-0 place-items-center rounded-lg', view === t.id ? 'bg-brand/15 text-brand-2' : 'bg-panel-2 text-mute')}>{t.icon}</span>
            <span className="min-w-0">
              <span className={cx('block text-[13.5px] font-semibold', view === t.id ? 'text-ink' : 'text-mute')}>{t.label}</span>
              <span className={cx('block truncate text-[11.5px]', t.tone)}>{t.detail}</span>
            </span>
          </button>
        ))}
      </div>

      {view === 'config' && (
        <>
      {/* ── 1. The voice ───────────────────────────────────────────────────────────────────── */}
      <Card className="p-5">
        <SectionTitle
          title="Voz del narrador"
          hint="Usa la misma voz en toda la serie. Escucha las muestras gratuitas y selecciona una."
          right={prov && billingTag(prov)}
        />

        <div className="mb-4 grid grid-cols-[repeat(auto-fit,minmax(min(100%,220px),1fr))] gap-4">
          <Field label="Proveedor">
            <Select
              value={providerId}
              onChange={(v) => api.patchEpisode(episode.id, { providers: { ...episode.providers, voice: v }, voice: undefined })}
              options={providers.map((p) => ({ value: p.id, label: `${p.name}${p.implemented ? '' : ' · solo catálogo'}` }))}
            />
          </Field>
          <Field label="Voz elegida">
            <div className="flex h-[42px] items-center gap-3 rounded-xl border border-line bg-panel-2/40 px-3">
              {episode.voice ? (
                <>
                  <span className="grid size-6 place-items-center rounded-full bg-ok/15 text-ok">
                    <Check className="size-3.5" />
                  </span>
                  <span className="min-w-0 flex-1 truncate text-[13px] text-ink">{episode.voice.voiceName}</span>
                  {chosen && <SampleButton v={chosen} size="sm" />}
                </>
              ) : (
                <span className="text-[13px] text-faint">Ninguna seleccionada. Elige una de la lista.</span>
              )}
            </div>
          </Field>
        </div>

        <div className="relative mb-3">
          <Search className="absolute left-3 top-2.5 size-4 text-faint" />
          <input className={cx(inputCls, 'pl-9')} placeholder={heygen || paid ? "Buscar por nombre, idioma, estilo o ID de voz" : "Buscar por nombre, idioma o estilo"} value={query} onChange={(e) => setQuery(e.target.value)} />
        </div>
        {/* Language and gender combine: e.g. Español + Femeninas. */}
        <div className="mb-3 flex flex-wrap items-center gap-x-5 gap-y-2">
          <Segmented
            label="Idioma"
            value={lang}
            onChange={setLang}
            options={[{ id: 'all', label: 'Todos' }, ...languages.slice(0, 6).map((l) => ({ id: l.code, label: `${l.label} (${l.count})` }))]}
          />
          <Segmented label="Género" value={gender} onChange={setGender} options={GENDERS} />
          <span className="ml-auto flex items-center gap-2 text-[11.5px] text-faint">
            {filtered.length} de {voices.length} voces
            {heygen && <Updated at={catalogAt} />}
            {heygen && (
              <button
                className="no-drag flex items-center gap-1 rounded-md px-1.5 py-0.5 text-mute hover:bg-panel-2 hover:text-ink disabled:opacity-40"
                disabled={voicesLoading}
                title="Actualizar el catálogo de HeyGen (gratuito; tarda alrededor de un minuto)"
                onClick={() => loadVoices(true)}
              >
                <RefreshCw className={cx('size-3', voicesLoading && 'animate-spin')} /> Actualizar
              </button>
            )}
          </span>
        </div>

        {canLookup && (
          <div className="mb-3 flex flex-wrap items-center gap-3 rounded-xl border border-brand/30 bg-brand/5 p-3">
            <Hash className="size-4 shrink-0 text-brand-2" />
            <div className="min-w-0 flex-1">
              <p className="text-[12.5px] text-ink">Parece un ID de voz que no está en la lista.</p>
              <p className="break-anywhere text-[11.5px] text-faint">
                {pastedId} · Se buscará en {heygen ? 'HeyGen' : 'ElevenLabs'} y se agregará a la lista. No consume créditos{heygen ? '; puede tardar unos segundos' : ''}.
              </p>
            </div>
            <Button icon={<Search className="size-4" />} loading={lookingUp} onClick={lookupById}>
              Buscar por ID
            </Button>
          </div>
        )}

        {voiceError && (
          <div className="mb-3 flex items-start gap-2 rounded-xl border border-warn/25 bg-warn/5 p-3 text-[12.5px] text-warn">
            <CircleAlert className="mt-0.5 size-4 shrink-0" />
            <span className="selectable">{voiceError}</span>
          </div>
        )}

        <div className="grid max-h-[300px] grid-cols-[repeat(auto-fill,minmax(min(100%,210px),1fr))] gap-2 overflow-y-auto pr-1">
          {filtered.map((v) => {
            const selected = episode.voice?.voiceId === v.id;
            return (
              <div
                key={v.id}
                role="button"
                tabIndex={0}
                onClick={() => choose(v)}
                onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && choose(v)}
                className={cx(
                  'no-drag flex cursor-pointer items-center gap-2.5 rounded-xl border px-3 py-2.5 transition-colors',
                  selected ? 'border-brand/60 bg-brand/10' : 'border-line bg-panel-2/40 hover:border-line-2 hover:bg-panel-2/70',
                )}
              >
                <SampleButton v={v} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[12.5px] font-medium text-ink" title={v.name}>
                    {v.name}
                  </p>
                  <p className="truncate text-[11px] text-faint">{[v.language, v.gender].filter(Boolean).join(' · ') || '—'}</p>
                </div>
                {selected && <Check className="size-4 shrink-0 text-brand-2" />}
              </div>
            );
          })}
          {!filtered.length && !(voiceError && !voices.length) && (
            <p className="col-span-full py-8 text-center text-[12px] text-faint">
              {voicesLoading
                ? heygen
                  ? 'Cargando el catálogo de HeyGen (gratuito). La primera vez tarda alrededor de un minuto; luego se guarda durante una semana.'
                  : 'Cargando voces…'
                : voices.length ? 'Ninguna voz coincide con la búsqueda.' : voiceError ? '' : 'Este proveedor no tiene voces disponibles.'}
            </p>
          )}
        </div>
        {(paid || heygen) && voices.length > 0 && <p className="mt-2 text-[11.5px] text-faint">▶ reproduce la muestra que {heygen ? 'HeyGen' : 'ElevenLabs'} ya grabó de cada voz: no gasta créditos.</p>}
        {/* Checked Nov 2026: 6 of 13 Spanish HeyGen voices come with a generic English sample. */}
        {heygen && voices.length > 0 && (
          <div className="mt-2 flex items-start gap-2 rounded-xl border border-warn/25 bg-warn/5 p-3 text-[12px] text-warn">
            <CircleAlert className="mt-0.5 size-4 shrink-0" />
            <span>
              Algunas muestras ▶ suenan en inglés, pero la narración sale en el idioma del guion. Para oír el resultado real, usa «Probar la voz con una frase del guion».
            </span>
          </div>
        )}

        {/* Hearing a real line of the script costs credits: kept apart and folded. */}
        <div className="mt-4 rounded-xl border border-line">
          <button className="no-drag flex w-full items-center justify-between px-4 py-3 text-left" onClick={() => setTestOpen(!testOpen)}>
            <span className="flex items-center gap-2 text-[13px] text-ink">
              <Sparkles className="size-4 text-brand-2" />
              Probar la voz con una frase del guion
              {(paid || heygen) && <Tag tone="warn">{heygen ? 'consume cuota de HeyGen' : 'consume créditos'}</Tag>}
            </span>
            <ChevronDown className={cx('size-4 text-faint transition-transform', testOpen && 'rotate-180')} />
          </button>
          {testOpen && (
            <div className="grid grid-cols-[1fr_auto] items-end gap-3 border-t border-line px-4 py-3">
              <Field label="Frase">
                <Select value={sample} onChange={setSample} options={list.map((l) => ({ value: l.text, label: `${l.id} · ${l.text}` }))} />
              </Field>
              <Button icon={<Play className="size-4" />} loading={previewing} disabled={!episode.voice || !usable} onClick={preview}>
                {paid ? `Probar (≈ ${fmt(lineCredits(sample))} créditos)` : heygen ? (hgApi ? 'Probar (gasta saldo de la API)' : `Probar (${heygenLineCredits(sample)} crédito premium)`) : 'Probar'}
              </Button>
              {previewUrl && <audio ref={audioRef} src={previewUrl} controls className="col-span-2 h-9 w-full" />}
            </div>
          )}
        </div>
      </Card>

      {people.length > 0 && episode.voice && voices.length > 0 && (
        <Card className="p-5">
          <SectionTitle title="Voces de los personajes" hint="Lo que dicen los globos también se escucha. AdFlow elige una voz distinta para cada personaje; si la cambias, regenera sus frases." />
          <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,220px),1fr))] gap-4">
            {people.map(({ who }) => {
              const id = cast[who].voiceId;
              const v = voices.find((x) => x.id === id);
              const options = v && !castOptions.includes(v) ? [v, ...castOptions] : castOptions;
              return (
                <Field key={who} label={who}>
                  <div className="flex items-center gap-2">
                    <div className="min-w-0 flex-1">
                      <Select
                        value={id}
                        onChange={(next) => {
                          const o = voices.find((x) => x.id === next);
                          if (o) void api.patchEpisode(episode.id, { cast: { ...episode.cast, [who]: { provider: providerId, voiceId: o.id, voiceName: o.name } } });
                        }}
                        options={options.map((o) => ({ value: o.id, label: `${o.name}${/^female$/i.test(o.gender ?? '') ? ' · mujer' : /^male$/i.test(o.gender ?? '') ? ' · hombre' : ''}` }))}
                      />
                    </div>
                    {v && <SampleButton v={v} size="sm" />}
                  </div>
                </Field>
              );
            })}
          </div>
        </Card>
      )}

      {/* ── 2. Credit limit (ElevenLabs; HeyGen has none) ───────────────────────────────────── */}
      {paid && (
        <Card className="p-5">
          <SectionTitle
            title="Límite de créditos"
            hint="AdFlow verifica cada frase antes de enviarla y se detiene si superaría el límite. Un video completo usa ≈ 400–600 créditos (1 por carácter)."
          />
          <div className="grid grid-cols-[minmax(0,180px)_minmax(0,1fr)] items-center gap-5">
            <Field label="Por ejecución">
              <div className="relative">
                <Coins className="absolute left-3 top-2.5 size-4 text-faint" />
                <input
                  className={cx(inputCls, 'pl-9', unlimited && 'text-faint')}
                  inputMode="numeric"
                  disabled={unlimited}
                  value={unlimited ? 'Sin límite' : limitDraft}
                  onChange={(e) => setLimitDraft(e.target.value)}
                  onBlur={saveLimit}
                  onKeyDown={(e) => e.key === 'Enter' && saveLimit()}
                />
              </div>
              <label className="mt-2 flex cursor-pointer items-center gap-2 text-[12.5px] text-mute">
                <input type="checkbox" className="size-4 accent-[#7c5cff]" checked={unlimited} onChange={(e) => setUnlimited(e.target.checked)} />
                Sin límite
              </label>
            </Field>
            <div>
              <div className="mb-1.5 flex items-baseline justify-between text-[12.5px]">
                <span className="text-mute">
                  Todas las frases: <span className="text-ink">≈ {fmt(planAll.total)}</span> créditos
                </span>
                {!unlimited && <span className={cx(overLimit ? 'text-warn' : 'text-faint')}>{meterPct}% del límite</span>}
              </div>
              {!unlimited && (
                <div className="h-2 overflow-hidden rounded-full bg-panel-2">
                  <div className={cx('h-full rounded-full transition-all', overLimit ? 'bg-warn' : 'bg-brand-2')} style={{ width: `${meterPct}%` }} />
                </div>
              )}
              <p className={cx('mt-1.5 text-[12px]', overLimit ? 'text-warn' : 'text-faint')}>
                {unlimited
                  ? 'Sin límite: se generan todas las frases y se gasta lo que haga falta.'
                  : overLimit
                  ? `Créditos insuficientes: se generarán ${planAll.fits} de ${list.length} frases, hasta antes de ${list[planAll.fits]?.id ?? ''}.`
                  : `Suficiente para todas las frases. Margen: ≈ ${fmt(limit - planAll.total)}.`}
              </p>
            </div>
          </div>
        </Card>
      )}

      <Card className="flex flex-wrap items-center gap-x-4 gap-y-3 p-4">
        <span className={cx('grid size-9 shrink-0 place-items-center rounded-xl', episode.voice ? 'bg-brand/15 text-brand-2' : 'bg-panel-2 text-faint')}>
          <Wand2 className="size-4" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-[13px] font-semibold text-ink">{!episode.voice ? 'Falta elegir la voz' : generated ? 'Narración generada' : 'Todo listo para generar'}</p>
          <p className="text-[12px] text-faint">
            {!episode.voice
              ? 'Elige una voz de la lista para generar la narración.'
              : generated
                ? `${generated} de ${list.length} frases con audio. Si cambiaste la voz, regenéralas todas.`
                : `Se generarán ${list.length} frases con ${episode.voice.voiceName}.`}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant={generated ? 'secondary' : 'primary'}
            icon={generated ? <RefreshCw className="size-4" /> : <Wand2 className="size-4" />}
            loading={st === 'working'}
            disabled={!episode.voice || !usable}
            title={!episode.voice ? 'Elige una voz primero' : ''}
            onClick={generateAll}
          >
            {generated ? 'Regenerar todas' : 'Generar la narración'}
            {generateCost && <span className={cx('rounded-md px-1.5 py-0.5 text-[11px]', generated ? 'bg-panel text-faint' : 'bg-white/15 text-white/90')}>{generateCost}</span>}
          </Button>
          {generated > 0 && (
            <Button variant="primary" icon={<AudioLines className="size-4" />} onClick={() => setTab('results')}>
              Ver la narración
            </Button>
          )}
        </div>
      </Card>
        </>
      )}

      {view === 'results' && generated === 0 && st !== 'working' && (
        <Card className="p-5">
          <Empty
            icon={<Mic className="size-5" />}
            title="Todavía no hay voces generadas"
            hint="Elige la voz y genera la narración; las frases aparecerán aquí."
            action={
              <Button size="sm" onClick={() => setTab('config')}>
                Elegir voz
              </Button>
            }
          />
        </Card>
      )}

      {/* ── 3. The narration ─────────────────────────────────────────────────────────────────── */}
      {view === 'results' && (generated > 0 || st === 'working') && (
      <Card className="p-5">
        <SectionTitle
          title="Narración"
          hint={
            paid
              ? 'Una toma por frase. Las frases que no se regeneren conservan su audio actual.'
              : heygen
                ? hgApi
                  ? 'Una sola solicitud por frase. Gasta el saldo de la API de HeyGen, no los créditos premium de tu plan.'
                  : `Todas las frases: ≈ ${hgNeed} crédito(s) premium (≈ 1 por frase). Una sola solicitud por frase.`
                : 'Voz provisional para ajustar tiempos. Las etiquetas de emoción solo funcionan con ElevenLabs.'
          }
          right={
            <>
              <Tag tone={generated === list.length ? 'ok' : 'default'}>
                {generated} de {list.length} frases
              </Tag>
              {changedLines.length > 0 && (
                <Tag tone="warn">
                  <CircleAlert className="size-3" />
                  {changedLines.length} con el texto cambiado
                </Tag>
              )}
              <Button size="sm" icon={playingAll !== null && !allPaused ? <Pause className="size-3.5" /> : <Play className="size-3.5" />} disabled={!generated} onClick={toggleAll}>
                {playingAll === null ? 'Escuchar todo' : allPaused ? 'Reanudar' : 'Pausar'}
              </Button>
            </>
          }
        />

        {/* Narrow: the player goes under the text so the line keeps room to be read. */}
        <div className="@container space-y-1.5">
          {list.map((l) => {
            const playing = playingAll !== null && playable[playingAll]?.id === l.id;
            const waiting = isWaiting(l);
            return (
              <div
                key={l.id}
                className={cx(
                  'grid grid-cols-[44px_minmax(0,1fr)_auto] items-center gap-3 @2xl:grid-cols-[44px_minmax(0,1fr)_minmax(180px,240px)_auto] rounded-xl border px-3.5 py-2.5',
                  playing ? 'border-brand/50 bg-brand/5' : waiting ? 'border-dashed border-line opacity-60' : l.stale ? 'border-warn/40 bg-warn/5' : 'border-line bg-panel-2/30',
                )}
              >
                <span className="break-all font-mono text-[12px] font-semibold text-mute">{l.id}</span>
                <div className="min-w-0">
                  <p className="selectable text-[13px] leading-relaxed text-ink">{l.text}</p>
                  <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[11px] text-faint">
                    <span>{l.sceneId}</span>
                    {l.character && <span className="text-brand-2">{l.who}</span>}
                    {l.tone && <span className="font-mono text-[#b6a5ff]">{l.tone}</span>}
                    {paid && <span>≈ {fmt(lineCredits(l.text))} créditos</span>}
                    {heygen && <span>{fmt(l.text.length)} caracteres</span>}
                    {l.stale && (
                      <Tag tone="warn">
                        <CircleAlert className="size-3" />
                        El texto cambió
                      </Tag>
                    )}
                  </p>
                  {l.stale && l.recordedText && (
                    <p className="selectable mt-1 text-[11.5px] text-warn/90">El audio todavía dice: «{l.recordedText}»</p>
                  )}
                </div>
                {waiting ? (
                  <span className="col-span-2 col-start-2 row-start-2 flex h-8 items-center gap-2 rounded-full border border-line bg-panel-2/40 px-3 text-[11.5px] text-faint @2xl:col-span-1 @2xl:col-start-auto @2xl:row-start-auto">
                    <Loader2 className="size-3 animate-spin text-brand-2" /> En espera…
                  </span>
                ) : l.url ? (
                  <audio src={l.url} controls className="col-span-2 col-start-2 row-start-2 h-8 w-full @2xl:col-span-1 @2xl:col-start-auto @2xl:row-start-auto" />
                ) : (
                  <span className="col-start-2 row-start-2 justify-self-start @2xl:col-start-auto @2xl:row-start-auto">
                    <Tag>Sin audio</Tag>
                  </span>
                )}
                <Button
                  className="col-start-3 row-start-1 @2xl:col-start-auto @2xl:row-start-auto"
                  size="sm"
                  variant={l.stale ? 'primary' : 'ghost'}
                  icon={l.url ? <RefreshCw className="size-3.5" /> : <Wand2 className="size-3.5" />}
                  disabled={!episode.voice || !usable || st === 'working'}
                  title={
                    !episode.voice
                      ? 'Elige una voz primero'
                      : `Genera solo ${l.id}${paid ? ` (≈ ${fmt(lineCredits(l.text))} créditos)` : heygen ? (hgApi ? ' (gasta saldo de la API)' : ` (${heygenLineCredits(l.text)} crédito premium)`) : ''}`
                  }
                  onClick={() => {
                    setRunIds([l.id]);
                    void api.act(episode.id, { step: 'voice', type: 'generate', lineIds: [l.id] });
                  }}
                >
                  {l.url ? 'Regenerar' : 'Generar'}
                </Button>
              </div>
            );
          })}
        </div>

        {/* Stays at the bottom of the screen while scrolling the lines. */}
        <div className="sticky bottom-0 -mx-5 -mb-5 mt-4 flex flex-wrap items-center justify-end gap-2 rounded-b-2xl border-t border-line bg-panel/95 px-5 py-3.5 backdrop-blur">
          {generated > 0 && missingLines.length > 0 && (
            <Button
              size="sm"
              icon={<Wand2 className="size-3.5" />}
              loading={st === 'working'}
              disabled={!episode.voice || !usable}
              onClick={() => {
                setRunIds(missingLines.map((l) => l.id));
                void api.act(episode.id, { step: 'voice', type: 'generate', lineIds: missingLines.map((l) => l.id) });
              }}
            >
              {changedLines.length ? 'Generar las que faltan o cambiaron' : 'Generar las que faltan'}
              {paid ? ` (≈ ${fmt(planMissing.total)})` : ''}
            </Button>
          )}
          <ApproveButton episode={episode} step="voice" disabled={st === 'working' || generated < list.length} />
        </div>
      </Card>
      )}
    </div>
  );
}
