# ASMR Creator 1.0 · guía Windows
1. Cuando la compilación de main termine correctamente, descarga el instalador Setup.exe desde Releases o el artefacto ASMR-Creator-Windows de Actions. El candidato no está firmado comercialmente.
2. Usa auriculares. Activa el micrófono, calibra ruido durante tres segundos de silencio y activa monitor si quieres escucharte.
3. Arrastra el punto rosa para mover la voz. Rueda: altura; Shift+arrastrar: precisión; botón derecho: cámara.
4. Graba, pausa, marca errores, usa retomas y teleprompter. El sonido preescuchado no se dirige a la mezcla, pero puede captarlo un micrófono si sale por altavoces.
5. Abre Editor · Mis sesiones. Edita clips, selecciona retomas y usa el mezclador. Exporta WAV, FLAC u Opus.
6. Los originales se conservan en la carpeta de datos de la aplicación. Usa Abrir carpeta para copiarlos. Una sesión interrumpida se recupera en una copia; el informe de stems indica los bloques reemplazados con silencio.
## Validación antes de producción
- Confirma que el monitor y el WAV final reproducen izquierda/derecha correctamente.
- Haz una toma de 10 minutos con pausas, sonidos y retomas. Exporta los tres formatos y comprueba la duración.
- Comprueba los clips de biblioteca reales antes de usarlos. Su número depende del paquete incluido.
- Prueba grabaciones de varias horas con suficiente espacio en disco. El consumo de 8 stems más voz/mezcla es aproximadamente 9.85 GB/h a 48 kHz PCM24.
- GPU neuronal es experimental y no necesaria: CPU oficial por defecto.

Los archivos de release incluyen SHA256.txt para comprobar la integridad del instalador.

## Tutorial y novedades
El botón Ayuda · tutoriales abre una guía de nueve pasos con resaltado de controles, tareas de práctica y temas individuales. La bienvenida es opcional y se recuerda por versión en almacenamiento local. No activa automáticamente micrófono ni grabación. La guía se oculta durante la captura.

## 1.0.1 · audio y facilidad de uso
Ajustes en barra superior: micrófono, ganancia de entrada, compensación de energía binaural conjunta (preserva diferencia L/R), ganancia espacial de voz y volumen de monitor. Modo Natural predeterminado, sin supresión de ruido; Restaurada activa DSP/IA. La grabación cruda no cambia por ajustes de entrada. Texturas de 45 s construidas localmente a partir de muestras CC0 de un mismo material, orden y cadencia variados, con fundidos; no son grabaciones continuas originales. Galería activa sonidos con un botón y muestra volumen/detener/mover. Muestras sueltas en filtro aparte.

## 1.0.2
Ajustes → Detectar micrófonos permite enumerar entradas; cambia sin reiniciar fuera de una toma. Clic derecho sobre una fuente: volumen, reproducir/detener, eliminar (el micrófono no se elimina). Clic derecho en fondo: cámara. Arrastra separadores entre paneles y encima del timeline; doble clic restablece el tamaño. Editor: bordes de clips recortan/extienden referencias al original sin estirar el audio. El timeline en vivo muestra picos PCM capturados; edición definitiva después de detener. Cercanía bajo 20 cm es una aproximación, no nuevas mediciones. Lluvia real de dominio público, Cori Samuel y Ezwa, procedencia en sounds/rain/NOTICE.txt. Actualizaciones: consulta al iniciar y cada seis horas, aviso y acceso a Releases; para instalación firmada desde la app, generar par de claves Tauri, guardar TAURI_SIGNING_PUBLIC_KEY en Variables de Actions, TAURI_SIGNING_PRIVATE_KEY y opcional TAURI_SIGNING_PRIVATE_KEY_PASSWORD en Secrets. Nunca publicar la clave privada. Instalar manualmente una primera versión que contenga la clave pública. La aplicación verifica firmas del canal fijo antes de instalar.
