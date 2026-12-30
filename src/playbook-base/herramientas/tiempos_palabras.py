# Tiempos por palabra de una toma (faster-whisper, local, CPU), en el JSON que leen las plantillas.
# Uso: python tiempos_palabras.py avatar.mp4 avatar.json   (modelo: env WHISPER_MODEL, por defecto "small")
# Salida: {"text": "...", "duration": s, "words": [{"w": "Cuántas", "t": 0.0, "e": 0.42}, ...]}
import json, os, sys
from faster_whisper import WhisperModel

src, out = sys.argv[1], sys.argv[2]
model = WhisperModel(os.environ.get("WHISPER_MODEL", "small"), device="cpu", compute_type="int8")
segs, info = model.transcribe(src, language="es", word_timestamps=True, vad_filter=False)
text, words = [], []
for s in segs:
    text.append(s.text.strip())
    words += [{"w": w.word.strip(), "t": round(w.start, 2), "e": round(w.end, 2)} for w in s.words]
if not words:
    sys.exit(f"No se oyó ninguna palabra en {src}")
with open(out, "w", encoding="utf-8") as f:
    json.dump({"text": " ".join(text), "duration": round(info.duration, 2), "words": words}, f, ensure_ascii=False, indent=1)
print(f"{len(words)} palabras, {info.duration:.1f} s -> {out}")
