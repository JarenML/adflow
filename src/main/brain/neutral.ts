// AdFlow's prompts were written with its first brand as the example. For a playbook of one's own that brand is
// taken out of everything Claude reads and the person's (or none) goes in its place.
import { brandWeb, type Brand } from '@shared/brand';
import { INVITE_RULE } from '@shared/invite';
import { AI_RULE } from './prompts';

export type BrandFiles = { logo: boolean; mascot: boolean };

const mascotOf = (b: Brand) => b.mascotName || 'la mascota';

/** Pure: a prompt (or a rule) with the example brand replaced by this one. */
export function neutral(text: string, b: Brand): string {
  const name = b.name || 'la marca';
  const web = brandWeb(b.web) || 'la web de la marca';
  return text
    .split(AI_RULE).join('- En español la tecnología es «IA», nunca «AI», salvo dentro de un nombre propio.')
    .split(INVITE_RULE).join('- Invitación final: una sola, propia de este video y unida a su tema. Nunca ofrezcas una prueba, una demo o algo gratis que el brief no diga que existe.')
    .replace(/, probar la\s+demo solo si existe, o pedir el Reporte Rápido IA[\s\S]*?es gratis\./g, ' o lo que diga el brief.')
    .replace(/blanco, visor negro con ojos cian, orejas azules(,\s*«R» azul en el pecho)?/gi, () => b.mascotLook || 'igual a su imagen de referencia')
    .replace(/ ?\(except the «R»[^)]*\)/g, '')
    .replace(/\s*Las ofertas van con su nombre exacto \([^)]*\)\./g, '')
    .replace(/\s*La «R» del pecho[^.\n]*\./g, '')
    .replace(/plantilla-final\/isotipo-robles-ai\.png/g, 'marca/logo.png')
    .replace(/public\/robly-avatar/g, 'public/mascota')
    .replace(/https?:\/\/robles\.ai/g, () => (brandWeb(b.web) ? `https://${web}` : web))
    .replace(/Robles\s+punto\s+(?:ei|a)\s+a?i/gi, () => name)
    .replace(/#RoblesAI/g, () => `#${(b.name || 'TuMarca').replace(/[^\p{L}\p{N}]/gu, '')}`)
    .replace(/Robles\.(AI|IA)/g, () => name)
    // A folder of this computer may be called like that: paths stay as they are.
    .replace(/(?<![\\/\w-])robles\.ai/g, () => web)
    .replace(/robly --/g, 'asistente --')
    // <Robly />, `Robly` and RoblyChibi are names of components in the styles' pieces.
    .replace(/(?<![<\w`\\/])Robly(?![\w`])/g, () => mascotOf(b));
}

/** Pure: who the brand is and what it does not have. It goes last in the system prompt, over everything else. */
export function brandBlock(b: Brand, has: BrandFiles): string {
  const web = brandWeb(b.web);
  const mascot = has.mascot || !!b.mascotName;
  return `# Marca de este playbook (manda sobre todo lo anterior)

${b.name ? `- Nombre: ${b.name}. Escríbelo siempre así.` : '- No tiene nombre definido: no nombres ninguna empresa, tampoco una inventada, y no escribas «la marca» en el video. Habla del tema y de quien mira.'}
${b.about ? `- Qué hace: ${b.about}` : '- No dice qué hace: guíate solo por el brief.'}
${web ? `- Web: ${web}` : '- No tiene web: no escribas ninguna dirección ni [ENLACE], ni «enlace en el perfil» o «en el primer comentario»; invita a comentar, guardar o escribir por mensaje.'}
${b.phrase ? `- Frase de cierre: «${b.phrase}» (la muestra y la dice la escena final).` : '- No tiene frase de cierre: escribe una propia de este video en "texto_pantalla" y en "locucion" de la escena final (de 4 a 8 palabras), y en el montaje pásala en <EscenaFinal frase="…" />.'}
- Colores: ${b.color1 || b.color2 ? [b.color1, b.color2].filter(Boolean).join(' y ') : 'los de la plantilla'}.
${has.logo ? '- Logo: public/images/logo.png (en el montaje, <LogoFull />). Es el único logo que puede aparecer.' : `- No tiene logo: donde una regla pida el logo, ${b.name ? 'va su nombre en texto (en las miniaturas, "logo": null y "marca" con el nombre)' : 'no va nada ("logo": null y "marca": "" en las miniaturas)'}. No inventes uno.`}
${mascot ? `- Mascota: ${mascotOf(b)}${b.mascotLook ? `, ${b.mascotLook}` : ''}.${has.mascot ? ' Su imagen oficial es public/mascota/mascota.png y AdFlow la adjunta donde el prompt la nombra; en el montaje es <Mascota />.' : ' No hay imagen: descríbela siempre igual.'}` : '- No tiene mascota: salta todo lo que las reglas digan de una mascota o de un robot, y no inventes ninguna.'}
- Este playbook no usa logo intermedio: ninguna escena «logo» ni logo_estudio, sin EscenaLogo ni puente al logo, y sin "logo" en tiempos.json.
- Los nombres de los componentes de src/ son internos: nunca salen en pantalla ni en la voz.${b.rules ? `\n\nReglas propias de la marca:\n${b.rules}` : ''}`;
}
