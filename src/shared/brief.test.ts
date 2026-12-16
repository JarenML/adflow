import { describe, expect, it } from 'vitest';
import { adLinkData, adReference, demoFor, linkSlug, parseBrief, scriptReference, variantFor } from './brief';

// The brief the admin builds since Nov 2026: only the essentials.
const BRIEF = `## Clínicas dentales · Ep. 01 — Recepcionista IA por teléfono: «La llamada que nadie contestó»

- **De qué trata:** Nadie contesta el teléfono a la hora del almuerzo.
- **Antes (el problema):** Sofía llama para una limpieza de su hijo; nadie contesta.
- **Después (la solución):** la recepcionista IA contesta, agenda y Rosa confirma.`;

// An older, longer brief (with demo, link, phrase and tags).
const OLD = `## 9. Centros de estética y dermatología — Voz con IA: «Nadie escucha el audio de 3 minutos»

- **Demo:** \`/try-tts\` (Narrador de contenido) · **s=** — · **Slug:** \`centros-de-estetica-y-dermatologia\` · **utm_content:** \`voz-de-tu-marca\`
- **Gancho:** Milagros grabándose diez veces el mismo mensaje con el celular.
- **Antes:** las indicaciones se explican de palabra y se olvidan.
- **Después:** pega el texto de cuidados, elige voz y estilo, y obtiene la narración con
  subtítulos lista para su web y sus videos.
- **Personajes:** *Milagros*, coordinadora, 28.
- **FRASE:** «Tu marca, con su propia voz.» — **PALABRAS_CLAVE:** «propia voz»
- **ETIQUETAS:** «Voz natural» · «Subtítulos listos»
- Nota: la voz es generada por IA.`;

const EP = { title: 'La llamada que nadie contestó', businessType: 'Clínicas dentales', solution: 'Recepcionista IA por teléfono' };

describe('brief', () => {
  it('reads the essentials and the older detail', () => {
    expect(parseBrief(BRIEF)).toEqual({
      summary: 'Nadie contesta el teléfono a la hora del almuerzo.',
      before: 'Sofía llama para una limpieza de su hijo; nadie contesta.',
      after: 'la recepcionista IA contesta, agenda y Rosa confirma.',
    });
    const p = parseBrief(OLD);
    expect(p).toMatchObject({ demo: '`/try-tts` (Narrador de contenido)', utmContent: '`voz-de-tu-marca`', phrase: '«Tu marca, con su propia voz.»' });
    expect(p.variant).toBeUndefined();
    expect(p.after).toContain('subtítulos lista para su web');
  });

  it('gives the script what the episode is about, the problem and the solution', () => {
    const ref = scriptReference(BRIEF, EP);
    expect(ref).toContain('- **Solución:** Recepcionista IA por teléfono');
    expect(ref).toContain('- **De qué trata:** Nadie contesta');
    expect(ref).toContain('- **Antes (el problema):** Sofía llama');
    expect(ref).toContain('- **Después (la solución):** la recepcionista IA');
    const old = scriptReference(OLD, { title: 'Nadie escucha el audio de 3 minutos', businessType: 'Centros de estética y dermatología', solution: 'Voz con IA' });
    for (const gone of ['Personajes', 'Milagros', 'FRASE', 'ETIQUETAS', 'Nota', 'utm_content', 'Gancho']) expect(old).not.toContain(gone);
  });

  it('builds the ad link data from the episode', () => {
    // The phone receptionist is not the web chatbot: it goes to its own demo.
    expect(adLinkData(BRIEF, EP)).toEqual({ variant: null, demo: '/try-receptionist', industry: 'clinicas-dentales', utmContent: 'la-llamada-que-nadie-contesto' });
    expect(adReference(BRIEF, EP)).toContain('robles.ai/try-receptionist');
    expect(adLinkData(BRIEF, { ...EP, solution: 'Chatbot web' })).toMatchObject({ variant: 'chatbots', demo: null });
    expect(adLinkData(BRIEF, { ...EP, businessType: 'Cualquier negocio' }).industry).toBeNull();
    // Solutions without a landing go to their demo, or to the general landing when they have none.
    expect(variantFor('Transcripción y análisis')).toBeNull();
    expect(demoFor('Transcripción y análisis')).toBe('/try-transcription');
    expect(demoFor('Pronóstico de demanda')).toBe('/try-forecast');
    expect(demoFor('Detección de objetos')).toBe('/try-object-detection');
    expect(demoFor('Verificación de identidad con selfie')).toBe('/try-identity');
    expect(demoFor('Reconocimiento de emociones')).toBe('/try-emotion');
    expect(demoFor('Reporte Rápido IA')).toBeNull();
    expect(variantFor('Extracción de datos de facturas')).toBe('docs');
    expect(variantFor('IA documental')).toBe('docs');
    expect(variantFor('Asistente de conocimiento (RAG)')).toBe('rag');
    // An older brief keeps its own link data, phrase and tags; its «s= —» means no variant.
    const oldEp = { title: 'Nadie escucha el audio de 3 minutos', businessType: 'Centros de estética y dermatología', solution: 'Voz con IA' };
    expect(adLinkData(OLD, oldEp)).toEqual({ variant: null, demo: '/try-tts', industry: 'centros-de-estetica-y-dermatologia', utmContent: 'voz-de-tu-marca' });
    const old = adReference(OLD, oldEp);
    expect(old).toContain('Tu marca, con su propia voz');
    expect(old).not.toContain('Milagros');
    expect(linkSlug('  Law Firms & Notaries ')).toBe('law-firms-notaries');
  });

  it('falls back to the summary when the brief has nothing', () => {
    expect(scriptReference('', { title: 'Ep', summary: 'Algo pasa → se resuelve' })).toContain('**De qué trata:** Algo pasa → se resuelve');
  });
});
