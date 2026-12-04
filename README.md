# ASMR Creator · 0.9.0
Estudio local de grabación espacial para Windows. Sin webcam, servicios obligatorios ni clonación de voz.

## Prototipo
Escena 3D arrastrable, micrófono, fuentes de audio importadas, monitorización opcional, presets personalizados, grabación original y mezcla estéreo descargables. Usa convolución Web Audio con la base KEMAR integrada. El motor nativo definitivo sigue pendiente. La grabación depende de los codecs y permisos de WebView2. No es edición multipista completa.

## Ejecutar
Node 22+, Rust estable, WebView2 y herramientas C++ de Visual Studio para compilar en Windows.
- npm install
- npm run dev (probar interfaz en navegador local)
- npm run tauri icon app-icon.svg
- npm run tauri dev
- npm run tauri build

GitHub Actions genera instalador Windows NSIS en Artifacts. El ejecutable no está firmado. No se suben grabaciones ni credenciales. Los sonidos importados permanecen en memoria durante la sesión; los presets quedan en el almacenamiento local.

Ver docs/ROADMAP.md para funciones pendientes.

## Novedades 0.2
Calibración de ruido de tres segundos, separación espectral STFT conservadora a dos buses, residual centrado independiente y corrección aproximada de ILD en bajas frecuencias. El procesamiento se ejecuta en AudioWorklet. Sin modelo neuronal aún. Calibrar sin hablar; si se atenúan detalles, bajar intensidad. Un residual alto puede contener voz. El modo sin calibración conserva la señal, salvo filtro subsónico. Ver docs/ACOUSTICS.md.

## 0.3: director y movimiento
Modos manual, asistido y automático (requiere calibración de ruido), pausas acústicas, permanencias y movimientos de aproximación/retirada. Control manual bloquea el automático hasta reanudar. Las acciones espaciales recorren arcos, no atraviesan la cabeza. No es reconocimiento lingüístico ni IA neuronal. El detector usa energía relativa al ruido calibrado y puede confundir texturas con voz.

## 0.4: respuestas medidas opcionales
Actions > KEMAR acoustic pack. Descarga el artifact, extrae el .hrf y cárgalo en Motor binaural antes de activar el micrófono. Sin paquete se conserva el motor provisional. Se seleccionan mediciones cercanas y se cruzan dos convoluciones en 75 ms; no es interpolación continua. Fuera de cobertura se usa la medición próxima. No se aplica HRTF ni ILD genérica adicional. La IA neuronal sigue pendiente.

## 0.5: base integrada obligatoria
El instalador incluye las 83.448 posiciones medidas, convertido a HRF1 sin submuestreo. CI descarga, verifica y cachea los datos, valida las respuestas y falla si faltan. Al iniciar se carga automáticamente; no requiere internet ni archivos separados en el PC del usuario. Para desarrollo local generar public/acoustics/KEMAR-NearField.hrf con tools/convert_hrtf.py y el SOFA oficial, y copiar docs/HRTF_LICENSE.md. El motor sigue siendo Web Audio con selección por dirección/distancia y crossfade, no interpolación continua. IA neuronal pendiente.

## 0.6: RNNoise local
Neural guidance of calibrated spectral mask via local WASM RNNoise analysis sidechain; no direct mixing of unaligned model output. Original, residual and binaural monitor selection. Fixed HRF1 magic to match converter. See docs/NEURAL.md. Model loading and Windows runtime need validation.

## 0.7
Adaptive vocal EQ guided by calibrated spectral evidence and RNNoise factor; 108 built-in procedural sound variants with search, categories, favorites, scene insertion and eight keyboard soundboard slots. Real recordings still require import. See docs/QUALITY_AND_LIBRARY.md.

## 0.8
Desktop PCM24 WAV recording to local app data, dry mono and wet stereo from one capture worklet, 30-minute segments, automation JSONL and timeline markers, non-destructive range export. No browser fallback for recording. Native Windows testing pending. The timeline displays events; complete multitrack remix and FLAC still pending.

## 0.9
RNNoise-guided eight-band noise masking, conservative activity guard, bounded optional ambient learning and three acoustic profiles. No new trained model; perceptual ASMR validation and Windows runtime testing remain pending.
