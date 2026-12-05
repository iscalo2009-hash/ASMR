import {DeepFilter} from '@lofcz/deepfilternet-web';
import wasmUrl from '@lofcz/deepfilternet-web/df_bg.wasm?url';

self.onmessage = async ({data}) => {
  try {
    const response = await fetch(data.modelUrl);
    if (!response.ok) throw Error('Modelo local no disponible');
    const model = await DeepFilter.create({wasmUrl, model:new Uint8Array(await response.arrayBuffer()), attenuationLimit:12});
    if (model.frameLength !== 480) throw Error('Tamaño de trama incompatible');
    const port: MessagePort = data.port;
    let previous = -1;
    let warmup = 3;
    port.onmessage = ({data:frame}) => {
      try {
        if (frame.index !== previous + 1) warmup = 3;
        previous = frame.index;
        const wet = model.process(frame.samples);
        if (warmup > 0) { warmup--; port.postMessage({index:-1}); }
        else port.postMessage({index:frame.index - 3, wet}, [wet.buffer]);
      } catch {
        self.postMessage('failed');
        port.close();
      }
    };
    self.postMessage('ready');
  } catch { self.postMessage('failed'); }
};
