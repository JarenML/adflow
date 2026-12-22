import { describe, expect, it } from 'vitest';
import { coversPrompt, midCoversPrompt } from './prompts';

describe('coversPrompt', () => {
  it('a drawn style: the miniatura is drawn like the video, from its frames', () => {
    const p = coversPrompt({ brandFiles: [], style: 'comic', frames: ['miniaturas/cuadros/cuadro-1.png'] });
    expect(p).toContain('El estilo manda: Cómic');
    expect(p).toContain('miniaturas/cuadros/cuadro-1.png');
    expect(p).toContain('Prohibido lo fotorrealista');
    expect(p).not.toContain('photorealistic editorial');
  });

  it('2.5D works on photos: the video\'s look, still a photograph', () => {
    const p = coversPrompt({ brandFiles: [], style: '25d', frames: ['a.png'] });
    expect(p).toContain('El estilo manda: 2.5D');
    expect(p).toContain('photorealistic editorial');
    expect(p).not.toContain('Prohibido lo fotorrealista');
  });

  it('without a style there is no style block', () => {
    expect(coversPrompt({ brandFiles: [] })).not.toContain('El estilo manda');
  });
});

describe('midCoversPrompt', () => {
  it('the scene has no text (AdFlow sets it) and follows the style of the video', () => {
    const p = midCoversPrompt({ brandFiles: ['C:/marca/logo.png'], style: 'comic', frames: ['miniaturas/cuadros/cuadro-1.png'] });
    expect(p).toContain('any text, letters');
    expect(p).toContain('El estilo manda: Cómic');
    expect(p).toContain('miniaturas/cuadros/cuadro-1.png');
    expect(p).not.toContain('photorealistic');
  });
});
