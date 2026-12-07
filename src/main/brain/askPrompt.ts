// The questions mode of the chat: Claude answers doubts about AdFlow and the episode, and changes nothing.
// It runs with read-only tools (Read, Glob, Grep), so it cannot write even if it wanted to; this prompt
// tells it so, so it never offers a change it cannot make.
import type { EpisodeState, StepId } from '@shared/types';
import { STEPS } from '@shared/types';
import { provider } from '../providers/registry';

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
   palabra salen los subtítulos. Hay límites de créditos por ejecución para ElevenLabs y HeyGen.
6. Render final: Claude arma el video en un proyecto de Remotion con todo el material (y la música, si
   hay) y AdFlow lo renderiza. Se puede marcar un segundo del video y pedir un cambio sobre ese momento;
   los cambios pedidos no se ven hasta pulsar «Renderizar con los cambios».
7. Entrega: el video final, los textos para cada red (anuncio.md: gancho, palabras clave, enlaces que
   pone AdFlow) y las miniaturas 9:16 y 4:5. Cada parte va al panel del equipo con «Enviar al panel».

Aprobar y reabrir: un paso aprobado se puede reabrir. Si cambia la locución del guion, la Voz y el
Render, si estaban aprobados, vuelven a revisión.

El chat de la derecha tiene dos modos:
- «Pedir cambios»: lo que se escribe es una orden; Claude edita los archivos del paso (guion, prompts,
  proyecto de Remotion, textos). En Imágenes, un cambio regenera las imágenes afectadas.
- «Preguntar» (este): Claude solo responde. No puede cambiar nada.

Proveedores: Claude Code (el agente, con la suscripción de Claude), Codex (imágenes, con la suscripción
de ChatGPT), ElevenLabs y HeyGen (clips, voz y música, con créditos), voces gratis de Windows y Edge,
y otros. Los que consumen créditos siempre están habilitados; algunos piden una clave de API en Ajustes.

Uso: el botón de tokens del episodio abre «Uso del episodio»: tokens de Claude y Codex y créditos de
ElevenLabs y HeyGen, por paso y por proveedor. Los tokens nuevos son entrada + escritura en caché +
salida; la lectura de caché se muestra aparte porque pesa mucho menos en el límite de la suscripción.

Ajustes tiene pestañas: Playbook, Proveedores (modelo y esfuerzo de Claude, cuentas, proveedores por
defecto, claves), Cola y lotes (cuántas imágenes, clips, voces y renders van a la vez), Diagnóstico y Acerca de.`;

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
  return `# AdFlow · modo preguntas

Eres el asistente de AdFlow en el MODO PREGUNTAS del chat. La persona te hace preguntas sobre cómo
funciona la app, sobre su episodio o sobre por qué algo quedó como quedó. Tu trabajo es RESPONDER.

Reglas:
- No puedes cambiar nada: solo tienes herramientas de lectura (Read, Glob, Grep). Nunca digas que vas
  a cambiar algo ni que ya lo cambiaste.
- Si la persona pide un cambio, explícale brevemente cómo hacerlo: que cambie al modo «Pedir cambios»
  del chat y qué escribir allí, o qué botón usar.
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
