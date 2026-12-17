// Dictado por voz del chat de Claude: the recording is transcribed by Groq (Whisper), with the key saved
// in Ajustes → Proveedores. It runs here, in main, so the key never reaches the renderer.
const URL = 'https://api.groq.com/openai/v1/audio/transcriptions';
/** Groq's fast Whisper: good Spanish, cheap and quick enough for dictation. */
export const GROQ_STT_MODEL = 'whisper-large-v3-turbo';
export const GROQ_SECRET = 'groq';
/** Groq takes files of up to 25 MB on the free plan: minutes of speech in WebM/Opus. */
export const MAX_AUDIO_BYTES = 25 * 1024 * 1024;

export async function transcribe(key: string, audio: Uint8Array, mimeType = 'audio/webm'): Promise<string> {
  if (!key) throw new Error('Falta la clave de Groq. Agrégala en Ajustes → Proveedores → Groq.');
  if (!audio.byteLength) throw new Error('La grabación está vacía.');
  if (audio.byteLength > MAX_AUDIO_BYTES) throw new Error('La grabación es demasiado larga para transcribirla. Graba un mensaje más corto.');
  const ext = mimeType.includes('ogg') ? 'ogg' : mimeType.includes('mp4') ? 'm4a' : mimeType.includes('wav') ? 'wav' : 'webm';
  const form = new FormData();
  form.append('file', new Blob([new Uint8Array(audio)], { type: mimeType }), `dictado.${ext}`);
  form.append('model', GROQ_STT_MODEL);
  form.append('language', 'es');
  form.append('response_format', 'json');
  form.append('temperature', '0');
  let res: Response;
  try {
    res = await fetch(URL, { method: 'POST', headers: { Authorization: `Bearer ${key}` }, body: form, signal: AbortSignal.timeout(60_000) });
  } catch (err) {
    throw new Error(`No se pudo conectar con Groq: ${String((err as Error).message ?? err)}`);
  }
  const json = (await res.json().catch(() => ({}))) as { text?: string; error?: { message?: string } };
  if (!res.ok) {
    if (res.status === 401) throw new Error('La clave de Groq no es válida. Revísala en Ajustes → Proveedores → Groq.');
    if (res.status === 413) throw new Error('La grabación es demasiado larga para transcribirla. Graba un mensaje más corto.');
    if (res.status === 429) throw new Error('Groq alcanzó su límite por ahora. Espera un momento y vuelve a intentarlo.');
    throw new Error(`Groq no pudo transcribir el audio${json.error?.message ? `: ${json.error.message}` : ` (código ${res.status})`}.`);
  }
  return (json.text ?? '').trim();
}
