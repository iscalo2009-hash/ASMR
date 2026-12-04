# Motor acústico provisional 0.2
- FFT 1024, hop 512, ventanas raíz Hann y reconstrucción por overlap-add. A 48 kHz, latencia algorítmica aproximada de 21,3 ms, más dispositivo y Web Audio.
- Perfil estacionario de ruido de 3 s; no aprende automáticamente de silencios ambiguos. Máscara suave limitada y protección configurable de 1,2–12 kHz. Residual = original retardado menos señal limpia; no equivale a separación perfecta de voz.
- Residual mono centrado y atenuado, no sigue el panner. Por defecto 12% de lo retirado. No inventa ambiente.
- HRTF Web Audio + corrección diferencial low-shelf 650 Hz limitada a ±2 dB por oído. Es heurística, no reproducción exacta ni HRTF medida. ITD ya está dentro del panner y no se añade doble retardo.
- Fuentes de biblioteca no pasan por reducción de ruido de micrófono.
- No se usa red neuronal todavía. No se promete resultado perceptivo ni latencia total <30 ms.
Referencia de campo cercano: Brungart y Rabinowitz (1999), https://pubmed.ncbi.nlm.nih.gov/10489704/
API: https://developer.mozilla.org/en-US/docs/Web/API/AudioWorkletNode/AudioWorkletNode
