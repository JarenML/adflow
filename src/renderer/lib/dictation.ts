// Dictado por voz del chat de Claude: records the microphone and has Groq transcribe it (in main, with
// the key of Ajustes → Proveedores). One press starts, another stops; the text goes to the chat box.
import { useEffect, useRef, useState } from 'react';
import { api } from './api';

export type DictationState = 'idle' | 'recording' | 'transcribing';

/** Long enough for any chat message; Groq takes up to 25 MB, far more than this in Opus. */
const MAX_SECONDS = 5 * 60;

const clean = (err: unknown) => String((err as Error)?.message ?? err).replace(/^Error invoking remote method '[^']+': (Error: )?/, '');

const mimeType = () => ['audio/webm;codecs=opus', 'audio/webm', 'audio/ogg;codecs=opus', 'audio/mp4'].find((t) => MediaRecorder.isTypeSupported(t)) ?? '';

export function useDictation(onText: (text: string) => void) {
  const [state, setState] = useState<DictationState>('idle');
  const [seconds, setSeconds] = useState(0);
  const [error, setError] = useState('');
  const recorder = useRef<MediaRecorder | null>(null);
  const timer = useRef<number | undefined>(undefined);
  const cancelled = useRef(false);
  const textRef = useRef(onText);
  textRef.current = onText;

  const release = () => {
    window.clearInterval(timer.current);
    recorder.current?.stream.getTracks().forEach((t) => t.stop());
    recorder.current = null;
  };

  // Leaving the chat (another episode, the panel closed) never leaves the microphone on.
  useEffect(
    () => () => {
      cancelled.current = true;
      if (recorder.current?.state === 'recording') recorder.current.stop();
      release();
    },
    [],
  );

  const start = async () => {
    setError('');
    const status = await api.secretStatus().catch(() => ({}) as Record<string, boolean>);
    if (!status.groq) {
      setError('Para dictar, agrega la clave de Groq en Ajustes → Proveedores.');
      return;
    }
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
    } catch (err) {
      const name = (err as DOMException)?.name;
      setError(name === 'NotAllowedError' ? 'AdFlow no tiene permiso para usar el micrófono. Actívalo en la configuración de privacidad de Windows.' : name === 'NotFoundError' ? 'No se encontró ningún micrófono.' : `No se pudo abrir el micrófono: ${clean(err)}`);
      return;
    }
    const type = mimeType();
    const rec = new MediaRecorder(stream, type ? { mimeType: type } : undefined);
    const chunks: Blob[] = [];
    cancelled.current = false;
    rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
    rec.onstop = async () => {
      release();
      if (cancelled.current) return setState('idle');
      const blob = new Blob(chunks, { type: rec.mimeType || type || 'audio/webm' });
      if (!blob.size) return setState('idle');
      setState('transcribing');
      try {
        const text = await api.transcribe(new Uint8Array(await blob.arrayBuffer()), blob.type);
        if (text) textRef.current(text);
        else setError('No se entendió nada en la grabación.');
      } catch (err) {
        setError(clean(err));
      } finally {
        setState('idle');
      }
    };
    recorder.current = rec;
    rec.start();
    setSeconds(0);
    setState('recording');
    const began = Date.now();
    timer.current = window.setInterval(() => {
      const s = Math.floor((Date.now() - began) / 1000);
      setSeconds(s);
      if (s >= MAX_SECONDS) stop();
    }, 250);
  };

  const stop = () => {
    if (recorder.current?.state === 'recording') recorder.current.stop();
  };

  /** Stops without transcribing. */
  const cancel = () => {
    cancelled.current = true;
    stop();
  };

  const toggle = () => (state === 'recording' ? stop() : state === 'idle' ? void start() : undefined);

  return { state, seconds, error, clearError: () => setError(''), toggle, cancel };
}
