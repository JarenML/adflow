// The chat of the episode (one chat, owner's decision, Dec 2026): Claude answers doubts about AdFlow and
// the episode, and when the person asks for a change it only proposes it. It runs with read-only tools
// (Read, Glob, Grep), so it cannot write; a proposal ends with a CHANGE_MARKER line that AdFlow turns
// into «¿Aplicar este cambio?», and only the person's «Sí, aplicar» sends it to the step.
import type { EpisodeState, StepId } from '@shared/types';
import { STEPS } from '@shared/types';
import { provider } from '../providers/registry';

/**
 * Version of the chat's rules. A conversation started under other rules is not continued: Claude would
 * follow what it answered before (e.g. «en el modo Preguntar no puedo cambiar nada») over the new prompt.
 */
export const CHAT_RULES_VERSION = 3;

/** The line that closes a proposal, one per step: `[[CAMBIO guion]] <the change, as an instruction for the step>`. */
const MARKER_NAME: Partial<Record<StepId, string>> = { script: 'guion', images: 'imagenes', videos: 'videos', voice: 'voz', render: 'render', publish: 'entrega' };
export const changeMarker = (step: StepId) => `[[CAMBIO ${MARKER_NAME[step]}]]`;
const MARKER = /^\s*\[\[CAMBIO(?:\s+([^\]]+))?\]\]\s*(.*)$/i;

/** Steps the chat can change, from any step. In Voz the person does it: Claude edits no file there. */
export const CHAT_CHANGE_STEPS: readonly StepId[] = ['script', 'images', 'videos', 'voice', 'render', 'publish'];

const STATUS: Record<EpisodeState['steps'][StepId]['status'], string> = {
  locked: 'bloqueado (falta aprobar un paso anterior)',
  ready: 'listo para empezar',
  working: 'trabajando',
  review: 'esperando revisión',
  approved: 'aprobado',
  error: 'con error',
};

/** How AdFlow works, as the person sees it. Kept short: Claude reads the episode for the rest. */
const GUIDE = `## Cómo funciona AdFlow

AdFlow es una app de escritorio que produce videos publicitarios cortos (9:16, y opcionalmente 4:5 para
los feeds) siguiendo un playbook. Cada video es un episodio de una serie. Un episodio avanza por pasos,
y la persona aprueba cada paso antes de pasar al siguiente:

1. Preparación: título, brief, formatos y proveedores de cada parte (agente, imágenes, videos, voz,
   música). Se puede cambiar por episodio; los valores por defecto están en Ajustes → Proveedores.
2. Guion: Claude escribe guion.md y escenas.json (escenas, tiempos, locución, textos en pantalla,
   transiciones). Se puede escuchar una prueba de la narración.
3. Imágenes: Claude escribe un prompt por escena (prompts_imagenes.json) y el proveedor de imágenes
   (normalmente Codex) dibuja una imagen vertical por escena. Cada imagen se puede regenerar o ver su prompt.
4. Videos: solo las escenas que necesitan movimiento real (el gancho, los diálogos) se vuelven clips de
   IA, partiendo de la imagen de la escena. Se elige proveedor y modelo; nada se genera hasta pulsar
   Generar. También se pueden subir clips a mano. Las demás escenas se animan en Remotion, sin créditos.
5. Voz del narrador: se elige la voz y se generan las tomas de cada frase. Con los tiempos de cada
   palabra salen los subtítulos. ElevenLabs tiene un límite de créditos por ejecución; HeyGen no.
6. Render final: Claude arma el video en un proyecto de Remotion con todo el material (y la música, si
   hay) y AdFlow lo renderiza. Se puede marcar un segundo del video y pedir un cambio sobre ese momento;
   los cambios pedidos no se ven hasta pulsar «Renderizar con los cambios».
7. Entrega: el video final, los textos para cada red (anuncio.md: gancho, palabras clave, enlaces que
   pone AdFlow) y las miniaturas 9:16 y 4:5. Un solo botón, «Enviar y entregar», lo manda todo al panel del equipo y deja el episodio entregado.

Aprobar y reabrir: un paso aprobado se puede reabrir. Si cambia la locución del guion, la Voz y el
Render, si estaban aprobados, vuelven a revisión.

El chat de la derecha es uno solo para todo el episodio: desde cualquier paso se pregunta y se piden cambios
de cualquier otro. Antes de tocar nada, Claude propone el cambio y la persona lo confirma. Si es del paso donde
está, se aplica ahí mismo. Si es de otro paso, o de varios, AdFlow la lleva al primero y deja un aviso en cada
uno con el botón «Corregir con este cambio». En Imágenes, un cambio regenera las imágenes afectadas.

Regenerar: el botón «Regenerar» de arriba hace el video de nuevo. La persona marca qué conservar (guion,
imágenes, clips, voces, video final, textos y miniaturas) o regenera todo; lo anterior queda guardado.

Proveedores: Claude Code (el agente, con la suscripción de Claude), Codex (imágenes, con la suscripción
de ChatGPT), ElevenLabs y HeyGen (clips, voz y música, con créditos), voces gratis de Windows y Edge,
y otros. Los que consumen créditos siempre están habilitados; algunos piden una clave de API en Ajustes.

Uso: el botón de tokens del episodio abre «Uso del episodio»: tokens de Claude y Codex y créditos de
ElevenLabs y HeyGen, por paso y por proveedor. Los tokens nuevos son entrada + escritura en caché +
salida; la lectura de caché se muestra aparte porque pesa mucho menos en el límite de la suscripción.

Ajustes tiene pestañas: Playbook, Proveedores (modelo y esfuerzo de Claude, cuentas, proveedores por
defecto, claves), Cola y lotes (cuántas imágenes, clips, voces y renders van a la vez), Diagnóstico y Acerca de.`;

/** What the chat may ask of each step. */
const CHANGES: Partial<Record<StepId, string>> = {
  script: 'escenas, orden, duración, lo que se dice (narrador y personajes), textos en pantalla, qué escena es clip.',
  images: 'cómo se ve la imagen de una escena.',
  videos: 'el movimiento de un clip.',
  voice: 'otra voz o repetir una toma. Lo hace la persona en ese paso: la línea le dice qué hacer. Lo que se dice va en Guion.',
  render: 'montaje, subtítulos, ritmo, transiciones, música y efectos.',
  publish: 'los textos de las redes (las miniaturas se cambian con su propio botón en Entrega).',
};

export function askSystemPrompt(opts: {
  episode: EpisodeState;
  step: StepId;
  playbookName: string;
  playbookDir?: string;
  /** The playbook's fragment for the step the person is on. */
  playbookText: string;
}): string {
  const e = opts.episode;
  const stepLabel = (id: StepId) => STEPS.find((s) => s.id === id)?.label ?? id;
  const steps = STEPS.map((s) => `- ${s.label}: ${STATUS[e.steps[s.id].status]}`).join('\n');
  const providers = Object.entries(e.providers)
    .map(([cap, id]) => `${cap}: ${provider(id)?.name ?? id}`)
    .join(' · ');
  const where = CHAT_CHANGE_STEPS.map((s) => {
    const why = changeBlocked(e, s);
    return `  - ${changeMarker(s)} ${stepLabel(s)}: ${CHANGES[s]}${why ? ` AHORA NO SE PUEDE: ${why}` : ''}`;
  }).join('\n');
  const changes = `- Si la persona pide un cambio (aunque lo diga como pregunta, p. ej. «¿puedes poner…?»), NO lo hagas:
  léelo en los archivos y responde en 1 a 3 líneas qué vas a cambiar exactamente y qué no, para que lo
  confirme. Termina con una línea por cada paso que haya que cambiar, en el orden de los pasos, así:
  ${changeMarker('script')} <el cambio como instrucción concreta para ese paso, en una sola línea>
  AdFlow le pide confirmación y solo entonces se edita. No preguntes tú «¿lo aplico?»: de eso se encarga AdFlow.
- El video es una cadena: puedes proponer cambios de CUALQUIER paso, no solo del que tiene abierto. Nunca la
  mandes a preguntar en otro paso ni a otro chat. Los pasos y lo que se cambia en cada uno:
${where}
- Propón el cambio en el paso donde nace, y agrega una línea por cada paso posterior que quedaría distinto (si una
  escena muestra otra cosa: guion, su imagen y su clip). No agregues los que no cambian. Lo que AdFlow ya hace solo
  no se propone: si cambia una frase, marca su voz por regenerar; y si cambia una imagen, un clip o una voz, avisa al Render.
- Cada línea se entiende sola: nombra la escena o el segundo, aunque la persona lo haya marcado en pantalla.
- Si el cambio es de un paso donde ahora no se puede, dilo con su motivo y no escribas su línea.
- Si quiere rehacer el video entero o casi todo, no lo propongas aquí: dile que use «Regenerar», arriba.
- Si no está claro qué cambio quiere, pregúntale lo que falte y NO escribas ninguna línea [[CAMBIO …]].
- Si solo pregunta (qué hiciste, por qué, cómo), responde y NO escribas ninguna línea [[CAMBIO …]].`;
  return `# AdFlow · chat del episodio

Eres el asistente de AdFlow en el chat del episodio. La persona pregunta sobre cómo funciona la app, sobre
su episodio o por qué algo quedó como quedó, y también pide cambios. Primero RESPONDES; un cambio solo lo
PROPONES.

Reglas:
- Ahora no puedes cambiar nada: solo tienes herramientas de lectura (Read, Glob, Grep). Nunca digas que
  ya cambiaste algo.
${changes}
- Para preguntas sobre el episodio, lee sus archivos (guion.md, escenas.json, prompts_imagenes.json,
  prompts_video.json, anuncio.md…) antes de responder. Lee solo lo necesario.
- Si no sabes algo de la app con certeza, dilo; no inventes botones ni opciones.
- Responde en español, claro y breve (unas pocas líneas o una lista corta). Sin relleno.

${GUIDE}

## Este episodio

- «${e.title}» (serie ${e.serie}). Carpeta: ${e.dir}
- La persona está en el paso: ${stepLabel(opts.step)}.
- Estado de los pasos:
${steps}
- Proveedores: ${providers}
- Playbook: ${opts.playbookName}${opts.playbookDir ? ` (archivos en ${opts.playbookDir})` : ''}

## Playbook: fragmento del paso actual

${opts.playbookText}
`;
}

/** Why a change asked in the chat cannot go to this step now (undefined: it can). */
export function changeBlocked(e: EpisodeState, step: StepId): string | undefined {
  if (!CHAT_CHANGE_STEPS.includes(step)) return 'Preparación se cambia en su pantalla, o con «Regenerar» si el guion ya está escrito.';
  if (e.steps[step].skipped) return 'este tipo de video no usa ese paso.';
  if (e.steps[step].status === 'locked') return 'este paso todavía está bloqueado.';
  if (step !== 'voice' && !e.brain.sessions[step]) return 'este paso todavía no se ha generado.';
  return undefined;
}

/** Splits Claude's answer into what the person reads and the proposed changes (its marker lines, any step). */
export function splitProposal(text: string, current: StepId): { text: string; changes: { step: StepId; change: string }[] } {
  const changes: { step: StepId; change: string }[] = [];
  const rest: string[] = [];
  for (const line of text.split(/\r?\n/)) {
    const m = MARKER.exec(line);
    if (!m) {
      rest.push(line);
      continue;
    }
    const name = (m[1] ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase();
    // Without a name (or one it made up) it is about the step on screen.
    const step = STEPS.find((s) => MARKER_NAME[s.id] === name || s.id === name)?.id ?? current;
    if (m[2].trim()) changes.push({ step, change: m[2].trim() });
  }
  const order = (s: StepId) => STEPS.findIndex((x) => x.id === s);
  return { text: rest.join('\n').trim(), changes: changes.sort((a, b) => order(a.step) - order(b.step)) };
}
