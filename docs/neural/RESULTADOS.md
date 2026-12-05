# Restauración local de ASMR Creator

## Decisión y resultados del 4 de diciembre de 2026

El instalador emplea DeepFilterNet3 preentrenado. El ajuste conservó mejor la envolvente en pasajes limpios pero empeoró la separación en ambas condiciones degradadas. El checkpoint experimental se conserva en el equipo de entrenamiento. El recurso de producción proviene de models/DeepFilterNet3_onnx.tar.gz en Rikorose/DeepFilterNet, revisión 7b14b895fe7fc42cab72b4a4c1e49c982bd6404b. SHA-256 c94d91f70911001c946e0fabb4aa9adc37045f45a03b56008cb0c8244cb63616.

| Grupo y condición | Métrica | Original DF3 | Ajustado |
|---|---|---:|---:|
| Validación FSD, limpio | Error medio absoluto de envolvente, dB ↓ | 9,76 | 9,15 |
| Validación FSD, ruido | SI-SDR, dB ↑ | 8,21 | 6,98 |
| Validación FSD, ruido y ecos | SI-SDR, dB ↑ | 6,53 | 5,66 |
| Prueba externa, limpio | Error medio absoluto de envolvente, dB ↓ | 10,87 | 10,50 |
| Prueba externa, ruido | SI-SDR, dB ↑ | 8,24 | 6,67 |
| Prueba externa, ruido y ecos | SI-SDR, dB ↑ | 7,17 | 5,69 |

Cada comparación utiliza exactamente la misma señal de entrada para ambos modelos, una ventana reproducible de un segundo por archivo y condición, y un límite de atenuación de 12 dB. Los valores son medias por ventana. La envolvente se mide en tramas activas de 10 ms. Se exigió ganar 0,2 dB con ruido, conservar el SI-SDR con ecos y permitir como máximo 0,1 dB de deterioro en la envolvente limpia en ambos grupos. Los JSON incluyen los resultados individuales. La muestra externa es un solo hablante en inglés a 16 kHz. Sirve para medir generalización a otra voz hasta 8 kHz. No hubo prueba perceptiva humana, verificación de español ni evaluación separada de la reverberación real.

## Entrenamiento

RTX 3080 de 10 GiB, i7-9700K, Windows, 15,94 GiB de RAM disponible como memoria física instalada según WMI, SSD WD_BLACK SN750 SE NVMe. Controlador 621.14, PyTorch 2.7.1+cu128 y torchaudio 2.7.1. De 2.135.484 parámetros se ajustaron 194 de la salida del decodificador ERB. El resto quedó congelado, con las estadísticas de normalización en modo evaluación. AdamW a 0,0001, 600 actualizaciones, batch de una ventana, autocast BF16 y coeficientes complejos en FP32. La pérdida combina magnitud comprimida y error complejo normalizado. Tiempo sincronizado del bucle completo 67,078 s. Pico de tensores asignados por PyTorch 41,26 MiB, que excluye contexto del controlador y reservas. Un intento previo de BF16 completo falló antes de la primera actualización. El registro curve.csv contiene pérdida y norma del gradiente por paso.

Se utilizaron 32 clips etiquetados como susurros (202,7 s), 10 respiraciones, 10 suspiros, 10 texturas de papel o crujido y 10 texturas de agua. En conjunto, 450,9 s de fuentes de entrenamiento. Se reservaron 17 susurros FSD50K (126,1 s) por autor y todas las 16 grabaciones de Hey Lemon (666,0 s) para prueba independiente. Se tomó el primer canal de las fuentes y se remuestreó a 48 kHz. La procedencia y las etiquetas se verifican mediante los metadatos del autor del corpus. El filtrado por etiqueta y descripción no equivale a una auditoría auditiva manual. La atribución, licencia individual, duración, grupo y hash de cada archivo están en training/datasets. Las mezclas de ruido coloreado, zumbidos y reflexiones se generan en memoria. Los ejemplos limpios enseñan identidad. Los audios de MintyDew se excluyeron del dataset. [FSD50K](https://zenodo.org/records/4060432) · [Grabaciones de prueba](https://huggingface.co/datasets/hey-lemon/streaming-dictation-asr)

## Procesamiento en Creator

Un Worker ejecuta libDF mediante WASM SIMD en la CPU y procesa tramas mono de 480 muestras. Los pesos y el runtime viajan con la aplicación. La GPU y Python se usan únicamente al entrenar. El anfitrión reserva 100 ms en la entrada de restauración, de los que 30 ms compensan el retardo del modelo (medido por correlación). La etapa espectral existente añade 1.024 muestras (21,3 ms). Estos tiempos excluyen los búferes del dispositivo y el procesamiento posterior. Un ensayo local de dos segundos de señal a 48 kHz en Node dio un factor de tiempo real de 0,064 para el modelo ya cargado. Cada trama incompleta vuelve al original alineado. Si falla el Worker o se acumulan fallos consecutivos, se restablece la cadena de RNNoise y DSP. La grabación original toma la entrada sin restaurar.

La asistencia controla la mezcla conservadora de señal restaurada. El DSP multibanda y la ecualización preceden a KEMAR. El residual de DF3 se alinea con el del DSP y entra en el control de ambiente fijo. El residual es una estimación que puede contener respiraciones y textura. El ensayo automatizado comprueba alineación y reconstrucción antes de espacializar. La reducción resultante en la aplicación depende de la asistencia, de la calibración y de cuánto ambiente se mezcla.

La referencia de MintyDew orientó la elección de susurros, atención lateral y capas suaves. El estudio de Barratt y Davis trató la experiencia subjetiva mediante encuesta. Brungart y Rabinowitz midieron el aumento de diferencias interaurales de nivel para fuentes laterales próximas. Esto motiva mantener la posición bajo el control del motor KEMAR y medir por separado el daño a la envolvente vocal. La tabla anterior no cuantifica cosquillas, naturalidad ni proximidad percibida. [MintyDew](https://www.youtube.com/watch?v=k4HlcdSAVlk) · [Barratt y Davis](https://peerj.com/articles/851/) · [Brungart y Rabinowitz](https://pubmed.ncbi.nlm.nih.gov/10489704/)

## Reproducción

Con Python 3.11, instalar torch==2.7.1 y torchaudio==2.7.1 desde el índice cu128 de PyTorch, además de deepfilternet==0.5.6, soundfile y scipy. Extraer models/DeepFilterNet3.zip de la revisión indicada. Ejecutar desde el repositorio, con una carpeta de datos fuera de Git.

    python training/datasets/prepare_fsd.py D:/datos/asmr
    python training/datasets/prepare_whisper_test.py D:/datos/asmr/lemon
    python training/scripts/micro.py --base D:/modelos/DeepFilterNet3 --data D:/datos/asmr --out D:/resultados/asmr

El script evita una segunda ejecución sobre el mismo registro de entrenamiento. Guarda el estado ajustado, lo recarga y evalúa pesos idénticos a los guardados. Las pruebas de la aplicación se ejecutan con npm ci, npm test y npm run build. GitHub Actions verifica el hash del modelo y empaqueta el frontend, KEMAR y los archivos WASM en el instalador NSIS.

## Ajuste híbrido posterior
La recomendación comunicada por el usuario tras el segundo experimento de Codex fue DF3 oficial con límite de 6 dB y postfiltro desactivado (2 min 23 s acumulados de GPU). Se aplica 6 dB al Worker; no se añade postfiltro externo. El detalle del segundo experimento no está verificado en los JSON de esta rama. El control de mezcla DF3 se separa de RNNoise. Cuando DF3 está activo, RNNoise no refuerza la máscara y el DSP limita la atenuación adicional por bin a 2 dB. Este límite no es una garantía de atenuación total de toda la cadena. Se añade ambiente lateral pequeño, filtrado y retardado, en oposición simétrica para preservar la suma mono. La anchura no recupera información estéreo real de un micrófono mono. El modelo se ejecuta en CPU WASM, no GPU. El postfiltro interno del runtime deberá verificarse contra su API. Las pruebas auditivas y el rendimiento del instalador siguen pendientes. No se añade una segunda red de dereverberación sin validación.

## Control acústico de detalle y habitación
El controlador de mezcla DF3 evalúa energía de la trama seca alineada, protege inicios y actividad respecto de la envolvente lenta. Es DSP heurístico, no un clasificador entrenado. La estimación de cola usa seis tramas (~64 ms) por ocho bandas y solo atenúa cuando hay caída y poco flujo espectral; desactivada por defecto salvo perfil ruidoso. No es WPE ni garantiza separar reflejos de susurros. Comparte el límite adicional de 2 dB en modo híbrido. Perfiles Proximidad detallada y Arrullo suave modifican el carácter tonal sin reconstruir voz ni copiar a una persona. Referencias https://pubmed.ncbi.nlm.nih.gov/41167257/ y https://doi.org/10.3389/fnbeh.2025.1688172. No se han validado preferencias con escucha humana.

## Primera masterización offline
Master PCM24 estéreo por segmentos, dos pasadas streaming con memoria acotada. Ganancia global idéntica para ambos canales, máximo realce +3 dB y techo de pico de muestra -2 dBFS. Objetivos RMS orientativos -26, -24 y -22 dBFS (no LUFS ni true peak). Conserva las diferencias interaurales y las pistas originales. No pretende restaurar información perdida ni reaplicar DeepFilterNet a la mezcla estéreo. Nueva carpeta por exportación; se elimina la salida incompleta al fallar. Prueba nativa de proporción estéreo y techo. Pendiente prueba real con sesiones largas.

## Restauración offline y A/B
DF3 oficial en Worker independiente, 6 dB natural y 12 dB experimental, procesamiento continuo por bloques de dos segundos con compensación de tres tramas y vaciado final, protección adaptativa y exportación mono PCM24 en carpetas nuevas por sesión. El botón A/B prepara hasta 12 segundos desde el inicio seleccionado y aproxima RMS igualado con límite de ganancia y techo común. El exportado no se iguala en nivel ni reemplaza la grabación. Memoria acotada, cancelación y borrado de salida parcial cuando se cancela; un cierre inesperado puede dejar carpeta .partial. No es remezcla binaural, no reconstruye posición ni fuentes importadas, no añade GPU ni modelo WPE/Resemble. El tiempo real sigue usando WASM CPU. Pruebas de longitud, alineación y RMS; escucha humana y ejecución instalada pendientes.

## Reespacialización offline de voz
Exportación opcional estéreo PCM24 desde DF3 y HRTF medidas, con interpolación temporal de posiciones/volumen registrados, convolución continua y transición de 75 ms. Se exporta únicamente la voz; no recupera fuentes importadas, ambiente residual, EQ dinámica ni movimientos no registrados. No es una reconstrucción exacta de la mezcla. Sin GPU obligatoria. Se mantiene el límite de 6 dB predeterminado; el modo 12 dB es experimental.

## Dereverberación offline avanzada
Implementación propia de predicción lineal compleja ponderada recursiva (WPE mono), STFT 1024/512, cinco taps, retardo de cuatro tramas, olvido .995, regularización, reinicio de filtros inestables y sustracción limitada. Desactivada por defecto; control independiente para A/B. Inspiración técnica: https://nara-wpe.readthedocs.io/en/latest/ . No es el paquete Python NARA-WPE ni un modelo neuronal. No presupone separar perfectamente eco de susurros. Pruebas de duración, bypass, finitud y continuidad; validación perceptiva pendiente.

## Aceleración GPU opcional de KEMAR offline
Kernel WebGPU FIR estéreo con coeficientes medidos, interpolación de transición y continuidad entre bloques. Comprueba equivalencia numérica y tiempos CPU/GPU en el dispositivo antes de elegir GPU; ante error continúa en CPU con el mismo estado. No necesita CUDA ni dependencias externas. El runtime neural DF3 continúa en CPU/WASM; no se afirma inferencia neural GPU. La elección y su posible fallback se guardan en el JSON de exportación. No hay prueba física de GPU en CI; el plan y referencia CPU tienen pruebas de paridad.

## Inferencia neuronal GPU experimental
Backend ONNX Runtime Web 1.22.0 con WebGPU y fallback WASM por operador. Conversión stateful torchDF de terceros, SHA-256 fe5eb64fa2e4154c83f8e4935e82871c850c154387ee892e0ab65fe179e7d8c9; no se presupone igualdad con el paquete oficial. Se valida despacho de kernels, retardo, diferencia RMS relativa <=2.5%, diferencia de nivel <=0.15 dB y pico de error <=0.008 en señal sintética. En directo p95 <8 ms/trama; automático exige mejora de tiempo >=5%; preferir GPU permite descarga de CPU si respeta latencia y equivalencia. CPU oficial por defecto. Si falla GPU en directo se reinicia CPU con calentamiento; offline un fallo cancela la salida parcial y permite repetir en CPU. Todo incluido localmente por CI. No es CUDA; no se ha probado en RTX física ni con clips reales. Fuente https://huggingface.co/kimtos-labs/denoiser-dfn3 ; API https://onnxruntime.ai/docs/tutorials/web/ .
