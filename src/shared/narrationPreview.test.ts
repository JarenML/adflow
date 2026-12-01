import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { isPreviewVoice, PREVIEW_VOICES, previewFileName } from './narrationPreview';

const sha = (s: string) => createHash('sha1').update(s).digest('hex');

describe('narration preview', () => {
  it('reuses the audio of an unchanged line and makes a new one when the text or voice changes', () => {
    const a = previewFileName('es-PE-AlexNeural', 'Una hora de reunión.', sha);
    expect(previewFileName('es-PE-AlexNeural', '  Una  hora de reunión. ', sha)).toBe(a);
    expect(previewFileName('es-PE-AlexNeural', 'Dos horas de reunión.', sha)).not.toBe(a);
    expect(previewFileName('es-PE-CamilaNeural', 'Una hora de reunión.', sha)).not.toBe(a);
    expect(a).toMatch(/^[0-9a-f]{16}\.mp3$/);
  });

  it('only accepts the free test voices', () => {
    expect(isPreviewVoice(PREVIEW_VOICES[0].id)).toBe(true);
    expect(isPreviewVoice('elevenlabs-voice')).toBe(false);
  });
});
