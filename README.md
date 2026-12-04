# ASMR Creator · 0.1.0
Estudio local de grabación espacial para Windows. Sin webcam, servicios obligatorios ni clonación de voz.

## Prototipo
Escena 3D arrastrable, micrófono, fuentes de audio importadas, monitorización opcional, presets personalizados, grabación original y mezcla estéreo descargables. Usa Web Audio HRTF genérica y atenuación de proximidad aproximada; no son todavía las HRTF medidas de campo cercano ni el motor nativo definitivo. La grabación depende de los codecs y permisos de WebView2. No es edición multipista completa.

## Ejecutar
Node 22+, Rust estable, WebView2 y herramientas C++ de Visual Studio para compilar en Windows.
- npm install
- npm run dev (probar interfaz en navegador local)
- npm run tauri icon app-icon.svg
- npm run tauri dev
- npm run tauri build

GitHub Actions genera instalador Windows NSIS en Artifacts. El ejecutable no está firmado. No se suben grabaciones ni credenciales. Los sonidos importados permanecen en memoria durante la sesión; los presets quedan en el almacenamiento local.

Ver docs/ROADMAP.md para funciones pendientes.
