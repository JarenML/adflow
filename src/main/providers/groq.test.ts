import { afterEach, describe, expect, it, vi } from 'vitest';
import { GROQ_STT_MODEL, transcribe } from './groq';

function groq(status: number, body: unknown) {
  const calls: { url: string; init: RequestInit }[] = [];
  vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
    calls.push({ url, init });
    return new Response(JSON.stringify(body), { status });
  });
  return calls;
}
afterEach(() => vi.unstubAllGlobals());

const audio = new Uint8Array([1, 2, 3]);

describe('Dictado (Groq)', () => {
  it('sends the recording to Whisper in Spanish with the key and returns the text', async () => {
    const calls = groq(200, { text: '  Cambia la escena tres.  ' });
    expect(await transcribe('gsk_x', audio, 'audio/webm;codecs=opus')).toBe('Cambia la escena tres.');
    expect(calls[0].url).toBe('https://api.groq.com/openai/v1/audio/transcriptions');
    expect((calls[0].init.headers as Record<string, string>).Authorization).toBe('Bearer gsk_x');
    const form = calls[0].init.body as FormData;
    expect(form.get('model')).toBe(GROQ_STT_MODEL);
    expect(form.get('language')).toBe('es');
    expect((form.get('file') as File).name).toBe('dictado.webm');
  });

  it('asks for the key and explains Groq errors', async () => {
    await expect(transcribe('', audio)).rejects.toThrow(/Falta la clave de Groq/);
    await expect(transcribe('gsk_x', new Uint8Array())).rejects.toThrow(/vacía/);
    groq(401, { error: { message: 'Invalid API Key' } });
    await expect(transcribe('gsk_bad', audio)).rejects.toThrow(/no es válida/);
    groq(429, { error: { message: 'Rate limit' } });
    await expect(transcribe('gsk_x', audio)).rejects.toThrow(/límite/);
    groq(500, { error: { message: 'boom' } });
    await expect(transcribe('gsk_x', audio)).rejects.toThrow(/boom/);
  });
});
