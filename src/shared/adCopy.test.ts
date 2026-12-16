import { describe, expect, it } from 'vitest';
import { adCopySections, adLink, composeCaptions, composeComments, fillLinks, hashtagsOf, hasLinkToken, tooLong } from './adCopy';

const md = `# Titular
Lo que dijo el cliente, transcrito y resumido

# Enlace
https://robles.ai/get-started?lang=es&s=agents&utm_content=lo-que-se-dijo

# utm_content
lo-que-se-dijo

# Instagram
¿Dijo el 12… o el 21?
Robly transcribe la reunión por ti. Enlace en el perfil.
#Abogados #IA

# TikTok
¿Dijo el 12 o el 21? #Abogados #IA

# Facebook
¿Te pasó? Robly transcribe tus reuniones.
https://robles.ai/get-started?lang=es&s=agents&utm_content=lo-que-se-dijo

# LinkedIn
En un estudio de abogados, una fecha mal anotada cuesta caro.
https://robles.ai/get-started?lang=es&s=agents&utm_content=lo-que-se-dijo
#LegalTech #IA #Productividad
`;

describe('anuncio.md', () => {
  it('reads its sections', () => {
    expect(adCopySections(md)['titular']).toBe('Lo que dijo el cliente, transcrito y resumido');
  });

  it('gives each network its own text', () => {
    const c = composeCaptions(md);
    expect(Object.keys(c)).toEqual(['instagram', 'tiktok', 'facebook', 'linkedin']);
    expect(c.tiktok).toBe('¿Dijo el 12 o el 21? #Abogados #IA');
    expect(hashtagsOf(c.linkedin!)).toEqual(['#LegalTech', '#IA', '#Productividad']);
  });

  it('an older anuncio.md gives every network the same text, link and hashtags', () => {
    const old = '# Texto del anuncio\nHola\n\n# Enlace\nhttps://robles.ai\n\n# Hashtags\n#IA\n';
    const c = composeCaptions(old);
    expect(c.instagram).toBe('Hola\n\nhttps://robles.ai\n\n#IA');
    expect(c.linkedin).toBe(c.instagram);
    expect(composeCaptions('# Hashtags\n#IA')).toEqual({});
  });

  it('flags texts over the network limit', () => {
    expect(tooLong({ instagram: 'x'.repeat(2201), facebook: 'x'.repeat(2201) })).toEqual(['instagram']);
  });
});

describe('links and first comments', () => {
  const data = { variant: null, demo: null, industry: 'estudios-de-abogados', utmContent: 'lo-que-se-dijo-en-la-reunion' };

  it('builds the robles.ai link of each network, with its own utm_source', () => {
    expect(adLink('linkedin', data)).toBe(
      'https://robles.ai/get-started?lang=es&i=estudios-de-abogados&utm_source=linkedin&utm_medium=social&utm_campaign=videos-redes&utm_content=lo-que-se-dijo-en-la-reunion',
    );
    expect(adLink('facebook', { ...data, variant: 'agents' })).toContain('?lang=es&s=agents&i=estudios-de-abogados&utm_source=facebook');
    expect(adLink('tiktok', { ...data, demo: '/try-transcription' })).toMatch(/^https:\/\/robles\.ai\/try-transcription\?lang=es&i=estudios-de-abogados&utm_source=tiktok/);
  });

  it('puts the right link in place of [ENLACE] and of any landing link Claude wrote, and lists them', () => {
    const md = `# Titular\nHola\n\n# LinkedIn\nTexto 👇 Enlace en el primer comentario\n\n# LinkedIn · primer comentario\nAquí la demo:\n[ENLACE]\n\n# Facebook · primer comentario\nMira: https://robles.ai/get-started?lang=es&s=—&utm_content=x\n\n# Enlaces\n- viejo\n`;
    const out = fillLinks(md, data);
    const comments = composeComments(out);
    expect(comments.linkedin).toBe(`Aquí la demo:\n${adLink('linkedin', data)}`);
    expect(comments.facebook).toBe(`Mira: ${adLink('facebook', data)}`);
    expect(out).not.toContain('[ENLACE]');
    expect(out).not.toContain('s=—');
    expect(out.match(/# Enlaces/g)).toHaveLength(1);
    expect(adCopySections(out)['enlaces']).toContain(`- TikTok: ${adLink('tiktok', data)}`);
    // Running it again changes nothing.
    expect(fillLinks(out, data)).toBe(out);
    expect(hasLinkToken(composeCaptions(out))).toBe(false);
  });
});
