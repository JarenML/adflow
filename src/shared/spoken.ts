// What the voice is given in place of the written text. A Spanish voice reads «AI» or «a i» as the Spanish
// letters, so the brand («Robles.AI») is spelled «ei ai», the English «AI». Only the audio changes: the
// subtitles and the screen keep the written text. «IA» (the technology, in Spanish) is left as it is.
export const spoken = (text: string) =>
  text
    .replace(/\b(punto) a\s?i\b/gi, '$1 ei ai')
    .replace(/\b(robles)\s*\.\s*ai\b/gi, '$1 punto ei ai')
    .replace(/\b(robles)\s+ai\b/gi, '$1 ei ai');
