// How a video invites people at the end (owner's decision, Dec 2026): «pruébalo gratis» only when the demo
// really exists; otherwise it invites to know more. It wins over the fixed closing of older playbooks.

/** The live demos of robles.ai (its shared/roblesCapabilities.ts): add one here when it is published there. */
const LIVE_DEMOS: [string, string][] = [
  ['/try-chatbot', 'chatbot que responde con la información de una web'],
  ['/try-rag', 'preguntas a un documento, con la fuente citada'],
  ['/try-docextract', 'extraer datos de facturas y documentos'],
  ['/try-transcription', 'transcribir audio, en vivo o de un archivo'],
  ['/try-tts', 'convertir texto en voz'],
  ['/try-receptionist', 'recepcionista telefónica que agenda y toma pedidos'],
  ['/try-meeting-agent', 'agente que entra a reuniones, toma notas y envía el resumen'],
  ['/try-langchain', 'agente que hace varios pasos con herramientas'],
  ['/try-identity', 'verificar identidad con documento y selfie'],
  ['/try-forecast', 'pronóstico de series de tiempo'],
  ['/try-object-detection', 'detectar objetos en imágenes'],
  ['/try-emotion', 'estimar la emoción de un rostro'],
];

export const INVITE_RULE = `- Invitación final (en la voz, los textos en pantalla, los posts y las miniaturas): reemplaza a cualquier
  «pruébalo gratis en Robles punto ei ai» fijo del playbook (decisión del 22 dic 2026).
  · «Pruébalo», «prueba la demo» o «gratis» SOLO si el video trata justo de lo que hace una de estas demos,
    las únicas que existen: ${LIVE_DEMOS.map(([r, d]) => `${d} (${r})`).join('; ')}.
    Entonces di qué se prueba («Prueba la demo de transcripción en…»). Que el tema se parezca no basta.
  · En los demás casos, o si dudas, invita a conocer más, sin prometer demo ni prueba. Ideas: «¿Quieres
    conocer más? Únete a Robles.AI», «Encuentra más información en Robles.AI», «Si quieres ver cómo se
    aplicaría en tu negocio, conversemos: Robles.AI», «Aprende más sobre esto en Robles.AI».
  · Escríbela para ESTE video, unida a su tema: no repitas siempre la misma frase. Una sola invitación, igual
    en intención en el video y en los posts. Nada de «únete a nuestro equipo»: suena a oferta de trabajo.
  · El «Reporte Rápido IA» sí existe y es gratis: se puede ofrecer con ese nombre cuando encaje.
  · En la voz la marca se escribe «Robles punto ei ai». La firma de la escena final no cambia.`;

/** What older playbooks check: the script had to say «prueba… robles punto». */
const OLD_CHECK = 'pru[eé]ba[^"]{0,60}robles punto';
/** An invitation to Robles.AI in one line of the script: to try it or to know more. */
const INVITE_CHECK =
  '(pru[eé]ba|con[oó]ce|saber m[aá]s|informaci[oó]n|[uú]nete|descubre|aprende|visita|encuentra|encontrar[aá]s|entra a|conversemos|escr[ií]benos|p[ií]de|si quieres|quieres ver)[^"]{0,120}robles(\\.| punto)';

/** Pure: the check as it is now, also for a playbook downloaded before the change. */
export const invitePattern = (pattern: string) => (pattern === OLD_CHECK ? INVITE_CHECK : pattern);
