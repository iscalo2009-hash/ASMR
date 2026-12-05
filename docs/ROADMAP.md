# Alcance acordado
- Windows PC, aplicación independiente. Sin webcam ni Android.
- Presets de voz con nombres acústicos concretos y creación/edición por el usuario. Sin categorías ni presets predeterminados de cepillado o tapping.
- Micrófono convencional, escena 3D manipulable con ratón, fuentes independientes.
- Motor Rust/WASAPI, captura RAW donde sea compatible, almacenamiento continuo sin agotar memoria, monitorización, calibración.
- HRTF de campo cercano medidas con licencia verificada; interpolación y corrección de distancia, ITD/ILD sin duplicar las claves incluidas en HRTF, proximidad fuera de mediciones identificada como aproximación.
- Movimiento orgánico, permanencias, orientación, trayectorias dibujadas y director basado en eventos; control manual prioritario.
- Noise Intelligence: estimar ruido persistente, probar DeepFilterNet/RNNoise, preservar susurros, separar residual de la fuente espacial y evitar bombeo. Escuchar residual y original. No se puede separar todo perfectamente desde mono.
- Biblioteca: ambientes, agua, tela, papel, aire, naturaleza, lluvia, texturas, sonidos propios. Freesound opcional con autorización, licencia y atribución. Paquetes locales curados (objetivo 300-500, no incluidos en 0.1).
- Editor no destructivo, automatizaciones por muestra, grabación por capas, recuperación y guardado de proyectos, guion, teleprompter, presets temporales y por eventos.
- Exportar WAV 24 bits/FLAC/Opus; A/B igualado, pruebas de horas, latencia, clicks y estabilidad de ruido. No prometer cosquillas.
## Estado inicial 0.1
Web Audio provisional, escenario, micrófono, grabación de mezcla y voz en formato del dispositivo, movimientos JSON, importación local y presets. No hay motor nativo ni separación neuronal aún; no hay editor completo, exportación lossless ni biblioteca remota. La grabación acumula chunks en RAM: no usar para sesiones largas hasta completar almacenamiento nativo.

## 0.2
DSP espectral en AudioWorklet con calibración explícita y residual centrado. Corrección moderada de campo cercano por oído. No IA neuronal ni HRTF medidas todavía. Pendientes pruebas en Windows, captura nativa a disco y exportación sin pérdida.

## 0.3
Director acústico heurístico en tiempo real, memoria corta de lados, actividad/pausas, trayectorias suaves sin atravesar la cabeza, micromovimientos y control manual prioritario. HRTF de campo cercano medidas siguen pendientes: dataset KEMAR https://zenodo.org/records/7626148 (83.448 posiciones, 0.20–1.10 m). No se descarga automáticamente ni se presenta la HRTF genérica como medida. Pendientes importación/convolución de datos, motor nativo, IA neuronal y edición multipista.

## 0.4
Importador HRF1, conversor SOFA KEMAR con checksum, workflow separado para paquete medido, convolución doble con transición y remuestreo. Dataset no incluido hasta generar artifact; validar conversión real, escuchar resultado y ajustar niveles. IA neuronal y captura a disco pendientes.

## 0.5
Base KEMAR completa obligatoria en el instalador, carga automática, acceso a respuestas sin duplicar el buffer alineado, índice por dirección y búsqueda binaria de radios. CI verifica checksum y cobertura completa. La generación y prueba Windows deben confirmarse; aún no se han integrado IA neuronal, biblioteca ni grabación nativa.

## 0.6
Corrected binary header mismatch that blocked full KEMAR build. RNNoise local integrated as sidechain for conservative spectral noise guidance, not a direct full neural separator. Added independent original/residual/binaural monitoring. Remaining: perceptual testing and real neural validation, full library, editor, continuous disk capture and lossless export.

## 0.7
Quality correction on clean vocal path (bounded adaptive EQ informed by neural noise guidance); 108 procedural sound variants with gallery, search, favorites, simultaneous playback and eight soundboard slots. Real recorded sample packs, Freesound API, disk recording and editor still pending. No extra neural restoration model yet.

## 0.8
Native Tauri disk writer, synchronous two-bus capture at context rate, PCM24 WAV segments, incremental headers, bounded IPC queue and JSONL automation, timeline markers and range export. Recovery is partial: valid completed chunks remain; automatic recovery UI, full timeline editing, replay and FLAC pending. Verify long session and audio synchronization on Windows.

## 0.9
Neural guidance now operates in eight bands rather than one scalar. Protected activity, stable-pause noise adaptation, profiles and diagnostics. No new neural model or trained ASMR classifier; evaluate real recordings before stronger enhancement. Editor and library roadmap unchanged.

## Editor de sesiones (primera fase)
Historial local y recuperación de bloques comunes completos mediante copia nueva, sin sobrescribir archivos originales. Editor no destructivo de voz original o mezcla binaural (pistas alternativas, no stems separados). Versiones JSON atómicas con autoguardado por acción, deshacer/rehacer durante la sesión, división, eliminación de intervalos, duplicación, reordenación, ganancia y fundidos, reproducción por bloques, picos de audio reales y exportación PCM24. El zoom amplía las ondas de resumen, no ofrece aún resolución por muestra. Los movimientos y marcas guardados se recargan; el historial de automatización se limita a 32 MB al abrir. Próximo: captura de stems reales, importación persistente, pausas/retomas, edición espacial y teleprompter. GPU neuronal opcional: una incidencia de empaquetado de licencia no debe bloquear el instalador CPU.

## Captura de pistas y controles de toma
Grabación PCM24 con hasta ocho stems estéreo postespacialización (micrófono, ambiente residual y fuentes independientes), adicional a voz cruda y mezcla final. Los slots no se reutilizan durante la toma; las fuentes que exceden el límite permanecen en la mezcla y se advierte al usuario. Las pistas añadidas tarde incluyen silencio hasta su primer bloque. Pausa real de escritura, reanudación, reloj descontando pausas y marcadores de error/destacado. Mezclador inicial para escuchar una suma de stems, mute, solo, ganancias y exportación WAV. Las ganancias se aplican entre reproducciones. No reproduce todavía la compresión final ni los recortes del editor, y puede saturar si se sube excesivamente el nivel. La recuperación de sesiones interrumpidas conserva las dos pistas base, no los stems adicionales en esta fase. Pendiente ampliar límite, edición de clips por stem y validar sesiones largas.

## Herramientas de interpretación y retomas
Acceso rápido a posiciones del micrófono, perfiles de voz, detener sonidos y silenciar residual. Atajos Alt+flechas, Alt+N/C/S, Alt+X, Alt+E/G/R/A, inactivos al editar texto. Teleprompter local con guion editable/importable, desplazamiento automático, tamaño, espejo, navegación por párrafos y marcas; puede detener el desplazamiento durante una pausa de grabación. Retomas no destructivas registradas como eventos: iniciar fragmento, repetir (agrega otro intento al final, sin borrar), aceptar o cerrar. El editor permite elegir un intento por grupo y reconstruir las dos pistas base desde el original, con confirmación y deshacer. No es punch-in con reproducción de contexto ni aplica selección de retomas al mezclador de stems todavía. La selección no elimina archivos originales.

## Trayectorias binaurales personalizadas
Diseñador de puntos en vista superior con edición mediante clic/arrastre, altura, duración de viaje y permanencia por punto, transición suave/extra suave/lineal, sentido para puntos opuestos, velocidad global, bucle e ida/vuelta. Biblioteca de cuatro rutas y hasta 100 personalizadas persistentes localmente. Rutas independientes por fuente y movimiento manual prioritario. Interpolación polar evita cruzar la zona central protegida; KEMAR sigue usando la medición más próxima. El reloj de la ruta se congela durante pausas de captura y los eventos de movimiento se registran por fuente (~120 ms) para reespacialización posterior. No es aún edición no destructiva de automatizaciones después de grabar ni dibujo 3D libre; los puntos tienen altura editable. Pruebas de continuidad, límites, entradas, bucles y normalización.

## Galería ampliada
36 variantes sintéticas adicionales de toquecitos. Selección de 411 clips reales FoleySet CC0 (399 IDs de grabación fuente), seleccionados por metadatos, no escuchados individualmente. El empaquetado opcional de CI extrae clips seleccionados del archivo Zenodo 20735877 y conserva procedencia, licencia y SHA256; si la descarga falla el instalador no anuncia clips ausentes. No se descargan audios al ejecutar Creator. Las fuentes reales no equivalen a la grabación de una creadora de ASMR.

Galería: búsqueda por categoría/origen, preescucha local separada de captura, favoritos, almacenamiento persistente IndexedDB de archivos propios, soundboard 16 slots persistentes por ID de catálogo (1–8 y Mayús+1–8), secuencias hasta 64 eventos, velocidad, tonalidad ligada a velocidad, reversa, variación por reproducción y fundidos. La preescucha puede entrar acústicamente por el micro sin auriculares; las secuencias se programan con reloj de audio y temporizador JS, no con precisión de muestra. Los eventos que exceden ocho stems siguen en mezcla final. No se ha validado aún el instalador con el pack real ni la calidad perceptiva.

## Exportación profesional y remezcla editada
WAV PCM24, FLAC 24 bits con flacenc 0.5.1 (Apache-2.0) y MD5 de PCM, Opus con opus 0.4.0/ogg 0.9.2 (48 kHz, 96/128/192/256 kbps VBR, canales forzados, preskip y granule final). Procesamiento por bloques y archivos parciales renombrados al completar. Exportación en directorio de sesión sin modificar originales. Remezcla usa los mismos clips de la pista binaural, recortes, retomas, orden, ganancia y fundidos; suma en float64 antes de saturar PCM24. No replica el compresor original ni permite recortes independientes por stem. Pruebas Rust de decodificación FLAC exacta y duración Ogg Opus; pendientes de CI. Dependencias: https://docs.rs/flacenc/0.5.1/ , https://docs.rs/opus/0.4.0/ , https://docs.rs/ogg/0.9.2/ .

## Candidato 1.0.0
Paneles plegables, modo escena, medidor de pico/RMS mono de la mezcla (ventana instantánea; no true peak), recuperación de stems en copia con silencio para bloques ausentes y reporte recovered-stems.json. Se publica un prerrelease Windows con hash SHA256 al completar pruebas y build en main; la nota informa si están presentes el paquete real y GPU. Instalador sin firma comercial. Pendientes de verificación física: latencia, escucha, estabilidad de horas, GPU neural, edición de automatización posterior y recortes independientes de stems.

## 1.0.1 · volumen, ajustes y sonidos continuos
Calibración por energía de ambos oídos con ganancia común limitada (hasta ×64), caída suave por distancia, conserva diferencias de nivel y tiempo entre oídos. Modo natural predeterminado evita supresión de ruido (con pasaaltos 40 Hz); restauración opcional. Ganancias de entrada/espacial y volumen de monitor independientes y persistentes. Original crudo previo a ganancias. Texturas continuas de 45 s montadas localmente a partir de hasta 16 muestras del mismo grupo, con cadencia/velocidad variada y bordes suaves; no son grabaciones continuas originales. Sintéticos generados en versiones largas. Botones de reproducción directa, preescucha y control de activos. CI reutiliza KEMAR, FoleySet, dependencias npm/Rust y GPU opcional; compresión NSIS zlib prioriza velocidad sobre tamaño. Sigue siendo necesario compilar y empaquetar cambios de aplicación, no actualizaciones delta. Pruebas de calibración y texturas; nivel real y calidad perceptiva deben validarse en Windows.

## 1.0.2
Cambio de entrada de micro mediante bus estable fuera de grabación y reinicio del perfil de ruido. Menú contextual, borrado de fuentes, volumen, proximidad extrapolada desde KEMAR con distancia a cada oído y refuerzo de graves limitado. Dos grabaciones reales de lluvia con hash de origen verificado en CI y bucle cruzado; tres cadencias para toques reales (45/60 s). Separadores persistentes, timeline de picos reales durante grabación y bordes de clips. Consulta automática de Releases, instalación firmada opcional con clave pública compilada y secreto privado en Actions. Sin claves, solo aviso y acceso manual a Releases. Pendiente validación física y compilación completa.

## 1.0.3 · ergonomía
Buses de escucha separados de voz (incluye residual vocal si está habilitado) y objetos, con volumen independiente, limitador local y modo diagnóstico original/residual. Los controles no cambian el bus de grabación. Clic derecho usa picking con matrices actualizadas y tolerancia de 24 px, evento contextmenu, portal fuera del área 3D y menú alternativo por nombre. Editor con escala temporal común, cursor arrastrable, reordenación ripple, previsualización de recorte no destructivo y fundidos, cuchilla, selección/escucha de intervalos, zoom y atajos. No es un DAW de posiciones libres con huecos/solapamientos o edición individual de stems; conserva el modelo de clips concatenados. Pruebas de ruteo y operaciones de clips; verificación Windows pendiente.

## 1.1.0 · ASMR automático Windows
Nuevo espacio separado de grabación y edición. Importación local mediante selector nativo y Symphonia 0.5.5, análisis de 200 ms, histograma local 60 s, ganancia y tono moderados, anticipación de picos, protección del silencio, KEMAR completo (83.448 mediciones), distancia/elevación/azimut y selección de anclajes penalizando posiciones y transiciones recientes. No añade ni repite audio. Estéreo amplio conserva distribución existente; estéreo estrecho usa mid espacializado y side atenuado. CPU prepara bloque siguiente mientras GPU WebGPU o worker FFT procesa el actual. GPU verificada en ejecución contra FFT y seleccionada solo si es más rápida y precisa; fallback CPU. Limitador estéreo ligado -3 dBFS de pico de muestra, salida PCM24 con frecuencia y duración de decodificación originales, hasta 4 h o WAV de 4 GB. No hay garantía de ASMR sensorial ni reconocimiento semántico/separación de objetos; no aplica denoise neuronal automáticamente para preservar susurros. Motor anterior y editor permanecen. Pendiente benchmark en hardware y escucha.
