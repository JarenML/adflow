// What the brain is asked to do in each step. The rules come from the playbook (the slice of the
// master prompt for the step); these texts only add AdFlow's contract: which files to write and
// in which format, so the app can show them.
import type { EpisodeState, StepId } from '@shared/types';
import { MAX_CLIP_S, MAX_CLIPS, MAX_DIALOGUE_WORDS } from '@shared/schemas';

/**
 * «IA» or «AI» (owner's decision, Dec 2026): in Spanish the technology is «IA», like any Spanish speaker
 * says it; «AI» only inside the brand's names. Spanglish («la AI está cambiando el Perú») sounds wrong.
 */
export const AI_RULE = `- «IA» y «AI»: en español la tecnología es «IA» («la IA está impulsando el futuro del Perú», «una
  recepcionista con IA», #IA, #InteligenciaArtificial), en la locución, los textos en pantalla, los
  títulos, los posts y los hashtags. «AI» solo dentro de los nombres de la marca: «Robles.AI» (y
  #RoblesAI). Las ofertas van con su nombre exacto («Reporte Rápido IA», «Diagnóstico Detallado IA»).
  Nunca mezcles: ni «la AI», ni «Robles.IA». En la locución también se escribe «IA»; la marca, «Robles.AI».
  Esta regla reemplaza a la de «Siempre AI, nunca IA» si el playbook todavía la trae (decisión del 21 dic 2026).`;

export function systemPrompt(opts: {
  episode: EpisodeState;
  step: StepId;
  playbookName: string;
  playbookText: string;
  /** Folder that holds the playbook's files (the paths the playbook mentions are relative to it). */
  playbookDir?: string;
  caseBlock: string;
}): string {
  return `# AdFlow · cerebro del episodio

Eres el cerebro de AdFlow, una app de escritorio que produce videos publicitarios cortos siguiendo un
playbook. Trabajas UN paso del pipeline a la vez, dentro de la carpeta del episodio (tu directorio de
trabajo). AdFlow muestra tus archivos de forma visual a una persona que aprueba o te pide cambios.

Reglas de AdFlow (además del playbook):
- Nunca generas imágenes, videos ni voces tú mismo y nunca ejecutas comandos: escribes los archivos que
  te pide el paso y AdFlow llama a los proveedores.
- No hagas preguntas: no hay nadie para responder dentro de esta ejecución. Si falta un dato que cambia
  el resultado, propón el valor más razonable según el caso y anótalo en "pendientes" de escenas.json.
- Los JSON deben ser válidos (UTF-8, sin comentarios). Respeta los nombres de archivo exactos.
- Escribe en español con ortografía impecable; los prompts para generadores van en inglés.
${AI_RULE}
- Al terminar responde en 1–3 líneas qué hiciste (sin repetir el contenido de los archivos).
- Las rutas del playbook (creative/social/…, public/robly-avatar/…) están dentro de
  ${opts.playbookDir || 'la carpeta del playbook'}; puedes leerlas, nunca escribas ahí.
- El brief de abajo ya es el caso. No leas la carpeta .adflow/ (estado
  interno de AdFlow), ni busques código ni textos del sitio: las demos se recrean con textos breves
  escritos para el video. No explores de más: lee lo que el paso necesita y escribe.
- Paso actual: ${opts.step}. Episodio: «${opts.episode.title}» (serie ${opts.episode.serie}).

# Playbook: ${opts.playbookName} (fragmento para este paso)

${opts.playbookText}

# Brief del episodio (de la fuente de episodios)

${opts.caseBlock || 'Sin brief: usa el título del episodio y propón lo que falte en "pendientes".'}
`;
}

const SCENE_FORMAT = `Formato de escenas.json (el mismo de los episodios anteriores):
{
  "serie": "…", "episodio": 1, "titulo": "…", "solucion": "Demo (ruta, s=…)",
  "formato": { "ancho": 720, "alto": 1280, "fps": 24, "escala_render": 1.5, "duracion_s": 47.5 },
  "sello": "el tipo de negocio del episodio (AdFlow lo pone en el sello de arriba a la izquierda)",
  "voz": { "nombre": "…", "voice_id": "…", "proveedor": "…", "cierre": "narrador" },
  "bloque_estilo_imagen": "bloque de estilo común en inglés para todas las imágenes",
  "bloque_personajes": { "Nombre": "descripción física y vestimenta fija en inglés" },
  "escenarios": { "id_escenario": "descripción en inglés" },
  "pendientes": ["datos propuestos que la persona debe confirmar"],
  "escenas": [
    {
      "id": "S01", "inicio": 0, "fin": 3.2,
      "tipo": "real_clip | real_imagen | 2d_metafora | 2d_demo | 2d_flujo | 2d_decision | logo_estudio | escena_final",
      "imagen": "images-9x16/01.png (solo tipos real_*)",
      "locucion": { "quien": "Narrador", "tono": "[tense, low]", "texto": "solo las palabras que dice el narrador" },
      "dialogo": { "quien": "Sofía", "texto": "la frase del personaje, si habla en el clip (opcional)" },
      "texto_pantalla": ["…"],
      "descripcion": "qué se ve, en español",
      "prompt_imagen": "solo tipos real_*: la escena en inglés (el estilo y los personajes van en sus bloques)",
      "rellenos": [{ "donde": "globo, nube, pantalla u hoja vacía de la imagen y dónde está", "que": "con qué se llena (texto corto, «?», ícono, mini ilustración, interfaz)", "palabra": "palabra de la locución en que entra" }],
      "transicion_salida": "qué objeto une esta escena con la siguiente y cómo (nunca un fundido cruzado entre dos imágenes)",
      "motor": "Firefly Veo 3.1 Fast 4 s | Remotion: imagen con push-in | Remotion 2D",
      "motivo": "por qué ese motor"
    }
  ]
}
Las escenas "logo" (tipo logo_estudio, 2.5 s, sin locución) y "final" (tipo escena_final, 6.36 s) van con
esos ids. "inicio" y "fin" son segundos acumulados y la suma total cumple la duración del playbook.
"locucion.texto" lleva únicamente lo que se locuta (AdFlow lo manda tal cual al generador de voz): nada
de notas, nombres de quien habla ni diálogos de personajes, que van en "dialogo". El logo no lleva
locución y la escena final deja "locucion" en null (su texto fijo lo pone la plantilla).`;

/** The script rules of the playbook's own kind of video (Episodio): clips, dialogue, closing voice. */
const EPISODE_SCRIPT_RULES = `Voz del cierre: la del narrador del video (la escena final la dice el mismo narrador, nunca la voz de la plantilla).

Qué escenas son clip de video lo decides aquí y es definitivo (AdFlow genera exactamente esas): tipo
real_clip solo para el gancho y las escenas donde un personaje habla («dialogo»); las demás escenas
reales son real_imagen. No hay clips opcionales: si dudas, es real_imagen.

Como máximo ${MAX_CLIPS} clips por episodio (el playbook pide 2–3; cada clip gasta créditos). Si hay más
candidatos, quedan en este orden: 1) el gancho, 2) la línea del costo, 3) el gesto del espejo. Los
diálogos que sobren los dice el narrador sobre una escena real_imagen (sin «dialogo» de personaje).

Cada escena real_clip dura como máximo ${MAX_CLIP_S} s («fin» − «inicio» ≤ ${MAX_CLIP_S}): los clips se generan de
${MAX_CLIP_S} s. Escribe el gancho y los diálogos para que quepan: el modelo de video empieza a hablar
casi un segundo tarde y habla despacio, así que una frase de personaje tiene como máximo
${MAX_DIALOGUE_WORDS} palabras (p. ej. «¡Rocky ya tiene cita!»), y una escena real_clip con «dialogo» dura
exactamente ${MAX_CLIP_S} s, el clip completo, para que la frase no se corte en el video. Si un momento
necesita más, pártelo en dos escenas o deja que el narrador diga el resto.`;

/** `formatRules`: the rules of the episode's format (Presentador…), in place of the Episodio ones. */
export function scriptPrompt(title: string, formatRules?: string): string {
  return `Paso 1 del playbook: guion y escenas del episodio «${title}».

Escribe en la carpeta actual:
1. guion.md — tabla segundo a segundo (tiempo, tipo real/2D, escena, locución, texto en pantalla), voces
   exactas con sus etiquetas de emoción, mapa de transiciones (incluido el puente al logo y su motivo) y
   plan de música y efectos.
2. escenas.json — exactamente con el formato de abajo.

${formatRules ?? EPISODE_SCRIPT_RULES}

El brief es solo una referencia (problema y solución): tú creas el gancho, las escenas y los
personajes (nombre, edad y vestimenta fija en bloque_personajes). Si la serie ya tiene episodios
anteriores en la carpeta de episodios, reutiliza sus personajes. La frase, las etiquetas y el enlace
del anuncio no van en el video (se escriben en Entrega).

${SCENE_FORMAT}`;
}

export function scriptFeedbackPrompt(message: string, scene?: { id: string; narration?: string }): string {
  const target = scene
    ? `\nSe refiere a la escena ${scene.id}${scene.narration ? `, cuya locución hoy es: "${scene.narration}"` : ''}. Cambia solo esa escena, salvo que pida otra cosa.\n`
    : '';
  return `La persona revisó el guion y pide este cambio:

"${message}"
${target}
Aplícalo en guion.md y escenas.json (mismo formato, tiempos recalculados). No cambies lo que no pidió.
Las escenas real_clip siguen durando como máximo ${MAX_CLIP_S} s (las que tienen diálogo, exactamente ${MAX_CLIP_S} s, con frases de ${MAX_DIALOGUE_WORDS} palabras como máximo), y siguen siendo como máximo ${MAX_CLIPS}.`;
}

export function scriptFixPrompt(errors: string): string {
  return `escenas.json no cumple el formato que AdFlow necesita:\n${errors}\nCorrígelo cambiando lo mínimo. Si un clip dura de más, acorta su escena (y la frase, si no cabe) o pártela en dos, y recalcula los tiempos en escenas.json y guion.md. Si una frase de personaje no cabe, acórtala a ${MAX_DIALOGUE_WORDS} palabras o pásale el resto al narrador, y deja su escena de ${MAX_CLIP_S} s. Si sobran clips, pasa las escenas que sobran a real_imagen y deja que el narrador diga su frase (cámbialo también en guion.md).`;
}

export function imagesPrompt(): string {
  return `Paso 2 del playbook: prompts de imágenes.

Lee escenas.json y escribe prompts_imagenes.json con este formato:
{
  "imagenes": [
    {
      "escena": "S01",
      "archivo": "images-9x16/01.png",
      "prompt": "prompt completo en inglés, autosuficiente: bloque de estilo + personajes que aparecen (con su vestimenta completa) + escenario + la escena. Pide explícitamente vertical 9:16, 1080x1920.",
      "referencias": ["images-9x16/02.png"]
    }
  ]
}
- Una entrada por escena de tipo real_* (las 2D, el logo y el final no llevan imagen).
- Ordénalas para que cada personaje u objeto aparezca primero en una imagen sin referencias, y las
  siguientes usen como referencia esa imagen anterior (continuidad de caras, ropa y objetos).
- En "referencias" solo rutas relativas a imágenes de esta misma lista que van antes, o archivos que ya
  existan en ref/.
- Robly: AdFlow adjunta solo el Robly oficial (PNG del playbook) a cada imagen cuyo prompt lo menciona
  («Robly» o «robot»). No lo pongas en "referencias" ni lo anotes en pendientes; en el prompt basta
  nombrarlo y decir su pose y lugar en la escena.
- Aplica las reglas del playbook para imágenes (texto en pantallas, sin logos inventados, Robly oficial).`;
}

export function imageFeedbackPrompt(sceneId: string | undefined, message: string): string {
  return sceneId
    ? `La persona revisó la imagen de la escena ${sceneId} y pide:\n\n"${message}"\n\nReescribe solo el prompt (y si hace falta las referencias) de ${sceneId} en prompts_imagenes.json. Si el cambio afecta la historia, ajusta también escenas.json.`
    : `La persona revisó las imágenes y pide:\n\n"${message}"\n\nAjusta los prompts afectados en prompts_imagenes.json y responde en la última línea, exactamente: ESCENAS: S01,S04 (las que hay que regenerar).`;
}

/** A scene the script made a clip, as AdFlow passes it to the brain. */
export interface ClipScene {
  id: string;
  image: string;
  /** The character's line, when the scene has dialogue (the clip then carries audio). */
  dialogue?: string;
}

const CLIP_FORMAT = (example: ClipScene) => `{
  "clips": [
    {
      "escena": "${example.id}",
      "imagen": "${example.image}",
      "archivo": "video/${example.id.toLowerCase()}.mp4",
      "prompt": "prompt en inglés con el bloque fijo de reglas para clips, la vestimenta completa del personaje y, si hay diálogo, la frase en español entre comillas",
      "audio": ${example.dialogue ? 'true' : 'false'},
      "duracion_s": ${MAX_CLIP_S}
    }
  ]
}`;

/** Every clip is generated at MAX_CLIP_S: the character's line has to fit, or Veo cuts it or rushes it. */
const CLIP_TIMING = `Cada clip dura exactamente ${MAX_CLIP_S} s. Si la escena tiene diálogo, la frase entre comillas del prompt se
tiene que poder decir con calma antes de los ${MAX_CLIP_S - 0.5} s (${MAX_DIALOGUE_WORDS} palabras como máximo): usa la del guion tal cual,
no le agregues palabras, y pide que la diga apenas empieza el clip. Describe una sola acción que quepa en ese tiempo.`;

const clipLine = (s: ClipScene) => `- ${s.id} · ${s.image} · ${s.dialogue ? `con diálogo (audio true): «${s.dialogue}»` : 'sin diálogo (audio false)'}`;

/** Paso 4: the clips are already decided by the script; the brain only writes their prompts. */
export function videosPrompt(scenes: ClipScene[], model: string): string {
  return `Paso 4 del playbook: prompts de los clips de video.

Los clips se generarán con ${model}: escribe los prompts pensando en ese modelo.

Qué escenas llevan clip ya lo decidió el guion (tipo real_clip en escenas.json); no lo vuelvas a decidir.
Escribe el prompt de exactamente estas escenas, ni una más ni una menos:
${scenes.map(clipLine).join('\n')}

Lee escenas.json (lo que pasa en cada escena) y prompts_imagenes.json (personajes y vestimenta) y escribe
prompts_video.json con una entrada por escena de la lista, en ese orden:
${CLIP_FORMAT(scenes[0])}
${CLIP_TIMING}
Escribe además prompts_firefly.md con los mismos prompts legibles para quien los genere a mano.
No cambies escenas.json ni otros archivos.`;
}

/** The person turned one more scene into a clip: write only its prompt. */
export function videoAddPrompt(scene: ClipScene): string {
  return `La persona decidió que la escena ${scene.id} también lleva clip de video (ya es tipo real_clip en
escenas.json).

${clipLine(scene)}

Agrega su entrada a prompts_video.json (no cambies las demás) y su sección a prompts_firefly.md, con el
mismo formato:
${CLIP_FORMAT(scene)}
${CLIP_TIMING} Si la frase de esta escena no cabe, acórtala en el prompt del clip y dilo en tu respuesta.
No cambies escenas.json ni otros archivos.`;
}

export function videoFeedbackPrompt(sceneId: string | undefined, message: string): string {
  return `La persona revisó ${sceneId ? `el clip de ${sceneId}` : 'los clips'} y pide:\n\n"${message}"\n\nCorrige el prompt afectado en prompts_video.json y en prompts_firefly.md. No agregues ni quites clips: eso lo decide el guion.\n\n${CLIP_TIMING} Si lo que pide no cabe en ${MAX_CLIP_S} s, ajústalo para que quepa y dilo en tu respuesta.`;
}

/**
 * The publishing texts: one post per network, written for how that network rewards a post (research
 * of Dec 2026: captions and keywords weigh more than hashtags; LinkedIn and Facebook cut the reach of
 * posts with a link, so it goes in the first comment; Instagram and TikTok are searched like Google).
 * Claude never writes a link: it writes [ENLACE] and AdFlow puts the right one (fillLinks).
 */
export function adCopyPrompt(): string {
  return `Paso de publicación: los textos de las redes.

Lee guion.md, escenas.json y el brief (sobre todo la PRIMERA escena: el texto tiene que prometer lo
mismo que se ve en los primeros 3 segundos del video). Escribe anuncio.md con el formato de abajo, en
español neutro de Latinoamérica. El panel publica cada texto TAL CUAL junto al video en su red: cada
red tiene el suyo, escrito para esa red; nunca copies uno en otro.

## Antes de escribir, piensa (no lo escribas en el archivo)
- ¿Quién es el que debe detenerse? El dueño o responsable de ese tipo de negocio, no un experto en IA.
- ¿Cuál es el momento exacto de dolor que muestra el video (una escena concreta, con detalle)? Ese es el gancho.
- ¿Qué buscaría esa persona en el buscador de Instagram o TikTok para encontrar esto? Esas son las
  PALABRAS CLAVE (p. ej. «transcribir reuniones», «abogados», «agendar citas por WhatsApp»).

## El gancho (lo único que importa: si falla, nadie lee lo demás)
- La primera línea se lee sola, antes de «más» / «ver más»: Instagram muestra ~125 caracteres, LinkedIn
  ~210 (2 líneas), TikTok muy poco. Escríbela para que sea imposible no tocar «más».
- Fórmulas que funcionan (elige la que mejor calce, varíalas entre redes):
  · Escena concreta en presente: «Son las 9:07 y el cliente ya preguntó tres veces por su cita.»
  · Pregunta que duele, con un detalle real: «¿Dijo el 12 o el 21? Porque el plazo vence mañana.»
  · Contradicción: «Tu equipo no olvida nada. Tus notas sí.»
  · Confesión o error común: «El error más caro en un estudio no es legal: es una nota mal tomada.»
  · «POV:» solo en TikTok («POV: el cliente jura que dijo otra fecha»).
- Prohibido abrir con: «¿Sabías que…?», «En el mundo actual…», «Te presentamos…», «Descubre…»,
  «¡Atención!», el nombre de la marca, o una pregunta genérica («¿Quieres ahorrar tiempo?»).
- Nada de cifras de resultados, porcentajes ni promesas medibles que no estén en el brief.

## Que suene a persona (no a IA)
- Frases cortas, ritmo de conversación, palabras de todos los días; una idea por línea.
- Prohibido: «potencia», «revoluciona», «optimiza tus procesos», «lleva tu negocio al siguiente nivel»,
  «solución innovadora», «en conclusión», «sin duda», «¡No te lo pierdas!», guiones largos (—) en cada
  frase, signos de exclamación en cada línea, MAYÚSCULAS para gritar.
- Habla del problema del cliente antes que de la tecnología. Robly y Robles.AI aparecen después del gancho, una vez.
- Emojis: pocos y con función (marcar un paso, una lista o el enlace: 👇 📌 ✅ 🔗 📞 ⏱️); nunca dos
  seguidos ni uno por línea, ni caras exageradas. Cantidad por red abajo.

## Enlace (nunca lo escribas tú)
- Donde vaya el enlace escribe exactamente [ENLACE]. AdFlow pone el enlace correcto de robles.ai para
  cada red (con su variante y su seguimiento). No escribas ninguna URL ni «robles.ai/…» a mano.
- Instagram y TikTok: el enlace del texto no se puede pulsar → NO pongas [ENLACE]; invita a ir al
  enlace del perfil («🔗 Pruébalo gratis: enlace en el perfil»).
- LinkedIn y Facebook: un enlace en el texto les baja el alcance → NO pongas [ENLACE] en el post; el
  post cierra con la línea EXACTA «👇 Enlace en el primer comentario» (sola, sin nada más en esa línea)
  y el enlace va en su sección «primer comentario». Si la red no deja comentar por su API, el panel
  cambia esa línea por el comentario: por eso tiene que ser exacta.
- Nunca escribas «comentario fijado» ni «fijé»: ninguna API deja fijar comentarios.
- Llamada a la acción real y sin exagerar: probar la demo gratis o pedir el Reporte Rápido IA (gratis,
  2 minutos) si encaja; nunca digas que el Diagnóstico Detallado IA es gratis.
${AI_RULE}

## Hashtags (al final, en una línea, en CamelCase: #EstudiosDeAbogados)
- Pocos y precisos: el alcance hoy lo dan las palabras clave del texto; los hashtags clasifican.
- Mezcla: 1–2 del NICHO del negocio (#Abogados, #ClinicaDental), 1 del PROBLEMA o la tarea
  (#GestiónDeCitas, #TranscripciónDeReuniones), 1 de la SOLUCIÓN (#InteligenciaArtificial,
  #Automatización) y, si suma, 1 del país o región (#Perú, #Latam). En español, salvo los que el sector
  usa en inglés (#LegalTech, #HealthTech).
- Prohibidos: #fyp, #parati, #viral, #love, #instagood, #reels, #tiktok, hashtags inventados larguísimos,
  y repetir la misma lista en todas las redes.

## Formato exacto de anuncio.md

# Titular
(una línea, máx. 60 caracteres: la promesa del video para el titular de un anuncio pagado)

# Instagram
(Reel. Máx. 2.200 caracteres con todo; ideal 300–700. Línea 1 = gancho de ≤ 125 caracteres CON la
palabra clave principal. Luego 2–4 líneas cortas: la escena, qué cambia con la solución, cómo se
usa. Cierra con una invitación a comentar o guardar («¿Te pasó? Cuéntame 👇» / «Guárdalo para tu
equipo») y «🔗 … enlace en el perfil». Línea en blanco y 3–5 hashtags. Emojis: 2–4.)

# TikTok
(Lo más corto: 1–3 líneas, ideal 100–250 caracteres. Tono de creador, cercano, puede abrir con
«POV:». Las palabras clave que alguien escribiría en el buscador de TikTok, dichas con naturalidad.
«Enlace en el perfil» si cabe. 3–5 hashtags (1–2 de búsqueda amplia del tema, el resto de nicho).
Emojis: 1–2.)

# Facebook
(Conversacional, como si un dueño de negocio le contara algo a otro. 3–6 líneas, ideal 300–600
caracteres. Gancho fuerte en la primera línea, la historia del video en 2–3 líneas y una pregunta
real al final para que comenten. Cierra con la línea exacta «👇 Enlace en el primer comentario». 1–3 hashtags.
Emojis: 1–3.)

# Facebook · primer comentario
(1–2 líneas: qué van a encontrar al abrirlo, y en su propia línea: [ENLACE])

# LinkedIn
(Lo escribe una persona del equipo en primera persona, con criterio de negocio. 700–1.300 caracteres.
Líneas 1–2 = gancho (≤ 210 caracteres) con una observación o tensión del sector, no un anuncio. Luego
párrafos de 1–2 líneas con espacio entre ellos: el problema concreto en ese negocio, lo que cuesta,
cómo se resuelve hoy con IA (sin tecnicismos) y una lección o criterio propio. Si listas, usa → o ✅
(máx. 3 puntos). Cierra con una pregunta abierta a otros profesionales del sector y la línea exacta «👇 Enlace en el
primer comentario». Al final, 3 hashtags profesionales. Emojis: 0–3, solo como viñetas.)

# LinkedIn · primer comentario
(1–2 líneas con un tono útil, sin vender de más, y en su propia línea: [ENLACE])

## Revisión final (hazla tú antes de terminar, y corrige)
- Lee solo la primera línea de cada red: ¿la tocarías para ver más? Si no, reescríbela.
- ¿Algún texto suena a anuncio genérico o a IA? Reescríbelo con palabras más simples y concretas.
- Cuenta los caracteres de cada sección y respeta el máximo; los hashtags y emojis cuentan.
- Ninguna URL escrita a mano; [ENLACE] solo en los dos «primer comentario».
- Ningún texto igual a otro; ningún hashtag prohibido; ninguna cifra que no venga del brief.`;
}

export function adCopyFeedbackPrompt(message: string): string {
  return `La persona revisó los textos de las redes y pide:\n\n"${message}"\n\nAplícalo en anuncio.md sin cambiar el formato. Si nombra una red, cambia solo esa red (y su primer comentario si corresponde). Sigue las mismas reglas: gancho en la primera línea, que suene a persona, [ENLACE] solo en los primeros comentarios de LinkedIn y Facebook (nunca escribas una URL), hashtags precisos y el límite de caracteres de cada red. No toques la sección «# Enlaces» (la arma AdFlow).`;
}

/** How the music of the video is made, as the render prompt tells Claude (see shared/music.ts). */
export type RenderMusic = { kind: 'none' } | { kind: 'elevenlabs' } | { kind: 'claude'; numpy: boolean };

const MUSIC_TIMES = `public/musica/tiempos.json con los segundos de TU montaje:
  {"total_s": duración total, "logo": [inicio, fin] del logo, "drop_s": inicio de la primera escena
  real del «después» (el drop), "final": [inicio, fin] de la escena final, "cortes": [inicio de cada
  escena después de la primera]} (los cortes sirven para alinearlos al golpe de la música)`;

const MUSIC_RULES = `con las reglas del playbook §4: calla en el logo (fundido de 0,15 s; la plantilla trae su
  audio), entra el drop en la primera escena real del «después», y en la escena final sigue baja bajo
  la voz del narrador y se corta (fundido de 0,1 s) a los 4,85 s de esa escena`;

function musicBlock(m: RenderMusic): string {
  if (m.kind === 'none') return '- Música: este episodio va sin música (MUSIC_FILE = null).';
  if (m.kind === 'elevenlabs')
    return `- Música (ElevenLabs Music, la genera AdFlow después de tu montaje y calzada a tus tiempos):
  escribe ${MUSIC_TIMES}.
  En src/audio.tsx usa MUSIC_FILE = 'musica.mp3' (solo el nombre: el código ya antepone musica/;
  todavía no existe, AdFlow la crea en public/musica/ antes del
  render) ${MUSIC_RULES}.`;
  return `- Música (la compones tú en código, playbook §4 opción 3): escribe ../musica/componer.py, que
  genere ../musica/musica.wav (44,1 kHz, estéreo, 16 bits) con la duración exacta de tu montaje:
  tensión en tono menor → silencio en el logo → solución en mayor con energía media → drop en la
  primera escena real del «después» → baja bajo la voz en la escena final y corte a los 4,85 s. Debe
  sonar a producción, no a demo de sintetizador, y dejar libre el rango de la voz (evita 300–3000 Hz
  al frente). Elige un tempo de 100–130 BPM con el que el inicio del logo, el drop y el inicio de la
  escena final caigan al inicio de un compás (4/4), y marca el pulso con claridad. ${m.numpy ? 'Puedes usar numpy (está instalado).' : 'Usa solo la biblioteca estándar de Python (wave, math, struct, random): numpy no está instalado.'}
  Fija la semilla de todo lo aleatorio (random.seed / numpy) para que el mismo script dé siempre el
  mismo WAV. Usa rutas relativas al propio script (os.path.dirname(__file__)), no al directorio actual. No lo
  ejecutes: AdFlow lo corre después de tu montaje y deja el WAV en
  public/musica/. Escribe también ${MUSIC_TIMES}.
  En src/audio.tsx usa MUSIC_FILE = 'musica.wav' (solo el nombre: el código ya antepone musica/)
  ${MUSIC_RULES}.`;
}

/** `formatRules`: how a format (Presentador…) is assembled, in place of the Episodio montage. */
export function renderPrompt(material: string, music: RenderMusic = { kind: 'none' }, feed = true, formatRules?: string): string {
  if (formatRules) {
    return `Ensamblar el video final en Remotion.

Tu directorio de trabajo es el proyecto Remotion del episodio (ya instalado). La carpeta del episodio
(escenas.json, guion.md) está un nivel arriba (..).

${formatRules}
${feed ? '- También la composición "Feed" (4:5) con la misma línea de tiempo: revisa que nada importante quede cortado.\n' : ''}${musicBlock(music)}
- Nunca un golpe o «boom» grave con cola larga ni sacudidas o saltos de cámara.

Puedes revisar tu trabajo con \`npx remotion still src/index.ts <composición> out/check.png --frame=N\`
y \`npx tsc --noEmit\`. No ejecutes npm install ni el render completo: AdFlow lo hace después.
Si falta material, arma lo que puedas y dilo en tu respuesta.

${material}`;
  }
  return `Pasos 8 y 9 del playbook: ensamblar el video final en Remotion.

Tu directorio de trabajo es el proyecto Remotion del episodio (ya instalado). La carpeta del episodio
(escenas.json, guion.md, prompts_video.json) está un nivel arriba (..).

Haz el montaje completo según escenas.json y el playbook:
- src/Root.tsx: la composición "Video" (no cambies su id ni el script de render) con todas las
  escenas, sus duraciones (voz + retraso + 0,1–0,25 s), transiciones del mapa, puente al logo,
  <EscenaLogo /> y <EscenaFinal /> de las plantillas. Total dentro de la duración del playbook.
${
    feed
      ? `- El formato 4:5 para los feeds: la composición "Feed" (y feed-<id>) muestra la misma línea de
  tiempo, como en la plantilla. Arma todo en la zona segura y revisa también feed-<id>; usa feedY o
  useSafeTop solo donde algo importante quede cortado.
`
      : ''
  }- src/voz.tsx: registra las tomas de public/voz/ y en qué escena va cada una, con subtítulos.
  Si hay public/voz/cierre.*, es el cierre que dice el narrador sobre la escena final: regístrala como
  \`end: { take: 'cierre', … }\` y usa <EscenaFinal audio="" />, con el rate y el retraso que pide el
  playbook para que cada palabra caiga en su tiempo de la animación.
- src/audio.tsx: efectos de public/sfx/ y la música. Nunca un golpe o «boom» grave con cola larga
  (retumba como un «brrr» de fondo en el celular) ni sacudidas, temblores o saltos de cámara, en
  ninguna escena. Si una escena muestra un celular que vibra, usa un zumbido corto de celular, no un golpe.
${musicBlock(music)}
- Escenas 2D: créalas en src/scenes/ reutilizando las piezas de ui.tsx, flat.tsx y los ejemplos.
- Imágenes: staticFile('escenas/…'); clips: staticFile('clips/…'). Una escena real sin clip usa la
  imagen con Still (acercamiento y paneo). Las imágenes no traen texto: cada globo, nube de pensamiento,
  pantalla u hoja vacía se llena con los "rellenos" de su escena (pieza 2D dentro del mismo contenedor
  que la imagen, en la palabra que la nombra). En el video final no queda ninguno en blanco.

Puedes revisar tu trabajo con \`npx remotion still src/index.ts <composición> out/check.png --frame=N\`
y \`npx tsc --noEmit\`. No ejecutes npm install ni el render completo: AdFlow lo hace después.
Si falta material (una voz o un clip), arma la escena con lo que hay y dilo en tu respuesta.

${material}`;
}

export function renderFeedbackPrompt(
  message: string,
  music: RenderMusic = { kind: 'none' },
  mark?: { label: string; at: number; composition: 'Video' | 'Feed'; frame?: string },
): string {
  // The music instructions go with every change: the project may have been assembled before music
  // was chosen, and a change of durations must keep it in time.
  const keep =
    music.kind === 'none'
      ? ''
      : `\n\nMúsica de este episodio (si el proyecto aún no la tiene, agrégala así; si cambias duraciones,
actualiza public/musica/tiempos.json${music.kind === 'claude' ? ' y ../musica/componer.py' : ''} para que siga calzando):
${musicBlock(music)}`;
  const where = mark
    ? `\n\nLo pide sobre un momento concreto: marcó el segundo ${mark.at.toFixed(2)} (${mark.label}) de la composición «${mark.composition}».
${mark.frame ? `Así se ve ese cuadro en el video renderizado: ${mark.frame} (ábrelo con Read antes de cambiar nada).\n` : ''}Calcula el frame (segundo × fps de la composición), ubica qué escena o Sequence está en pantalla en ese
momento y aplica el cambio ahí. Si el cambio solo tiene sentido en la escena entera (o en lo que dura un
texto o efecto que pasa por ese segundo), hazlo en todo ese tramo, pero no toques otras escenas. Puedes
comprobarlo con \`npx remotion still src/index.ts ${mark.composition} out/check.png --frame=N\`. Di en tu respuesta
qué escena era y qué cambiaste.`
    : '';
  return `La persona vio el video renderizado y pide este cambio:

"${message}"${where}

Aplícalo sobre el mismo proyecto (no cambies lo que no pidió). MATERIAL.md (en este directorio) lista el
material con sus duraciones y hasta qué segundo se habla en cada clip: no cortes un clip antes. No renderices el video: la persona lo
renderiza cuando quiera ver el cambio (puede pedir varios antes). Comprueba con \`npx tsc --noEmit\` que
el proyecto sigue compilando y termina con una o dos frases de qué cambiaste y dónde.${keep}`;
}

/** The music chosen in Preparación is not in the assembled project yet (or it changed): add it. */
export function musicAddPrompt(music: RenderMusic): string {
  if (music.kind === 'none')
    return 'Este episodio ahora va sin música: en src/audio.tsx pon MUSIC_FILE = null. No cambies nada más.';
  return `Este episodio ahora lleva música y el montaje todavía no la tiene. Agrégala al proyecto tal como
está, sin cambiar escenas, duraciones ni voces:
${musicBlock(music)}`;
}

/**
 * AdFlow measured the track (Claude cannot hear it): the whole picture goes to its beat — the cuts and,
 * inside each scene, the camera moves, the clicks and zooms of the page demos, the pop-ins and the 2D
 * transitions. The logo and the closing scene are fixed templates with their own sound, so they, the
 * drop and the total never move.
 */
export function musicAlignPrompt(report: string, grid: string, image: string | null): string {
  return `La música ya está lista. Tú no puedes oírla, así que AdFlow la midió contra tu montaje:

${report}

Grilla de golpes de cada escena (segundos desde que empieza la escena; «|» = inicio de compás):
${grid}
${image ? `\nMira también ${image}: el espectrograma de la pista (arriba, claro = más fuerte) y su volumen (abajo, con un tick por golpe), con líneas rojas en el logo y la escena final (fijos), verde en el drop y blancas en los demás cortes.\n` : ''}
Haz que todo el video vaya al ritmo de la música, para que se vea más producido:
1. Cortes: mueve al golpe más cercano los marcados con «→» (como mucho 0,3 s cada uno), ajustando la
   duración de las escenas vecinas dentro del mismo tramo, y actualiza "cortes" en
   public/musica/tiempos.json.
2. Dentro de cada escena, cuadra con la grilla los momentos visuales: el arranque de los acercamientos
   y paneos de cámara, los clics, zooms y cambios en las demostraciones de la página, la aparición de
   tarjetas, chips, textos y burbujas, los gestos de Robly y las transiciones 2D. Los momentos grandes
   (la revelación, el dato que se destaca, el zoom a la cita) van en un inicio de compás «|»; los
   pequeños, en cualquier golpe. Mueve cada uno lo mínimo (al golpe más cercano) y convierte segundos
   a cuadros con el FPS de common.tsx.
3. No toques lo que va atado a la voz (subtítulos y tomas de voz) ni el sonido de los efectos que ya
   coincide con su acción; si una animación debe seguir a una palabra, la palabra manda.
4. El logo intermedio y la escena final son plantillas fijas con su propio sonido: no cambies su
   duración ni su contenido. El inicio del logo, el drop, el inicio de la escena final y la duración
   total deben quedar exactamente igual. No cambies la música ni src/audio.tsx.
Revisa con \`npx tsc --noEmit\` y algunos cuadros con \`npx remotion still\`. Al final, di en una lista corta qué
moviste.`;
}

export function musicFixPrompt(error: string): string {
  return `AdFlow ejecutó ../musica/componer.py y falló con este error:

${error}

Corrige el script (que siga escribiendo ../musica/musica.wav con la misma música). No lo ejecutes.`;
}

/** The project was assembled before the 4:5 existed: add it without touching the 9:16. */
export function feedAddPrompt(templateSrc: string): string {
  return `Este proyecto todavía no tiene el formato 4:5 para los feeds. Agrégalo sin cambiar el video 9:16
(composición "Video", escenas, duraciones, voces ni música):

- Copia de la plantilla del playbook (${templateSrc}) lo que hace falta para el 4:5: en common.tsx,
  Stage, feedOffset, useVisible, useSafeTop y FEED_H; en Root.tsx, FeedStage, la composición "Feed"
  (720×900, misma línea de tiempo) y las composiciones feed-<id>. Si EscenaFinal o PuenteLogo usan
  el alto del video, ya vienen adaptados desde la plantilla.
- Revisa con \`npx remotion still src/index.ts feed-<id> out/check.png --frame=N\` las escenas con
  textos cerca de los bordes; usa feedY o useSafeTop solo donde algo importante quede cortado.`;
}

export function renderFixPrompt(error: string, composition = 'Video'): string {
  if (composition !== 'Video') {
    return `El render de la composición "${composition}" (formato 4:5) falló con este error:

${error}

Corrige el proyecto para que renderice sin cambiar el contenido creativo ni el video 9:16.`;
  }
  return `El render de Remotion falló con este error:

${error}

Corrige el proyecto para que renderice sin cambiar el contenido creativo.`;
}

/**
 * Entrega → Miniaturas: the copy and one image prompt per format (9:16 and 4:5) in
 * miniaturas/miniaturas.json. Codex draws them afterwards with the playbook's reference miniaturas as
 * a style guide; the rules are §11 of the master prompt.
 */
export function coversPrompt(
  opts: { brandFiles: string[]; styleFiles?: string[]; feedback?: string; format?: '9x16' | '4x5' } = { brandFiles: [] },
): string {
  const list = (files: string[], none: string) => (files.length ? files.map((f) => `  - ${f}`).join('\n') : `  (${none})`);
  const change = opts.feedback
    ? `
## Cambio pedido (manda sobre lo de arriba)
Lee miniaturas/miniaturas.json (ya existe) y cámbialo según esto${opts.format ? ` (solo la miniatura ${opts.format === '9x16' ? '9:16' : '4:5'}; la otra déjala igual)` : ''}:
«${opts.feedback}»
Si cambia el texto, cámbialo en "texto" y en los dos prompts para que digan lo mismo.`
    : '';
  return `Paso de entrega: las MINIATURAS del video (portadas), según la sección 11 del prompt maestro.

La miniatura decide si alguien ve el video: tiene que detener el pulgar en medio segundo y hacer que
el dueño de ese negocio sienta «eso me pasa a mí». El nivel exigido es el de estas miniaturas de
referencia (ábrelas y míralas antes de escribir; AdFlow también se las pasa al generador como guía
de estilo, así que NO las pongas en "referencias"):
${list(opts.styleFiles ?? [], 'no hay miniaturas de referencia en el playbook')}

Lee guion.md, escenas.json, anuncio.md (si existe) y el brief. Mira las imágenes del episodio
(imagenes/ y las escenas) para elegir a la persona, su lugar, el dolor concreto y la demo real.

## Primero decide (no lo escribas en el archivo)
- El dolor en palabras del dueño, con los OBJETOS concretos de su negocio (facturas y boletas,
  pacientes que escriben de noche, la fila de las 9). Ese es el titular.
- ¿La miniatura vende el problema (persona agobiada) o el después (persona aliviada)? Elige el que
  pegue más fuerte para este caso.
- Qué se ve en la pantalla de la solución: la demo del episodio en acción, en un objeto real
  (laptop, celular, monitor), con el antes convirtiéndose en el después.

## Escribe miniaturas/miniaturas.json (JSON válido, sin comentarios)
{
  "texto": {
    "gancho": "titular de 5–9 palabras que nombra el dolor exacto",
    "destacado": ["las 2–4 palabras del dolor que van sobre la franja cian"],
    "beneficios": ["ícono + 2–3 palabras", "…", "…"],
    "cierre": "dos frases cortas con ritmo (la 2.ª en cian) o un sello corto"
  },
  "referencias": ["imagenes/... con la persona del episodio (1–3)", "el logo de la lista de abajo"],
  "prompts": { "9x16": "...", "4x5": "..." }
}

## Cada prompt (en inglés, para el generador de imágenes): un afiche publicitario terminado
Descríbelo capa por capa, con detalle, como un director de arte:
1. Estilo: photorealistic cinematic advertising poster, premium studio quality, warm light of the real
   place plus blue and cyan accents, shallow depth of field, glow on digital elements.
2. Arriba a la izquierda: el logo «Robles.AI» (blue-violet rounded square with a white «R» + the name),
   copiado de la referencia.
3. Titular grande, sans grueso, blanco con sombra suave; las palabras destacadas en negrita cursiva
   oscura sobre una franja cian brillante redondeada, con un trazo curvo cian debajo. Copia el texto
   ENTRE COMILLAS, exacto, en español con tildes y ¿ ¡.
4. Escena central: la persona del episodio (igual que en las referencias: rostro, ropa, lugar) en
   primer plano con la emoción elegida; la prueba del problema a su lado (pilas de papeles, reloj,
   sala de espera…); la solución en un dispositivo real mostrando la transformación (p. ej. el
   documento escaneándose con un haz de luz y volviéndose una tabla con checks verdes), con íconos
   reconocibles flotando con brillo y una flecha de flujo.
5. Robly como personaje 3D: glossy pearl-white robot, black visor with glowing cyan smiling eyes, blue
   ear discs, blue «R» badge on the chest, thumbs up or winking, cyan glow and small energy lines;
   junto a la solución, sin tapar la cara de la persona.
6. Abajo: los beneficios en tarjetas de vidrio claras (ícono + texto + check verde) o en una burbuja, y
   el cierre en una píldora de vidrio oscuro con borde cian brillante.
7. Reglas: todo el texto y el logo dentro del 85 % central, texto nítido y grande (máx. 3 tamaños),
   nada de texto pequeño ni marcas de agua, ninguna cifra de resultados ni precio, ningún nombre o
   logo real de terceros salvo íconos genéricos de apps (Excel, calendario, chat), sin WhatsApp.
- Llena todo el cuadro: sin franjas vacías arriba ni abajo. Robly, la persona y la pantalla enteros
  dentro del cuadro (nada cortado por el borde).
- 9x16: vertical alto (las referencias son más cuadradas: estira la composición, no la copies). El
  logo y el titular empiezan en el 10 % superior, la escena ocupa el centro y es más alta (persona
  de cuerpo medio, pantalla grande), y el cierre termina cerca del 90 % inferior.
- 4x5: casi cuadrado; reacomoda (titular arriba, persona a un lado y solución + Robly al otro,
  beneficios y cierre abajo). No es la 9:16 recortada.

## Referencias (máximo 6, solo PNG o JPG)
1–3 imágenes del episodio con la persona (rutas relativas a la carpeta del episodio), el logo y un
Robly oficial (PNG) de esta lista:
${list(opts.brandFiles, 'no hay archivos de marca en el playbook')}
${change}

Al terminar, responde en una línea con el titular elegido.`;
}

/**
 * Entrega → Miniaturas minimalistas: no image is drawn. Claude writes miniaturas/minimalista.json with the
 * texts and the episode's own pictures (the person, the product screen) and AdFlow composes 4 variations
 * per format from them (src/shared/minimalCover.ts).
 */
export function minimalCoversPrompt(opts: { brandFiles: string[]; feedback?: string; format?: '9x16' | '4x5' } = { brandFiles: [] }): string {
  const brand = opts.brandFiles.length ? opts.brandFiles.map((f) => `  - ${f}`).join('\n') : '  (no hay archivos de marca en el playbook)';
  const change = opts.feedback
    ? `
## Cambio pedido (manda sobre lo de arriba)
Lee miniaturas/minimalista.json (ya existe) y cámbialo según esto${opts.format ? ` (AdFlow solo vuelve a componer la ${opts.format === '9x16' ? '9:16' : '4:5'})` : ''}:
«${opts.feedback}»
Cambia lo mínimo.`
    : '';
  return `Paso de entrega: las MINIATURAS MINIMALISTAS del video (portadas). Aquí no se dibuja nada con IA:
AdFlow compone cada miniatura con el material del propio episodio. Tú eliges los textos y las imágenes.

## Cómo queda (para que elijas bien)
De arriba abajo, sobre fondo oscuro: el logo chico arriba a la izquierda; el título grande en blanco con
su parte clave en el color de acento (máx. 3 líneas); la persona del video con la cara justo debajo del
título (donde la foto no llega, la misma foto desenfocada y oscura); la pantalla del producto o la demo en
un marco redondeado con brillo, con el personaje de la marca parado encima si lo hay; abajo el cierre en
dos líneas (la 2.ª en el color de acento) y una línea gris. AdFlow hace 2 variaciones por formato (9:16 y
4:5): A el gancho con el cierre y B el cierre como título con la llamada a la acción. Con dos imágenes de
la persona, A usa la primera y B la segunda.

Lee guion.md, escenas.json, anuncio.md (si existe) y el brief, y MIRA las imágenes del episodio (la carpeta
de imágenes de escena y los clips que haya) antes de elegir.

## Escribe miniaturas/minimalista.json (JSON válido, sin comentarios)
{
  "texto": {
    "gancho": "la pregunta o el problema, 6–9 palabras, en palabras del cliente",
    "destacado": "el trozo FINAL del gancho que va en color (copiado exacto del gancho)",
    "cierre": "el resultado en dos partes: Primera frase. *Segunda frase en color.*",
    "cta": ["Pruébalo gratis", "en <dónde>"],
    "subtitulo": "línea gris corta: nombre de la demo o del producto · dónde probarlo"
  },
  "personas": [
    { "imagen": "ruta/escena.png", "cara": { "x": 0.32, "y": 0.27, "ancho": 0.17 } }
  ],
  "pantalla": { "imagen": "ruta/escena-demo.png", "recorte": [x, y, ancho, alto] },
  "logo": "ruta absoluta del logo o null",
  "marca": "nombre de la marca (se escribe si no hay logo)",
  "sticker": "ruta absoluta del personaje de la marca (PNG con fondo transparente) o null",
  "acento": "#22D3EE"
}

## Reglas
- personas (1 o 2): imágenes LIMPIAS de la persona, sin textos encima: imágenes de escena o clips crudos
  ({ "video": "ruta.mp4", "t": segundo } en vez de "imagen"). NUNCA el video final editado: trae
  subtítulos y rótulos que saldrían en la miniatura. Elige dónde la persona se vea
  bien: ojos abiertos, boca cerrada, cara grande y clara.
- cara: mira la imagen y da el centro (x, y) y el ancho de la cara como fracciones de la imagen (0 a 1).
  Si no hay una cara clara, null: la imagen va a todo el ancho bajo el título.
- pantalla: lo que dice de qué trata el video (la demo o el producto en acción). Una imagen de escena o un
  cuadro de un clip ({ "video", "t" }); "recorte" [x, y, ancho, alto] en píxeles es opcional, para quedarte
  solo con la pantalla. Sin nada que mostrar: null.
- logo: tiene que leerse sobre fondo oscuro (letras claras). Si el único logo tiene letras oscuras, pon null
  y escribe el nombre en "marca". sticker: solo si hay un PNG del personaje de la marca; null si ya aparece
  en las imágenes de la persona.
- acento: el color de acento de la marca si el playbook lo define; si no, #22D3EE.
- Textos en español con tildes y ¿ ¡, cortos: el título no puede pasar de 3 líneas. Sin cifras de
  resultados ni precios.
- Rutas del episodio relativas a su carpeta; las de marca, absolutas. Archivos de marca disponibles:
${brand}
${change}

Al terminar, responde en una línea con el gancho elegido.`;
}

/**
 * Render final, «Renderizar con los cambios» after other steps changed (a new clip, a new image, a
 * character's new line): Claude brings that into the Remotion project before the render.
 */
export function renderUpstreamPrompt(changes: string[], music: RenderMusic = { kind: 'none' }): string {
  const keep =
    music.kind === 'none'
      ? ''
      : `\n\nMúsica de este episodio (si cambias duraciones, actualiza public/musica/tiempos.json${music.kind === 'claude' ? ' y ../musica/componer.py' : ''} para que siga calzando):
${musicBlock(music)}`;
  return `Desde el último render cambió material del episodio en otros pasos:
${changes.map((c) => `- ${c}`).join('\n')}

Ponlo en el proyecto antes de renderizar:
1. Lee MATERIAL.md y escenas.json: ya tienen los archivos nuevos y dónde termina la voz de cada clip.
2. Si un clip o una imagen cambió, que el proyecto use el archivo nuevo (cópialo a public/ si el proyecto
   trabaja con copias).
3. Si cambió la frase de un personaje, actualiza el texto en pantalla o subtítulo de esa escena para que
   diga exactamente lo que dice escenas.json.
4. Ajusta la duración de esas escenas para que la voz del clip no se corte (que la escena dure al menos
   hasta donde termina la voz) y que lo que sigue no se monte encima.
No cambies nada más: el resto del video ya está aprobado.${keep}`;
}

/** What the script adds for a visual style other than Normal (empty for Normal). */
export function styleScriptNote(style?: string): string {
  if (style === '25d')
    return `

Estilo visual de este video: 2.5D. AdFlow convierte cada escena real_imagen en un clip con profundidad
(la cámara se mueve dentro de la imagen). En cada escena real_imagen agrega "movimiento_25d" con uno de:
"empuje" (la cámara se acerca al sujeto), "paneo" (lateral: lo cercano se mueve más que el fondo),
"orbita" (pequeño arco alrededor del sujeto), "subida" (la cámara sube) o "alejar" (se aleja; para cerrar).
Elige según lo que pasa en la escena y no repitas el mismo en dos escenas seguidas. Para que la
profundidad se note, las imágenes tienen un sujeto claro en primer plano y un fondo con distancia.`;
  if (style === '3d')
    return `

Estilo visual de este video: 3D. Las escenas reales se montan como paneles en un espacio 3D que la cámara
recorre, y las escenas 2D pueden tener piezas 3D (el logo como bloque que gira, tarjetas en profundidad).
En cada escena agrega "camara_3d" con uno de: "acercar", "orbitar", "recorrer" (pasa entre varias
imágenes) o "fijo", y describe en "descripcion" qué se ve en 3D. Al menos una escena usa "recorrer" con
2 o 3 imágenes. El estilo no cambia el guion ni la voz.`;
  if (style === 'cine')
    return `

Estilo visual de este video: Cinemático. El montaje suma destellos de luz en los cortes importantes, grano,
viñeta y color de cine. En las escenas donde un corte es un giro de la historia (el problema, la solución,
el resultado), marca "corte_destello": true en la escena que empieza ahí (2 a 4 en todo el video, no más).
El estilo no cambia el guion ni la voz.`;
  return '';
}

/** What the montage adds for the chosen style (empty for Normal). `clips25d`: scenes that got their 2.5D clip. */
export function styleRenderNote(style: string | undefined, clips25d: string[] = []): string {
  if (style === '25d' && clips25d.length)
    return `

Estilo visual 2.5D: AdFlow ya generó un clip con profundidad para ${clips25d.join(', ')} en
public/escenas-25d/<id>.mp4 (720×1280, 24 fps, la cámara ya se mueve). En esas escenas usa el clip en lugar
de la imagen fija: <OffthreadVideo muted src={staticFile('escenas-25d/<id>.mp4')} /> a pantalla completa, sin
acercamiento ni paneo encima (el movimiento ya está en el clip). Si la escena dura más que el clip, baja su
playbackRate para que llene la escena; si dura menos, se corta. Sello, subtítulos y transiciones, igual que siempre.`;
  if (style === '3d')
    return `

Estilo visual 3D: usa las piezas de src/estilos/tresd.tsx (léelas antes; no las edites: AdFlow las
reemplaza en cada render). Cada escena real_imagen va dentro de <Escena3D camino={…}> con su imagen como
<Panel3D src="escenas/<archivo>" /> (camino según "camara_3d" del guion), y las de "recorrer" con
<Tarjetas3D imagenes={[…]} />. Detrás del lienzo 3D pon un fondo de la marca (degradado azul oscuro), no
negro plano. Para el gancho o un momento de marca puedes usar <Logo3D /> (el isotipo oficial). Todo se
anima con useCurrentFrame (nunca useFrame de React Three Fiber) y un <Sequence> dentro de <Escena3D>
lleva layout="none". Los paneles quedan dentro de la zona segura y el aire de §6. Revisa con
npx remotion still varios cuadros de cada escena 3D: la imagen se ve (no un panel blanco) y nada se sale.
Subtítulos, sello y escena final, igual que siempre (2D encima del lienzo).`;
  if (style === 'cine')
    return `

Estilo visual Cinemático: usa las piezas de src/estilos/cine.tsx (léelas antes; no las edites: AdFlow las
reemplaza en cada render). Envuelve todas las escenas menos la final en <Gradacion>, y encima de ellas
<Vineta /> y <Grano />. En cada escena con "corte_destello" pon <Destello desde={cuadro del corte} /> (si el
guion no los marca, elige 2 a 4 cortes de giro). Usa <Barrido> solo en uno o dos movimientos de cámara
rápidos, porque multiplica el tiempo de render. La escena final y el logo van limpios, sin grano ni
destello. Subtítulos legibles por encima del grano.`;
  return '';
}
